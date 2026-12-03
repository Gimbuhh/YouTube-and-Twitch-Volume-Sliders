export const clampVolume = (value) => Math.min(100, Math.max(0, Number(value) || 0));
export const VOLUME_STEPS = [1, 2, 5, 10];

export function normalizeVolumeStep(value) {
  const step = Number(value);
  return VOLUME_STEPS.includes(step) ? step : null;
}

export function snapToStep(value, step) {
  const normalizedStep = normalizeVolumeStep(step) || 1;
  return clampVolume(Math.round(clampVolume(value) / normalizedStep) * normalizedStep);
}

export function stepVolume(value, direction, step) {
  const current = clampVolume(value);
  const normalizedStep = normalizeVolumeStep(step) || 1;
  if (direction > 0) {
    return clampVolume((Math.floor(current / normalizedStep) + 1) * normalizedStep);
  }
  if (direction < 0) {
    return clampVolume((Math.ceil(current / normalizedStep) - 1) * normalizedStep);
  }
  return current;
}

export function getVolumeTickInterval(step) {
  const normalizedStep = normalizeVolumeStep(step) || 1;
  // A tick for every 1% stop becomes a solid-looking stripe on compact sliders.
  // All coarser modes can show every valid snapped position without losing clarity.
  return normalizedStep === 1 ? 10 : normalizedStep;
}

export function createVolumePersistence({ window, storage, storageKey, debounceMs, getVolumeStep }) {
  let saveTimer = 0;
  let scheduledVolume = 0;
  let sessionVolume = null;
  let hasUnsavedSessionVolume = false;

  function getSavedVolume() {
    if (hasUnsavedSessionVolume) return sessionVolume;
    if (!storage?.getItem) return sessionVolume;
    try {
      const saved = storage.getItem(storageKey);
      if (saved === null || saved === undefined) {
        sessionVolume = null;
        return null;
      }
      const value = Math.min(100, Math.max(0, Number.parseInt(saved, 10)));
      if (Number.isNaN(value)) {
        sessionVolume = null;
        return null;
      }
      sessionVolume = value;
      return value;
    } catch {
      return sessionVolume;
    }
  }

  function readSteppedSliderValue(slider) {
    const value = snapToStep(slider.value, getVolumeStep());
    slider.value = String(value);
    return value;
  }

  function saveVolume(value) {
    const rounded = Math.round(clampVolume(value));
    sessionVolume = rounded;
    hasUnsavedSessionVolume = true;
    try {
      if (!storage?.setItem) return;
      storage.setItem(storageKey, String(rounded));
      hasUnsavedSessionVolume = false;
    } catch { /* retain in-memory fallback for this session */ }
  }

  function cancelScheduledSaveVolume() {
    if (!saveTimer) return;
    window.clearTimeout(saveTimer);
    saveTimer = 0;
  }

  function scheduleSaveVolume(value) {
    cancelScheduledSaveVolume();
    scheduledVolume = value;
    saveTimer = window.setTimeout(flushScheduledSaveVolume, debounceMs);
  }

  function flushScheduledSaveVolume() {
    if (!saveTimer) return;
    cancelScheduledSaveVolume();
    saveVolume(scheduledVolume);
  }

  return { getSavedVolume, readSteppedSliderValue, saveVolume, scheduleSaveVolume, cancelScheduledSaveVolume, flushScheduledSaveVolume };
}

export function createMutePersistence({ storage, storageKey }) {
  let sessionMute = null;
  let hasUnsavedSessionMute = false;

  function readSavedMute() {
    if (hasUnsavedSessionMute) return sessionMute;
    if (!storage?.getItem) return sessionMute;
    try {
      const saved = storage.getItem(storageKey);
      if (saved === 'true') { sessionMute = true; return true; }
      if (saved === 'false') { sessionMute = false; return false; }
      sessionMute = null;
      return null;
    } catch {
      return sessionMute;
    }
  }

  function saveMute(muted) {
    const next = !!muted;
    sessionMute = next;
    hasUnsavedSessionMute = true;
    try {
      if (!storage?.setItem) return;
      storage.setItem(storageKey, next ? 'true' : 'false');
      hasUnsavedSessionMute = false;
    } catch { /* retain in-memory fallback for this session */ }
  }

  return { readSavedMute, saveMute };
}
