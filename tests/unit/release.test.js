import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertOnlyExpectedNewChanges, isReleaseTitleHeading, restoreReleaseState, snapshotFiles } from '../../scripts/release.mjs';

test('release status validation allows only declared new outputs', () => {
  const before = ' M src/shared/options.js\n?? release-notes/3.1.md\n';
  const expected = `${before} M package.json\n M package-lock.json\n M dist/youtube-volume-slider.user.js\n M dist/twitch-volume-slider.user.js\n`;
  assert.doesNotThrow(() => assertOnlyExpectedNewChanges(before, expected));
  assert.throws(() => assertOnlyExpectedNewChanges(before, `${expected}?? debug-output.txt\n`), /debug-output\.txt/);
});

test('release rollback restores exact files and removes newly created ones', async () => {
  const root = await mkdtemp(join(tmpdir(), 'volume-release-test-'));
  const first = join(root, 'first.txt');
  const missing = join(root, 'missing.txt');
  await writeFile(first, 'before\r\n', 'utf8');
  const snapshots = await snapshotFiles([first, missing]);
  await writeFile(first, 'after\n', 'utf8');
  await writeFile(missing, 'created\n', 'utf8');

  await restoreReleaseState(snapshots);
  assert.equal(await readFile(first, 'utf8'), 'before\r\n');
  await assert.rejects(readFile(missing), error => error.code === 'ENOENT');
  await rm(root, { recursive: true, force: true });
});

test('release notes may not repeat the v-prefixed or legacy GitHub Release title', () => {
  assert.equal(isReleaseTitleHeading('# Volume Sliders v3.1.1', '3.1.1'), true);
  assert.equal(isReleaseTitleHeading('# Volume Sliders 3.1.1', '3.1.1'), true);
  assert.equal(isReleaseTitleHeading('## Fixes', '3.1.1'), false);
  assert.equal(isReleaseTitleHeading('# Volume Sliders v3.1', '3.1.1'), false);
});
