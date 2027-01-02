import { createLufsMeter } from './lufs-meter.js';
import { createProgrammeState, MIN_STARTUP_POWER } from './normalization-gain.js';
import { createNativeGainGraph } from './normalization-graph.js';
import { acquireMediaOutput, mediaTransitionTime, readOutputLatency, waitForMediaRender } from './normalization-output.js';

const registeredWorkletModules = new WeakMap();

function ensureMeterWorkletModule(window, context) {
  let pending = registeredWorkletModules.get(context);
  if (pending) return pending;

  const code = `const createLufsMeter=${createLufsMeter.toString()};
registerProcessor('tm-native-graph-meter', class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.meter = createLufsMeter(sampleRate);
    this.send = frame => {
      this.port.postMessage(frame);
      if (frame.rawPower >= ${MIN_STARTUP_POWER} && frame.power >= ${MIN_STARTUP_POWER}) this.measured = true;
    };
    this.short = power => {
      if (!this.measured && power >= ${MIN_STARTUP_POWER}) this.port.postMessage({ attackPower: power });
    };
    this.port.onmessage = () => { this.stopped = true; };
  }
  process(inputs) {
    if (this.stopped) return false;
    try {
      this.meter.process(inputs[0] || [], this.send, this.measured ? undefined : this.short);
      return true;
    } catch (error) {
      this.port.postMessage({ failed: true, message: error.message });
      return false;
    }
  }
});`;
  const url = window.URL.createObjectURL(new window.Blob([code], { type: 'application/javascript' }));
  pending = Promise.resolve()
    .then(() => context.audioWorklet.addModule(url))
    .catch((error) => {
      if (registeredWorkletModules.get(context) === pending) {
        registeredWorkletModules.delete(context);
      }
      throw error;
    })
    .finally(() => {
      window.URL.revokeObjectURL(url);
    });
  registeredWorkletModules.set(context, pending);
  return pending;
}

