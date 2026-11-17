# Frontend VPS deployment health

Workflow `Deploy frontend to VPS` vẫn chạy khi PR có thay đổi web/deploy/workflow được merge vào main, hoặc khi operator chạy workflow_dispatch. Deployment được serialize như trước. CI PR mới chỉ build/typecheck/test, không nhận deployment secrets hoặc gọi VPS.

## Source và configuration đã xác minh

- React/Vite, `npm ci` từ `web/package-lock.json`, `npm run build`; Nginx phục vụ artifact tĩnh ở port container 8080, host 3000.
- Compose đọc `/opt/hsmibot/frontend.env` (root:root, 600) để truyền Docker build args. Các `VITE_*` được nhúng lúc build, thay env rồi restart cùng image không cập nhật cấu hình browser.
- Compose/Dockerfile hiện truyền `VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID`, `VITE_ROSBRIDGE_URL`, `VITE_GAZEBO_STREAM_URL`. Chúng không phải server secrets. Không đặt credentials trong VITE variables.
- API client ưu tiên `VITE_API_BASE_URL`, sau đó `VITE_API_URL`, fallback đã có trong source là `http://103.162.30.161:8080`; normalize bỏ suffix `/api`, Swagger và API docs. Docker deployment hiện chỉ truyền API build arg `VITE_API_URL`, không tự truyền alias `VITE_API_BASE_URL` từ env file.
- `/api` proxy chỉ có trong Vite dev/preview. Production Nginx không có proxy Backend; deploy build từ chối cấu hình tương đối `/api` và URL localhost/loopback/development rõ ràng. Không thay đổi endpoint hoặc quyền Backend.
- `/healthz` cũ chỉ trả text `ok`; nó không đọc index, assets hoặc kiểm tra Backend. Giữ nguyên Docker healthcheck và route này.
- Không tìm thấy public domain hoặc edge HTTPS reverse proxy do repository quản lý. Public HTTPS luôn báo UNVERIFIED. Google Fonts/GSI là dependency bên ngoài và được báo riêng UNVERIFIED, không thay thế các asset ứng dụng nội bộ.

## Điều gì quyết định deploy PASS

1. Workflow checkout main và gửi script qua SSH stdin tới sudo bash. Điều này xử lý cả lần đầu VPS còn script cũ. Script vẫn kiểm tra quyền, dependencies, private env permissions, tracked/staged/untracked changes trước fetch/pull ff-only; sau pull re-exec bản trên đĩa một lần, giữ environment và SSH configuration.
2. Truyền HEAD SHA qua build arg `HSMIBOT_BUILD_REVISION`. Vite emit `/deploy-health.json` chỉ chứa revision và API base URL hiệu lực, dùng chung hàm chọn/normalize URL với API client. Không serialize toàn bộ env.
3. Candidate phải có container ID mới, image ID đúng image vừa build, running và Docker healthy. Verifier kiểm tra lại identity/state sau HTTP/API checks.
4. HTTP `/healthz` phải 200, text/plain và body `ok`; `/` phải 200 text/html với React root và JS ứng dụng nội bộ. Tất cả script, stylesheet và modulepreload nội bộ được HTML tham chiếu phải 200, đúng MIME, body không rỗng và không phải HTML fallback. Nginx `/assets/` cũng trả 404 khi file thiếu.
5. Revision metadata phải đúng HEAD; API URL phải hợp lệ, không loopback, không chứa credentials/query/fragment. GET `/v3/api-docs` trả 200 phải là JSON OpenAPI 3 với route `/api/auth/login`. Nếu docs trả 401/403 (ví dụ edge proxy bảo vệ tài liệu), báo `backend_api=UNVERIFIED reason=DOCS_PROTECTED status=401/403` và cho phép các kiểm tra FE đạt; không tuyên bố contract Backend đã PASS. Lỗi kết nối, 404, 5xx hoặc response 200 sai contract vẫn FAIL. Không gửi token, cookie, mật khẩu hay gọi API private/mutation; không thay đổi bảo mật Backend. HTTP 401 ở API protected khác không tham gia quyết định.

