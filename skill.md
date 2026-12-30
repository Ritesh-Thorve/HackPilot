# HackBot → HackPilot Module Data Contract

Use this guide to shape HackBot results for HackPilot. It documents the data
each dashboard module uses and distinguishes the one format the current API
accepts from formats that are references for a future integration.

## Integration status

The current app accepts **candidate leads only**:

```text
POST http://127.0.0.1:8000/api/leads
Content-Type: application/json
```

Submit one lead object per request. HackPilot polls its API and adds accepted
leads to the Leads / Candidates module. Start the server with `npm run dev`;
check `GET http://127.0.0.1:8000/api/health` for readiness.

There are **no write endpoints** for Findings, Awaiting Report, Engagements,
or Disk. The schemas below for those modules describe the data shape that
matches the current dashboard state; they are not currently submittable to the
app. Do not send those objects to `/api/leads`.

## 1. Leads / Candidates — currently accepted

Send one object for each distinct candidate. Required fields:

| Field | Type | Meaning |
|---|---|---|
| `target` | string | Target host/application |
| `endpoint` | string | Request path, including a relevant query string |
| `method` | string | HTTP method |
| `suspectedBug` | string | Suspected vulnerability class/name |
| `rawRequest` | string | Captured HTTP request |
| `rawResponse` | string | Captured HTTP response |

Optional fields:

| Field | Type | Use in HackPilot |
|---|---|---|
| `externalId` | string | Stable HackBot result ID; duplicate submissions with this ID are idempotent |
| `engagement` | string | Stored as lead metadata; does not create/link an Engagement row |
| `severity` | string | `high` or `medium`; displayed in the lead drawer and used as a promotion default. Omit other levels |
| `cwe` | string | Stored and prefilled in the promotion form |
| `confidence` | number | Confidence from `0` to `1`; shown as a percentage in the lead drawer |
| `requestId` | string | Caido/HackBot request ID displayed on the lead |
| `discoveredAt` | string | ISO 8601 timestamp for the lead |
| `summary` | string | Prepopulates the finding summary on promotion |
| `notes` | string | Triage note displayed in the lead drawer; summary fallback |
| `impact` | string | Prepopulates finding impact |
| `remediation` | string | Prepopulates finding remediation |
| `payload` | string | Prepopulates finding proof/payload |
| `steps` | array of strings | Reproduction steps carried into the finding |

The server assigns `id`, `source: "hackbot"`, and `status: "Unverified"`.
Do not send `id`, `source`, or `status`. A missing `requestId` is generated.
`latencyMs` is not accepted as a measured value. The body limit is 1 MiB;
`steps` allows at most 50 strings.

Example accepted lead:

```json
{
  "externalId": "scan-2026-001:result-17",
  "engagement": "authorized-program",
  "target": "app.example.test",
  "endpoint": "/api/profile?id=123",
  "method": "GET",
  "suspectedBug": "Broken object-level authorization",
  "severity": "medium",
  "cwe": "CWE-639",
  "confidence": 0.87,
  "requestId": "REQ-1234",
  "discoveredAt": "2026-12-30T12:20:00Z",
  "summary": "The response may include a profile outside the test account's scope.",
  "notes": "Observed in an authorized test; verify manually before promotion.",
  "impact": "Potential cross-account profile exposure, pending validation.",
  "remediation": "Enforce server-side authorization for the requested profile.",
  "payload": "GET /api/profile?id=123",
  "steps": [
    "Authenticate using the authorized test account.",
    "Request the in-scope profile endpoint.",
    "Verify the returned profile is within the test account's scope."
  ],
  "rawRequest": "GET /api/profile?id=123 HTTP/1.1\nHost: app.example.test\nAccept: application/json\n",
  "rawResponse": "HTTP/1.1 200 OK\nContent-Type: application/json\n\n{\"id\":123}"
}
```

The lead inspector uses `rawRequest`, `rawResponse`, `notes`, `confidence`, and
`requestId`; there is no separate API for the drawer. It displays the captured
traffic and can generate a cURL command from the request.

## 2. Findings — state shape, not currently accepted by API

HackBot cannot POST findings today. Submit a lead first; a human must promote
it in the dashboard. The following is the shape of one finding in HackPilot's
state, useful if a finding-ingestion endpoint is added later:

