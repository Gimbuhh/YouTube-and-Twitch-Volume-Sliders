import { spawn, spawnSync } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { launchChromeServer, launchFirefoxServer } from '../tests/helpers/browser.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const selected = process.argv[2] || 'all';
if (!['all', 'chrome', 'firefox'].includes(selected)) {
  throw new Error('Usage: node scripts/browser-checks.mjs [all|chrome|firefox]');
}

const CHROME_UI_ARGS = ['--disable-background-networking', '--disable-component-update', '--no-first-run'];
const CHROME_AUDIO_ARGS = ['--autoplay-policy=no-user-gesture-required', '--disable-background-networking', '--mute-audio'];

// Real-time audio suites stay capped at one concurrent job per browser engine
// so CPU bursts do not trigger false continuity/dropout failures, while UI and
// offline suites run concurrently across the remaining worker slots.
// Each suite carries a rough duration weight (seconds) for longest-first
// scheduling so slow suites start immediately rather than tail-dragging.
const SUITES = {
  chrome: [
    { args: ['normalization.mjs', '--platform=youtube'], server: 'chromeAudio', lane: 'ui', weight: 36 },
    { args: ['normalization.mjs', '--platform=twitch'], server: 'chromeAudio', lane: 'ui', weight: 36 },
    { args: ['native-audio-startup.mjs'], server: 'chromeAudio', lane: 'chrome-audio', weight: 25 },
    { args: ['pill-interactions.mjs'], server: 'chromeUi', lane: 'ui', weight: 20 },
    { args: ['normalization-icon.mjs'], server: 'chromeUi', lane: 'ui', weight: 18 },
    { args: ['smoke.mjs'], server: 'chromeUi', lane: 'ui', weight: 15 },
    { args: ['native-audio-transitions.mjs'], server: 'chromeAudio', lane: 'chrome-audio', weight: 13 },
    { args: ['native-audio-resume.mjs'], server: 'chromeAudio', lane: 'chrome-audio', weight: 12 },
    { args: ['player-tooltips.mjs'], server: 'chromeUi', lane: 'ui', weight: 10 },
    { args: ['audio-ownership.mjs'], server: 'chromeAudio', lane: 'ui', weight: 9 },
    { args: ['mute-feedback.mjs'], server: 'chromeUi', lane: 'ui', weight: 4 },
    { args: ['volume-numbers.mjs'], server: 'chromeUi', lane: 'ui', weight: 2 },
    { args: ['native-gain-graph.mjs'], server: 'chromeAudio', lane: 'ui', weight: 2 }
  ],
  firefox: [
    { args: ['firefox.mjs'], server: 'firefox', lane: 'firefox-audio', weight: 26 },
    { args: ['pill-interactions.mjs', '--firefox'], server: 'firefox', lane: 'ui', weight: 20 },
    { args: ['native-audio-transitions.mjs', '--firefox'], server: 'firefox', lane: 'firefox-audio', weight: 13 },
    { args: ['audio-ownership.mjs', '--firefox'], server: 'firefox', lane: 'ui', weight: 10 },
    { args: ['player-tooltips.mjs', '--firefox'], server: 'firefox', lane: 'ui', weight: 8 },
    { args: ['mute-feedback.mjs', '--firefox'], server: 'firefox', lane: 'ui', weight: 5 },
    { args: ['native-audio-resume.mjs', '--firefox'], server: 'firefox', lane: 'firefox-audio', weight: 4 },
    { args: ['volume-numbers.mjs', '--firefox'], server: 'firefox', lane: 'ui', weight: 2 },
    { args: ['native-gain-graph.mjs', '--firefox'], server: 'firefox', lane: 'ui', weight: 2 }
  ]
};

