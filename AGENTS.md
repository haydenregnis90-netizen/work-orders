## Testing

Tests drive `index.html` in a real browser with Playwright and check only what a Project Manager can see: the Work Order document, history, Settings and error messages. They never call the page's functions or read its storage directly, so they keep passing when storage moves to the hosted database.

- Install once: `npm install`
- Run: `npm test`
- Shared helpers for opening the app and filling in a Work Order live in `tests/app.js`. Each test starts with empty browser storage, and requests to other hosts are blocked.
- Tests run against the separate **test** Supabase project in `tests/test-project.js`, never the real one in `config.js`. Each test signs up a throwaway staff login and empties the test database, so tests run one at a time.
- `supabase/setup.sql` sets up a project; `supabase/test-only.sql` adds the reset function and must only ever be run on the test project.

## Agent skills

### Issue tracker

Issues are tracked in this repo's GitHub Issues, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the five default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