Verifier có budget 120s, retry tối đa tới deadline, mỗi curl tối đa 5s, mỗi Docker inspect tối đa 5s. Body/stderr HTTP và toàn bộ Docker environment không được in. Failure giữ mã cụ thể như CONTAINER_UNHEALTHY, CONTAINER_IDENTITY_MISMATCH, BUILD_REVISION_MISMATCH, ASSET_HTTP_INVALID, ASSET_CONTENT_INVALID, API_CONFIG_INVALID, BACKEND_API_UNREACHABLE hoặc BACKEND_API_INVALID. Không yêu cầu Robot/MQTT online.

Các dòng mong đợi trong GitHub Actions:

```text
FE_HEALTH container=PASS
FE_HEALTH healthz=PASS
FE_HEALTH html=PASS
FE_HEALTH api_config=PASS
FE_HEALTH backend_api=PASS
FE_HEALTH assets=PASS count=...
FE_HEALTH third_party_assets=UNVERIFIED count=...
FE_HEALTH public_https=UNVERIFIED reason=NO_REPOSITORY_DOMAIN_OR_EDGE_PROXY
FE_HEALTH=PASS revision=<deployed-full-SHA>
FE_DEPLOY=PASS revision=<same-SHA> image=sha256:...
```

Khi docs bị bảo vệ, dòng `backend_api=PASS` được thay bằng `backend_api=UNVERIFIED reason=DOCS_PROTECTED status=401` (hoặc 403). FE_HEALTH/FE_DEPLOY vẫn PASS khi các điều kiện FE khác đạt; API contract lúc đó chưa được xác minh.

## Failure và rollback

- Trước build: nếu container hiện tại running/healthy, giữ image ID dưới tag `hsmibot-frontend:rollback-<image-id>`. Không prune/xóa image backup, volume hoặc dữ liệu.
- Build fail trước cutover: FE_ROLLBACK=NOT_NEEDED; service đang chạy không bị dừng.
- Candidate fail sau cutover: recreate Compose frontend bằng image đã giữ, không build/pull lại. FE_ROLLBACK=PASS chỉ sau đúng image ID, running/healthy và HTTP healthz. Đây là phục hồi baseline cũ, không phải nghiệm thu lại API/assets của release lỗi.
- Nếu chưa có container baseline nhưng legacy systemd service đã active trước deploy: stop candidate frontend để nhả port 3000 rồi start legacy. FE_ROLLBACK=LEGACY_STARTED chỉ xác nhận systemd active, không khẳng định legacy đã vượt verifier mới.
- Không có baseline thì FE_ROLLBACK=UNAVAILABLE; rollback lỗi thì FE_ROLLBACK=FAIL. Mọi trường hợp deploy lỗi vẫn trả exit nonzero, kể cả rollback thành công. Chỉ disable legacy sau khi toàn bộ verifier PASS.
- Rollback có downtime ngắn và dùng Compose topology đang được quản lý; không phải blue-green. Nếu một PR tương lai đổi ports/volumes/topology, phải review compatibility với image rollback riêng.

## Tự động dọn Docker image sau khi deploy PASS

- Chỉ chạy sau `FE_DEPLOY=PASS` (container đúng image ID, revision và HTTP healthz đã PASS), trong cùng `flock` của deploy. Không cron, daemon hay workflow riêng.
- Deploy fail ở bất kỳ bước nào thì cleanup không chạy; rollback giữ nguyên.
- Metadata `/var/lib/hsmibot-frontend-deploy/active.json` (mode 600) ghi current image ID + revision và previous successful image ID, write tmp rồi `replace` nên không bao giờ đọc được file ghi dở.

| Luôn giữ | Tự xóa |
|---|---|
| Image của container `hsmibot-frontend` đang chạy (so theo image ID) | Image FE lịch sử cũ hơn previous successful, chỉ còn tag `hsmibot-frontend:rollback-<image-id>` hoặc không còn tag |
| Previous successful image, xác định từ metadata **và** image của container đang chạy trước deploy, không đoán theo thời gian tạo | |
| Mọi image còn được container nào tham chiếu (kể cả container đã exited) | |
| Image Backend/Broker/PostgreSQL, image có tag lạ, mọi volume và build cache | |

