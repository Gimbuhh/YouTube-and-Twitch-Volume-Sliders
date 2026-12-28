import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLookaheadGain, programmeCommands, renderRefined, NORMALIZATION_PROFILE } from '../../scripts/normalization-reference.mjs';
import { createProgrammeState } from '../../src/shared/normalization-gain.js';

function tone(rate, seconds, amplitude) {
  const audio = new Float32Array(Math.round(rate * seconds) * 2);
  for (let i = 0; i < audio.length / 2; i++) {
    audio[i * 2] = amplitude * Math.sin(2 * Math.PI * 997 * i / rate);
    audio[i * 2 + 1] = -.5 * audio[i * 2];
  }
  return audio;
}

function meanPower(audio, rate, start, seconds) {
  let energy = 0, count = 0;
  for (let i = Math.floor(start * rate) * 2; i < Math.floor((start + seconds) * rate) * 2; i++) {
    energy += audio[i] ** 2;
    count++;
  }
  return 10 * Math.log10(energy / count);
}

for (const rate of [44100, 48000, 96000]) {
  test(`reference lookahead contains impulses at seven onset phases at ${rate} Hz`, () => {
    for (const phaseMs of [0, 1, 3, 5, 9, 13, 19]) {
      const ceiling = .3 * 10 ** (NORMALIZATION_PROFILE.peakDb / 20);
      const stage = createLookaheadGain({ rate, ceiling });
      const frames = rate / 2, impulse = Math.floor(rate * (.2 + phaseMs / 1000));
      let count = 0, peak = 0, stereoError = 0;
      for (let i = 0; i < frames + stage.delay; i++) {
        let value = i < frames ? .04 * Math.sin(2 * Math.PI * 997 * i / rate) : 0;
        if (i === impulse) value = 1.15;
        const output = stage.push(value, -.5 * value, .3);
        if (!output) continue;
        assert.ok(Number.isFinite(output[0]) && Number.isFinite(output[1]));
        peak = Math.max(peak, Math.abs(output[0]), Math.abs(output[1]));
        stereoError = Math.max(stereoError, Math.abs(output[1] + .5 * output[0]));
        count++;
      }
      assert.equal(stage.delay, Math.round(rate * .02));
      assert.equal(count, frames);
      assert.ok(peak <= ceiling + 1e-7);
      assert.ok(stereoError < 1e-6);
      assert.equal(stage.stats.emergencyCuts, 0);
    }
  });
}

test('reference defaults match the selected profile and reject an invalid peak ceiling', () => {
  const audio = tone(48000, 1, .05), { commands } = programmeCommands(audio);
  const implicit = renderRefined(audio, commands);
  const explicit = renderRefined(audio, commands, NORMALIZATION_PROFILE);
  assert.ok(implicit.output.every(Number.isFinite));
  assert.deepEqual(implicit.output, explicit.output);
  assert.throws(() => createLookaheadGain({ ceiling: NaN }), RangeError);
});

test('reference zero volume stays silent with finite diagnostics', () => {
  const audio = tone(48000, 1, .05), { commands } = programmeCommands(audio, 48000, 0);
  const result = renderRefined(audio, commands, { selected: 0 });
  assert.ok(result.output.every(value => value === 0));
  assert.ok(Object.values(result.stats).every(Number.isFinite));
  assert.equal(result.stats.emergencyCuts, 0);
});

test('reference recovers after a brief loud event without the former transient controller', () => {
  const rate = 48000, audio = tone(rate, 14, .05);
  for (let i = rate * 8; i < rate * 8.3; i++) {
    audio[i * 2] = Math.sin(2 * Math.PI * 997 * i / rate);
    audio[i * 2 + 1] = -.5 * audio[i * 2];
  }
  const { output } = renderRefined(audio, programmeCommands(audio).commands);
  const established = meanPower(output, rate, 7, .5);
  assert.ok(meanPower(output, rate, 9.3, .15) - established > -.5);
  assert.ok(Math.abs(meanPower(output, rate, 9.8, .15) - established) < .5);
});

test('reference keeps silence protected and opens meaningful audio without a prolonged fade', () => {
  const rate = 48000;
  for (const amplitude of [0, 1e-6]) {
    const audio = new Float32Array(rate * 2).fill(amplitude);
    const { commands } = programmeCommands(audio);
    assert.ok(commands.every(value => value === 0));
    assert.ok(renderRefined(audio, commands).output.every(value => value === 0));
  }
  const audio = tone(rate, 2, .1);
  audio.fill(1e-6, 0, rate / 4 * 2);
  const { output } = renderRefined(audio, programmeCommands(audio).commands);
  const initial = meanPower(output, rate, .4, .1), established = meanPower(output, rate, 1.5, .1);
  assert.ok(initial - established > -3);
});

