import express from 'express';
import path from 'path';
import http from 'http';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const BACKEND_URL = process.env.VITE_API_URL || 'http://127.0.0.1:8080';

// Proxy /api requests to Spring Boot Backend
app.use('/api', (req, res) => {
  const backendTarget = new URL(BACKEND_URL);
  const isHttps = backendTarget.protocol === 'https:';

  const options = {
    hostname: backendTarget.hostname,
    port: backendTarget.port || (isHttps ? 443 : 80),
    path: req.originalUrl,
    method: req.method,
    headers: {
      ...req.headers,
      host: backendTarget.host,
    },
  };

  const proxyReq = http.request(options, (proxyRes) => {
    res.writeHead(proxyRes.statusCode || 500, proxyRes.headers);
    proxyRes.pipe(res, { end: true });
  });

  proxyReq.on('error', (err) => {
    console.error(`[Proxy Error] ${req.method} ${req.originalUrl} -> ${err.message}`);
    res.status(502).json({ message: 'Không thể kết nối đến Backend: ' + err.message });
  });

  req.pipe(proxyReq, { end: true });
});

// Serve dist static assets
app.use(express.static(path.join(__dirname, 'dist')));

// Fallback to index.html for Single Page Application
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`=======================================================`);
  console.log(`HSMIBot Web Portal is live at http://0.0.0.0:${PORT}`);
  console.log(`Forwarding /api to Backend: ${BACKEND_URL}`);
  console.log(`=======================================================`);
});
