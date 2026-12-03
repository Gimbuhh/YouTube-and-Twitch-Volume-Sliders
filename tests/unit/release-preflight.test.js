import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { buildReleasePaths, parseReleaseTag, preflightRelease } from '../../scripts/release-preflight.mjs';

function makeDistFixture(platform, version) {
  return `// ==UserScript==\n// @name         ${platform}\n// @version      ${version}\n// ==/UserScript==\n"use strict";\n`;
}

async function releaseFixture(t, version = '3.1') {
  const root = await mkdtemp(join(tmpdir(), 'volume-preflight-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const paths = buildReleasePaths(version);
  const hashes = {};
  for (const platform of ['youtube', 'twitch']) {
    const file = join(root, paths[`${platform}Asset`]);
    const bytes = makeDistFixture(platform, version);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, bytes);
    hashes[platform] = createHash('sha256').update(bytes).digest('hex').toUpperCase();
  }
  await mkdir(join(root, 'release-notes'), { recursive: true });
  await writeFile(join(root, paths.notesFile), 'Release notes\n');
  return { root, paths, hashes };
}

test('release preflight accepts supported two and three component tags', () => {
  assert.equal(parseReleaseTag('v3.1'), '3.1');
  assert.equal(parseReleaseTag('v3.1.2'), '3.1.2');
});

test('release preflight rejects malformed and path-like tags', () => {
  for (const tag of ['3.1', 'v3', 'v3.1.0.1', 'v../3.1', 'v3.1/bad']) {
    assert.throws(() => parseReleaseTag(tag));
  }
});

test('release paths point at dist artifacts and canonical release notes', () => {
  const paths = buildReleasePaths('3.1');
  assert.equal(paths.notesFile, 'release-notes/3.1.md');
  assert.equal(paths.youtubeAsset, 'dist/youtube-volume-slider.user.js');
  assert.equal(paths.twitchAsset, 'dist/twitch-volume-slider.user.js');
});

test('release preflight verifies dist metadata and computes SHA-256 digests', async t => {
  const { root, paths, hashes } = await releaseFixture(t, '3.1');
  const current = await preflightRelease({ root, tag: 'v3.1', packageVersion: '3.1' });
  assert.equal(current.version, '3.1');
  assert.equal(current.youtubeAsset, paths.youtubeAsset);
  assert.equal(current.twitchAsset, paths.twitchAsset);
  assert.deepEqual(current.expectedHashes, hashes);
});

test('release preflight rejects package or dist version mismatches', async t => {
  const { root, paths } = await releaseFixture(t, '3.1');
  await assert.rejects(preflightRelease({ root, tag: 'v3.1', packageVersion: '3.0' }), /does not match package/);
  await writeFile(join(root, paths.youtubeAsset), makeDistFixture('youtube', '3.0'));
  await assert.rejects(preflightRelease({ root, tag: 'v3.1', packageVersion: '3.1' }), /youtube dist version 3\.0 does not match tag v3\.1/);
});

test('release preflight requires every declared file and rejects directories', async t => {
  for (const key of ['youtubeAsset', 'twitchAsset', 'notesFile']) await t.test(key, async t => {
    const { root, paths } = await releaseFixture(t, '3.1');
    const request = { root, tag: 'v3.1', packageVersion: '3.1' };
    const file = join(root, paths[key]);
    await rm(file);
    await assert.rejects(preflightRelease(request), { code: 'ENOENT' });
    await mkdir(file);
    await assert.rejects(preflightRelease(request), /Expected a file/);
  });
});
