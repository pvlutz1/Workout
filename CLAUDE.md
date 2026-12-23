# Workout site

A personal, offline-capable workout website for one iPhone user. Static files, no server. Read `SPEC.md` before changing behavior: it holds the screens, data model, rules and milestone checks.

**Status:** milestones 1 (blank site online), 2 (run file, screen and sound tests), 3 (exercise library and backup), 4 (workout builder) and 4b (ask Claude for a workout) and 5 (player and logging) passed, and so did the look (`SPEC.md` 3.10). Milestone 6 (rowing) is live and looked good to the owner; only the unit on the rower's monitor is still to be confirmed. Milestone 7 (runs) is built and waits for its iPhone check. Next is 8 (history, charts and offline use). Update this line as milestones pass.

## Commands

Needs Node 22 or later. There is nothing to install.

- Run: `node tools/serve.mjs`, then open `http://localhost:8080`
- Test everything: `node --test`
- The `browser` test files in `tests/` run the site in a real browser when Playwright is available, and are skipped otherwise.
- Test one file: `node --test tests/NAME.test.mjs`
- Rebuild the starting library: `node tools/build-library.mjs` after editing `tools/library-list.mjs`. Raise `LIBRARY_DATE` in that file too, or phones that already have the library won't get the change
- Deploy: merge to `main`. GitHub Pages publishes `docs/` within a few minutes.

## Working with the owner

- The owner is not a developer. Explain any step they must do click by click, for Windows or iPhone, and say what they should see afterwards.
- Build one milestone at a time. Stop when it is ready to check on the iPhone, list its pass/fail checks, and wait for the result before starting the next.
- Work on a branch and open a pull request. Merging puts it live, so merge only when the owner says so.
- If something must differ from `SPEC.md`, ask first, then update `SPEC.md` in the same change.

## Rules

- **Public repository:** never commit names, email addresses, locations, real GPX files, backups or workout data. Test files use made-up routes. Commit with a GitHub `noreply` address.
- **No outside code or requests at runtime:** no frameworks, CDNs, fonts, analytics or map tiles. Ask before adding a development-only package.
- **Relative links only.** The site is served from a subfolder. Prefix database and cache names with `workout-site-`.
- **Timers** are worked out from saved timestamps. Never count ticks.
- **History is a copy.** Logged sessions never read the live exercise library.
- **Protect saved data:** any change to stored data raises `schemaVersion` and comes with an upgrade step and a test. Export and import must cover every store. Never clear or rename the database.
- **Units:** store meters, seconds and UTC times. Weights keep their own unit. Show miles and pounds.
- **Calculations** go in `docs/js/core/` with no screen or storage code, and each has tests.
- **Look:** follow `SPEC.md` section 3.10. Take colors, lettering and corners from the variables in `docs/css/app.css`, and icons from `docs/js/icons.js`. Use the `ui-ux-pro-max` skill for new screens when it is available.
- **Text from files or typing** goes on screen with `textContent`, never as HTML.
- **Version:** raise `docs/js/version.js` with every release, so the owner can see which one the phone has.
- **From milestone 8:** raise the version in `docs/sw.js` with every release, or phones keep the old site.
- Desktop tests can't prove wake lock, sound, the file picker or Home Screen behavior. Say so, and ask for an iPhone check.
