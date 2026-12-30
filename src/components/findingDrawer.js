/* ==========================================================================
   HackPilot // Vulnerability & Proof View Drawer
   ========================================================================== */

import { getState, toggleFindingReportStatus } from '../store.js';
import { copyText, escapeHtml, showToast } from '../utils/dom.js';
import { buildCurlCommand, highlightHttp, parseRawResponse, statusBadgeClass } from '../utils/http.js';
import { buildMarkdownReport } from '../utils/markdown.js';
import { getFilteredFindings } from './findingsView.js';

const drawerState = {
  findingId: null,
  pocMode: 'diff'
};

export function isFindingDrawerOpen() {
  return !document.getElementById('finding-drawer-backdrop').classList.contains('is-hidden');
}

function setPocMode(mode) {
  drawerState.pocMode = mode;
  document.getElementById('fd-poc-tab-diff').classList.toggle('is-active', mode === 'diff');
  document.getElementById('fd-poc-tab-traffic').classList.toggle('is-active', mode === 'traffic');
  document.getElementById('fd-poc-tab-md').classList.toggle('is-active', mode === 'md');

  document.getElementById('fd-view-diff').classList.toggle('is-hidden', mode !== 'diff');
  document.getElementById('fd-view-traffic').classList.toggle('is-hidden', mode !== 'traffic');
  document.getElementById('fd-view-md').classList.toggle('is-hidden', mode !== 'md');
  document.getElementById('fd-poc-steps-wrap').classList.toggle('is-hidden', mode === 'md');
}

export function openFindingDrawer(findingId) {
  const f = getState().findings.find((item) => item.id === findingId);
  if (!f) return;
  drawerState.findingId = findingId;

  const sevBadge = document.getElementById('fd-sev-badge');
  sevBadge.textContent = f.severity.toUpperCase();
  sevBadge.className = `sev-badge sev-${f.severity}`;

  document.getElementById('fd-cwe').textContent = f.cwe || 'N/A';
  document.getElementById('fd-cvss').textContent = f.cvss ? `CVSS ${f.cvss.split(' ')[0]}` : 'CVSS —';
  document.getElementById('fd-req-id').textContent = f.caidoRequestId;

  const isNotSent = f.reportStatus === 'Proved - Not Sent';
  const reportBadge = document.getElementById('fd-report-badge');
  reportBadge.textContent = f.reportStatus;
  reportBadge.className = `report-badge ${isNotSent ? 'report-not-sent' : 'report-sent'}`;

  document.getElementById('finding-drawer-title').textContent = f.title;
  document.getElementById('fd-subtitle').textContent = `${f.target} · ${f.endpoint}`;

  document.getElementById('fd-summary').textContent = f.summary;
  document.getElementById('fd-endpoint').textContent = f.endpoint;
  document.getElementById('fd-root-cause').textContent = f.rootCause;
  document.getElementById('fd-impact').textContent = f.impact;
  document.getElementById('fd-remediation').textContent = f.remediation;

  document.getElementById('fd-steps').innerHTML = (f.steps || [])
    .map((step) => `<li>${escapeHtml(step)}</li>`)
    .join('');
  document.getElementById('fd-payload').textContent = f.payload || '';

  document.getElementById('fd-diff-caption').textContent = f.diffCaption || '';
  document.getElementById('fd-diff-viewer').innerHTML = (f.diffLines || [])
    .map((line) => `<span class="diff-line diff-${escapeHtml(line.type || 'ctx')}">${escapeHtml(line.text)}</span>`)
    .join('');

  document.getElementById('fd-poc-req-viewer').innerHTML = highlightHttp(f.rawRequest || '', 'req', true);
  const parsedRes = parseRawResponse(f.rawResponse || '');
  const resStatus = document.getElementById('fd-poc-res-status');
  resStatus.textContent = `${parsedRes.statusCode} ${parsedRes.statusText}`.trim();
  resStatus.className = `http-status-badge ${statusBadgeClass(parsedRes.statusCode)}`;
  document.getElementById('fd-poc-res-viewer').innerHTML = highlightHttp(f.rawResponse || '', 'res', true);

  document.getElementById('fd-md-preview').textContent = buildMarkdownReport(f);
  document.getElementById('fd-discovered').textContent =
    `discovered ${f.discoveredAt || '2026-12-30'} · evidence locked`;

  document.getElementById('fd-toggle-sent').textContent = isNotSent
    ? 'Mark as Sent'
    : 'Revert to Not Sent';

  setPocMode(drawerState.pocMode);
  document.getElementById('finding-drawer-backdrop').classList.remove('is-hidden');
}

export function closeFindingDrawer() {
  drawerState.findingId = null;
  document.getElementById('finding-drawer-backdrop').classList.add('is-hidden');
}

function stepFinding(delta) {
  const list = getFilteredFindings();
  if (!list.length) return;
  const idx = list.findIndex((f) => f.id === drawerState.findingId);
  const nextIdx = (idx + delta + list.length) % list.length;
  openFindingDrawer(list[nextIdx].id);
}

function currentFinding() {
  return getState().findings.find((item) => item.id === drawerState.findingId);
}

export function bindFindingDrawerEvents() {
  document.getElementById('finding-drawer-backdrop').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeFindingDrawer();
  });
  document.getElementById('fd-close').addEventListener('click', closeFindingDrawer);
  document.getElementById('fd-prev').addEventListener('click', () => stepFinding(-1));
  document.getElementById('fd-next').addEventListener('click', () => stepFinding(1));

  document.getElementById('fd-poc-tab-diff').addEventListener('click', () => setPocMode('diff'));
  document.getElementById('fd-poc-tab-traffic').addEventListener('click', () => setPocMode('traffic'));
  document.getElementById('fd-poc-tab-md').addEventListener('click', () => setPocMode('md'));

  document.getElementById('fd-copy-payload').addEventListener('click', () => {
    const f = currentFinding();
    if (f) copyText(f.payload, 'Copied exploit payload');
  });
  document.getElementById('fd-copy-curl').addEventListener('click', () => {
    const f = currentFinding();
    if (f) copyText(buildCurlCommand(f.rawRequest, f.target), 'Copied PoC as cURL');
  });
  document.getElementById('fd-copy-md').addEventListener('click', () => {
    const f = currentFinding();
    if (f) copyText(buildMarkdownReport(f), 'Copied Markdown report to clipboard');
  });
  document.getElementById('fd-toggle-sent').addEventListener('click', () => {
    const updated = toggleFindingReportStatus(drawerState.findingId);
    if (!updated) return;
    openFindingDrawer(updated.id);
    showToast(
      updated.reportStatus === 'Reported'
        ? 'Marked as Sent — AWAITING REPORT updated'
        : 'Reverted to Proved - Not Sent',
      updated.reportStatus === 'Reported' ? 'ok' : 'amber'
    );
  });
}
