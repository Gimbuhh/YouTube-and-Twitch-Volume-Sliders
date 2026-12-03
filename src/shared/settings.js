import { normalizeVolumeStep } from './volume.js';

const MODES = ['off', 'on', 'replace-native'];
const LOCATIONS = ['controls', 'video'];
const APPEARANCES = ['new', 'classic'];

const normalizeChoice = (value, choices) => (choices.includes(value) ? value : null);

function normalizeClampedPercent(value, min, max, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}

export function normalizeBooleanSetting(value) {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return null;
}

export const normalizeVolumeSliderMode = (mode) => normalizeChoice(mode, MODES);
export const normalizeSliderLocation = (location) => normalizeChoice(location, LOCATIONS);
export const normalizeVolumeAppearance = (appearance) => normalizeChoice(appearance, APPEARANCES);
export const normalizeOpacityPercent = (value, fallback) => normalizeClampedPercent(value, 0, 100, fallback);
export const normalizeOverlaySizePercent = (value, fallback) => normalizeClampedPercent(value, 100, 200, fallback);
export const normalizeSliderThicknessPercent = (value, fallback) => normalizeClampedPercent(value, 25, 125, fallback);

const CLASSIC_LABEL_STYLE = {
  left: '36px', top: '50%', width: '58px', height: 'auto',
  overflow: 'visible', clipPath: 'none', transform: 'translateY(-50%)', whiteSpace: 'nowrap'
};
const NEW_LABEL_STYLE = {
  left: '0', top: '0', width: '1px', height: '1px',
  overflow: 'hidden', clipPath: 'inset(50%)', transform: 'none', whiteSpace: 'nowrap'
};

