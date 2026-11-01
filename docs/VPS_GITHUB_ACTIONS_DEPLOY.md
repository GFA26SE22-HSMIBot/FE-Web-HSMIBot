# Tự động deploy FE bằng Docker, GitHub Actions và SSH

Sau mỗi lần merge PR vào `main` có thay đổi trong `web/`, workflow `.github/workflows/deploy-frontend.yml` SSH tới VPS. Deploy script chạy `git pull --ff-only origin main`, build Docker image `hsmibot-frontend:latest`, rồi tạo lại container `hsmibot-frontend` ánh xạ host port `3000` sang container port `8080`. Backend Docker ở port `8080` không bị sửa.

FE chạy trong container Nginx unprivileged, filesystem read-only, có health check và header bảo mật cơ bản. Cấu hình `VITE_*` được truyền lúc build và nằm trong JavaScript gửi tới trình duyệt; chỉ dùng giá trị public, tuyệt đối không đưa mật khẩu/API secret/private key vào `VITE_*`.

## A. Chuẩn bị GitHub access cho VPS

Trên VPS, tạo deploy key riêng để `git pull` được repo FE:

```bash
sudo install -d -o root -g root -m 700 /root/.ssh
sudo ssh-keygen -t ed25519 -N '' -C 'hsmibot-fe-readonly-deploy' -f /root/.ssh/hsmibot_fe_deploy
sudo cat /root/.ssh/hsmibot_fe_deploy.pub
```

Trong GitHub repo `GFA26SE22-HSMIBot/FE-Web-HSMIBot`, mở **Settings → Deploy keys → Add deploy key**. Dán public key; chỉ bật quyền read, không bật write.

Thêm SSH host config trên VPS:

```bash
sudo tee -a /root/.ssh/config >/dev/null <<'EOF'
Host github.com
  HostName github.com
  User git
  IdentityFile /root/.ssh/hsmibot_fe_deploy
  IdentitiesOnly yes
EOF
sudo chmod 600 /root/.ssh/config /root/.ssh/hsmibot_fe_deploy
sudo ssh-keyscan github.com | sudo tee -a /root/.ssh/known_hosts >/dev/null
```

## B. Cài Docker và clone repo FE trên VPS

Kiểm tra Docker/Compose:

```bash
docker --version
docker compose version
git --version
```

Nếu Docker/Compose thiếu, cài Docker Engine và Compose plugin theo hướng dẫn chính thức dành cho phiên bản Ubuntu đang chạy; script không cài phần mềm hệ thống tự động.

Clone repo FE vào đúng đường dẫn mặc định:

```bash
sudo git clone git@github.com:GFA26SE22-HSMIBot/FE-Web-HSMIBot.git /opt/hsmibot/FE-Web-HSMIBot
```

Nếu path này đã tồn tại, không clone đè. Xác nhận remote và nhánh:

```bash
sudo git -C /opt/hsmibot/FE-Web-HSMIBot remote -v
sudo git -C /opt/hsmibot/FE-Web-HSMIBot branch --show-current
```

## C. Tạo cấu hình build FE trên VPS

Tạo file ngoài web root với quyền chỉ root đọc:

```bash
sudo install -o root -g root -m 600 /dev/null /opt/hsmibot/frontend.env
sudo nano /opt/hsmibot/frontend.env
```

Nhập các biến cần dùng (thay giá trị phù hợp với hệ thống của bạn):

```dotenv
VITE_API_URL=http://103.162.30.161:8080
VITE_GOOGLE_CLIENT_ID=your-google-oauth-client-id
VITE_ROSBRIDGE_URL=ws://your-rosbridge-host:9090
VITE_GAZEBO_STREAM_URL=http://your-stream-host:8080/stream?topic=/camera/image_raw
```

Lưu bằng `Ctrl+O`, Enter, thoát `Ctrl+X`; sau đó bảo đảm quyền:

```bash
sudo chown root:root /opt/hsmibot/frontend.env
sudo chmod 600 /opt/hsmibot/frontend.env
```

