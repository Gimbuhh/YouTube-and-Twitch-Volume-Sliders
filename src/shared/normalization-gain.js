// Programme matching shared by the native renderer and offline comparisons.
export const MIN_STARTUP_POWER = 1e-9;
export const NORMALIZATION_PROFILE = Object.freeze({
  targetLufs: -18, energyHeadroomLu: 3, lookaheadMs: 20, attackMs: 1,
  releaseMs: 180, holdMs: 20, riseDbPerSecond: 24, peakDb: -10,
  temporaryWindowMs: 800, referenceDecayLuPerSecond: 6,
  programmeRecoveryMs: 700, recoveryConfirmationMs: 3000
});

export function createProgrammeState(selected = .3, energyHeadroomLu = NORMALIZATION_PROFILE.energyHeadroomLu) {
  const history = [];
  const ordered = [];
  const targetPower = 10 ** ((NORMALIZATION_PROFILE.targetLufs + .691) / 10);
  const energyCeiling = targetPower * 10 ** (energyHeadroomLu / 10);
  const maxBoostGain = 10 ** (6 / 20);
  const quieterRatio = 10 ** (-1 / 10);
  let startupGain = 0, waiting = true, programmeGain = 1, temporaryLimit = Infinity;
  let time = 0, referenceHold = 0, lowerDuration = 0, historyDuration = 0;

  function insertOrdered(entry) {
    let low = 0, high = ordered.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (ordered[mid].power <= entry.power) low = mid + 1;
      else high = mid;
    }
    ordered.splice(low, 0, entry);
  }
  return {
    setSelected(value) { selected = Math.max(0, Math.min(1, value)); },
    getProgrammeGain() { return selected <= 0 ? 0 : Math.min(waiting ? startupGain : programmeGain, temporaryLimit, 1 / selected); },
    frame(frame) {
      // Decoded AAC noise at -123 dBFS is not a meaningful first measurement.
      if (waiting && (frame.rawPower < MIN_STARTUP_POWER || frame.power < MIN_STARTUP_POWER)) return;
      waiting = false; time += frame.duration;
      while (history.length && history[0].time <= time - 3) {
        const expired = history.shift();
        historyDuration = Math.max(0, historyDuration - expired.duration);
        const index = ordered.indexOf(expired);
        if (index !== -1) ordered.splice(index, 1);
      }
      // Silence must not relax the held reference or invite a boost.
      if (frame.rawPower < .0001 || frame.power <= 0) return;
      const entry = { time, power: frame.power, duration: frame.duration };
      history.push(entry);
      historyDuration += entry.duration;
      insertOrdered(entry);
      const duration = historyDuration;
      let cumulative = 0, reference = 0;
      for (const item of ordered) {
        cumulative += item.duration;
        if (cumulative >= duration * .65) { reference = item.power; break; }
      }
      // Count quieter frames while the old loud passage ages out. Require
      // both sustained evidence and a lower percentile before recovering.
      const threshold = referenceHold * quieterRatio;
      // Speech has short peaks, so louder frames drain the count at twice the
      // rate instead of clearing it. The cap lets a returning loud passage
      // cancel recovery quickly.
      const confirmation = NORMALIZATION_PROFILE.recoveryConfirmationMs / 1000;
      lowerDuration = frame.power < threshold
        ? Math.min(confirmation + .5, lowerDuration + frame.duration)
        : Math.max(0, lowerDuration - 2 * frame.duration);
      const recovering = lowerDuration >= confirmation
        && reference < threshold;
      const releasingCut = recovering && referenceHold > targetPower;
      const decay = releasingCut ? NORMALIZATION_PROFILE.referenceDecayLuPerSecond : .5;
      referenceHold *= 10 ** (-decay * frame.duration / 10);
      if (releasingCut) referenceHold = Math.max(targetPower, referenceHold);
      if (duration >= 1) referenceHold = Math.max(referenceHold, reference);
      reference = Math.max(reference, referenceHold);
      let desired = Math.min(1 / selected, maxBoostGain, Math.max(.1, Math.sqrt(targetPower / reference)));
      if (!referenceHold) desired = Math.min(1, desired);
      // After a gap, protect against the first burst immediately without
      // letting a single loud frame replace the established listening level.
      const provisional = referenceHold > 0 && duration < NORMALIZATION_PROFILE.temporaryWindowMs / 1000;
      if (provisional || temporaryLimit < Infinity) {
        const rise = 10 ** (NORMALIZATION_PROFILE.riseDbPerSecond * frame.duration / 20);
        temporaryLimit = Math.min(desired, temporaryLimit * rise);
        if (temporaryLimit >= programmeGain) temporaryLimit = Infinity;
      }
      if (provisional) return;

      if (desired < programmeGain) {
        programmeGain = desired;
        return;
      }
      // Faster recovery only removes attenuation. Boost stays conservative.
      if (recovering && programmeGain < .99) desired = Math.min(1, desired);
      const recovery = time < 3 ? .9 : recovering && desired <= 1
        ? NORMALIZATION_PROFILE.programmeRecoveryMs / 1000 : 3;
      const blend = 1 - Math.exp(-frame.duration / recovery);
      programmeGain *= (desired / programmeGain) ** blend;
    },
    short(power) {
      // Lookahead protects playback; only startup needs this earlier measurement.
      if (waiting && power >= MIN_STARTUP_POWER) startupGain = Math.min(1, Math.sqrt(energyCeiling / power));
    }
  };
}