- Phạm vi: chỉ liệt kê image có label `com.hsmibot.frontend=true` (do `web/Dockerfile` ghi ở stage cuối), nên image ngoài FE không bao giờ được xét.
- Chỉ dùng `docker image rm <tag|id>`, không `-f`/`--force`, không `prune`, không `volume`. Docker tự từ chối xóa image còn được dùng.
- Chưa có metadata previous successful (lần đầu), metadata hỏng, hoặc redeploy đúng revision cũ mà chưa từng có bản previous khác: chỉ khởi tạo/ghi metadata, in `FE_CLEANUP=SKIPPED reason=...`, không xóa gì.
- Redeploy cùng một revision cho ra cùng image ID; khi đó previous successful vẫn là bản distinct đã ghi trong metadata, không bị thay bằng image hiện tại.
- Dung lượng: `FE_CLEANUP_STORAGE before_bytes=N` và `after_bytes=N reclaimed_bytes=N`, tính bằng tổng `Size` của các image FE. Image dùng chung layer nên đây là giới hạn trên, không phải disk thực nhả ra.
- Mọi lỗi cleanup chỉ in `FE_CLEANUP_WARNING reason=...` rồi `FE_CLEANUP=WARNING`; deploy vẫn PASS (exit 0) và **không** rollback. Lần deploy sau dọn tiếp. Chạy lại cleanup là idempotent.
- Kết quả: `FE_CLEANUP=PASS removed_tags=N removed_images=N`.

## Kiểm chứng local

```bash
python3 -B -m unittest discover -s deploy/tests -v
bash -n deploy/deploy-hsmibot-frontend
shellcheck deploy/deploy-hsmibot-frontend
docker compose --file deploy/frontend.compose.yml --env-file /dev/null config --quiet
cd web
npm ci --no-audit --no-fund
npm run lint
npm run test:deployment
npm run test:config-sync
npm run test:simulation-workspace
HSMIBOT_BUILD_REVISION=offline-test npm run build
```

Python deployment tests chạy với fake git/docker/systemctl/curl: không daemon, SSH, private production env, broker, Robot hoặc production API. Backend public response và Docker identity trong các verifier tests là fixture, không phải bằng chứng live.

## Operator preflight và post-deploy

Trước deployment được phê duyệt: xác nhận Linux VPS có Python 3, curl, Docker Compose plugin; checkout sạch và frontend.env root-owned mode 600. Workflow mới dùng `sudo -n DEPLOY_PATH=... bash -s`; sudoers phải cho phép lệnh này không tương tác. `-n` trả lỗi ngay nếu cần mật khẩu, không đọc script từ stdin làm mật khẩu. Offline tests xác minh cách truyền script/env, sudo denial và remote exit code, không chứng minh quyền sudo trên VPS. Không thể xác nhận sudoers, private env, domain/CORS/TLS hoặc tình trạng production từ source/offline tests; không tự sửa sudoers/production trong task này.

Sau merge/deploy được phê duyệt, đối chiếu revision trong log Actions, `git rev-parse HEAD` và metadata; workflow pull main hiện tại nên revision có thể mới hơn merge commit nếu có merge khác. Operator có thể chạy lại verifier, không chạy lại deploy script để chỉ kiểm tra:

```bash
cd /opt/hsmibot/FE-Web-HSMIBot
container_id="$(sudo docker inspect --format '{{.Id}}' hsmibot-frontend)"
image_id="$(sudo docker inspect --format '{{.Image}}' hsmibot-frontend)"
sudo python3 deploy/verify-frontend.py --container-id "$container_id" \
  --image-id "$image_id" --revision "$(git rev-parse HEAD)"
```

Lệnh lặp lại kiểm tra container hiện tại và revision đang phục vụ; bằng chứng image vừa build ban đầu nằm trong deployment log. Không dump docker inspect toàn bộ hoặc frontend.env.

