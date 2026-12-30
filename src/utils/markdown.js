/* ==========================================================================
   HackPilot // Bug Bounty Markdown Report Generator
   Pure function (safe to import in Node unit tests)
   ========================================================================== */

export function buildMarkdownReport(finding) {
  const stepsMd = (finding.steps || []).map((s, i) => `${i + 1}. ${s}`).join('\n');
  const diffMd = (finding.diffLines || []).map((d) => d.text).join('\n');

  return [
    `# [${finding.severity.toUpperCase()}] ${finding.title}`,
    ``,
    `**Target:** \`${finding.target}\`  `,
    `**Affected Endpoint:** \`${finding.endpoint}\`  `,
    `**Severity:** ${finding.severity.toUpperCase()}  `,
    `**Weakness:** ${finding.cwe || 'N/A'}  `,
    `**CVSS:** ${finding.cvss || 'N/A'}  `,
    `**Caido Request ID:** \`${finding.caidoRequestId}\`  `,
    `**Status:** ${finding.reportStatus}`,
    ``,
    `## Summary`,
    finding.summary,
    ``,
    `## Root Cause / Affected Endpoint`,
    `Endpoint: \`${finding.endpoint}\``,
    ``,
    finding.rootCause,
    ``,
    `## Steps to Reproduce`,
    stepsMd,
    ``,
    `## Proof of Concept (PoC)`,
    `### Exploit Payload`,
    '```http',
    finding.payload,
    '```',
    ``,
    `### Verified Evidence Diff (${finding.diffCaption || 'baseline vs exploit'})`,
    '```diff',
    diffMd,
    '```',
    ``,
    `### Captured HTTP Request`,
    '```http',
    finding.rawRequest,
    '```',
    ``,
    `### Captured HTTP Response`,
    '```http',
    finding.rawResponse,
    '```',
    ``,
    `## Impact`,
    finding.impact,
    ``,
    `## Remediation`,
    finding.remediation
  ].join('\n');
}
