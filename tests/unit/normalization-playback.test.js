import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { createAudiblePlayback } from '../../src/shared/normalization-playback.js';
import { createRuntime } from '../helpers/runtime.js';
import { mockAudioCapture } from '../helpers/audio.js';

test('generated worklet stops startup messages within the first measured block at every sample rate', async t => {
  const runtime = createRuntime();
  const video = runtime.document.createElement('video');
  runtime.document.body.append(video);
  mockAudioCapture(runtime.window, video);
  let module;
  runtime.window.Blob = Blob;
  runtime.window.URL.createObjectURL = blob => { module = blob; return 'blob:meter-test'; };
  const playback = createAudiblePlayback({ window: runtime.window, video, selected: .3,
    onMetrics() {}, onFailure: error => assert.fail(error) });
  t.after(async () => { await playback.dispose(); runtime.close(); });
  await playback.ready;
  await playback.startAnalysis();
  const code = await module.text();

  for (const sampleRate of [44100, 48000, 96000]) for (const size of [128, 4096]) {
    const messages = [];
    let Processor;
    runInNewContext(code, { sampleRate, registerProcessor: (_, value) => { Processor = value; },
      AudioWorkletProcessor: class { constructor() { this.port = { postMessage: value => messages.push(value) }; } } });
    const processor = new Processor(), samples = new Float32Array(size).fill(.1);
    const silence = new Float32Array(size);
    for (let offset = 0; offset < sampleRate; offset += size) processor.process([[silence, silence]]);
    assert.ok(messages.length >= 20, 'silent programme frames still reach the watchdog');
    assert.ok(messages.every(value => value.rawPower === 0 && value.attackPower == null));
    messages.length = 0;
    for (let offset = 0; offset < sampleRate * .2; offset += size) processor.process([[samples, samples]]);
    const first = messages.findIndex(value => value.rawPower >= 1e-9 && value.power >= 1e-9);
    assert.ok(first > 0, `${sampleRate}/${size}: startup and programme measurements required`);
    assert.ok(messages.slice(0, first).some(value => value.attackPower > 0));
    assert.equal(messages.slice(first + 1).filter(value => value.attackPower != null).length, 0,
      `${sampleRate}/${size}: stale startup callback survived the first programme frame`);
    processor.port.onmessage();
    assert.equal(processor.process([[samples, samples]]), false, 'stopped worklet must terminate');
  }
});

test('pausing during initial activation retains protected output and resumes the same source', async t => {
  const runtime = createRuntime();
  const video = runtime.document.createElement('video'); runtime.document.body.append(video);
  const audio = mockAudioCapture(runtime.window, video), BaseContext = runtime.window.AudioContext, failures = [];
  let finish;
  runtime.window.AudioContext = class extends BaseContext {
    constructor() { super(); this.state = 'suspended'; }
    resume() { return new Promise(resolve => { finish = () => { this.state = 'running'; resolve(); }; }); }
  };
  const playback = createAudiblePlayback({ window: runtime.window, video, selected: .3, onMetrics() {}, onFailure: error => failures.push(error) });
  t.after(async () => { await playback.dispose(); runtime.close(); });
  audio.paused = true;
  playback.setState({ selected: .3, muted: false, paused: true });
  finish(); await playback.ready;
  await playback.startAnalysis();
  assert.deepEqual(failures, []);
  assert.equal(playback.connected, true);
  assert.equal(playback.context.state, 'suspended');
  assert.equal(playback.context.sources.size, 1);
  playback.context.resume = BaseContext.prototype.resume;
  audio.paused = false; video.dispatchEvent(new runtime.window.Event('play'));
  playback.setState({ selected: .3, muted: false, paused: false });
  await playback.resume();
  assert.equal(playback.running, true);
  assert.equal(playback.context.sources.size, 1);
});

test('opening and retiring output survive a renderer batch when baseLatency is zero', async t => {
  const runtime=createRuntime(), video=runtime.document.createElement('video');runtime.document.body.append(video);
  mockAudioCapture(runtime.window,video);
  const BaseContext=runtime.window.AudioContext, gains=[];
  runtime.window.AudioContext=class extends BaseContext {
    constructor(){super();this.baseLatency=0;this.outputLatency=.04;}
    createGain(){const node=super.createGain();gains.push(node);return node;}
  };
  const playback=createAudiblePlayback({window:runtime.window,video,selected:.3,onMetrics(){},onFailure:error=>assert.fail(error)});
  t.after(async()=>{await playback.dispose();runtime.close();});
  await playback.ready;
  const gate=gains[0], ramps=[], ramp=gate.gain.linearRampToValueAtTime.bind(gate.gain);
  gate.gain.linearRampToValueAtTime=(value,time)=>{ramps.push({value,time});ramp(value,time);};
  let requested=playback.context.currentTime;
  playback.setState({selected:.3,muted:false,paused:false});
  assert.ok(ramps[0].time>=requested+.045,'opening fade must reach a future render batch');
  requested=playback.context.currentTime;
  const disposed=playback.dispose();
  assert.equal(ramps[1].value,0);
  assert.ok(ramps[1].time>=requested+.045,'retiring fade must reach a future render batch');
  assert.ok(playback.context.sources.get(video).connections.size>0,'routing must survive until the fade renders');
  await disposed;
});