Public HTTPS cần operator cung cấp domain/cấu hình edge thật rồi kiểm tra chứng chỉ, HTML/assets tại domain đó và browser Network/CORS/mixed-content khi gọi API. Verifier hiện chứng minh HTTP/assets cục bộ và Backend public route từ VPS, không chạy JavaScript browser, đăng nhập hay kiểm tra kết nối Browser -> Backend. Google SDK/Fonts và các lazy chunk không được tham chiếu trực tiếp từ HTML cũng không được nghiệm thu bởi smoke test này.

## Ngưỡng dung lượng, build cache và báo cáo

**Ngưỡng trước khi build (`FE_PREFLIGHT`).** Trước `compose build`, script đọc Docker root (`docker info`) và yêu cầu còn trống ít nhất `FRONTEND_MIN_FREE_BYTES` (mặc định `2147483648` = 2 GiB) để chỗ đủ cho cả bản mới và image rollback. Thiếu chỗ thì in `FE_PREFLIGHT=FAIL insufficient free space ...` và dừng **trước** khi build, cutover hay xóa bất cứ thứ gì: Frontend đang chạy và image rollback của nó không bị động tới, và `FE_ROLLBACK=NOT_NEEDED`. Image rollback **không bao giờ** bị xóa để lấy chỗ cho một lần deploy. Giá trị không phải số bytes cũng bị từ chối thay vì deploy mà không kiểm tra.

**Build cache (`FE_BUILD_CACHE`).** Sau khi image retention xong, `retain-frontend-images.py` chạy **hai** lệnh, mỗi lệnh mang đúng một giới hạn:

```
docker buildx prune --force --filter until=<giờ>h
docker buildx prune --force --max-used-space=<bytes>
```

Cả hai **chỉ** tác động BuildKit cache store — không thể chạm image, container, volume hay backup. Không bao giờ dùng `--all`. `docker compose build` dùng BuildKit nên cache này tăng theo mỗi lần deploy; mặc định trần 168 giờ / **8 GiB**. Điều chỉnh bằng `--cache-max-age-hours`, `--cache-max-used-bytes`, hoặc tắt bằng `--no-cache-retention`. Giá trị ngoài khoảng (tuổi không thuộc 1–8760 giờ, hoặc trần < 512 MiB) bị từ chối: in `FE_BUILD_CACHE_WARNING` và không prune.

**Vì sao hai lệnh thay vì một.** Gộp lại thì trần mất hiệu lực. buildx (`commands/prune.go` v0.30.1) tách `until=` thành `KeepDuration`; BuildKit (`cache/manager.go` v0.26.2, `pruneOnce`) chỉ coi một record là ứng viên xóa khi `lastUsedAt` cũ hơn cut-off đó, rồi dừng ngay khi một lượt không giải phóng gì — dù store vẫn trên trần. Cache được tái dùng mỗi lần deploy thì không bao giờ đủ cũ, nên trần không bao giờ thi hành được. Truyền trần một mình thì BuildKit vào chế độ thu hồi theo LRU (`sortDeleteRecords`: `lastUsedAt` tăng dần + `usageCount` tăng dần, một record mỗi lượt) cho tới khi store vừa trần.

**Mỗi lượt báo cáo và thất bại độc lập.** Mỗi lượt in `FE_BUILD_CACHE_PASS pass=age|ceiling status=PASS exit=0 reclaimed=<text> reclaimed_bytes=<số>`, hoặc `FE_BUILD_CACHE_WARNING pass=... status=FAIL exit=nonzero reclaimed_bytes=0 reason=...`. Một lượt lỗi **không** ngăn lượt còn lại chạy. Dòng tổng là `FE_BUILD_CACHE=PASS|PARTIAL|FAIL ... age=... ceiling=...`. `reclaimed_bytes` suy ra từ dòng `Total:` của buildx, đã được Docker làm tròn một chữ số thập phân nên không phải byte chính xác; không parse được thì in `unreported`.