Không thêm secret vào file này. Các biến `VITE_*` được đóng vào bundle public khi Docker build. ROS/Gazebo URL cần được trình duyệt của người dùng truy cập được; `localhost` sẽ trỏ tới máy người dùng, không phải VPS.

## D. Cài deploy script

```bash
sudo install -o root -g root -m 755 \
  /opt/hsmibot/FE-Web-HSMIBot/deploy/deploy-hsmibot-frontend \
  /usr/local/sbin/deploy-hsmibot-frontend
```

Chạy deploy thử thủ công:

```bash
sudo /usr/local/sbin/deploy-hsmibot-frontend
```

Script kiểm tra repo sạch, env có quyền `600`, build thành công, container healthy và HTTP health check. Nó dừng systemd FE cũ ngay trước lúc bind port `3000`; nếu container không healthy thì thử bật lại systemd FE cũ. Khi deploy thành công, systemd FE cũ bị disable để không tranh port sau reboot.

Kiểm tra thủ công:

```bash
docker ps --filter name=hsmibot-frontend
docker logs --tail 50 hsmibot-frontend
docker inspect --format '{{.State.Health.Status}}' hsmibot-frontend
curl -I http://127.0.0.1:3000/
```

## E. Chuẩn bị khóa SSH của GitHub Actions

Tạo một key riêng trên máy quản trị (không tái sử dụng deploy key GitHub hoặc key cá nhân):

```cmd
ssh-keygen -t ed25519 -C "github-actions-hsmibot-fe" -f "%USERPROFILE%\.ssh\hsmibot_actions_vps"
```

Có thể đặt passphrase rỗng vì GitHub Actions cần dùng không tương tác; bảo vệ private key như credential. Thêm nội dung file `.pub` vào `/root/.ssh/authorized_keys` trên VPS:

```bash
sudo install -d -o root -g root -m 700 /root/.ssh
sudo nano /root/.ssh/authorized_keys
sudo chmod 600 /root/.ssh/authorized_keys
```

## F. Thêm GitHub Actions secrets

Vào repo GitHub → **Settings → Secrets and variables → Actions → New repository secret**, thêm:

| Secret | Giá trị |
| --- | --- |
| `VPS_HOST` | `103.162.30.161` |
| `VPS_PORT` | `6266` |
| `VPS_USER` | `root` (nên thay bằng user deploy riêng có quyền sudo đúng lệnh deploy) |
| `VPS_SSH_KEY` | Toàn bộ private key `hsmibot_actions_vps`, gồm cả dòng BEGIN/END |
| `VPS_KNOWN_HOSTS` | Host key đã xác minh cho `[103.162.30.161]:6266` |

Để tạo `VPS_KNOWN_HOSTS`, trên máy quản trị chạy `ssh-keyscan -p 6266 103.162.30.161`, sau đó đối chiếu fingerprint với `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` trên console VPS. Chỉ lưu dòng host key sau khi fingerprint trùng; không dùng `ssh-keyscan` một mình để xác thực máy chủ.

Tuỳ chọn: tạo repository variable `VPS_FE_DEPLOY_PATH` nếu checkout trên VPS không nằm ở `/opt/hsmibot/FE-Web-HSMIBot`.

## G. Kích hoạt và theo dõi deploy

Commit các file Docker/workflow/script/docs vào một PR và merge vào `main`. Workflow tự chạy sau khi PR merge nếu PR có thay đổi trong `web/`, `deploy/` hoặc workflow. PR đóng mà chưa merge sẽ không deploy. Có thể deploy thủ công tại GitHub repo → **Actions → Deploy frontend to VPS → Run workflow**.

Kiểm tra sau deploy:

```cmd
curl -I http://103.162.30.161:3000/
curl -I http://103.162.30.161:3000/.env
```

Trang phải trả `200`; `/.env` phải trả `404`. Port `3000/tcp` cần được mở trong UFW và firewall/security group của nhà cung cấp VPS. Workflow chưa hoạt động cho đến khi các bước A–F hoàn tất và thay đổi được merge vào `main`.