test('reference leaves an unrestricted steady tone unchanged after its opening fade', () => {
  const rate = 48000, audio = tone(rate, 2, .08), stage = createLookaheadGain();
  let seen = 0, error = 0;
  for (let i = 0; i < rate * 2 + stage.delay; i++) {
    const left = i < rate * 2 ? audio[i * 2] : 0;
    const output = stage.push(left, -.5 * left, .3);
    if (!output) continue;
    if (seen > rate / 10 && seen < rate * 2) error = Math.max(error, Math.abs(output[0] - audio[seen * 2] * .3));
    seen++;
  }
  assert.ok(error < 1e-8);
});

test('both standalone userscripts contain only the current native normalizer', () => {
  for (const platform of ['youtube', 'twitch']) {
    const script = readFileSync(new URL(`../../dist/${platform}-volume-slider.user.js`, import.meta.url), 'utf8');
    assert.match(script, /createNativeGainGraph/);
    assert.doesNotMatch(script, /createLookaheadGain|createLufsGainController|createStreamingProcessor|createBufferSource|LOCAL TEST|local lookahead test|Local lookahead/);
  }
});
test('programme gain leaves transient attenuation to the native renderer', () => {
  const state = createProgrammeState(.3);
  state.frame({ power:.01, rawPower:.01, momentaryPower:.01, duration:.05 });
  const programme = state.getProgrammeGain();
  state.short(1);
  assert.equal(state.getProgrammeGain(), programme);
  state.setSelected(1);
  assert.ok(state.getProgrammeGain() <= 1);
  state.setSelected(0);
  assert.equal(state.getProgrammeGain(), 0);
});

test('programme matching confirms quieter material and recovers from a sustained loud passage within fourteen seconds', () => {
  const state = createProgrammeState(.3), target = 10 ** ((NORMALIZATION_PROFILE.targetLufs + .691) / 10);
  const feed = (seconds, power) => { for (let i = 0; i < seconds * 20; i++) state.frame({ power, rawPower: power, duration: .05 }); };
  feed(8, target);
  const established = state.getProgrammeGain();
  feed(1.2, target * 10 ** (12 / 10));
  assert.ok(20 * Math.log10(state.getProgrammeGain() / established) < -11);
  feed(3, target);
  assert.ok(20 * Math.log10(state.getProgrammeGain() / established) < -10, 'word gaps must not trigger rapid recovery');
  feed(11, target);
  assert.ok(20 * Math.log10(state.getProgrammeGain() / established) > -1);
});

test('brief loud events and silence do not pump the programme gain', () => {
  const state = createProgrammeState(.3), target = 10 ** ((NORMALIZATION_PROFILE.targetLufs + .691) / 10);
  const feed = (seconds, power) => { for (let i = 0; i < seconds * 20; i++) state.frame({ power, rawPower: power, duration: .05 }); };
  feed(8, target);
  for (let i = 0; i < 8; i++) { feed(.3, target * 16); feed(.7, target); }
  assert.equal(state.getProgrammeGain(), 1, 'brief peaks belong to the native limiter');
  feed(4, target * 16);
  const held = state.getProgrammeGain();
  feed(30, 0);
  assert.equal(state.getProgrammeGain(), held, 'silence must not relax protection');
  feed(.05, target * 16);
  assert.equal(state.getProgrammeGain(), held);
  feed(20, target / 100);
  assert.ok(state.getProgrammeGain() <= 10 ** (6 / 20));
});

for (const rate of [44100, 48000, 96000]) {
  test(`a brief burst after silence leaves no lasting volume dip at ${rate} Hz`, () => {
    const audio = tone(rate, 17, .05);
    audio.fill(0, rate * 20, rate * 28);
    audio.set(tone(rate, .05, .75), rate * 28);
    const { output, stats } = renderRefined(audio, programmeCommands(audio, rate).commands, { rate });
    const baseline = meanPower(output, rate, 9.5, .2);
    assert.ok(meanPower(output, rate, 15.05, .2) > baseline - 3);
    assert.ok(Math.abs(meanPower(output, rate, 16, .2) - baseline) < .5);
    assert.equal(stats.emergencyCuts, 0);
    assert.ok(stats.maxSamplePeak <= .3 * 10 ** (NORMALIZATION_PROFILE.peakDb / 20) + 1e-7);
  });
}