**Lock dùng chung với Backend.** FE giữ `/var/lock/hsmibot-frontend-deploy.lock`, BE giữ `<state_dir>/deploy.lock` — hai lock rời nhau, nên trước đây hai repo có thể cùng build và cùng prune một cache store. Nay cả hai lấy thêm `/var/lock/hsmibot-buildkit.lock` (`BUILDKIT_LOCK`, và `--buildkit-lock` cho script retention) quanh đúng hai cửa sổ chạm BuildKit, xử lý khác nhau vì giá của việc từ chối khác nhau: `compose build` chờ tối đa 900 s rồi **dừng deployment (exit 1)** nếu BUSY hoặc UNAVAILABLE — tại điểm đó chưa build image và chưa thay container nào, nên từ chối không mất gì, và cả "BE đang build" lẫn "host này không serialise được" đều không được bỏ qua trong im lặng. Prune chờ 60 s rồi **bỏ qua kèm warning** với cả hai trạng thái, vì nó chỉ chạy sau khi deployment đã PASS; UNAVAILABLE ở đây không làm cache phình vô hạn vì build trên host đó đã từ chối chạy. Log: `FE_BUILDKIT_LOCK=HELD|BUSY|UNAVAILABLE|RELEASED stage=build|cache`. BuildKit không bao giờ prune record mà build đang chạy đang giữ, nên concurrency không thể làm hỏng image — lock là biện pháp hiệu năng và tài nguyên, không phải tính đúng đắn.

**Trần là ngân sách của cả host.** Backend và Frontend build qua cùng một Docker daemon và cùng builder mặc định, nên dùng **chung một** cache store. Hai trần 8 GiB không cộng thành 16 GiB — trần nào chạy sau là trần có hiệu lực. Giá trị này **phải khớp** với `build_cache.max_used_bytes` của `BE-HSMIBot/deploy/production.example.json`; đổi một bên phải đổi bên kia.

**`--max-used-space` chứ không phải `--keep-storage`.** Buildx 0.30+ (VPS) không còn `--keep-storage`; CLI in `keep-storage flag has been changed to reserved-space`. Ba flag có ngữ nghĩa khác nhau (kiểm chứng bằng `docker buildx prune --help`): `--max-used-space` là **trần** cache được giữ lại (dùng ở đây), `--reserved-space` là **sàn** luôn giữ (đây mới là tên mới của `--keep-storage`, không chặn được tăng trưởng), `--min-free-space` là dung lượng trống mục tiêu sau prune. Đây là đổi **ngữ nghĩa**, không phải đổi tên.

Backend và Frontend dùng **chung một Docker daemon** nên chung cache store; cả hai repo áp cùng policy mặc định (xem `BE-HSMIBot/deploy/README.md` mục 9).

**Báo cáo dung lượng (`FE_STORAGE_*`).** `FE_STORAGE_DOCKER` in nguyên văn `docker system df` — lệnh **chỉ đọc**, báo cáo và không thu hồi gì; dòng `Build Cache` là cơ sở điều chỉnh `--cache-keep-bytes`. `FE_STORAGE_FS which=root|state` in tổng/đã dùng/còn trống từng filesystem, tương đương `df -h /`. Bản được giữ đã có trong `FE_CLEANUP KEEP image=... reason=current|previous_successful`.

**Tính advisory.** Build cache và báo cáo chạy **sau** khi deploy đã PASS và đã verify. Mỗi bước độc lập: lỗi chỉ in `FE_BUILD_CACHE_WARNING` / `FE_STORAGE_WARNING` rồi tiếp tục bước sau, deploy vẫn thành công và không có gì bị xóa thêm.

**Container Frontend không tích tụ.** `frontend.compose.yml` cố định `container_name: hsmibot-frontend`, và `compose up -d --force-recreate frontend` thay thế đúng container đó, nên luôn chỉ tồn tại một container Frontend — không có container cũ nào cần dọn. Rollback tái tạo container từ image rollback bằng **chính** compose file và `frontend.env` đó, nên env args, port mapping, tmpfs, `restart: unless-stopped`, healthcheck, `security_opt` và label đều được giữ nguyên.
