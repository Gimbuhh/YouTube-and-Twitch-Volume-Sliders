# Releasing

1. Change canonical source and tests under `src/` and `tests/`.
   - Keep userscript `// @name` values stable and version-free; put the release number in `// @version` and release artifacts instead.
2. Add one release-note source at `release-notes/<version>.md`. Do not start it with `# Volume Sliders <version>`; the GitHub Release title already supplies that heading.
3. Add a matching `## <version> - <YYYY-MM-DD>` entry in `CHANGELOG.md` with the same user-facing body (using `##` headings in `release-notes/<version>.md` and `###` in `CHANGELOG.md`). Write in plain, non-technical language grouped by user-facing area (for example `Highlights`, `Controls & Shortcuts`, `Options Menu & Visuals`, `Performance`, and `Fixes`; small patch releases can use a single section such as `Fixes`). Start each bullet with a short bold title (`**Title** — ...`), leave shared changes untagged, and mark site-specific items with `*(YouTube)*` or `*(Twitch)*` only when the title or sentence does not already name the site. Do not include repository maintenance, README link updates, or test-only notes.
4. Update the README install links so both platform links point at the current `v<version>` GitHub Release assets.
5. Install Google Chrome and FFmpeg, run `npm ci` and `npm run browsers:install`, then `npm run check`. Both Chrome and Firefox browser suites are required by the full check and the release command; missing prerequisites fail verification.
6. Run `npm run release -- <version>` (for example, `npm run release -- 3.1`).
7. Run `node scripts/verify-release.mjs <version>`.
8. Commit the source, release notes, changelog, README, and generated `dist` files; tag the commit (for example, `v3.1`).
9. Push the tag and let the GitHub Release workflow publish dot-named userscript assets (`YouTube.Volume.Slider.<version>.user.js` and `Twitch.Volume.Slider.<version>.user.js`) directly from the verified `dist/` outputs, with SHA-256 digests verified before and after upload.

The release workflow uses the same browser environments as pull-request verification: core checks and Chrome on Windows, and Firefox with virtual audio output on Linux. Publishing waits for both jobs and accepts only the verified artifacts.

To republish an existing tag, run the Release workflow manually (`workflow_dispatch`) with that `v<version>` tag. The workflow checks out the immutable tag, reruns verification, and updates the GitHub Release idempotently after digest verification.

The release command updates `package.json`, `package-lock.json`, and both entry versions together, rebuilds `dist/`, runs the full check suite (including Chrome and Firefox), verifies the release metadata and SHA-256 hashes, and restores pre-command bytes automatically if any step fails. Historical release artifacts are preserved on GitHub Releases and in Git tags rather than duplicated inside the repository working tree. Automatic update metadata points at the committed `dist/` files on `main`.
