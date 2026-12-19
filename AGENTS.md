## Testing

Tests drive `index.html` in a real browser with Playwright and check only what a Project Manager can see: the Work Order document, history, Settings and error messages. They never call the page's functions or read its storage directly, so they keep passing when storage moves to the hosted database.

- Install once: `npm install`
- Run: `npm test`
- Shared helpers for opening the app and filling in a Work Order live in `tests/app.js`. Each test starts with empty browser storage, and requests to other hosts are blocked.
- The app is served from `http://localhost:4173` by `tests/serve.js`, which Playwright starts. Don't open it as a `file://` page: Chromium sometimes gives a reloaded `file://` page empty storage, which signs the test out.
- Tests run against the separate **test** Supabase project in `tests/test-project.js`, never the real one in `config.js`. Each test signs up a throwaway staff login and empties the test database, so tests run one at a time.
- `supabase/setup.sql` sets up a project and is safe to re-run after it changes (run it on both projects); `supabase/test-only.sql` adds the reset function and must only ever be run on the test project.
- If tests fail because the test project is missing a table or function, check in its SQL Editor (https://supabase.com/dashboard/project/sovlytclydzzrjkokrha/sql/new) with `select to_regclass('public.<table>');`. `NULL` means the script didn't run there; re-run it from that link.

## Agent skills

### Issue tracker

Issues are tracked in this repo's GitHub Issues, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the five default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
