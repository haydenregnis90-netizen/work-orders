## Testing

Tests drive `index.html` in a real browser with Playwright and check only what a Project Manager can see: the Work Order document, history, Settings and error messages. They never call the page's functions or read its storage directly, so they keep passing when storage moves to the hosted database.

- Install once: `npm install`
- Run: `npm test`
- Shared helpers for opening the app and filling in a Work Order live in `tests/app.js`. Each test starts with empty browser storage, and requests to other hosts are blocked.

## Agent skills

### Issue tracker

Issues are tracked in this repo's GitHub Issues, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the five default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
