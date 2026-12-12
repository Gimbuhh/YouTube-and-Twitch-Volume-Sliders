import { readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { distPath, entryPath, parseMetadata, platforms } from './lib.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const releaseScriptPath = fileURLToPath(import.meta.url);

function runNode(script, args = []) {
  const result = spawnSync(process.execPath, [resolve(root, script), ...args], { cwd: root, stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`${script} failed`);
}

function runNodeTests() {
  const result = spawnSync(process.execPath, ['--test'], { cwd: root, stdio: 'inherit' });
  if (result.status !== 0) throw new Error('test suite failed');
}

function gitStatus() {
  const result = spawnSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' });
  if (result.error?.code === 'ENOENT') return null;
  if (result.status !== 0) throw new Error('Unable to verify Git worktree');
  return result.stdout;
}

export function parseStatusPaths(status) {
  if (status === null) return null;
  return new Set(status.split(/\r?\n/).filter(Boolean).map(line => line.slice(3).split(' -> ').at(-1)));
}

function isExpectedReleasePath(path) {
  return path === 'package.json' ||
    path === 'package-lock.json' ||
    path === 'src/entries/youtube.user.js' ||
    path === 'src/entries/twitch.user.js' ||
    path === 'dist/youtube-volume-slider.user.js' ||
    path === 'dist/twitch-volume-slider.user.js';
}

export function assertOnlyExpectedNewChanges(beforeStatus, afterStatus) {
  const before = parseStatusPaths(beforeStatus);
  const after = parseStatusPaths(afterStatus);
  if (before === null || after === null) return;
  const unexpected = [...after].filter(path => !before.has(path) && !isExpectedReleasePath(path));
  if (unexpected.length) throw new Error(`Release changed unexpected paths: ${unexpected.join(', ')}`);
}

export async function snapshotFiles(files) {
  return new Map(await Promise.all(files.map(async file => [
    file,
    await readFile(file).catch(error => error.code === 'ENOENT' ? null : Promise.reject(error))
  ])));
}

export async function restoreReleaseState(snapshots) {
  for (const [file, contents] of snapshots) {
    if (contents === null) await rm(file, { force: true });
    else await writeFile(file, contents);
  }
}

export function isReleaseTitleHeading(line, version) {
  return line === `# Volume Sliders v${version}` || line === `# Volume Sliders ${version}`;
}

function updateEntryMetadata(source, version) {
  return source
    .replace(/^(\/\/ @name\s+.*?)(?:\s+\d+(?:\.\d+)*)?$/m, (_, name) => name.replace(/\s+\d+(?:\.\d+)*$/, ''))
    .replace(/^\/\/ @version\s+.*$/m, `// @version      ${version}`);
}

async function preflight(version) {
  const notesFile = resolve(root, `release-notes/${version}.md`);
  const notes = await readFile(notesFile, 'utf8').catch(() => {
    throw new Error(`Missing release notes: release-notes/${version}.md`);
  });
  const firstNotesLine = notes.split(/\r?\n/u).find(line => line.trim().length > 0)?.trim();
  if (isReleaseTitleHeading(firstNotesLine, version)) {
    throw new Error(`release-notes/${version}.md should not start with the GitHub Release title; start with the first content section instead`);
  }
  const packageFile = resolve(root, 'package.json');
  const packageSource = await readFile(packageFile, 'utf8');
  const packageData = JSON.parse(packageSource);
  if (!/^\d+(?:\.\d+)*$/.test(packageData.version)) throw new Error('package.json has a non-numeric version');
  const lockFile = resolve(root, 'package-lock.json');
  const lockSource = await readFile(lockFile, 'utf8').catch(error => error.code === 'ENOENT' ? null : Promise.reject(error));
  const lockData = lockSource ? JSON.parse(lockSource) : null;

  const entries = [];
  for (const platform of platforms) {
    const file = fileURLToPath(entryPath(platform));
    const source = await readFile(file, 'utf8');
    const current = parseMetadata(source).fields.get('version')?.[0];
    if (current !== packageData.version) throw new Error(`${platform}: entry version does not match package.json`);
    entries.push({ platform, file, source });
  }
  return { notes, packageFile, packageSource, packageData, lockFile, lockData, entries, beforeStatus: gitStatus() };
}

export async function runRelease(version) {
  if (!version || !/^\d+(?:\.\d+)*$/.test(version)) throw new Error('Usage: npm run release -- <numeric-version>');
  const state = await preflight(version);
  const ownedFiles = [
    state.packageFile,
    ...(state.lockData ? [state.lockFile] : []),
    ...state.entries.map(entry => entry.file),
    ...platforms.map(platform => fileURLToPath(distPath(platform)))
  ];
  const snapshots = await snapshotFiles(ownedFiles);

  try {
    state.packageData.version = version;
    await writeFile(state.packageFile, `${JSON.stringify(state.packageData, null, 2)}\n`);
    if (state.lockData) {
      state.lockData.version = version;
      if (state.lockData.packages?.['']) state.lockData.packages[''].version = version;
      await writeFile(state.lockFile, `${JSON.stringify(state.lockData, null, 2)}\n`);
    }
    for (const entry of state.entries) {
      await writeFile(entry.file, updateEntryMetadata(entry.source, version));
    }

    runNode('scripts/build.mjs');
    runNode('scripts/validate-metadata.mjs');
    runNode('scripts/check-syntax.mjs');
    runNodeTests();
    runNode('scripts/verify-generated.mjs');
    runNode('scripts/security-scan.mjs');
    runNode('scripts/browser-checks.mjs');
    runNode('scripts/verify-release.mjs', [version]);
    assertOnlyExpectedNewChanges(state.beforeStatus, gitStatus());
    console.log(`release ${version} prepared and verified`);
  } catch (error) {
    await restoreReleaseState(snapshots);
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(releaseScriptPath)) {
  const releaseArgs = process.argv.slice(2).filter(argument => argument !== '--');
  if (releaseArgs.length !== 1) throw new Error('Usage: npm run release -- <numeric-version>');
  await runRelease(releaseArgs[0]);
}
