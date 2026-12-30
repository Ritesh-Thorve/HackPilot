import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const HOST = process.env.HACKPILOT_HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 8000);
const DATA_DIR = process.env.HACKPILOT_DATA_DIR || path.join(ROOT, '.hackpilot-data');
const DATA_FILE = path.join(DATA_DIR, 'leads.json');
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_TEXT_LENGTH = 100_000;
const VALID_SEVERITIES = new Set(['high', 'medium']);
const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml'
};

function readStoredLeads() {
  mkdirSync(DATA_DIR, { recursive: true });
  if (!existsSync(DATA_FILE)) return [];
  const parsed = JSON.parse(readFileSync(DATA_FILE, 'utf8'));
  if (!Array.isArray(parsed)) throw new Error(`Invalid lead store at ${DATA_FILE}`);
  return parsed;
}

let leads = readStoredLeads();

function persistLeads() {
  const temporaryFile = `${DATA_FILE}.${randomUUID()}.tmp`;
  writeFileSync(temporaryFile, JSON.stringify(leads, null, 2), { mode: 0o600 });
  renameSync(temporaryFile, DATA_FILE);
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(JSON.stringify(value));
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let bytes = 0;
    let tooLarge = false;
    request.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_BODY_BYTES) tooLarge = true;
      if (tooLarge) return;
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (tooLarge) {
        reject(Object.assign(new Error('Request body exceeds 1 MiB.'), { status: 413 }));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('Request body must be valid JSON.'), { status: 400 }));
      }
    });
    request.on('error', reject);
  });
}

function text(value, field, { required = false, max = MAX_TEXT_LENGTH } = {}) {
  if (typeof value !== 'string') {
    if (!required && value == null) return '';
    throw Object.assign(new Error(`${field} must be a string.`), { status: 400 });
  }
  const result = value.trim();
  if (required && !result) {
    throw Object.assign(new Error(`${field} is required.`), { status: 400 });
  }
  if (result.length > max) {
    throw Object.assign(new Error(`${field} exceeds ${max} characters.`), { status: 400 });
  }
  return result;
}

function normalizeLead(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw Object.assign(new Error('Request JSON must be a lead object.'), { status: 400 });
  }

  const target = text(input.target, 'target', { required: true, max: 500 });
  const endpoint = text(input.endpoint, 'endpoint', { required: true, max: 4_000 });
  const method = text(input.method, 'method', { required: true, max: 16 }).toUpperCase();
  if (!/^[A-Z]{1,16}$/.test(method)) {
    throw Object.assign(new Error('method must contain 1–16 letters.'), { status: 400 });
  }

  const severity = text(input.severity, 'severity', { max: 16 }).toLowerCase();
  if (severity && !VALID_SEVERITIES.has(severity)) {
    throw Object.assign(new Error('severity must be high or medium.'), {
      status: 400
    });
  }

  let confidence = null;
  if (input.confidence != null) {
    confidence = input.confidence;
    if (typeof confidence !== 'number' || !Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
      throw Object.assign(new Error('confidence must be a number from 0 to 1.'), { status: 400 });
    }
  }

  let steps = [];
  if (input.steps != null) {
    if (!Array.isArray(input.steps) || input.steps.length > 50) {
      throw Object.assign(new Error('steps must be an array of at most 50 strings.'), { status: 400 });
    }
    steps = input.steps.map((step, index) =>
      text(step, `steps[${index}]`, { required: true, max: 4_000 })
    );
  }

  const externalId = text(input.externalId, 'externalId', { max: 200 });
  if (externalId) {
    const existing = leads.find((lead) => lead.externalId === externalId);
    if (existing) return { lead: existing, duplicate: true };
  }

  const id = `hackbot-${randomUUID()}`;
  const discoveredAt = text(input.discoveredAt, 'discoveredAt', { max: 100 });
  const lead = {
    id,
    externalId,
    target,
    endpoint,
    method,
    suspectedBug: text(input.suspectedBug, 'suspectedBug', { required: true, max: 500 }),
    caidoRequestId: text(input.requestId, 'requestId', { max: 200 }) || `HB-${id.slice(-12)}`,
    source: 'hackbot',
    status: 'Unverified',
    timestamp: discoveredAt || new Date().toISOString(),
    latencyMs: null,
    notes: text(input.notes, 'notes'),
    rawRequest: text(input.rawRequest, 'rawRequest', { required: true }),
    rawResponse: text(input.rawResponse, 'rawResponse', { required: true }),
    promotedFindingId: null,
    engagement: text(input.engagement, 'engagement', { max: 500 }),
    severity: severity || '',
    cwe: text(input.cwe, 'cwe', { max: 100 }),
    confidence,
    summary: text(input.summary, 'summary'),
    impact: text(input.impact, 'impact'),
    remediation: text(input.remediation, 'remediation'),
    payload: text(input.payload, 'payload'),
    steps
  };
  return { lead, duplicate: false };
}

function serveStatic(request, response, pathname) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendJson(response, 405, { error: 'Method not allowed.' });
    return;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    sendJson(response, 400, { error: 'Invalid URL path.' });
    return;
  }
  const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
  const filePath = path.resolve(ROOT, relativePath);
  const resolvedRelativePath = path.relative(ROOT, filePath);
  if (
    resolvedRelativePath.startsWith('..') ||
    resolvedRelativePath.split(path.sep).some((part) => part.startsWith('.'))
  ) {
    sendJson(response, 404, { error: 'Not found.' });
    return;
  }

  let content;
  try {
    content = readFileSync(filePath);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EISDIR') {
      sendJson(response, 404, { error: 'Not found.' });
      return;
    }
    throw error;
  }

  response.writeHead(200, {
    'Content-Type': MIME_TYPES[path.extname(filePath)] || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(request.method === 'HEAD' ? undefined : content);
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${HOST}:${PORT}`);
  try {
    if (url.pathname === '/api/health' && request.method === 'GET') {
      sendJson(response, 200, { ok: true, service: 'HackPilot', version: 1 });
      return;
    }
    if (url.pathname === '/api/leads' && request.method === 'GET') {
      sendJson(response, 200, { leads });
      return;
    }
    if (url.pathname === '/api/leads' && request.method === 'POST') {
      if (!request.headers['content-type']?.toLowerCase().startsWith('application/json')) {
        sendJson(response, 415, { error: 'Content-Type must be application/json.' });
        return;
      }
      const input = await readJsonBody(request);
      const result = normalizeLead(input);
      if (!result.duplicate) {
        leads = [...leads, result.lead];
        persistLeads();
      }
      sendJson(response, result.duplicate ? 200 : 201, { lead: result.lead, duplicate: result.duplicate });
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      sendJson(response, 404, { error: 'API route not found.' });
      return;
    }
    serveStatic(request, response, url.pathname);
  } catch (error) {
    if (response.headersSent || response.destroyed) return;
    const status = Number.isInteger(error.status) ? error.status : 500;
    if (status === 500) console.error('HackPilot request failed:', error);
    sendJson(response, status, { error: status === 500 ? 'Internal server error.' : error.message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`HackPilot running at http://${HOST}:${PORT}`);
});
