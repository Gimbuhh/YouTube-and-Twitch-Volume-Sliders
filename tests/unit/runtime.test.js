import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRuntime } from '../helpers/runtime.js';

test('runtime teardown disconnects observers that were restarted after disconnect', async t => {
  const runtime = createRuntime();
  t.after(() => runtime.close());
  let deliveries = 0;
  const observer = new runtime.window.MutationObserver(() => deliveries++);
  observer.observe(runtime.document.body, { attributes: true });
  runtime.document.body.setAttribute('data-first', '1');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(deliveries, 1, 'the real observer delivers mutations before teardown');

  observer.disconnect();
  observer.observe(runtime.document.body, { attributes: true });
  runtime.document.body.setAttribute('data-after-restart', '1');
  runtime.close();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(deliveries, 1, 'closing the runtime cancels pending restarted-observer callbacks');
});

test('runtime helper automatically closes leaked runtimes when a test fails', () => {
  const helperUrl = new URL('../helpers/runtime.js', import.meta.url).href;
  const script = `
    import test from 'node:test';
    import { createRuntime } from ${JSON.stringify(helperUrl)};
    test('leaks an open interval and throws', () => {
      const runtime = createRuntime();
      runtime.window.setInterval(() => {}, 10);
      throw new Error('intentional failure before close');
    });
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
    timeout: 5000
  });
  assert.equal(result.error, undefined, 'failing test process must exit promptly instead of timing out');
  assert.equal(result.status, 1);
  assert.match(result.stdout + result.stderr, /intentional failure before close/);
});