```json
{
  "id": "fnd-hackbot-001",
  "title": "Authorization bypass on /api/profile",
  "severity": "high",
  "target": "app.example.test",
  "endpoint": "GET /api/profile?id=123",
  "cwe": "CWE-639",
  "cvss": "8.1 (High)",
  "caidoRequestId": "REQ-1234",
  "reportStatus": "Proved - Not Sent",
  "discoveredAt": "2026-12-30",
  "summary": "Evidence-based finding summary.",
  "rootCause": "Describe the confirmed underlying authorization flaw.",
  "impact": "Describe demonstrated impact.",
  "remediation": "Describe a defensive remediation.",
  "steps": ["Step 1", "Step 2"],
  "payload": "Sanitized proof payload or note.",
  "diffCaption": "Expected behavior vs observed behavior",
  "diffLines": [
    { "type": "hdr", "text": "@@ GET /api/profile @@" },
    { "type": "del", "text": "- Expected: access denied" },
    { "type": "add", "text": "+ Observed: HTTP 200" }
  ],
  "rawRequest": "GET /api/profile?id=123 HTTP/1.1\nHost: app.example.test",
  "rawResponse": "HTTP/1.1 200 OK\nContent-Type: application/json\n\n{\"id\":123}"
}
```

Current dashboard constraints: `severity` is `high` or `medium`;
`reportStatus` is `Proved - Not Sent` or `Reported`; `steps` is an array of
strings; `diffLines` is an array whose `type` is `hdr`, `ctx`, `add`, or `del`
and whose `text` is a string. `cvss` is display text, not independently
validated/scored by the app. Do not invent a CVSS score or mark a result
reported without confirmation.

On manual promotion from a lead, the app currently generates/defaults some
finding fields (including title, root cause, and diff), and sets the discovery
date to the promotion date. The reviewer should verify or replace those values.

## 3. Awaiting Report — derived from Findings, no separate record/API

“Awaiting Report” is a metric/filter, not its own data object. HackPilot counts
a finding as awaiting report only when:

```json
{
  "severity": "high",
  "reportStatus": "Proved - Not Sent"
}
```

The full finding still needs the fields in the Findings section. A `medium`
finding with `reportStatus: "Proved - Not Sent"` also counts. `Reported` does
not count. There is no separate Awaiting Report endpoint; the dashboard's
human-operated “Mark as Sent” action changes the finding's `reportStatus`.

## 4. Engagements — state shape, not currently accepted by API

There is no endpoint to create/update Engagements. Current rows and scan
toggles are local demo state. If HackPilot later adds an ingestion endpoint,
one engagement object should match this shape:

```json
{
  "id": "eng-hackbot-001",
  "name": "authorized-program",
  "platform": "H1",
  "scope": "*.example.test",
  "module": "passive-idle",
  "status": "idle",
  "dbSizeGb": 0.5,
  "findings": 0,
  "lastSeen": "2026-12-30T12:20:00Z"
}
```

Fields: `id`, `name`, `platform`, `scope`, `module`, and `lastSeen` are
strings; `status` is `live` or `idle`; `dbSizeGb` is a number in GB; `findings`
is an integer count. The optional lead `engagement` string is only metadata and
does not create or update this object.

## 5. Disk — state shape, not currently accepted by API

There is no endpoint to report disk/DB usage. The storage panel is currently
local demo state. If an ingestion endpoint is added, the disk object should
match:

```json
{
  "freeGb": 34,
  "caidoDbGb": 40,
  "totalGb": 120,
  "lastPrune": "2026-12-30T12:20:00Z"
}
```

`freeGb`, `caidoDbGb`, and `totalGb` are numbers in GB. `lastPrune` is a
display string; an ISO 8601 timestamp is recommended. The displayed
system/other usage is derived as `totalGb - freeGb - caidoDbGb`; do not send it
as a separate field. HackBot should report observations only, not request a
prune or send SQLite/WAL commands.

## 6. Dashboard Metrics — computed, do not send

Metrics are derived from dashboard state: non-dismissed leads, findings and
their severity/report status, engagement rows, and disk values. Do not submit
precomputed totals, severity percentages, or awaiting-report counts. A lead
does not count as a finding until promoted.

## Submission and safety

For current integrations, send only the accepted lead format to
`POST /api/leads`:

```python
import requests

response = requests.post(
    "http://127.0.0.1:8000/api/leads",
    json=result,
    timeout=10,
)
response.raise_for_status()
print(response.json())
```

`201` means a new lead was accepted; `200` means the same `externalId` was
already accepted. Error responses include an `error` message. Do not send the
reference Findings, Awaiting Report, Engagements, or Disk objects to this
endpoint; they will not be ingested as those modules.

Submit only authorized test results. Redact credentials, cookies, API keys,
personal data, and unrelated secrets from all fields. Keep claims proportional
to evidence. Accepted leads are stored locally under `.hackpilot-data/`,
excluded from Git; treat that data as sensitive.
