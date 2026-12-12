# Releasing

1. Change canonical source and tests under `src/` and `tests/`.
   - Keep userscript `// @name` values stable and version-free; put the release number in `// @version` and release artifacts instead.
2. Add one release-note source at `release-notes/<version>.md`. Do not start it with `# Volume Sliders v<version>`; the GitHub Release title already supplies that heading.
3. Add a matching `## v<version> - <YYYY-MM-DD>` entry in `CHANGELOG.md` with the same user-facing body (using `##` headings in `release-notes/<version>.md` and `###` in `CHANGELOG.md`). Write in plain, non-technical language grouped by user-facing area (for example `Highlights`, `Controls & Shortcuts`, `Options Menu & Visuals`, `Performance`, and `Fixes`; small patch releases can use a single section such as `Fixes`). Start each bullet with a short bold title (`**Title** — ...`), leave shared changes untagged, and mark site-specific items with `*(YouTube)*` or `*(Twitch)*` only when the title or sentence does not already name the site. Do not include repository maintenance, README link updates, or test-only notes.
4. Keep the README install links on the stable GitHub Release downloads; no per-version link edits are needed.
5. Install Google Chrome and FFmpeg, run `npm ci` and `npm run browsers:install`, then `npm run check`. Both Chrome and Firefox browser suites are required by the full check and the release command; missing prerequisites fail verification.
6. Run `npm run release -- <version>` (for example, `npm run release -- 3.1`).
7. Run `node scripts/verify-release.mjs <version>`.
8. Commit the source, release notes, changelog, README, and generated `dist` files; tag the commit (for example, `v3.1`).
9. Push the tag and let the GitHub Release workflow publish dot-named userscript assets (`YouTube.Volume.Slider.<version>.user.js` and `Twitch.Volume.Slider.<version>.user.js`) directly from the verified `dist/` outputs, and stable-named copies (`youtube-volume-slider.user.js` and `twitch-volume-slider.user.js`). All four digests are verified before a new release is made public.

The release workflow uses the same browser environments as pull-request verification: core checks and Chrome on Windows, and Firefox with virtual audio output on Linux. Publishing waits for both jobs and accepts only the verified artifacts.

To republish an existing tag, run the Release workflow manually (`workflow_dispatch`) with that `v<version>` tag. The workflow checks out the immutable tag, reruns verification, and adds missing assets without overwriting existing ones. Existing aliases with the right digest are left in place; a mismatch fails the run. A manual run does not promote an existing release to Latest.

The release command updates `package.json`, `package-lock.json`, and both entry versions together, rebuilds `dist/`, runs the full check suite (including Chrome and Firefox), verifies the release metadata and SHA-256 hashes, and restores pre-command bytes automatically if any step fails. Historical release artifacts are preserved on GitHub Releases and in Git tags rather than duplicated inside the repository working tree. Automatic update metadata points at the same stable downloads as the README.

## Seed stable downloads before migrating userscript updates

1. Merge the workflow change without changing the userscripts’ existing update URLs.
2. Run the Release workflow manually on **main**, targeting the tag currently marked **Latest** (initially `v3.1`). This adds the stable names using the original tag’s verified artifacts without a version bump. If the current release is immutable and cannot accept assets, publish a newer release that still uses the existing URLs instead.
3. Before merging the metadata migration, open both `/releases/latest/download/<platform>-volume-slider.user.js` links without signing in. Check that each returns the expected userscript, version, and SHA-256. Do not start the migration if either alias is missing.

4. Merge the URL change with a higher userscript version than the last release (the migration PR proposes `v3.1.1`). Existing installs discover this one update through the committed `dist/` files on `main`; after installing it they check GitHub Releases. Do not remove the old raw paths while legacy installs still need them.
5. Tag the merged commit and let release verification publish the migration version. With an existing v3.1 install, verify the upgrade and confirm that the next update check uses the stable release URL. Test a new install from each README link too.