// Native nodes process the player's own audio. Captured AudioData and worklets
// are interchangeable analysis inputs, never playback renderers.
export function createAudiblePlayback({ window, video, selected, onMetrics, onFailure }) {
  const output = acquireMediaOutput(window, video, {
    onPause: () => owned.setState({ selected, muted: video.muted, paused: true })
  });
  const { context } = output;
  let gate, graph, disposal, analysis, silenced;
  const programme = createProgrammeState(selected);
  let stopped = false;
  let connected = false;
  let node = null;
  let reader = null;
  let muted = true;
  let paused = video.paused;
  let meterBackend = 'starting';
  let rate = 0;
  let samples = 0;
  let hasFrame = false;
  let lastReport = -Infinity, selectionAt = -Infinity;
  let reading;

  function updateGain() {
    graph?.setGain(programme.getProgrammeGain());
  }

  function short(power) {
    if (stopped || hasFrame || power < MIN_STARTUP_POWER) return;
    programme.short(power);
    updateGain();
  }

  function frame(value) {
    if (stopped) return;
    programme.frame(value);
    updateGain();
    if (value.rawPower >= MIN_STARTUP_POWER && value.power >= MIN_STARTUP_POWER) hasFrame = true;
    const now = window.performance.now();
    // Give the 5 ms ramp time to settle. Keep sending watchdog frames
    // during long drags, even when no new reading is ready to display.
    const settled = now - selectionAt >= 25;
    const percent = Math.round(selected * 100);
    const freshSelection = settled && reading?.selected !== percent;
    if (!freshSelection && now - lastReport < 100) return;
    lastReport = now;
    if (settled || !reading) reading = { selected: percent, gain: graph.readGain() };
    const outputLatency = readOutputLatency(window, context);
    onMetrics({
      ...reading,
      samples,
      delayMs: graph.lookaheadMs,
      backend: 'native graph',
      meterBackend,
      baseLatencyMs: (context.baseLatency || 0) * 1000,
      outputLatencyMs: outputLatency === null ? null : outputLatency * 1000
    });
  }

  const owned = {
    context,
    backend: 'native graph',
    get connected() { return connected; },
    get analyzing() { return !!analysis; },
    get running() { return !stopped && !!analysis && context.state === 'running'; },
    startAnalysis(track) {
      if (stopped) return Promise.resolve();
      return analysis ||= (async () => {
        let native = false;
        if (window.MediaStreamTrackProcessor) {
          try {
            nativeAnalysis(track);
            native = true;
          } catch {
            /* Some browsers expose video-only native processors. */
          }
        }
        if (!native) await workletAnalysis();
      })().catch(fail);
    },
    setState(next) {
      if (stopped) return;
      if (selected !== next.selected) {
        selectionAt = window.performance.now();
        selected = next.selected;
        programme.setSelected(selected);
        graph?.setSelected(selected);
        updateGain();
      }
      paused = next.paused;
      const silent = next.muted || paused || selected === 0;
      if (gate && muted !== silent) {
        muted = silent;
        const now = context.currentTime;
        const value = gate.gain.value;
        gate.gain.cancelScheduledValues(now);
        if (silent) {
          gate.gain.setValueAtTime(value, now);
          gate.gain.linearRampToValueAtTime(0, now + .005);
          // Render the closed gate before freezing the context. Otherwise its
          // last nonzero block can reappear at the beginning of the next play.
          silenced = waitForMediaRender(window, context, mediaTransitionTime(window, context) + .005 + 128 / context.sampleRate);
        } else {
          // A quick play can cancel an unrendered pause: keep its zero now as
          // well as at the future opening fade, without releasing retained PCM.
          silenced = null;
          const at = mediaTransitionTime(window, context);
          gate.gain.setValueAtTime(0, now);
          gate.gain.setValueAtTime(0, at);
          gate.gain.linearRampToValueAtTime(1, at + .005);
        }
      }
      output.setPaused(paused, silenced);
    },
    resume() {
      return output.resume();
    },
    dispose() {
      if (stopped) return disposal;
      stopped = true;
      if (!gate) {
        disposal = Promise.resolve(output.restore());
        return disposal;
      }
      const at = mediaTransitionTime(window, context);
      gate.gain.cancelScheduledValues(at);
      gate.gain.setValueAtTime(gate.gain.value, at);
      gate.gain.linearRampToValueAtTime(0, at + .005);
      reader?.cancel().catch(() => {});
      if (node) {
        node.port.onmessage = null;
        node.onprocessorerror = null;
        node.port.postMessage('stop');
        node.disconnect();
        node.port.close();
      }
      // The lookahead buffer retains the outgoing samples while this short
      // fade renders. Disconnecting now would truncate that waveform and click.
      const silenced = waitForMediaRender(window, context, at + .005 + 128 / context.sampleRate).then(() => {
        video.volume = 0;
        // Native element volume is delivered to the renderer asynchronously.
        // Use the audio clock, which can advance in batches on Chromium.
        return waitForMediaRender(window, context, context.currentTime + (context.baseLatency || 0) + 256 / context.sampleRate);
      });
      disposal = output.restore(silenced).then(() => {
        graph?.dispose();
        gate.disconnect();
      });
      return disposal;
    }
  };

  function fail(error) {
    if (!stopped) {
      owned.dispose();
      onFailure(error);
    }
  }

  function nativeAnalysis(track) {
    reader = new window.MediaStreamTrackProcessor({ track, maxBufferSize: 8 }).readable.getReader();
    meterBackend = 'native frames';
    (async () => {
      let meter;
      let planes = [];
      let input = [];
      try {
        while (!stopped) {
          const { value: data, done } = await reader.read();
          if (done) break;
          try {
            if (stopped || paused || context.state !== 'running') continue;
            if (!meter || rate !== data.sampleRate) {
              rate = data.sampleRate;
              meter = createLufsMeter(rate);
            }
            const count = data.numberOfFrames;
            if (planes.length !== data.numberOfChannels || planes[0]?.length !== count) {
              planes = Array.from({ length: data.numberOfChannels }, () => new Float32Array(count));
              input = planes.length === 1
                ? [planes[0], planes[0]]
                : planes.length === 2
                  ? planes
                  : Array.from({ length: 2 }, () => new Float32Array(count));
            }
            for (let channel = 0; channel < planes.length; channel++) {
              data.copyTo(planes[channel], { planeIndex: channel, format: 'f32-planar' });
            }
            // Mono/stereo can use the decoded planes directly. Surround input
            // retains the native graph's explicit stereo speaker downmix.
            const channels = planes.length;
            if (channels > 2) {
              for (let i = 0; i < count; i++) {
                input[0][i] = channels === 4
                  ? .5 * (planes[0][i] + planes[2][i])
                  : planes[0][i] + Math.SQRT1_2 * (planes[2][i] + (channels >= 5 ? planes[channels - 2][i] : 0));
                input[1][i] = channels === 4
                  ? .5 * (planes[1][i] + planes[3][i])
                  : planes[1][i] + Math.SQRT1_2 * (planes[2][i] + (channels >= 5 ? planes[channels - 1][i] : 0));
              }
            }
            samples += count;
            meter.process(input, frame, hasFrame ? undefined : short);
          } finally {
            data.close();
          }
        }
        if (!stopped) fail(new Error('Audio analysis ended'));
      } catch (error) {
        fail(error);
      } finally {
        reader?.releaseLock();
      }
    })();
  }

  async function workletAnalysis() {
    if (!context.audioWorklet || !window.AudioWorkletNode) {
      throw new Error('No supported audio analysis input');
    }
    await ensureMeterWorkletModule(window, context);
    if (stopped) return;
    node = new window.AudioWorkletNode(context, 'tm-native-graph-meter', {
      numberOfInputs: 1,
      numberOfOutputs: 0,
      channelCount: 2,
      channelCountMode: 'explicit',
      channelInterpretation: 'speakers'
    });
    meterBackend = 'audio worklet';
    rate = context.sampleRate;
    node.port.onmessage = ({ data }) => {
      if (stopped || paused) return;
      if (data.failed) fail(new Error(data.message));
      else if (data.attackPower != null) short(data.attackPower);
      else {
        samples += Math.round(data.duration * rate);
        frame(data);
      }
    };
    node.onprocessorerror = () => fail(new Error('Audio analysis failed'));
    output.source.connect(node);
  }

  owned.ready = (async () => {
    await owned.resume();
    if (stopped) return;
    gate = context.createGain();
    gate.gain.value = 0;
    gate.connect(context.destination);
    graph = createNativeGainGraph(context, { selected });
    graph.output.connect(gate);
    output.connect(graph.input);
    connected = true;
  })().catch(fail);

  return owned;
}
