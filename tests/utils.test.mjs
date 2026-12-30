import test from 'node:test';
import assert from 'node:assert/strict';

import { INITIAL_STATE, SAMPLE_RAW_REQUEST } from '../src/data/seed.js';
import {
  buildCurlCommand,
  highlightHttp,
  parseRawRequest,
  parseRawResponse,
  statusBadgeClass
} from '../src/utils/http.js';
import { buildMarkdownReport } from '../src/utils/markdown.js';
import {
  addHackbotLeads,
  addCandidate,
  getDerivedMetrics,
  getState,
  promoteLead,
  pruneCaidoDb,
  resetState,
  toggleEngagementScan,
  toggleFindingReportStatus
} from '../src/store.js';

test('seed invariants match exact KPI specification', () => {
  resetState();
  const m = getDerivedMetrics();
  assert.equal(m.totalEng, 23);
  assert.equal(m.liveEng, 8);
  assert.equal(m.idleEng, 15);
  assert.equal(m.totalFindings, 8);
  assert.equal(m.highCount, 4);
  assert.equal(m.medCount, 4);
  assert.equal(m.awaitingCount, 1);
  assert.equal(m.disk.freeGb, 34);
  assert.equal(m.disk.caidoDbGb, 40);

  const dbSum = Number(
    INITIAL_STATE.engagements.reduce((sum, e) => sum + e.dbSizeGb, 0).toFixed(1)
  );
  assert.equal(dbSum, 40);
});

test('HTTP parser extracts method, host, endpoint, headers, body and status', () => {
  const req = parseRawRequest(SAMPLE_RAW_REQUEST);
  assert.equal(req.method, 'POST');
  assert.equal(req.host, 'studio.acme-cloud.example');
  assert.equal(req.endpoint, '/api/v1/imports/fetch-url');
  assert.ok(req.body.includes('127.0.0.1:8080/actuator/env'));

  const res = parseRawResponse('HTTP/1.1 403 Forbidden\nContent-Type: text/plain\n\ndenied');
  assert.equal(res.statusCode, 403);
  assert.equal(res.statusText, 'Forbidden');
  assert.equal(statusBadgeClass(403), 'http-4xx');
});

test('cURL builder and syntax highlighter safely handle special characters & HTML', () => {
  const curl = buildCurlCommand(SAMPLE_RAW_REQUEST);
  assert.ok(curl.startsWith("curl -i -s -k -X POST 'https://studio.acme-cloud.example/api/v1/imports/fetch-url'"));
  assert.ok(curl.includes('--data-raw'));

  const xssRes = 'HTTP/1.1 200 OK\nContent-Type: text/html\n\n<script>alert(1)</script>';
  const highlighted = highlightHttp(xssRes, 'res', true);
  assert.ok(!highlighted.includes('<script>'));
  assert.ok(highlighted.includes('&lt;script&gt;'));
});

test('markdown report contains all required sections', () => {
  const md = buildMarkdownReport(INITIAL_STATE.findings[0]);
  assert.ok(md.includes('# [HIGH] IDOR on /api/v1/users/profile'));
  assert.ok(md.includes('## Summary'));
  assert.ok(md.includes('## Root Cause / Affected Endpoint'));
  assert.ok(md.includes('## Steps to Reproduce'));
  assert.ok(md.includes('## Proof of Concept (PoC)'));
  assert.ok(md.includes('## Impact'));
  assert.ok(md.includes('## Remediation'));
});

test('store actions mutate KPIs cleanly and reset restores baseline', () => {
  resetState();

  const added = addCandidate({
    bugType: 'SSRF',
    reqId: 'REQ-999001',
    status: 'Unverified',
    rawRequest: SAMPLE_RAW_REQUEST,
    rawResponse: 'HTTP/1.1 200 OK\nContent-Type: application/json\n\n{"ok":true}',
    notes: 'Unit test candidate'
  });
  assert.equal(added.method, 'POST');
  assert.equal(added.target, 'studio.acme-cloud.example');

  const promoted = promoteLead(added.id, {
    title: 'Test SSRF Finding',
    target: added.target,
    severity: 'high',
    cwe: 'CWE-918',
    reportStatus: 'Proved - Not Sent',
    summary: 'Test summary',
    impact: 'Test impact',
    remediation: 'Block loopback',
    payload: 'http://127.0.0.1:8080'
  });
  assert.ok(promoted);
  assert.equal(getDerivedMetrics().totalFindings, 9);
  assert.equal(getDerivedMetrics().highCount, 5);
  assert.equal(getDerivedMetrics().awaitingCount, 2);

  toggleFindingReportStatus(promoted.id);
  assert.equal(getDerivedMetrics().awaitingCount, 1);

  toggleEngagementScan('eng-01');
  assert.equal(getDerivedMetrics().liveEng, 7);

  const prune = pruneCaidoDb('static');
  assert.equal(prune.reclaimedGb, 6);
  assert.equal(getDerivedMetrics().disk.freeGb, 40);
  assert.equal(getDerivedMetrics().disk.caidoDbGb, 34);

  resetState();
  assert.equal(getDerivedMetrics().totalFindings, 8);
  assert.equal(getDerivedMetrics().liveEng, 8);
  assert.equal(getDerivedMetrics().disk.freeGb, 34);
});

test('HackBot leads are imported once and retain structured evidence', () => {
  resetState();
  const incoming = {
    id: 'hackbot-test-1',
    target: 'app.example.test',
    endpoint: '/api/profile',
    method: 'GET',
    suspectedBug: 'IDOR',
    severity: 'medium',
    rawRequest: 'GET /api/profile HTTP/1.1',
    rawResponse: 'HTTP/1.1 200 OK',
    steps: ['Request the authorized test profile.']
  };
  assert.equal(addHackbotLeads([incoming, incoming]), 1);
  assert.equal(addHackbotLeads([incoming]), 0);
  const imported = getState().leads.find((lead) => lead.id === incoming.id);
  assert.equal(imported.severity, 'medium');
  assert.deepEqual(imported.steps, incoming.steps);
  resetState();
});