test('resuming keeps output silent until its opening fade despite an unrendered pause', async t => {
  const runtime = createRuntime(), video = runtime.document.createElement('video'); runtime.document.body.append(video);
  const audio = mockAudioCapture(runtime.window, video), BaseContext = runtime.window.AudioContext, gains = [];
  runtime.window.AudioContext = class extends BaseContext {
    constructor() { super(); this.outputLatency = .04; }
    createGain() { const node = super.createGain(); gains.push(node); return node; }
  };
  const playback = createAudiblePlayback({ window: runtime.window, video, selected: .3,
    onMetrics() {}, onFailure: error => assert.fail(error) });
  t.after(async () => { await playback.dispose(); runtime.close(); });
  await playback.ready;
  playback.setState({ selected: .3, muted: false, paused: false });
  // A frozen audio clock and pending zero model pause reaching the page before
  // the audio renderer. Cancelling that zero must not leave the old open gate.
  const parameter = gains[0].gain;
  let events = [];
  parameter.cancelScheduledValues = at => { events = events.filter(event => event.at < at); };
  parameter.setValueAtTime = (value, at) => { events.push({ value, at }); };
  parameter.linearRampToValueAtTime = (value, at) => { events.push({ value, at, ramp: true }); };
  function renderedGain(at) {
    let previous = { value: 1, at: 1 };
    for (const event of events) {
      if (event.at > at) return event.ramp
        ? previous.value + (event.value - previous.value) * (at - previous.at) / (event.at - previous.at)
        : previous.value;
      previous = event;
    }
    return previous.value;
  }
  Object.defineProperty(playback.context, 'currentTime', { configurable: true, writable: true, value: 1 });
  audio.paused = true;
  playback.setState({ selected: .3, muted: false, paused: true });
  assert.equal(playback.context.state, 'running', 'the closing fade must render before suspension');
  audio.paused = false;
  playback.setState({ selected: .3, muted: false, paused: false });
  assert.equal(renderedGain(1.02), 0, 'retained PCM must stay silent before the opening fade');
  assert.ok(Math.abs(renderedGain(1.0425) - .5) < 1e-9, 'output must fade in smoothly');
  assert.equal(renderedGain(1.05), 1, 'the fade must restore audible output');
  playback.context.currentTime = 2;
  await new Promise(resolve => setTimeout(resolve, 5));
  delete playback.context.currentTime;
});

test('worklet analysis caches addModule per AudioContext across playback sessions', async t => {
  const runtime = createRuntime();
  const video = runtime.document.createElement('video');
  runtime.document.body.append(video);
  mockAudioCapture(runtime.window, video);
  delete runtime.window.MediaStreamTrackProcessor;

  let addModuleCalls = 0;
  let createdNodes = 0;
  const BaseContext = runtime.window.AudioContext;
  runtime.window.AudioContext = class extends BaseContext {
    constructor() {
      super();
      this.audioWorklet = {
        async addModule() {
          addModuleCalls += 1;
        }
      };
    }
  };
  runtime.window.AudioWorkletNode = class {
    constructor() {
      createdNodes += 1;
      this.port = { onmessage: null, postMessage() {}, close() {} };
    }
    disconnect() {}
  };
  runtime.window.URL.createObjectURL = () => 'blob:meter-worklet';
  runtime.window.URL.revokeObjectURL = () => {};
  t.after(() => runtime.close());

  const first = createAudiblePlayback({
    window: runtime.window, video, selected: .3,
    onMetrics() {}, onFailure: error => assert.fail(error)
  });
  await first.ready;
  await first.startAnalysis();
  await first.dispose();

  const second = createAudiblePlayback({
    window: runtime.window, video, selected: .3,
    onMetrics() {}, onFailure: error => assert.fail(error)
  });
  await second.ready;
  await second.startAnalysis();
  await second.dispose();

  assert.equal(addModuleCalls, 1, 'audioWorklet.addModule must only register once per AudioContext');
  assert.equal(createdNodes, 2, 'each playback session creates its own AudioWorkletNode');
});

test('older Firefox playback reports unknown output latency without calling the unsafe getter', async t => {
  const runtime = createRuntime();
  Object.defineProperty(runtime.window.navigator, 'userAgent', { value: 'Mozilla/5.0 Gecko/20100101 Firefox/162.0' });
  const video = runtime.document.createElement('video'); runtime.document.body.append(video);
  const audio = mockAudioCapture(runtime.window, video), BaseContext = runtime.window.AudioContext;
  let reads = 0, metrics;
  runtime.window.AudioContext = class extends BaseContext {
    get outputLatency() { reads++; throw new Error('unsafe Firefox latency getter'); }
  };
  const playback = createAudiblePlayback({ window: runtime.window, video, selected: .3,
    onMetrics(value) { metrics = value; }, onFailure: error => assert.fail(error) });
  t.after(async () => { await playback.dispose(); runtime.close(); });
  await playback.ready; await playback.startAnalysis();
  audio.nodes[0].port.onmessage({ data: { rawPower: .01, power: .02, duration: .05 } });
  assert.equal(metrics.outputLatencyMs, null);
  playback.setState({ selected: .3, muted: false, paused: false });
  playback.setState({ selected: .3, muted: false, paused: true });
  await playback.dispose();
  assert.equal(reads, 0, 'neither metrics nor transition scheduling may query the unsafe getter');
});