test('repeated isolated bursts cut immediately and release only during active frames', () => {
  const state = createProgrammeState(.3);
  const feed = (frames, power) => {
    for (let i = 0; i < frames; i++) state.frame({ power, rawPower: power, duration: .05 });
    return state.getProgrammeGain();
  };
  const baseline = feed(200, .005);
  for (let i = 0; i < 3; i++) {
    feed(80, 0);
    const cut = feed(1, .5);
    assert.ok(cut < .2);
    assert.equal(feed(80, 1e-6), cut);
    const first = feed(1, .005);
    assert.ok(20 * Math.log10(first / cut) <= 1.201);
    assert.ok(feed(30, .005) > baseline * .95);
  }
});

test('sustained cuts recover sooner while silence and brief quiet gaps preserve protection', () => {
  const state = createProgrammeState(.3);
  const feed = (frames, power) => {
    for (let i = 0; i < frames; i++) state.frame({ power, rawPower: power, duration: .05 });
    return 20 * Math.log10(state.getProgrammeGain());
  };
  feed(200, .005);
  feed(80, 0);
  assert.ok(feed(40, .5) < -14);
  const held = feed(50, .005);
  assert.ok(held < -12);
  assert.equal(feed(80, 0), held);
  assert.ok(feed(50, .005) > -7);
  assert.ok(feed(60, .005) > -1);
});

test('the temporary limit releases smoothly across the end of the sparse history window', () => {
  const state = createProgrammeState(.3);
  const frame = power => {
    state.frame({ power, rawPower: power, duration: .05 });
    return state.getProgrammeGain();
  };
  for (let i = 0; i < 200; i++) frame(.005);
  for (let i = 0; i < 80; i++) frame(0);
  let previous = frame(1);
  for (let i = 0; i < 40; i++) {
    const next = frame(.01);
    assert.ok(20 * Math.log10(next / previous) <= 1.201);
    previous = next;
  }
  assert.ok(previous > 1);
});

test('short speech peaks do not restart recovery, while a returning loud passage still cancels it', () => {
  const state = createProgrammeState(.3), loud = .16, quiet = .01;
  const feed = power => {
    state.frame({ power, rawPower: power, duration: .05 });
    return 20 * Math.log10(state.getProgrammeGain());
  };
  for (let i = 0; i < 200; i++) feed(loud);
  const held = feed(loud);
  let gain;
  // One peak every 500 ms reaches the old loud level, as speech syllables do.
  for (let i = 0; i < 160; i++) gain = feed(i % 10 === 9 ? loud : quiet);
  assert.ok(gain > held + 7, `recovered only ${gain - held} dB`);

  // Follow the same recovered signal back into a sustained loud passage.
  for (let i = 0; i < 20; i++) gain = feed(loud);
  assert.ok(Math.abs(gain - held) < .1, 'loud material restores the original attenuation within one second');
  for (let i = 0; i < 40; i++) {
    assert.ok(Math.abs(feed(loud) - held) < .1, 'the cut holds while loud audio continues');
  }

  const mixed = createProgrammeState(.3);
  const mix = power => {
    mixed.frame({ power, rawPower: power, duration: .05 });
    return 20 * Math.log10(mixed.getProgrammeGain());
  };
  for (let i = 0; i < 200; i++) mix(loud);
  const start = mix(loud);
  for (let i = 0; i < 400; i++) gain = mix(i % 40 < 20 ? quiet : loud);
  assert.ok(Math.abs(gain - start) < 1, 'alternating loud passages keep protection');
});

test('returning loud audio stops accelerated recovery before the rolling reference catches up', () => {
  const state = createProgrammeState(.3);
  const feed = power => state.frame({ power, rawPower: power, duration: .05 });
  const gainDb = () => 20 * Math.log10(state.getProgrammeGain());
  for (let i = 0; i < 200; i++) feed(.16);
  const held = gainDb();
  for (let i = 0; i < 110; i++) feed(i % 10 === 9 ? .16 : .01);
  assert.ok(gainDb() > held + 4 && gainDb() < -3, 'recovery is underway');
  for (let i = 0; i < 5; i++) feed(.16);
  const afterQuarterSecond = gainDb();
  for (let i = 0; i < 8; i++) feed(.16);
  assert.ok(gainDb() - afterQuarterSecond < .6, 'fast recovery stops within 250 ms');
  for (let i = 0; i < 7; i++) feed(.16);
  assert.ok(Math.abs(gainDb() - held) < .1);
});
