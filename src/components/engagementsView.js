/* ==========================================================================
   HackPilot // Tab 3: Engagements & Caido DB View
   ========================================================================== */

import { getState, pruneCaidoDb, toggleEngagementScan } from '../store.js';
import { escapeHtml, showToast, syncFilterChips } from '../utils/dom.js';

const viewState = {
  status: 'all',
  search: ''
};

export function renderEngagements() {
  const { engagements, disk } = getState();
  const tbody = document.getElementById('engagements-tbody');
  const empty = document.getElementById('engagements-empty');

  const total = engagements.length;
  const liveCount = engagements.filter((e) => e.status === 'live').length;
  const idleCount = total - liveCount;

  const filterGroup = document.getElementById('engagements-status-filters');
  filterGroup.querySelector('[data-eng="all"]').textContent = `all (${total})`;
  filterGroup.querySelector('[data-eng="live"]').textContent = `live (${liveCount})`;
  filterGroup.querySelector('[data-eng="idle"]').textContent = `idle (${idleCount})`;

  const otherGb = Math.max(0, disk.totalGb - disk.freeGb - disk.caidoDbGb);
  document.getElementById('db-size-text').textContent = `${disk.caidoDbGb}G`;
  document.getElementById('disk-free-text').textContent = `${disk.freeGb}G`;
  document.getElementById('disk-other-text').textContent = `${otherGb}G`;
  document.getElementById('disk-total-text').textContent = `${disk.totalGb}G`;
  document.getElementById('engagements-last-prune').textContent = `last prune: ${disk.lastPrune}`;

  document.getElementById('storage-seg-caido').style.width = `${(disk.caidoDbGb / disk.totalGb) * 100}%`;
  document.getElementById('storage-seg-other').style.width = `${(otherGb / disk.totalGb) * 100}%`;
  document.getElementById('storage-seg-free').style.width = `${(disk.freeGb / disk.totalGb) * 100}%`;

  const q = viewState.search.trim().toLowerCase();
  const list = engagements.filter((e) => {
    if (viewState.status !== 'all' && e.status !== viewState.status) return false;
    if (!q) return true;
    return (
      e.name.toLowerCase().includes(q) ||
      e.scope.toLowerCase().includes(q) ||
      e.module.toLowerCase().includes(q) ||
      e.platform.toLowerCase().includes(q)
    );
  });

  if (list.length === 0) {
    tbody.innerHTML = '';
    empty.classList.remove('is-hidden');
    return;
  }

  empty.classList.add('is-hidden');
  tbody.innerHTML = list
    .map(
      (e) => `
    <tr>
      <td class="cell-primary">${escapeHtml(e.name)}</td>
      <td><span class="platform-tag">${escapeHtml(e.platform)}</span></td>
      <td class="cell-mono-dim">${escapeHtml(e.scope)}</td>
      <td class="cell-mono-dim">${escapeHtml(e.module)}</td>
      <td class="cell-mono-dim">${e.dbSizeGb.toFixed(1)}G</td>
      <td class="cell-mono-dim">${e.findings}</td>
      <td class="cell-mono-dim">${escapeHtml(e.lastSeen)}</td>
      <td class="col-right">
        <button
          type="button"
          class="scan-toggle ${e.status === 'live' ? 'is-live' : ''}"
          data-toggle-eng="${escapeHtml(e.id)}"
          title="Toggle scan state"
        >
          <span class="scan-dot"></span>
          ${e.status === 'live' ? 'live' : 'idle'}
        </button>
      </td>
    </tr>`
    )
    .join('');
}

export function resetEngagementsFilters() {
  viewState.status = 'all';
  viewState.search = '';
  document.getElementById('engagements-search').value = '';
  syncFilterChips('#engagements-status-filters', 'eng', 'all');
}

export function bindEngagementsEvents() {
  document.getElementById('engagements-search').addEventListener('input', (e) => {
    viewState.search = e.target.value;
    renderEngagements();
  });

  document.getElementById('engagements-status-filters').addEventListener('click', (e) => {
    const chip = e.target.closest('.filter-chip');
    if (!chip) return;
    viewState.status = chip.dataset.eng;
    syncFilterChips('#engagements-status-filters', 'eng', viewState.status);
    renderEngagements();
  });

  document.getElementById('engagements-tbody').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-toggle-eng]');
    if (!btn) return;
    const eng = toggleEngagementScan(btn.dataset.toggleEng);
    if (eng) showToast(`${eng.name} scan set to ${eng.status}`);
  });

  document.getElementById('btn-prune-db').addEventListener('click', () => {
    const mode = document.getElementById('prune-mode').value;
    const result = pruneCaidoDb(mode);
    if (result.reclaimedGb === 0) {
      showToast('Caido DB already compacted near baseline (4G)', 'amber');
      return;
    }
    showToast(`Pruned Caido DB: reclaimed ${result.reclaimedGb}G (${result.freeGb}G free)`);
  });
}