export function createVolumeSettings({
  document,
  window: hostWindow = document?.defaultView,
  storage,
  userSettings,
  keys,
  legacyCleanupKeys = [],
  defaults,
  overlayId,
  onPlacementChanged,
  onModeChanged,
  onNormalizationChanged = () => {},
  onExternalChange = () => {},
  clearExpandedHold,
  setOverlayExpanded,
  collapseOverlayIfIdle,
  ensureOverlay
}) {
  const sessionValues = new Map();
  const pendingSizeFrames = new WeakSet();

  for (const legacyKey of legacyCleanupKeys) {
    try { storage?.removeItem?.(legacyKey); } catch { /* ignore blocked storage */ }
  }

  const read = (key) => {
    const cached = sessionValues.get(key);
    // Unsaved choices own this session; stale storage must not revert them.
    if (cached?.unsaved) return cached.value;
    try {
      const value = storage.getItem(key);
      sessionValues.set(key, { value, unsaved: false });
      return value;
    } catch {
      return cached?.value ?? null;
    }
  };

  const write = (key, value) => {
    const cached = { value, unsaved: true };
    sessionValues.set(key, cached);
    try {
      if (value === null) storage.removeItem(key);
      else storage.setItem(key, value);
      cached.unsaved = false;
    } catch { /* keep the choice, including resets, for this session */ }
  };

  const remove = (key) => write(key, null);
  const getOverlay = () => ensureOverlay?.() || document.getElementById(overlayId);
  const getExistingOverlay = () => document.getElementById(overlayId);
  const syncOverlayTicks = (overlay) => overlay?.querySelector?.('.tm-slider-ticks')?._tmSliderTicksSync?.();

  const readChoice = (override, storageKey, normalize, fallback) =>
    normalize(override) || normalize(read(storageKey)) || fallback;
  const readBool = (override, storageKey) =>
    normalizeBooleanSetting(override) ?? (read(storageKey) === 'true');
  const readPercent = (override, storageKey, normalize, fallback) =>
    normalize(override !== 'saved' ? override : read(storageKey), fallback);

  // Core setting getters
  const getVolumeSliderMode = () => readChoice(userSettings.volumeSliderMode, keys.mode, normalizeVolumeSliderMode, 'on');
  const getSliderLocation = () => readChoice(userSettings.sliderLocation, keys.location, normalizeSliderLocation, 'controls');
  const isSliderOnVideo = () => getSliderLocation() === 'video';
  const getVolumeAppearance = () => readChoice(userSettings.volumeAppearance, keys.appearance, normalizeVolumeAppearance, 'new');
  const isNormalizationEnabled = () => readBool(userSettings.normalizeVolume, keys.normalization);
  const isAlwaysExpandedEnabled = () => readBool(userSettings.alwaysExpanded, keys.expanded);
  const isOverlayEnabled = () => getVolumeSliderMode() !== 'off';
  const isNativeVolumeReplacementEnabled = () => getVolumeSliderMode() === 'replace-native';

  function getVolumeStep() {
    const override = normalizeVolumeStep(userSettings.volumeStep);
    if (override) return override;
    const legacyOverride = normalizeBooleanSetting(userSettings.snapToFive);
    if (legacyOverride !== null) return legacyOverride ? 5 : 1;
    const savedStep = normalizeVolumeStep(read(keys.step));
    if (savedStep) return savedStep;
    return normalizeBooleanSetting(read(keys.legacySnap)) === true ? 5 : 1;
  }

  const getSavedOverlayOpacityPercent = (focused) => readPercent(
    focused ? userSettings.overlayOpacityFocused : userSettings.overlayOpacityUnfocused,
    focused ? keys.activeOpacity : keys.idleOpacity,
    normalizeOpacityPercent,
    focused ? defaults.activeOpacity : defaults.idleOpacity
  );

  const getSavedOverlaySizePercent = () => readPercent(
    userSettings.overlaySize, keys.overlaySize, normalizeOverlaySizePercent, defaults.overlaySize
  );

  const getSavedSliderThicknessPercent = () => readPercent(
    userSettings.sliderThickness, keys.sliderThickness, normalizeSliderThicknessPercent, defaults.sliderThickness
  );

  // Overlay UI updaters
  function updateOverlayAppearance(overlay) {
    if (!overlay) return;
    const appearance = getVolumeAppearance();
    const classic = appearance === 'classic';
    overlay.dataset.tmAppearance = appearance;
    overlay.classList.toggle('tm-volume-appearance-classic', classic);
    overlay.classList.toggle('tm-volume-appearance-new', !classic);

    const topRow = overlay.querySelector?.('.tm-volume-top-row');
    if (topRow) topRow.style.width = classic ? '96px' : '50px';

    const arcTrack = overlay.querySelector?.('.tm-volume-arc-track');
    if (arcTrack) {
      arcTrack.setAttribute('r', classic ? '13' : '14.5');
      arcTrack.setAttribute('stroke-width', classic ? '4' : '3');
      if (classic) {
        arcTrack.setAttribute('stroke-dasharray', '100 100');
        arcTrack.setAttribute('pathLength', '100');
      } else {
        arcTrack.removeAttribute('stroke-dasharray');
        arcTrack.removeAttribute('pathLength');
      }
    }

    const arc = overlay.querySelector?.('.tm-volume-arc');
    if (arc) {
      arc.setAttribute('r', classic ? '13' : '14.5');
      arc.setAttribute('stroke-width', classic ? '4' : '3');
    }

    const label = overlay.querySelector?.('#tm-volume-slider-value');
    if (label) Object.assign(label.style, classic ? CLASSIC_LABEL_STYLE : NEW_LABEL_STYLE);
  }

  function updateVolumeStepUi(overlay) {
    if (!overlay) return;
    const slider = overlay.querySelector?.('#tm-volume-slider-range');
    if (slider) slider.dataset.tmVolumeStep = String(getVolumeStep());
    overlay.querySelector?.('.tm-slider-ticks')?._tmSliderTicksPopulate?.();
  }

  function updateOverlaySize(overlay) {
    if (!overlay) return;
    const scale = isSliderOnVideo() ? getSavedOverlaySizePercent() / 100 : 1;
    overlay.style.setProperty('--tm-overlay-scale', String(scale));
    syncOverlayTicks(overlay);
    const view = overlay.ownerDocument?.defaultView;
    if (view?.requestAnimationFrame && !pendingSizeFrames.has(overlay)) {
      pendingSizeFrames.add(overlay);
      view.requestAnimationFrame(() => {
        pendingSizeFrames.delete(overlay);
        if (overlay.isConnected) syncOverlayTicks(overlay);
      });
    }
  }

  function isOverlayInteractionFocused(overlay) {
    return overlay?.dataset.tmOptionsPreview === 'thickness' ||
      overlay?.dataset.tmOptionsPreview === 'size' ||
      overlay?.dataset.tmOptionsPreview === 'opacity-active' ||
      overlay?.dataset.tmDragging === 'true' ||
      overlay?.dataset.tmHovering === 'true' ||
      overlay?.matches?.(':hover') ||
      (overlay?.contains?.(document.activeElement) && document.activeElement.matches(':focus-visible'));
  }

  function updateOverlayOpacity(overlay) {
    if (!overlay) return;
    overlay.style.opacity = isSliderOnVideo()
      ? String(getSavedOverlayOpacityPercent(isOverlayInteractionFocused(overlay)) / 100)
      : '1';
    updateOverlaySize(overlay);
  }

  function updateSliderThickness(overlay) {
    if (!overlay) return;
    const trackPx = getSavedSliderThicknessPercent() * 0.11;
    const thumbPx = Math.min(28, Math.max(14, trackPx * 2));
    const thickness = `${trackPx.toFixed(2)}px`;
    const thumbSize = `${thumbPx.toFixed(2)}px`;
    overlay.style.setProperty('--tm-visual-track-h', thickness);
    overlay.style.setProperty('--tm-thumb-size', thumbSize);
    overlay.querySelectorAll?.('.tm-volume-slider-row').forEach((row) => {
      row.style.setProperty('--tm-visual-track-h', thickness);
      row.style.setProperty('--tm-thumb-size', thumbSize);
    });
    syncOverlayTicks(overlay);
  }

  // Setting writers & resetters
  function setVolumeSliderMode(mode) {
    const normalized = normalizeVolumeSliderMode(mode) || 'on';
    write(keys.mode, normalized);
    onModeChanged(normalized);
  }

  function setSliderLocation(location) {
    write(keys.location, normalizeSliderLocation(location) || 'controls');
    onPlacementChanged();
  }

  function setVolumeAppearance(appearance) {
    write(keys.appearance, normalizeVolumeAppearance(appearance) || 'new');
    updateOverlayAppearance(getOverlay());
  }

  function setVolumeStep(step) {
    write(keys.step, String(normalizeVolumeStep(step) || 1));
    if (keys.legacySnap) remove(keys.legacySnap);
    updateVolumeStepUi(getOverlay());
  }

  function setNormalizationEnabled(enabled) {
    write(keys.normalization, enabled ? 'true' : 'false');
    onNormalizationChanged();
  }

  function applyExpandedSetting(overlay) {
    if (!overlay) return;
    clearExpandedHold?.(overlay);
    if (isAlwaysExpandedEnabled()) setOverlayExpanded?.(overlay, true);
    else collapseOverlayIfIdle?.(overlay);
  }

  function setAlwaysExpandedEnabled(enabled) {
    write(keys.expanded, enabled ? 'true' : 'false');
    applyExpandedSetting(getOverlay());
  }

  function setSavedOverlayOpacityPercent(focused, value) {
    const fallback = focused ? defaults.activeOpacity : defaults.idleOpacity;
    write(focused ? keys.activeOpacity : keys.idleOpacity, String(normalizeOpacityPercent(value, fallback)));
    updateOverlayOpacity(getOverlay());
  }

  function resetSavedOverlayOpacityPercent(focused) {
    remove(focused ? keys.activeOpacity : keys.idleOpacity);
    updateOverlayOpacity(getOverlay());
  }

  function setSavedOverlaySizePercent(value) {
    write(keys.overlaySize, String(normalizeOverlaySizePercent(value, defaults.overlaySize)));
    updateOverlaySize(getOverlay());
  }

  function resetSavedOverlaySizePercent() {
    remove(keys.overlaySize);
    updateOverlaySize(getOverlay());
  }

  function setSavedSliderThicknessPercent(value) {
    write(keys.sliderThickness, String(normalizeSliderThicknessPercent(value, defaults.sliderThickness)));
    updateSliderThickness(getOverlay());
  }

  function resetSavedSliderThicknessPercent() {
    remove(keys.sliderThickness);
    updateSliderThickness(getOverlay());
  }

  // Live preview helpers
  function restoreOverlayPreview(overlay) {
    if (!overlay) return;
    delete overlay.dataset.tmOptionsPreview;
    if (isAlwaysExpandedEnabled()) setOverlayExpanded(overlay, true, true);
    else collapseOverlayIfIdle(overlay);
    updateOverlayOpacity(overlay);
  }

  function beginExpandedSliderPreview(kind) {
    const overlay = getOverlay();
    if (!overlay || isAlwaysExpandedEnabled()) return;
    overlay.dataset.tmOptionsPreview = kind;
    clearExpandedHold(overlay);
    setOverlayExpanded(overlay, true, true);
    updateOverlayOpacity(overlay);
  }

  function endExpandedSliderPreview(kind) {
    const overlay = getExistingOverlay();
    if (overlay?.dataset.tmOptionsPreview !== kind) return;
    restoreOverlayPreview(overlay);
  }

  function beginOpacitySliderPreview(focused) {
    const overlay = getOverlay();
    if (!overlay) return;
    overlay.dataset.tmOptionsPreview = focused ? 'opacity-active' : 'opacity-idle';
    clearExpandedHold(overlay);
    setOverlayExpanded(overlay, focused, true, focused ? {} : { ignoreAlwaysExpanded: true });
    updateOverlayOpacity(overlay);
  }

  function endOpacitySliderPreview() {
    const overlay = getExistingOverlay();
    if (!overlay?.dataset.tmOptionsPreview?.startsWith('opacity-')) return;
    restoreOverlayPreview(overlay);
  }

  // Cross-tab storage sync
  const watchedKeys = new Set(Object.values(keys).filter(Boolean));
  const syncRules = [
    [[keys.mode], () => onModeChanged?.(getVolumeSliderMode())],
    [[keys.location], () => onPlacementChanged?.()],
    [[keys.appearance], () => updateOverlayAppearance(getExistingOverlay())],
    [[keys.step, keys.legacySnap], () => updateVolumeStepUi(getExistingOverlay())],
    [[keys.expanded], () => applyExpandedSetting(getExistingOverlay())],
    [[keys.idleOpacity, keys.activeOpacity], () => updateOverlayOpacity(getExistingOverlay())],
    [[keys.overlaySize], () => updateOverlaySize(getExistingOverlay())],
    [[keys.sliderThickness], () => updateSliderThickness(getExistingOverlay())],
    [[keys.normalization], () => onNormalizationChanged?.()]
  ];

  function syncFromStorage(changedKey = null) {
    if (changedKey !== null && !watchedKeys.has(changedKey)) return;
    const keysToInvalidate = changedKey === null ? watchedKeys : [changedKey];
    for (const key of keysToInvalidate) {
      if (!sessionValues.get(key)?.unsaved) sessionValues.delete(key);
    }
    for (const [ruleKeys, apply] of syncRules) {
      if (changedKey === null || ruleKeys.includes(changedKey)) apply();
    }
    onExternalChange?.(changedKey);
  }

  hostWindow?.addEventListener?.('storage', (event) => {
    if (storage && event.storageArea && event.storageArea !== storage) return;
    syncFromStorage(event.key ?? null);
  });

  return {
    isNormalizationEnabled, setNormalizationEnabled,
    getVolumeSliderMode, setVolumeSliderMode,
    isSliderOnVideo, setSliderLocation,
    getVolumeAppearance, setVolumeAppearance, updateOverlayAppearance,
    getVolumeStep, setVolumeStep,
    isAlwaysExpandedEnabled, setAlwaysExpandedEnabled,
    getSavedOverlayOpacityPercent, setSavedOverlayOpacityPercent, resetSavedOverlayOpacityPercent,
    getSavedOverlaySizePercent, setSavedOverlaySizePercent, resetSavedOverlaySizePercent,
    getSavedSliderThicknessPercent, setSavedSliderThicknessPercent, resetSavedSliderThicknessPercent,
    beginThicknessSliderPreview: () => beginExpandedSliderPreview('thickness'),
    endThicknessSliderPreview: () => endExpandedSliderPreview('thickness'),
    beginSizeSliderPreview: () => beginExpandedSliderPreview('size'),
    endSizeSliderPreview: () => endExpandedSliderPreview('size'),
    beginOpacitySliderPreview, endOpacitySliderPreview,
    updateSliderThickness, isOverlayInteractionFocused, updateOverlayOpacity,
    isOverlayEnabled, isNativeVolumeReplacementEnabled, syncFromStorage
  };
}