function resolveConcurrency() {
  const envValue = process.env.VOLUME_SLIDER_BROWSER_JOBS;
  if (envValue !== undefined && envValue !== '') {
    const parsed = Number.parseInt(envValue, 10);
    if (!Number.isInteger(parsed) || parsed < 1) {
      throw new Error(`VOLUME_SLIDER_BROWSER_JOBS must be a positive integer (received ${JSON.stringify(envValue)})`);
    }
    return parsed;
  }
  const cpus = availableParallelism();
  // Do not share the virtual audio device with another Firefox suite on CI.
  if (process.env.CI && selected === 'firefox') return 1;
  if (process.env.CI) return Math.min(2, Math.max(1, cpus));
  return Math.min(6, Math.max(1, cpus - 2));
}

const runChrome = selected === 'all' || selected === 'chrome';
const runFirefox = selected === 'all' || selected === 'firefox';

if (runChrome) {
  const ffmpeg = spawnSync(process.env.VOLUME_SLIDER_FFMPEG || 'ffmpeg', ['-version'], { windowsHide: true, stdio: 'ignore' });
  if (ffmpeg.error || ffmpeg.status !== 0) {
    throw new Error('Chrome startup tests require FFmpeg on PATH or VOLUME_SLIDER_FFMPEG pointing to its executable');
  }
}

const jobs = [];
if (runChrome) jobs.push(...SUITES.chrome.map((suite) => ({ browser: 'chrome', ...suite })));
if (runFirefox) jobs.push(...SUITES.firefox.map((suite) => ({ browser: 'firefox', ...suite })));
jobs.sort((a, b) => b.weight - a.weight);

const maxConcurrency = Math.min(resolveConcurrency(), jobs.length);
const allServers = [];
const idleServers = { chromeUi: [], chromeAudio: [], firefox: [] };
const activeChildren = new Set();

function terminateActiveChildren() {
  for (const child of activeChildren) {
    try { child.kill('SIGTERM'); } catch { /* ignore already-exited child */ }
  }
}

async function closeServers() {
  await Promise.allSettled(allServers.map((server) => server.close()));
}

function runSuite(job, env) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [`tests/browser/${job.args[0]}`, ...job.args.slice(1)], {
      cwd: root,
      env,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    activeChildren.add(child);
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    child.on('error', (error) => {
      activeChildren.delete(child);
      reject(error);
    });
    child.on('close', (code, signal) => {
      activeChildren.delete(child);
      resolve({
        job,
        code,
        signal,
        output,
        durationMs: Date.now() - startedAt
      });
    });
  });
}

const onSignal = (signal) => {
  terminateActiveChildren();
  closeServers().finally(() => process.exit(signal === 'SIGINT' ? 130 : 143));
};
process.once('SIGINT', onSignal);
process.once('SIGTERM', onSignal);

// Each active suite checks out its own browser server exclusively so sibling
// suites never steal OS focus (e.g., native <select>:open pickers) while still
// reusing launched browsers across sequential jobs.
const serverCounts = {
  chromeUi: runChrome ? Math.min(maxConcurrency, selected === 'chrome' ? 3 : 2) : 0,
  chromeAudio: runChrome ? Math.min(maxConcurrency, 3) : 0,
  firefox: runFirefox ? Math.min(maxConcurrency, selected === 'firefox' ? 3 : 2) : 0
};

