/* ==========================================================================
   HackPilot // Metrics Grid, Tab Counts & Severity Mix Bar Component
   ========================================================================== */

import { getDerivedMetrics } from '../store.js';

export function renderMetrics() {
  const m = getDerivedMetrics();

  document.getElementById('metric-engagements-value').textContent = String(m.totalEng);
  document.getElementById('metric-engagements-sub').textContent = `${m.liveEng} scans live`;

  document.getElementById('metric-findings-value').textContent = String(m.totalFindings);
  document.getElementById('metric-findings-sub').textContent = `${m.medPlusCount} medium+`;

  const awaitingCard = document.getElementById('card-awaiting');
  const awaitingVal = document.getElementById('metric-awaiting-value');
  awaitingVal.textContent = String(m.awaitingCount);
  awaitingCard.classList.toggle('metric-card-amber', m.awaitingCount > 0);
  awaitingVal.classList.toggle('metric-value-amber', m.awaitingCount > 0);

  document.getElementById('metric-disk-value').textContent = m.diskStatus;
  document.getElementById('metric-disk-sub').textContent =
    `${m.diskPrefix}: ${m.disk.freeGb}G free, Caido DB ${m.disk.caidoDbGb}G.`;

  document.getElementById('tab-count-leads').textContent = String(m.activeLeadsCount);
  document.getElementById('tab-count-findings').textContent = String(m.totalFindings);
  document.getElementById('tab-count-engagements').textContent = String(m.totalEng);

  document.getElementById('severity-total-label').textContent = `${m.totalFindings} total`;
  const bar = document.getElementById('severity-bar');
  const legend = document.getElementById('severity-legend');

  if (m.totalFindings === 0) {
    bar.innerHTML = `<div class="severity-seg severity-seg-empty"></div>`;
    legend.innerHTML = `<span class="legend-item">no findings</span>`;
    return;
  }

  const highPct = (m.highCount / m.totalFindings) * 100;
  const medPct = (m.medCount / m.totalFindings) * 100;
  const segs = [];
  if (m.highCount > 0) {
    segs.push(
      `<div class="severity-seg severity-seg-high" style="width:${highPct.toFixed(2)}%" title="high: ${m.highCount} (${Math.round(highPct)}%)"></div>`
    );
  }
  if (m.medCount > 0) {
    segs.push(
      `<div class="severity-seg severity-seg-medium" style="width:${medPct.toFixed(2)}%" title="medium: ${m.medCount} (${Math.round(medPct)}%)"></div>`
    );
  }
  bar.innerHTML = segs.join('');

  legend.innerHTML = [
    `<span class="legend-item"><i class="sq sq-high"></i>high <span class="legend-count">${m.highCount}</span></span>`,
    `<span class="legend-item"><i class="sq sq-medium"></i>medium <span class="legend-count">${m.medCount}</span></span>`
  ].join('');
}

export function bindMetricsEvents({ onSwitchTab, onJumpAwaiting }) {
  document.querySelectorAll('[data-jump-tab]').forEach((card) => {
    const handler = () => {
      const dest = card.dataset.jumpTab;
      if (dest === 'findings-awaiting') onJumpAwaiting();
      else onSwitchTab(dest);
    };
    card.addEventListener('click', handler);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handler();
      }
    });
  });
}
