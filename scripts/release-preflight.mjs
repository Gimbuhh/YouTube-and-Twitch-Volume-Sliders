import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseMetadata } from './lib.mjs';

const VERSION_PATTERN = /^\d+\.\d+(?:\.\d+)?$/;

export function parseReleaseTag(tag) {
  if (typeof tag !== 'string' || !tag.startsWith('v')) throw new Error('Release tag must start with v');
  const version = tag.slice(1);
  if (!VERSION_PATTERN.test(version)) throw new Error('Release tag has an unsupported version');
  return version;
}

export function buildReleasePaths(version) {
  if (!VERSION_PATTERN.test(version)) throw new Error('Unsafe release version');
  return {
    youtubeAsset: path.posix.join('dist', 'youtube-volume-slider.user.js'),
    twitchAsset: path.posix.join('dist', 'twitch-volume-slider.user.js'),
    notesFile: path.posix.join('release-notes', `${version}.md`)
  };
}

export async function preflightRelease({ root, tag, packageVersion }) {
  const version = parseReleaseTag(tag);
  if (packageVersion !== version) throw new Error(`Tag ${tag} does not match package ${packageVersion}`);
  const paths = buildReleasePaths(version);
  const absolute = Object.fromEntries(
    Object.entries(paths).map(([key, value]) => [key, path.resolve(root, ...value.split('/'))])
  );
  for (const file of Object.values(absolute)) {
    const info = await stat(file);
    if (!info.isFile()) throw new Error(`Expected a file: ${file}`);
  }

  const expectedHashes = {};
  for (const platform of ['youtube', 'twitch']) {
    const bytes = await readFile(absolute[`${platform}Asset`]);
    const artifactVersion = parseMetadata(bytes.toString('utf8')).fields.get('version')?.[0];
    if (artifactVersion !== version) {
      throw new Error(`${platform} dist version ${artifactVersion || 'missing'} does not match tag ${tag}`);
    }
    expectedHashes[platform] = createHash('sha256').update(bytes).digest('hex').toUpperCase();
  }
  return { version, tag, ...paths, expectedHashes };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [tag] = process.argv.slice(2);
  const root = process.cwd();
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  process.stdout.write(`${JSON.stringify(await preflightRelease({ root, tag, packageVersion: pkg.version }))}\n`);
}
