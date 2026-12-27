# Workout site

A personal, offline-capable workout website for one iPhone user. Static files, no server. Read `SPEC.md` before changing behavior: it holds the screens, data model, rules and milestone checks.

**Status:** milestones 1 to 7 passed, and so did 4b (ask Claude for a workout) and the look (`SPEC.md` 3.10). Milestone 8 (history, charts and offline use), the last one, passed too, except for the first real use of **Update now**. Still open from 6: the unit on the rower's monitor, which the owner thinks is meters. The light look, new icon and meters as the starting unit (1.1.0) wait for an iPhone check. Beeps along with music work on the iPhone (`SPEC.md` section 6), and 1.1.1 makes that the normal setting. The widget connection (1.2.1, which replaces 1.2.0, `SPEC.md` section 9c) waits for its iPhone check. Update this line as milestones pass.

## Commands

Needs Node 22 or later. There is nothing to install.

- Run: `node tools/serve.mjs`, then open `http://localhost:8080`
- Test everything: `node --test`
- The `browser` test files in `tests/` run the site in a real browser when Playwright is available, and are skipped otherwise.
- Test one file: `node --test tests/NAME.test.mjs`
- Rebuild the starting library: `node tools/build-library.mjs` after editing `tools/library-list.mjs`. Raise `LIBRARY_DATE` in that file too, or phones that already have the library won't get the change
- Rebuild the list of files for offline use: `node tools/build-offline.mjs` after any change in `docs/`. When checking on a computer, tap **Update now** to see the change
- Deploy: merge to `main`. GitHub Pages publishes `docs/` within a few minutes.

## Working with the owner

- The owner is not a developer. Explain any step they must do click by click, for Windows or iPhone, and say what they should see afterwards.
- Build one milestone at a time. Stop when it is ready to check on the iPhone, list its pass/fail checks, and wait for the result before starting the next.
- Work on a branch and open a pull request. Merging puts it live, so merge only when the owner says so.
- If something must differ from `SPEC.md`, ask first, then update `SPEC.md` in the same change.

## Rules

- **Public repository:** never commit names, email addresses, locations, real GPX files, backups or workout data. Test files use made-up routes. Commit with a GitHub `noreply` address.
- **No outside code or requests at runtime:** no frameworks, CDNs, fonts, analytics or map tiles. The one exception is the message to the owner's Firebase project (`firestore.googleapis.com`) for their widget (`SPEC.md` section 9c). It holds only kinds, dates and counts, and the widget code is never committed. Ask before adding a development-only package.
- **Relative links only.** The site is served from a subfolder. Prefix database and cache names with `workout-site-`.
- **Timers** are worked out from saved timestamps. Never count ticks.
- **History is a copy.** Logged sessions never read the live exercise library.
- **Protect saved data:** any change to stored data raises `schemaVersion` and comes with an upgrade step and a test. Export and import must cover every store. Never clear or rename the database.
- **Units:** store meters, seconds and UTC times. Weights keep their own unit. Show miles and pounds.
- **Calculations** go in `docs/js/core/` with no screen or storage code, and each has tests.
- **Look:** follow `SPEC.md` section 3.10. Take colors, lettering and corners from the variables in `docs/css/app.css`, and icons from `docs/js/icons.js`. Use the `ui-ux-pro-max` skill for new screens when it is available.
- **Text from files or typing** goes on screen with `textContent`, never as HTML.
- **Version:** raise `docs/js/version.js` with every release, so the owner can see which one the phone has.
- **After any change in `docs/`:** run `node tools/build-offline.mjs`, as the last step before committing. It writes the checksums into `docs/sw.js`. Phones refuse a release whose checksums are wrong and stay on the old version, and a test checks this. Don't change that list by hand, and run it again after merging `main` into a branch.
- Desktop tests can't prove wake lock, sound, the file picker or Home Screen behavior. Say so, and ask for an iPhone check.
