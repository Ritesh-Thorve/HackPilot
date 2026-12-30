/* ==========================================================================
   HackPilot // Reactive State Store & Domain Actions
   Single source of truth with pub/sub notifications and localStorage sync
   ========================================================================== */

import { INITIAL_STATE } from './data/seed.js';
import { parseRawRequest, parseRawResponse, splitHttpMessage } from './utils/http.js';

const STORAGE_KEY = 'HackPilot_bounty_ops_v1';

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function loadInitialState() {
  if (typeof localStorage === 'undefined') {
    return deepClone(INITIAL_STATE);
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (
        parsed &&
        Array.isArray(parsed.leads) &&
        Array.isArray(parsed.findings) &&
        Array.isArray(parsed.engagements)
      ) {
        return parsed;
      }
    }
  } catch (_) {
    // Ignore corrupt localStorage payloads
  }
  return deepClone(INITIAL_STATE);
}

let state = loadInitialState();
const listeners = new Set();

function persist() {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (_) {
    // Ignore storage quota errors
  }
}

function notify() {
  listeners.forEach((fn) => fn(state));
}

export function getState() {
  return state;
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getDerivedMetrics() {
  const totalEng = state.engagements.length;
  const liveEng = state.engagements.filter((e) => e.status === 'live').length;
  const totalFindings = state.findings.length;
  const highCount = state.findings.filter((f) => f.severity === 'high').length;
  const medCount = state.findings.filter((f) => f.severity === 'medium').length;
  const medPlusCount = highCount + medCount;
  const awaitingCount = state.findings.filter(
    (f) => (f.severity === 'high' || f.severity === 'medium') && f.reportStatus === 'Proved - Not Sent'
  ).length;
  const activeLeadsCount = state.leads.filter((l) => l.status !== 'Dismissed').length;

  return {
    totalEng,
    liveEng,
    idleEng: totalEng - liveEng,
    totalFindings,
    highCount,
    medCount,
    medPlusCount,
    awaitingCount,
    activeLeadsCount,
    disk: state.disk,
    diskStatus: state.disk.freeGb < 12 ? 'low' : 'ok',
    diskPrefix: state.disk.freeGb < 12 ? 'LOW' : 'OK'
  };
}

/* --------------------------------------------------------------------------
   Domain Actions
   -------------------------------------------------------------------------- */

export function resetState() {
  state = deepClone(INITIAL_STATE);
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(STORAGE_KEY);
  }
  notify();
}

export function setLeadStatus(leadId, status) {
  const lead = state.leads.find((l) => l.id === leadId);
  if (!lead || lead.status === 'Promoted') return null;
  lead.status = status;
  persist();
  notify();
  return lead;
}

export function addCandidate({ bugType, reqId, status, rawRequest, rawResponse, notes }) {
  const parsedReq = parseRawRequest(rawRequest);
  const newLead = {
    id: `lead-${Date.now()}`,
    target: parsedReq.host || 'manual.target.example',
    endpoint: parsedReq.endpoint || '/',
    method: parsedReq.method,
    suspectedBug: bugType,
    caidoRequestId: reqId || `REQ-${Math.floor(905000 + Math.random() * 4000)}`,
    source: 'manual-paste',
    status: status || 'Unverified',
    timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC',
    latencyMs: Math.floor(85 + Math.random() * 210),
    notes: notes || 'Manually pasted Caido traffic.',
    rawRequest,
    rawResponse,
    promotedFindingId: null
  };
  state.leads.unshift(newLead);
  persist();
  notify();
  return newLead;
}

export function addHackbotLeads(incomingLeads) {
  const knownIds = new Set(state.leads.map((lead) => lead.id));
  const newLeads = incomingLeads
    .filter((lead) => {
      if (knownIds.has(lead.id)) return false;
      knownIds.add(lead.id);
      return true;
    })
    .map((lead) => deepClone(lead));
  if (!newLeads.length) return 0;
  state.leads.unshift(...newLeads);
  persist();
  notify();
  return newLeads.length;
}

