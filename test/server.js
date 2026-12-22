// Máy chủ tĩnh nhỏ cho kiểm thử.
const http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
module.exports = () => new Promise(r => { const s = http.createServer((q, a) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(root) || !fs.existsSync(f)) { a.writeHead(/favicon/.test(f) ? 204 : 404); return a.end(); } a.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(a); }).listen(0, () => r({ url: 'http://localhost:' + s.address().port + '/', close: () => s.close() })); });
