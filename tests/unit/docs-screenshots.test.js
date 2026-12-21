import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('documentation slider screenshots share one sharp, consistently sized frame', async () => {
  for (const platform of ['youtube', 'twitch']) {
    for (const style of ['expanded', 'classic']) {
      const file = `demo-${platform}-volume-slider-${style}.png`;
      const png = await readFile(new URL(`../../docs/images/${file}`, import.meta.url));
      assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a', file);
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1728, 240], file);
    }
  }
});