export function promoteLead(leadId, details) {
  const lead = state.leads.find((l) => l.id === leadId);
  if (!lead) return null;

  const parsedRes = parseRawResponse(lead.rawResponse);
  const newFinding = {
    id: `fnd-${Date.now()}`,
    title: details.title,
    severity: details.severity,
    target: details.target,
    endpoint: `${lead.method} ${lead.endpoint}`,
    cwe: details.cwe || 'CWE-284',
    cvss: details.severity === 'high' ? '8.1 (High)' : '5.8 (Medium)',
    caidoRequestId: lead.caidoRequestId,
    reportStatus: details.reportStatus,
    discoveredAt: new Date().toISOString().slice(0, 10),
    summary: details.summary,
    rootCause: `Promoted from Caido lead ${lead.caidoRequestId}. Missing server-side validation or access control on ${lead.method} ${lead.endpoint}.`,
    impact: details.impact,
    remediation: details.remediation || 'Enforce server-side validation and authorization checks.',
    steps: details.steps || [
      `Replay Caido request ${lead.caidoRequestId} against ${lead.target}.`,
      `Send ${lead.method} ${lead.endpoint} with the captured payload.`,
      `Observe unexpected HTTP ${parsedRes.statusCode} ${parsedRes.statusText} confirming the issue.`
    ],
    payload: details.payload,
    diffCaption: `promoted from ${lead.caidoRequestId} (HTTP ${parsedRes.statusCode})`,
    diffLines: [
      { type: 'hdr', text: `@@ ${lead.method} ${lead.endpoint} @@` },
      { type: 'del', text: '- Expected: 403 Forbidden / validation rejection' },
      { type: 'add', text: `+ Actual:   HTTP ${parsedRes.statusCode} ${parsedRes.statusText}` },
      ...splitHttpMessage(lead.rawResponse)
        .body.split('\n')
        .slice(0, 8)
        .map((line) => ({ type: 'ctx', text: ` ${line}` }))
    ],
    rawRequest: lead.rawRequest,
    rawResponse: lead.rawResponse
  };

  state.findings.unshift(newFinding);
  lead.status = 'Promoted';
  lead.promotedFindingId = newFinding.id;

  const matchingEng = state.engagements.find((eng) => newFinding.target.includes(eng.name));
  if (matchingEng) matchingEng.findings += 1;

  persist();
  notify();
  return newFinding;
}

export function toggleFindingReportStatus(findingId) {
  const finding = state.findings.find((f) => f.id === findingId);
  if (!finding) return null;
  finding.reportStatus =
    finding.reportStatus === 'Proved - Not Sent' ? 'Reported' : 'Proved - Not Sent';
  persist();
  notify();
  return finding;
}

export function toggleEngagementScan(engId) {
  const eng = state.engagements.find((e) => e.id === engId);
  if (!eng) return null;
  eng.status = eng.status === 'live' ? 'idle' : 'live';
  eng.module = eng.status === 'live' ? 'nuclei-diff' : 'passive-idle';
  eng.lastSeen = 'just now';
  persist();
  notify();
  return eng;
}

export function pruneCaidoDb(mode) {
  const reclaim = mode === 'old30' ? 9 : mode === 'static' ? 6 : 3;
  const actual = Math.min(reclaim, Math.max(0, state.disk.caidoDbGb - 4));
  if (actual === 0) {
    return { reclaimedGb: 0, freeGb: state.disk.freeGb, caidoDbGb: state.disk.caidoDbGb };
  }
  const previousDb = state.disk.caidoDbGb;
  state.disk.caidoDbGb -= actual;
  state.disk.freeGb += actual;
  state.disk.lastPrune = 'just now';

  const scale = state.disk.caidoDbGb / previousDb;
  state.engagements.forEach((e) => {
    e.dbSizeGb = Math.max(0.1, Number((e.dbSizeGb * scale).toFixed(1)));
  });

  persist();
  notify();
  return { reclaimedGb: actual, freeGb: state.disk.freeGb, caidoDbGb: state.disk.caidoDbGb };
}
