/* ==========================================================================
   HackPilot // Caido Traffic Inspector Split-Pane Drawer
   ========================================================================== */

import { getState, setLeadStatus } from '../store.js';
import { copyText, escapeHtml, formatBytes, showToast } from '../utils/dom.js';
import {
  buildCurlCommand,
  highlightHttp,
  parseRawResponse,
  statusBadgeClass
} from '../utils/http.js';
import { getFilteredLeads } from './leadsView.js';

const drawerState = {
  leadId: null,
  reqPretty: true,
  resPretty: true
};

export function isLeadDrawerOpen() {
  return !document.getElementById('lead-drawer-backdrop').classList.contains('is-hidden');
}

export function openLeadDrawer(leadId) {
  const lead = getState().leads.find((l) => l.id === leadId);
  if (!lead) return;
  drawerState.leadId = leadId;

  const methodEl = document.getElementById('ld-method');
  methodEl.textContent = lead.method;
  methodEl.className = `method-badge method-${lead.method}`;

  document.getElementById('ld-req-id').textContent = lead.caidoRequestId;
  document.getElementById('ld-source').textContent = lead.source || 'manual';

  const statusPill = document.getElementById('ld-status-pill');
  statusPill.textContent = lead.status;
  statusPill.className = `status-pill status-${lead.status}`;

  document.getElementById('lead-drawer-title').textContent = lead.endpoint;
  document.getElementById('ld-subtitle').textContent =
    `${lead.suspectedBug}${lead.severity ? ` · ${lead.severity}` : ''}` +
    `${lead.confidence != null ? ` · ${Math.round(lead.confidence * 100)}% confidence` : ''}` +
    ` · ${lead.target} · ${lead.timestamp || 'captured just now'}`;

  document.getElementById('ld-notes').innerHTML =
    `<strong>triage note</strong>${escapeHtml(lead.notes || 'No automated triage notes attached.')}`;

  document.getElementById('ld-req-bytes').textContent = formatBytes(lead.rawRequest);
  document.getElementById('ld-req-viewer').innerHTML = highlightHttp(
    lead.rawRequest,
    'req',
    drawerState.reqPretty
  );
  document.getElementById('ld-req-pretty').textContent = drawerState.reqPretty
    ? 'raw body'
    : 'pretty json';

  const parsedRes = parseRawResponse(lead.rawResponse);
  const resBadge = document.getElementById('ld-res-status');
  resBadge.textContent = `${parsedRes.statusCode} ${parsedRes.statusText}`.trim();
  resBadge.className = `http-status-badge ${statusBadgeClass(parsedRes.statusCode)}`;
  document.getElementById('ld-res-timing').textContent = lead.latencyMs == null
    ? formatBytes(lead.rawResponse)
    : `${lead.latencyMs}ms · ${formatBytes(lead.rawResponse)}`;
  document.getElementById('ld-res-viewer').innerHTML = highlightHttp(
    lead.rawResponse,
    'res',
    drawerState.resPretty
  );
  document.getElementById('ld-res-pretty').textContent = drawerState.resPretty
    ? 'raw body'
    : 'pretty json';

  const analyzingBtn = document.getElementById('ld-toggle-analyzing');
  analyzingBtn.textContent = lead.status === 'Analyzing' ? 'Set Unverified' : 'Mark Analyzing';
  analyzingBtn.disabled = lead.status === 'Promoted';

  const dismissBtn = document.getElementById('ld-dismiss');
  dismissBtn.textContent = lead.status === 'Dismissed' ? 'Restore Lead' : 'Dismiss Lead';
  dismissBtn.disabled = lead.status === 'Promoted';

  const promoteBtn = document.getElementById('ld-promote');
  const viewFindingBtn = document.getElementById('ld-view-finding');
  if (lead.status === 'Promoted' && lead.promotedFindingId) {
    promoteBtn.disabled = true;
    promoteBtn.textContent = 'Already Promoted';
    viewFindingBtn.classList.remove('is-hidden');
  } else {
    promoteBtn.disabled = false;
    promoteBtn.textContent = 'Promote to Finding';
    viewFindingBtn.classList.add('is-hidden');
  }

  document.getElementById('lead-drawer-backdrop').classList.remove('is-hidden');
}

export function closeLeadDrawer() {
  drawerState.leadId = null;
  document.getElementById('lead-drawer-backdrop').classList.add('is-hidden');
}

function stepLead(delta) {
  const list = getFilteredLeads();
  if (!list.length) return;
  const idx = list.findIndex((l) => l.id === drawerState.leadId);
  const nextIdx = (idx + delta + list.length) % list.length;
  openLeadDrawer(list[nextIdx].id);
}

function currentLead() {
  return getState().leads.find((l) => l.id === drawerState.leadId);
}

export function bindLeadDrawerEvents({ onOpenPromoteModal, onOpenPromotedFinding }) {
  document.getElementById('lead-drawer-backdrop').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeLeadDrawer();
  });
  document.getElementById('ld-close').addEventListener('click', closeLeadDrawer);
  document.getElementById('ld-prev').addEventListener('click', () => stepLead(-1));
  document.getElementById('ld-next').addEventListener('click', () => stepLead(1));

  document.getElementById('ld-req-pretty').addEventListener('click', () => {
    drawerState.reqPretty = !drawerState.reqPretty;
    if (drawerState.leadId) openLeadDrawer(drawerState.leadId);
  });
  document.getElementById('ld-res-pretty').addEventListener('click', () => {
    drawerState.resPretty = !drawerState.resPretty;
    if (drawerState.leadId) openLeadDrawer(drawerState.leadId);
  });

  document.getElementById('ld-copy-raw-req').addEventListener('click', () => {
    const lead = currentLead();
    if (lead) copyText(lead.rawRequest, 'Copied raw HTTP request');
  });
  document.getElementById('ld-copy-raw-res').addEventListener('click', () => {
    const lead = currentLead();
    if (lead) copyText(lead.rawResponse, 'Copied raw HTTP response');
  });
  document.getElementById('ld-copy-curl').addEventListener('click', () => {
    const lead = currentLead();
    if (lead) copyText(buildCurlCommand(lead.rawRequest, lead.target), 'Copied cURL command to clipboard');
  });

  document.getElementById('ld-toggle-analyzing').addEventListener('click', () => {
    const lead = currentLead();
    if (!lead || lead.status === 'Promoted') return;
    const next = lead.status === 'Analyzing' ? 'Unverified' : 'Analyzing';
    setLeadStatus(lead.id, next);
    openLeadDrawer(lead.id);
    showToast(`${lead.caidoRequestId} marked ${next}`);
  });

  document.getElementById('ld-dismiss').addEventListener('click', () => {
    const lead = currentLead();
    if (!lead || lead.status === 'Promoted') return;
    const next = lead.status === 'Dismissed' ? 'Unverified' : 'Dismissed';
    setLeadStatus(lead.id, next);
    if (next === 'Dismissed') {
      closeLeadDrawer();
      showToast(`Dismissed lead ${lead.caidoRequestId}`, 'amber');
    } else {
      openLeadDrawer(lead.id);
      showToast(`Restored lead ${lead.caidoRequestId}`);
    }
  });

  document.getElementById('ld-promote').addEventListener('click', () => {
    if (drawerState.leadId) onOpenPromoteModal(drawerState.leadId);
  });

  document.getElementById('ld-view-finding').addEventListener('click', () => {
    const lead = currentLead();
    if (lead && lead.promotedFindingId) {
      closeLeadDrawer();
      onOpenPromotedFinding(lead.promotedFindingId);
    }
  });
}
