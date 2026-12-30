/* ==========================================================================
   HackPilot // HTTP Parser, Syntax Highlighter & cURL Generator
   Pure functions (safe to import in Node unit tests without a DOM)
   ========================================================================== */

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function splitHttpMessage(raw) {
  const normalized = String(raw || '').replace(/\r\n/g, '\n');
  const sepIdx = normalized.indexOf('\n\n');
  if (sepIdx === -1) {
    return { head: normalized, body: '' };
  }
  return {
    head: normalized.slice(0, sepIdx),
    body: normalized.slice(sepIdx + 2)
  };
}

export function parseRawRequest(raw) {
  const { head, body } = splitHttpMessage(raw);
  const lines = head.split('\n').filter((l) => l.length > 0);
  const first = lines[0] || '';
  const match = first.match(/^([A-Z]+)\s+(\S+)(?:\s+(HTTP\/[\d.]+))?/i);
  const method = match ? match[1].toUpperCase() : 'GET';
  const endpoint = match ? match[2] : '/';
  const headers = [];
  let host = '';
  for (let i = 1; i < lines.length; i++) {
    const colon = lines[i].indexOf(':');
    if (colon > 0) {
      const name = lines[i].slice(0, colon).trim();
      const value = lines[i].slice(colon + 1).trim();
      headers.push({ name, value });
      if (name.toLowerCase() === 'host') host = value;
    }
  }
  return { method, endpoint, host, headers, body };
}

export function parseRawResponse(raw) {
  const { head, body } = splitHttpMessage(raw);
  const lines = head.split('\n');
  const first = lines[0] || 'HTTP/1.1 200 OK';
  const match = first.match(/^HTTP\/[\d.]+\s+(\d{3})(?:\s+(.*))?/i);
  const statusCode = match ? Number(match[1]) : 200;
  const statusText = match ? (match[2] || '').trim() : '';
  return { statusLine: first, statusCode, statusText, body };
}

export function statusBadgeClass(code) {
  if (code >= 500) return 'http-5xx';
  if (code >= 400) return 'http-4xx';
  if (code >= 300) return 'http-3xx';
  return 'http-2xx';
}

export function highlightJsonString(str) {
  const escaped = escapeHtml(str);
  return escaped.replace(
    /(&quot;(?:\\.|[^&]|&(?!quot;))*?&quot;)(\s*:)?|\b(true|false)\b|\b(null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g,
    (match, strToken, colon, boolToken, nullToken, numToken) => {
      if (strToken) {
        if (colon) return `<span class="hl-json-key">${strToken}</span>${colon}`;
        return `<span class="hl-json-str">${strToken}</span>`;
      }
      if (boolToken) return `<span class="hl-json-bool">${boolToken}</span>`;
      if (nullToken) return `<span class="hl-json-null">${nullToken}</span>`;
      if (numToken) return `<span class="hl-json-num">${numToken}</span>`;
      return match;
    }
  );
}

export function formatBodyMaybeJson(body, pretty) {
  const trimmed = (body || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    if (pretty) {
      try {
        const obj = JSON.parse(trimmed);
        return highlightJsonString(JSON.stringify(obj, null, 2));
      } catch (_) {
        // Fall through to raw JSON highlight
      }
    }
    return highlightJsonString(body);
  }
  return escapeHtml(body);
}

export function highlightHttp(raw, kind, prettyJson = true) {
  const { head, body } = splitHttpMessage(raw);
  const lines = head.split('\n');
  const out = [];

  lines.forEach((line, idx) => {
    if (idx === 0) {
      if (kind === 'req') {
        const m = line.match(/^([A-Z]+)(\s+)(\S+)(\s+HTTP\/[\d.]+)?(.*)$/i);
        if (m) {
          out.push(
            `<span class="hl-method">${escapeHtml(m[1])}</span>${escapeHtml(m[2])}` +
            `<span class="hl-path">${escapeHtml(m[3])}</span>` +
            `<span class="hl-version">${escapeHtml((m[4] || '') + (m[5] || ''))}</span>`
          );
          return;
        }
      } else {
        const m = line.match(/^(HTTP\/[\d.]+)(\s+)(\d{3})(.*)$/i);
        if (m) {
          const code = Number(m[3]);
          const cls =
            code >= 500
              ? 'hl-status-5xx'
              : code >= 400
              ? 'hl-status-4xx'
              : code >= 300
              ? 'hl-status-3xx'
              : 'hl-status-2xx';
          out.push(
            `<span class="hl-version">${escapeHtml(m[1])}</span>${escapeHtml(m[2])}` +
            `<span class="${cls}">${escapeHtml(m[3] + (m[4] || ''))}</span>`
          );
          return;
        }
      }
      out.push(escapeHtml(line));
      return;
    }

    const colon = line.indexOf(':');
    if (colon > 0) {
      const name = line.slice(0, colon);
      const val = line.slice(colon + 1);
      const isSensitive = /^(authorization|cookie|x-csrf-token|x-xsrf-token|x-forwarded-host)$/i.test(
        name.trim()
      );
      out.push(
        `<span class="${isSensitive ? 'hl-header-auth' : 'hl-header-name'}">${escapeHtml(name)}</span>` +
        `<span class="hl-header-colon">:</span>` +
        `<span class="hl-header-val">${escapeHtml(val)}</span>`
      );
    } else {
      out.push(escapeHtml(line));
    }
  });

  if (body) {
    out.push('');
    out.push(formatBodyMaybeJson(body, prettyJson));
  }

  return out.join('\n');
}

function shellEscape(s) {
  return `'${String(s).replace(/'/g, `'\\''`)}'`;
}

export function buildCurlCommand(rawRequest, fallbackHost = 'target.example') {
  const parsed = parseRawRequest(rawRequest);
  const host = parsed.host || fallbackHost;
  const scheme = host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https';
  const url = `${scheme}://${host}${parsed.endpoint}`;
  const parts = [`curl -i -s -k -X ${parsed.method} ${shellEscape(url)}`];

  for (const h of parsed.headers) {
    const lower = h.name.toLowerCase();
    if (lower === 'host' || lower === 'content-length' || lower === 'connection') continue;
    parts.push(`  -H ${shellEscape(`${h.name}: ${h.value}`)}`);
  }

  if (parsed.body && parsed.body.trim()) {
    parts.push(`  --data-raw ${shellEscape(parsed.body.trim())}`);
  }

  return parts.join(' \\\n');
}
