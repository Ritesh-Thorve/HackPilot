/* ==========================================================================
   HackPilot // Modals: Add Candidate & Promote to Finding
   ========================================================================== */

import { SAMPLE_RAW_REQUEST, SAMPLE_RAW_RESPONSE } from '../data/seed.js';
import { addCandidate, getState, promoteLead } from '../store.js';
import { escapeHtml, showToast } from '../utils/dom.js';
import { parseRawRequest, parseRawResponse } from '../utils/http.js';

let promoteLeadId = null;

function inferCwe(bugType) {
  if (/ssrf/i.test(bugType)) return 'CWE-918';
  if (/idor|bola/i.test(bugType)) return 'CWE-639';
  if (/redirect/i.test(bugType)) return 'CWE-601';
  if (/race/i.test(bugType)) return 'CWE-362';
  if (/mass/i.test(bugType)) return 'CWE-915';
  if (/traversal|lfi/i.test(bugType)) return 'CWE-22';
  if (/xss/i.test(bugType)) return 'CWE-79';
  return 'CWE-284';
}

function updateParsedPreview() {
  const rawReq = document.getElementById('ac-raw-req').value;
  const rawRes = document.getElementById('ac-raw-res').value;
  const preview = document.getElementById('ac-parsed-preview');

  if (!rawReq.trim()) {
    preview.innerHTML =
      'Parser ready — paste a raw HTTP request to preview extracted target &amp; method.';
    return;
  }

  const req = parseRawRequest(rawReq);
  const res = rawRes.trim() ? parseRawResponse(rawRes) : null;
  preview.innerHTML =
    `Parsed: <strong>${escapeHtml(req.method)}</strong> ${escapeHtml(req.host || '(no Host header)')}${escapeHtml(req.endpoint)}` +
    (res ? ` · Response <strong>${res.statusCode}</strong>` : '');
}

export function isAddModalOpen() {
  return !document.getElementById('add-modal-backdrop').classList.contains('is-hidden');
}

export function openAddCandidateModal() {
  document.getElementById('add-candidate-form').reset();
  updateParsedPreview();
  document.getElementById('add-modal-backdrop').classList.remove('is-hidden');
  document.getElementById('ac-bug-type').focus();
}

export function closeAddCandidateModal() {
  document.getElementById('add-modal-backdrop').classList.add('is-hidden');
}

export function isPromoteModalOpen() {
  return !document.getElementById('promote-modal-backdrop').classList.contains('is-hidden');
}

export function openPromoteModal(leadId) {
  const lead = getState().leads.find((l) => l.id === leadId);
  if (!lead) return;
  promoteLeadId = leadId;

  const parsedReq = parseRawRequest(lead.rawRequest);
  const isHigh = /ssrf|idor|bola|priv|rce|auth|sqli|traversal|lfi/i.test(lead.suspectedBug);

  document.getElementById('pm-sub').textContent =
    `Promoting ${lead.caidoRequestId} (${lead.method} ${lead.endpoint}) into Findings.`;
  document.getElementById('pm-title').value = `${lead.suspectedBug} on ${lead.endpoint.split('?')[0]}`;
  document.getElementById('pm-target').value = lead.target;
  document.getElementById('pm-severity').value =
    lead.severity === 'high' || lead.severity === 'critical' || isHigh ? 'high' : 'medium';
  document.getElementById('pm-cwe').value = lead.cwe || inferCwe(lead.suspectedBug);
  document.getElementById('pm-report-status').value = 'Proved - Not Sent';
  document.getElementById('pm-summary').value =
    lead.summary ||
    lead.notes ||
    `Confirmed ${lead.suspectedBug} affecting ${lead.method} ${lead.endpoint} on ${lead.target}.`;
  document.getElementById('pm-impact').value =
    lead.impact ||
    'Unauthorized access to sensitive internal resources, tenant data, or privileged state transitions.';
  document.getElementById('pm-remediation').value =
    lead.remediation ||
    'Enforce strict server-side authorization checks, input allow-listing, and egress controls on the affected endpoint.';
  document.getElementById('pm-payload').value = parsedReq.body
    ? lead.payload || `${lead.method} ${lead.endpoint}\n\n${parsedReq.body}`
    : lead.payload || `${lead.method} ${lead.endpoint}`;

  document.getElementById('promote-modal-backdrop').classList.remove('is-hidden');
}

export function closePromoteModal() {
  promoteLeadId = null;
  document.getElementById('promote-modal-backdrop').classList.add('is-hidden');
}

export function bindModalEvents({ onCandidateAdded, onLeadPromoted }) {
  // Add Candidate Modal
  document.getElementById('add-modal-backdrop').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeAddCandidateModal();
  });
  document.getElementById('add-modal-close').addEventListener('click', closeAddCandidateModal);
  document.getElementById('add-modal-cancel').addEventListener('click', closeAddCandidateModal);
  document.getElementById('ac-raw-req').addEventListener('input', updateParsedPreview);
  document.getElementById('ac-raw-res').addEventListener('input', updateParsedPreview);

  document.getElementById('btn-load-sample').addEventListener('click', () => {
    document.getElementById('ac-bug-type').value = 'SSRF (Spring Actuator Probe)';
    document.getElementById('ac-raw-req').value = SAMPLE_RAW_REQUEST;
    document.getElementById('ac-raw-res').value = SAMPLE_RAW_RESPONSE;
    document.getElementById('ac-notes').value = 'Loopback actuator env leak captured during manual replay.';
    updateParsedPreview();
  });

  document.getElementById('add-candidate-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const newLead = addCandidate({
      bugType: document.getElementById('ac-bug-type').value.trim(),
      reqId: document.getElementById('ac-req-id').value.trim(),
      status: document.getElementById('ac-status').value,
      rawRequest: document.getElementById('ac-raw-req').value.trim(),
      rawResponse: document.getElementById('ac-raw-res').value.trim(),
      notes: document.getElementById('ac-notes').value.trim()
    });
    closeAddCandidateModal();
    showToast(`Added candidate ${newLead.caidoRequestId}`);
    onCandidateAdded(newLead.id);
  });

  // Promote Modal
  document.getElementById('promote-modal-backdrop').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closePromoteModal();
  });
  document.getElementById('promote-modal-close').addEventListener('click', closePromoteModal);
  document.getElementById('promote-modal-cancel').addEventListener('click', closePromoteModal);

  document.getElementById('promote-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!promoteLeadId) return;
    const newFinding = promoteLead(promoteLeadId, {
      title: document.getElementById('pm-title').value.trim(),
      target: document.getElementById('pm-target').value.trim(),
      severity: document.getElementById('pm-severity').value,
      cwe: document.getElementById('pm-cwe').value.trim(),
      reportStatus: document.getElementById('pm-report-status').value,
      summary: document.getElementById('pm-summary').value.trim(),
      impact: document.getElementById('pm-impact').value.trim(),
      remediation: document.getElementById('pm-remediation').value.trim(),
      payload: document.getElementById('pm-payload').value.trim(),
      steps: getState().leads.find((lead) => lead.id === promoteLeadId)?.steps
    });
    closePromoteModal();
    if (newFinding) {
      showToast(`Promoted to ${newFinding.severity.toUpperCase()} Finding — KPIs updated`);
      onLeadPromoted(newFinding.id);
    }
  });
}
