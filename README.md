# HackPilot // Bug Bounty Automation & SecOps Dashboard

Minimalist, ultra-dark (`#09090b`) modular ES-module web application with a monospace developer aesthetic (Vercel / Linear dark mode). Zero runtime dependencies and no build step required.

## Directory Structure

```text
├── index.html                    # Semantic shell, metric cards, tabs, drawers & modals
├── package.json                  # Project scripts (`npm run dev`, `npm test`)
├── README.md
├── styles/
│   ├── tokens.css                # Design tokens, colors, typography & base reset
│   ├── layout.css                # Topbar, 4-col metric grid, severity bar & tab bar
│   ├── components.css            # Toolbars, inputs, tables, badges, DB strip & toasts
│   └── overlays.css              # Drawers, split-pane HTTP viewers, diffs & modals
├── src/
│   ├── main.js                   # App entrypoint & global keyboard shortcuts
│   ├── store.js                  # Reactive pub/sub state store & localStorage persistence
│   ├── data/
│   │   └── seed.js               # Mock dataset (23 engagements, 8 findings, 9 leads)
│   ├── utils/
│   │   ├── dom.js                # escapeHtml, formatBytes, copyText, showToast, chip sync
│   │   ├── http.js               # HTTP parser, syntax highlighter & cURL generator
│   │   └── markdown.js           # Bug bounty Markdown report generator
│   └── components/
│       ├── metrics.js            # 4-col KPI cards, tab counts & Severity Mix bar
│       ├── leadsView.js          # Tab 1: Leads/Candidates list & filters
│       ├── leadDrawer.js         # Split-pane Caido Traffic Inspector drawer
│       ├── findingsView.js       # Tab 2: Findings list & filters
│       ├── findingDrawer.js      # Vulnerability & Proof View drawer
│       ├── engagementsView.js    # Tab 3: Engagements list & Caido DB prune bar
│       └── modals.js             # Add Candidate & Promote to Finding modals
└── tests/
    └── utils.test.mjs            # Zero-dep Node unit tests (seed, store, HTTP, Markdown)
```

## Quick Start

Because native ES modules (`<script type="module">`) require HTTP rather than `file://`, start the local app server:

```bash
npm run dev
```

Then open `http://localhost:8000`.

The server binds to `127.0.0.1` and provides a local JSON intake API for HackBot.
See [skill.md](./skill.md) for the submission schema, endpoint, example, and
pentest-data handling requirements. Submitted results are stored locally in
`.hackpilot-data/` (excluded from Git).

## Run Unit Tests

```bash
npm test
```

## Keyboard Shortcuts

- `1` / `2` / `3` — switch between Leads, Findings, and Engagements tabs
- `/` — focus the active tab search input
- `Esc` — close the active modal or drawer
