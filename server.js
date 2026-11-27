const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC = path.join(__dirname, 'public');
const DATA_DIR = process.env.DATA_DIR || __dirname;
const DATA_FILE = path.join(DATA_DIR, 'data.json');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const VALID_STATUS = new Set(['new', 'reviewed', 'visit', 'resolved']);
fs.mkdirSync(DATA_DIR, { recursive: true });
function readReports() {
  try { const value = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); return Array.isArray(value) ? value : []; }
  catch { return []; }
}
let reports = readReports();
let nextId = Math.max(2000, ...reports.map(r => Number(String(r.ref || '').replace('PM-', '')) || 0)) + 1;
function persist() {
  const temp = DATA_FILE + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(reports, null, 2));
  fs.renameSync(temp, DATA_FILE);
}
function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => { raw += chunk; if (raw.length > 100_000) { reject(new Error('Request too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { reject(new Error('Invalid JSON')); } });
    req.on('error', reject);
  });
}
const clean = (value, max = 300) => String(value ?? '').trim().slice(0, max);
const numericOrNull = value => Number.isFinite(Number(value)) && value !== '' && value != null ? Number(value) : null;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname === '/api/health' && req.method === 'GET') return send(res, 200, { ok: true, service: 'Panta Mitra', reports: reports.length });
    if (url.pathname === '/api/reports' && req.method === 'GET') {
      const status = url.searchParams.get('status');
      const q = clean(url.searchParams.get('q'), 80).toLowerCase();
      let list = [...reports].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      if (status && VALID_STATUS.has(status)) list = list.filter(r => r.status === status);
      if (q) list = list.filter(r => [r.ref, r.crop, r.damage, r.village, r.district, r.transcript].join(' ').toLowerCase().includes(q));
      return send(res, 200, list);
    }
    if (url.pathname === '/api/reports' && req.method === 'POST') {
      const body = await readBody(req);
      const transcript = clean(body.transcript || body.text, 1200);
      if (!transcript) return send(res, 400, { error: 'Please include the farmer voice transcript.' });
      const localId = clean(body.localId, 80);
      // Idempotency: retrying an offline report must not create duplicate server records.
      if (localId) {
        const existing = reports.find(r => r.localId === localId);
        if (existing) return send(res, 200, existing);
      }
      const area = numericOrNull(body.area);
      if (area != null && (area <= 0 || area > 10000)) return send(res, 400, { error: 'Area must be between 0 and 10000 acres.' });
      const lat = numericOrNull(body.lat), lng = numericOrNull(body.lng);
      if ((lat != null && (lat < -90 || lat > 90)) || (lng != null && (lng < -180 || lng > 180))) return send(res, 400, { error: 'Location coordinates are invalid.' });
      const incidentDate = clean(body.incidentDate, 10);
      if (incidentDate && !/^\d{4}-\d{2}-\d{2}$/.test(incidentDate)) return send(res, 400, { error: 'Incident date must use YYYY-MM-DD format.' });
      const now = new Date().toISOString();
      const report = {
        ref: `PM-${nextId++}`, localId,
        crop: clean(body.crop || 'Not identified', 60), area,
        damage: clean(body.damage || 'Not identified', 60), severity: clean(body.severity || 'unknown', 30), transcript,
        village: clean(body.village, 100), district: clean(body.district, 100),
        locationWarning: clean(body.locationWarning, 500), suggestedDistrict: clean(body.suggestedDistrict, 100),
        incidentDate: incidentDate || null, lat, lng,
        language: clean(body.language, 8) || 'te', status: 'new', createdAt: now, updatedAt: now
      };
      reports.push(report);
      persist();
      return send(res, 201, report);
    }
    const match = url.pathname.match(/^\/api\/reports\/(PM-\d+)$/);
    if (match && req.method === 'PATCH') {
      const body = await readBody(req);
      const report = reports.find(r => r.ref === match[1]);
      if (!report) return send(res, 404, { error: 'Report not found.' });
      if (!VALID_STATUS.has(body.status)) return send(res, 400, { error: 'Invalid report status.' });
      report.status = body.status;
      report.updatedAt = new Date().toISOString();
      persist();
      return send(res, 200, report);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Method not allowed.' });
    const requested = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
    const file = path.resolve(PUBLIC, requested);
    if (!file.startsWith(PUBLIC + path.sep) && file !== path.join(PUBLIC, 'index.html')) return send(res, 403, 'Forbidden', 'text/plain; charset=utf-8');
    fs.readFile(file, (error, data) => {
      if (error) return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
      if (req.method === 'HEAD') return res.end();
      res.end(data);
    });
  } catch (error) {
    send(res, error.message === 'Invalid JSON' ? 400 : 500, { error: error.message || 'Server error.' });
  }
});
server.listen(PORT, '0.0.0.0', () => console.log(`Panta Mitra listening on ${PORT}; data: ${DATA_FILE}`));
