import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { entryPath, parseMetadata, platforms } from './lib.mjs';
import { preflightRelease } from './release-preflight.mjs';

const version = process.argv[2];
if (!version || !/^\d+(?:\.\d+)*$/.test(version)) {
  throw new Error('Usage: node scripts/verify-release.mjs <version>');
}

const root = fileURLToPath(new URL('../', import.meta.url));
const pkg = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
const preflight = await preflightRelease({ root, tag: `v${version}`, packageVersion: pkg.version });

for (const platform of platforms) {
  const entryVersion = parseMetadata(await readFile(entryPath(platform), 'utf8')).fields.get('version')?.[0];
  if (entryVersion !== version) {
    throw new Error(`${platform}: entry version ${entryVersion || 'missing'} does not match ${version}`);
  }
  console.log(`${platform}: ${preflight.expectedHashes[platform]}`);
}
console.log(`release ${version} verified`);
