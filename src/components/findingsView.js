/* ==========================================================================
   HackPilot // Tab 2: Findings View
   ========================================================================== */

import { getState } from '../store.js';
import { escapeHtml, syncFilterChips } from '../utils/dom.js';

const viewState = {
  severity: 'all',
  reportStatus: 'all',
  search: ''
};

export function getFilteredFindings() {
  const q = viewState.search.trim().toLowerCase();
  return getState().findings.filter((f) => {
    if (viewState.severity !== 'all' && f.severity !== viewState.severity) return false;
    if (viewState.reportStatus !== 'all' && f.reportStatus !== viewState.reportStatus) return false;
    if (!q) return true;
    return (
      f.title.toLowerCase().includes(q) ||
      f.target.toLowerCase().includes(q) ||
      f.endpoint.toLowerCase().includes(q) ||
      (f.cwe || '').toLowerCase().includes(q) ||
      f.caidoRequestId.toLowerCase().includes(q)
    );
  });
}

export function setFindingsReportFilter(status) {
  viewState.reportStatus = status;
  syncFilterChips('#findings-report-filters', 'report', status);
  renderFindings();
}

export function resetFindingsFilters() {
  viewState.severity = 'all';
  viewState.reportStatus = 'all';
  viewState.search = '';
  document.getElementById('findings-search').value = '';
  syncFilterChips('#findings-sev-filters', 'sev', 'all');
  syncFilterChips('#findings-report-filters', 'report', 'all');
}

export function renderFindings() {
  const tbody = document.getElementById('findings-tbody');
  const empty = document.getElementById('findings-empty');
  const allFindings = getState().findings;
  const findings = getFilteredFindings();

  const awaiting = allFindings.filter((f) => f.reportStatus === 'Proved - Not Sent').length;
  document.getElementById('findings-summary-meta').textContent =
    `${allFindings.length} findings · ${awaiting} awaiting report`;

  if (findings.length === 0) {
    tbody.innerHTML = '';
    empty.classList.remove('is-hidden');
    return;
  }

  empty.classList.add('is-hidden');
  tbody.innerHTML = findings
    .map((f) => {
      const isNotSent = f.reportStatus === 'Proved - Not Sent';
      return `
    <tr data-finding-id="${escapeHtml(f.id)}">
      <td class="cell-truncate">
        <span class="cell-primary">${escapeHtml(f.title)}</span>
        <span class="cell-sub">${escapeHtml(f.endpoint)}</span>
      </td>
      <td><span class="sev-badge sev-${escapeHtml(f.severity)}">${escapeHtml(f.severity)}</span></td>
      <td>${escapeHtml(f.target)}</td>
      <td><span class="cwe-tag">${escapeHtml(f.cwe || 'N/A')}</span></td>
      <td class="col-right">
        <span class="report-badge ${isNotSent ? 'report-not-sent' : 'report-sent'}">${escapeHtml(f.reportStatus)}</span>
      </td>
    </tr>`;
    })
    .join('');
}

export function bindFindingsEvents({ onSelectFinding }) {
  document.getElementById('findings-search').addEventListener('input', (e) => {
    viewState.search = e.target.value;
    renderFindings();
  });

  document.getElementById('findings-sev-filters').addEventListener('click', (e) => {
    const chip = e.target.closest('.filter-chip');
    if (!chip) return;
    viewState.severity = chip.dataset.sev;
    syncFilterChips('#findings-sev-filters', 'sev', viewState.severity);
    renderFindings();
  });

  document.getElementById('findings-report-filters').addEventListener('click', (e) => {
    const chip = e.target.closest('.filter-chip');
    if (!chip) return;
    viewState.reportStatus = chip.dataset.report;
    syncFilterChips('#findings-report-filters', 'report', viewState.reportStatus);
    renderFindings();
  });

  document.getElementById('findings-tbody').addEventListener('click', (e) => {
    const row = e.target.closest('tr[data-finding-id]');
    if (row) onSelectFinding(row.dataset.findingId);
  });
}
