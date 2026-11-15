// Local test server: static files + the same /api handler, data kept in dev-data.json.  Run: npm run dev
const http = require('http'), fs = require('fs'), path = require('path');
process.env.DEV_MEMORY = process.env.DEV_MEMORY || '1';
process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'dev-secret-change-me-please';
process.env.DEV_FILE = process.env.DEV_FILE || path.join(__dirname, 'dev-data.json');
const api = require('./api/index.js');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/api/')) { req.query = { r: u.pathname.slice(5) }; return api(req, res); }
  let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html';
  let f = path.join(__dirname, p); if (!f.startsWith(__dirname)) { res.statusCode = 403; return res.end(); }
  if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
  fs.readFile(f, (e, d) => { if (e) { res.statusCode = 404; return res.end('Not found'); } res.setHeader('Content-Type', types[path.extname(f)] || 'application/octet-stream'); res.end(d); });
}).listen(+process.env.PORT || 8123, () => console.log('http://localhost:' + (process.env.PORT || 8123)));