const startedAll = Date.now();
try {
  const pending = [...jobs];
  let failure = null;

  // On macOS, Chrome renders native <select> pickers via AppKit NSMenu, which
  // macOS dismisses quickly if sibling browser processes activate or contend
  // for CPU, or if WebSocket proxying delays key events. Run smoke.mjs first
  // with a direct Chrome launch, then run all remaining suites in parallel
  // across the shared browser server pool.
  const darwinSmokeIndex = process.platform === 'darwin'
    ? pending.findIndex((item) => item.browser === 'chrome' && item.args[0] === 'smoke.mjs')
    : -1;
  if (darwinSmokeIndex !== -1) {
    const [smokeJob] = pending.splice(darwinSmokeIndex, 1);
    const env = { ...process.env };
    delete env.VOLUME_SLIDER_CHROME_WS;
    delete env.VOLUME_SLIDER_FIREFOX_WS;
    const result = await runSuite(smokeJob, env);
    const seconds = (result.durationMs / 1000).toFixed(1);
    if (result.code === 0 && !result.signal) {
      console.log(`Browser verification: chrome / smoke.mjs (${seconds}s)`);
      if (result.output.trim()) process.stdout.write(result.output);
    } else {
      failure = result;
      console.error(`Browser verification FAILED: chrome / smoke.mjs (${seconds}s, exit ${result.code ?? result.signal})`);
      if (result.output.trim()) process.stderr.write(result.output);
    }
  }

  if (!failure) {
    const launches = [];
    for (let i = 0; i < serverCounts.chromeUi; i += 1) {
      launches.push(launchChromeServer(CHROME_UI_ARGS).then((server) => {
        allServers.push(server);
        idleServers.chromeUi.push(server);
      }));
    }
    for (let i = 0; i < serverCounts.chromeAudio; i += 1) {
      launches.push(launchChromeServer(CHROME_AUDIO_ARGS).then((server) => {
        allServers.push(server);
        idleServers.chromeAudio.push(server);
      }));
    }
    for (let i = 0; i < serverCounts.firefox; i += 1) {
      launches.push(launchFirefoxServer().then((server) => {
        allServers.push(server);
        idleServers.firefox.push(server);
      }));
    }
    await Promise.all(launches);

    const activeAudioLanes = new Set();
    let running = 0;

    await new Promise((resolve, reject) => {
      const schedule = () => {
        if (failure) {
          if (running === 0) resolve();
          return;
        }
        if (pending.length === 0 && running === 0) {
          resolve();
          return;
        }
        while (running < maxConcurrency && pending.length > 0) {
          const nextIndex = pending.findIndex((item) =>
            idleServers[item.server].length > 0 &&
            (item.lane === 'ui' || !activeAudioLanes.has(item.lane))
          );
          if (nextIndex === -1) break;
          const [job] = pending.splice(nextIndex, 1);
          const server = idleServers[job.server].pop();
          running += 1;
          if (job.lane !== 'ui') activeAudioLanes.add(job.lane);

          const env = { ...process.env };
          delete env.VOLUME_SLIDER_CHROME_WS;
          delete env.VOLUME_SLIDER_FIREFOX_WS;
          if (job.browser === 'chrome') env.VOLUME_SLIDER_CHROME_WS = server.wsEndpoint();
          // Firefox real-time suites open a fresh browser process. A prior
          // suite's audio graph can outlive its context on newer Firefox builds.
          else if (job.lane !== 'firefox-audio') env.VOLUME_SLIDER_FIREFOX_WS = server.wsEndpoint();

          runSuite(job, env).then((result) => {
            running -= 1;
            idleServers[job.server].push(server);
            if (job.lane !== 'ui') activeAudioLanes.delete(job.lane);

            const label = `${job.browser} / ${job.args.join(' ')}`;
            const seconds = (result.durationMs / 1000).toFixed(1);
            if (result.code === 0 && !result.signal) {
              console.log(`Browser verification: ${label} (${seconds}s)`);
              if (result.output.trim()) process.stdout.write(result.output);
            } else if (!failure) {
              failure = result;
              console.error(`Browser verification FAILED: ${label} (${seconds}s, exit ${result.code ?? result.signal})`);
              if (result.output.trim()) process.stderr.write(result.output);
              terminateActiveChildren();
            }
            schedule();
          }).catch((error) => {
            running -= 1;
            idleServers[job.server].push(server);
            if (job.lane !== 'ui') activeAudioLanes.delete(job.lane);
            if (!failure) {
              failure = { error };
              terminateActiveChildren();
            }
            reject(error);
          });
        }
      };
      schedule();
    });
  }

  if (failure) {
    if (failure.error) throw failure.error;
    process.exitCode = failure.code ?? 1;
  } else {
    const totalSeconds = ((Date.now() - startedAll) / 1000).toFixed(1);
    console.log(`Selected browser suites passed in ${totalSeconds}s (jobs=${maxConcurrency}); no browser checks were skipped`);
  }
} finally {
  process.removeListener('SIGINT', onSignal);
  process.removeListener('SIGTERM', onSignal);
  terminateActiveChildren();
  await closeServers();
}
