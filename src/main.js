/* ==========================================================================
   HackPilot // Application Entrypoint
   Wires reactive store, views, drawers, modals, tabs & keyboard shortcuts
   ========================================================================== */

import { addHackbotLeads, resetState, subscribe } from './store.js';
import { showToast } from './utils/dom.js';
import { bindMetricsEvents, renderMetrics } from './components/metrics.js';
import { bindLeadsEvents, renderLeads, resetLeadsFilters } from './components/leadsView.js';
import {
  bindLeadDrawerEvents,
  closeLeadDrawer,
  isLeadDrawerOpen,
  openLeadDrawer
} from './components/leadDrawer.js';
import {
  bindFindingsEvents,
  renderFindings,
  resetFindingsFilters,
  setFindingsReportFilter
} from './components/findingsView.js';
import {
  bindFindingDrawerEvents,
  closeFindingDrawer,
  isFindingDrawerOpen,
  openFindingDrawer
} from './components/findingDrawer.js';
import {
  bindEngagementsEvents,
  renderEngagements,
  resetEngagementsFilters
} from './components/engagementsView.js';
import {
  bindModalEvents,
  closeAddCandidateModal,
  closePromoteModal,
  isAddModalOpen,
  isPromoteModalOpen,
  openAddCandidateModal,
  openPromoteModal
} from './components/modals.js';

let activeTab = 'leads';
let syncInFlight = false;
let intakeUnavailableNotified = false;

function switchTab(tabName) {
  activeTab = tabName;
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    const isActive = btn.dataset.tab === tabName;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('is-active', panel.id === `panel-${tabName}`);
  });
}

function renderAll() {
  renderMetrics();
  renderLeads();
  renderFindings();
  renderEngagements();
}

function handleReset() {
  closeLeadDrawer();
  closeFindingDrawer();
  closeAddCandidateModal();
  closePromoteModal();
  resetLeadsFilters();
  resetFindingsFilters();
  resetEngagementsFilters();
  switchTab('leads');
  resetState();
  showToast('Demo state restored to baseline');
}

function bindGlobalShortcuts() {
  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if (e.key === 'Escape') {
      if (isPromoteModalOpen()) closePromoteModal();
      else if (isAddModalOpen()) closeAddCandidateModal();
      else if (isLeadDrawerOpen()) closeLeadDrawer();
      else if (isFindingDrawerOpen()) closeFindingDrawer();
      return;
    }

    if (inInput) return;

    if (e.key === '1') switchTab('leads');
    else if (e.key === '2') switchTab('findings');
    else if (e.key === '3') switchTab('engagements');
    else if (e.key === '/') {
      e.preventDefault();
      const searchId =
        activeTab === 'leads'
          ? 'leads-search'
          : activeTab === 'findings'
          ? 'findings-search'
          : 'engagements-search';
      document.getElementById(searchId).focus();
    }
  });
}

async function syncHackbotLeads() {
  if (syncInFlight) return;
  syncInFlight = true;
  try {
    const response = await fetch('/api/leads', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HackPilot API returned HTTP ${response.status}`);
    const payload = await response.json();
    if (!Array.isArray(payload.leads)) throw new Error('HackPilot API returned an invalid lead list');
    const added = addHackbotLeads(payload.leads);
    if (added) showToast(`Received ${added} lead${added === 1 ? '' : 's'} from HackBot`);
    intakeUnavailableNotified = false;
  } catch (error) {
    if (!intakeUnavailableNotified) {
      console.error('Could not sync HackBot leads:', error);
      showToast('Could not sync HackBot results. Check the local app server.', 'amber');
      intakeUnavailableNotified = true;
    }
  } finally {
    syncInFlight = false;
  }
}

function init() {
  subscribe(renderAll);

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.getElementById('btn-reset-demo').addEventListener('click', handleReset);

  bindMetricsEvents({
    onSwitchTab: switchTab,
    onJumpAwaiting: () => {
      switchTab('findings');
      setFindingsReportFilter('Proved - Not Sent');
    }
  });

  bindLeadsEvents({
    onSelectLead: openLeadDrawer,
    onOpenAddModal: openAddCandidateModal
  });

  bindLeadDrawerEvents({
    onOpenPromoteModal: openPromoteModal,
    onOpenPromotedFinding: (findingId) => {
      switchTab('findings');
      openFindingDrawer(findingId);
    }
  });

  bindFindingsEvents({ onSelectFinding: openFindingDrawer });
  bindFindingDrawerEvents();
  bindEngagementsEvents();

  bindModalEvents({
    onCandidateAdded: (leadId) => openLeadDrawer(leadId),
    onLeadPromoted: (findingId) => {
      closeLeadDrawer();
      switchTab('findings');
      openFindingDrawer(findingId);
    }
  });

  bindGlobalShortcuts();
  renderAll();
  syncHackbotLeads();
  window.setInterval(syncHackbotLeads, 3000);
}

init();
