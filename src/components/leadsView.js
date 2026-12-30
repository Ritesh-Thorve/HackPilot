/* ==========================================================================
   HackPilot // Tab 1: Leads / Candidates View
   ========================================================================== */

import { getState } from '../store.js';
import { escapeHtml, syncFilterChips } from '../utils/dom.js';

const viewState = {
  status: 'all',
  search: ''
};

export function getFilteredLeads() {
  const q = viewState.search.trim().toLowerCase();
  return getState().leads.filter((lead) => {
    if (viewState.status !== 'all' && lead.status !== viewState.status) return false;
    if (!q) return true;
    return (
      lead.target.toLowerCase().includes(q) ||
      lead.endpoint.toLowerCase().includes(q) ||
      lead.method.toLowerCase().includes(q) ||
      lead.suspectedBug.toLowerCase().includes(q) ||
      lead.caidoRequestId.toLowerCase().includes(q) ||
      (lead.source || '').toLowerCase().includes(q)
    );
  });
}

export function renderLeads() {
  const tbody = document.getElementById('leads-tbody');
  const empty = document.getElementById('leads-empty');
  const leads = getFilteredLeads();

  if (leads.length === 0) {
    tbody.innerHTML = '';
    empty.classList.remove('is-hidden');
    return;
  }

  empty.classList.add('is-hidden');
  tbody.innerHTML = leads
    .map(
      (lead) => `
    <tr data-lead-id="${escapeHtml(lead.id)}">
      <td class="cell-truncate">
        <span class="cell-primary">${escapeHtml(lead.endpoint)}</span>
        <span class="cell-sub">${escapeHtml(lead.target)}</span>
      </td>
      <td><span class="method-badge method-${escapeHtml(lead.method)}">${escapeHtml(lead.method)}</span></td>
      <td>${escapeHtml(lead.suspectedBug)}</td>
      <td><span class="req-id-tag">${escapeHtml(lead.caidoRequestId)}</span></td>
      <td><span class="source-tag">${escapeHtml(lead.source || 'manual')}</span></td>
      <td class="col-right">
        <span class="status-pill status-${escapeHtml(lead.status)}">${escapeHtml(lead.status)}</span>
      </td>
    </tr>`
    )
    .join('');
}

export function resetLeadsFilters() {
  viewState.status = 'all';
  viewState.search = '';
  document.getElementById('leads-search').value = '';
  syncFilterChips('#leads-status-filters', 'status', 'all');
}

export function bindLeadsEvents({ onSelectLead, onOpenAddModal }) {
  document.getElementById('leads-search').addEventListener('input', (e) => {
    viewState.search = e.target.value;
    renderLeads();
  });

  document.getElementById('leads-status-filters').addEventListener('click', (e) => {
    const chip = e.target.closest('.filter-chip');
    if (!chip) return;
    viewState.status = chip.dataset.status;
    syncFilterChips('#leads-status-filters', 'status', viewState.status);
    renderLeads();
  });

  document.getElementById('leads-tbody').addEventListener('click', (e) => {
    const row = e.target.closest('tr[data-lead-id]');
    if (row) onSelectLead(row.dataset.leadId);
  });

  document.getElementById('btn-add-candidate').addEventListener('click', onOpenAddModal);
}
