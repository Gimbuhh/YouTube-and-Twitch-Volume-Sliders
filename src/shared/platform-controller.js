import { bindOptionsPopupKeyboard, createOptionsButtonIconSvg } from './options.js';
import { installOptionsStyles } from './options-styles.js';
import { createOptionsUi } from './options-ui.js';
import {
  bindRangePointerInteraction,
  bindWheelVolumeStep,
  createVolumeControlElements
} from './slider-interactions.js';
import { installVolumeSliderStyles } from './slider-styles.js';
import { snapToStep } from './volume.js';

export const SHARED_IDS = Object.freeze({
  overlayId: 'tm-volume-slider-overlay',
  sliderId: 'tm-volume-slider-range',
  valueLabelId: 'tm-volume-slider-value',
  optionsStyleId: 'tm-volume-options-style',
  optionsButtonId: 'tm-volume-options-button',
  optionsPopupId: 'tm-volume-options-popup'
});

export const SHARED_DEFAULTS = Object.freeze({
  idleOpacity: 45,
  activeOpacity: 95,
  overlaySize: 100,
  sliderThickness: 75
});

export function createPlatformStorageConfig(prefix) {
  return {
    volumeKey: `tm-${prefix}-volume`,
    muteKey: `tm-${prefix}-muted`,
    keys: {
      normalization: `tm-${prefix}-volume-slider-normalization`,
      mode: `tm-${prefix}-volume-slider-mode`,
      location: `tm-${prefix}-volume-slider-location`,
      step: `tm-${prefix}-volume-slider-step`,
      legacySnap: `tm-${prefix}-volume-slider-snap-to-5`,
      expanded: `tm-${prefix}-volume-slider-always-expanded`,
      idleOpacity: `tm-${prefix}-volume-slider-opacity-idle`,
      activeOpacity: `tm-${prefix}-volume-slider-opacity-active`,
      overlaySize: `tm-${prefix}-volume-slider-size`,
      sliderThickness: `tm-${prefix}-volume-slider-thickness`,
      appearance: `tm-${prefix}-volume-slider-appearance`
    },
    legacyCleanupKeys: [
      `tm-${prefix}-overlay-enabled`,
      `tm-${prefix}-volume-slider-replace-placement`,
      `tm-${prefix}-volume-slider-normalization-boost`
    ]
  };
}

export function createDefaultUserSettings() {
  return {
    volumeSliderMode: 'saved',
    sliderLocation: 'saved',
    volumeStep: 'saved',
    alwaysExpanded: 'saved',
    overlayOpacityUnfocused: 'saved',
    overlayOpacityFocused: 'saved',
    overlaySize: 'saved',
    sliderThickness: 'saved',
    volumeAppearance: 'saved',
    normalizeVolume: 'saved'
  };
}

export function isEditableTarget(target) {
  return Boolean(
    target?.isContentEditable ||
    target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')
  );
}

export function mutationAddsVideo(mutations) {
  for (const mutation of mutations) {
    for (const node of mutation.addedNodes) {
      if (node.nodeType === 1 && (node.tagName === 'VIDEO' || Boolean(node.querySelector?.('video')))) {
        return true;
      }
    }
  }
  return false;
}

export function createOptionsButtonController({
  document,
  platform,
  styleId,
  optionsButtonId,
  optionsPopupId,
  accentDark,
  closeHideControlsClass = '',
  getVolumeSliderMode,
  getSlot,
  configureButton,
  wrapButton = false,
  onTogglePopup,
  onClosePopup,
  onInjected
}) {
  const wrapperId = `${optionsButtonId}-wrapper`;

  function ensureOptionsStyles() {
    installOptionsStyles({
      document,
      platform,
      styleId,
      optionsButtonId,
      optionsPopupId,
      accentDark,
      closeHideControlsClass
    });
  }

  function updateOptionsButtonState(btn = document.getElementById(optionsButtonId)) {
    if (!btn) return;
    const mode = getVolumeSliderMode();
    const label = 'Volume Slider Options';
    if (btn.dataset.tmVolumeMode !== mode) btn.dataset.tmVolumeMode = mode;
    if (btn.getAttribute('aria-label') !== label) btn.setAttribute('aria-label', label);
    if (btn.dataset.tmTooltip !== label) btn.dataset.tmTooltip = label;
    if (btn.hasAttribute('title')) btn.removeAttribute('title');
  }

  function isOptionsButtonInPreferredSlot() {
    const slot = getSlot();
    if (!slot?.host || !slot?.anchor) return false;
    const mounted = document.getElementById(wrapButton ? wrapperId : optionsButtonId);
    return Boolean(mounted && mounted.parentElement === slot.host && mounted.nextElementSibling === slot.anchor);
  }

  function removeVolumeOptionsButton() {
    document.getElementById(wrapButton ? wrapperId : optionsButtonId)?.remove();
    onClosePopup();
  }

  function injectVolumeOptionsButton() {
    ensureOptionsStyles();
    const slot = getSlot({ forInject: true });
    if (slot?.remove) {
      removeVolumeOptionsButton();
      return;
    }
    if (!slot?.host || !slot?.anchor) return;
    slot.onBeforeInsert?.();

    const mountedId = wrapButton ? wrapperId : optionsButtonId;
    const existing = document.getElementById(mountedId);
    if (existing && existing.parentElement === slot.host && existing.nextElementSibling === slot.anchor) {
      updateOptionsButtonState();
      return;
    }
    if (wrapButton && existing && existing.querySelector(`#${optionsButtonId}`)) {
      slot.host.insertBefore(existing, slot.anchor);
      updateOptionsButtonState();
      return;
    }
    existing?.remove();

    const btn = document.createElement('button');
    btn.id = optionsButtonId;
    btn.type = 'button';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');
    configureButton?.(btn, slot);
    btn.appendChild(createOptionsButtonIconSvg(document));
    updateOptionsButtonState(btn);
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      onTogglePopup();
    });

    if (wrapButton) {
      const wrapper = document.createElement('div');
      wrapper.id = wrapperId;
      wrapper.appendChild(btn);
      slot.host.insertBefore(wrapper, slot.anchor);
    } else {
      slot.host.insertBefore(btn, slot.anchor);
    }
    onInjected?.();
  }

  return {
    ensureOptionsStyles,
    updateOptionsButtonState,
    isOptionsButtonInPreferredSlot,
    injectVolumeOptionsButton,
    removeVolumeOptionsButton
  };
}

export function createOptionsPopupController({
  document,
  window,
  optionsButtonId,
  optionsPopupId,
  ensureOptionsStyles,
  ensurePlayerPositioning,
  getHost,
  getAnchorBottomPx,
  beforeOpen,
  onOpen,
  onClose,
  onOutsideClick,
  optionsUiConfig
}) {
  let outsideHandler = null;
  let keyboardCleanup = null;
  let repositionHandler = null;
  let resizeObserver = null;
  let resizeFrame = null;
  let opener = null;

  const getOptionsPopup = () => document.getElementById(optionsPopupId);
  const isOptionsPopupOpen = () => {
    const popup = getOptionsPopup();
    return Boolean(popup) && !popup.hasAttribute('hidden');
  };

  const {
    buildOptionsPopup,
    syncOptionsPopupState,
    syncNormalizationStatus,
    stopOptionsPreview
  } = createOptionsUi({
    document,
    optionsPopupId,
    refreshOptionsPopupState,
    ...optionsUiConfig
  });

  function refreshOptionsPopupState() {
    syncOptionsPopupState(getOptionsPopup());
  }

  function ensureOptionsPopup() {
    const host = getHost();
    if (!host) return null;

    let popup = getOptionsPopup();
    if (!popup || !popup.isConnected) {
      closeVolumeOptionsPopup();
      popup?.remove();
      popup = buildOptionsPopup();
      ensurePlayerPositioning(host);
      host.appendChild(popup);
    }
    return popup;
  }

  function positionOptionsPopup(popup, resetScroll = false) {
    const btn = document.getElementById(optionsButtonId);
    const host = getHost();
    if (!btn || !host || !popup) return;

    const hostRect = host.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    const bottomPx = getAnchorBottomPx
      ? getAnchorBottomPx(hostRect, btnRect, host)
      : hostRect.bottom - btnRect.top + 8;

    const margin = 8;
    const viewport = window.visualViewport;
    const viewportLeft = viewport?.offsetLeft ?? 0;
    const left = Math.max(hostRect.left, viewportLeft) + margin;
    const right = Math.min(hostRect.right, viewportLeft + (viewport?.width ?? window.innerWidth)) - margin;
    const width = Math.max(0, Math.min(320, right - left));
    const edge = Math.max(left + width, Math.min(right, btnRect.right));
    popup.style.maxWidth = `${width}px`;
    popup.style.right = `${hostRect.right - edge}px`;
    popup.style.bottom = `${Math.max(8, bottomPx)}px`;
    popup.style.left = 'auto';
    popup.style.top = 'auto';

    // Scrolling must not change the player's menu height or its anchor.
    const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
    const hostHeight = hostRect.height - Math.max(margin, bottomPx) - margin;
    const height = Math.max(0, Math.floor(Math.min(hostHeight, viewportHeight - margin * 2)));
    popup.style.maxHeight = `${height}px`;

    const body = popup.querySelector('.tm-volume-options-body');
    if (!body) return;
    // The full header takes about 125px. Leave room for two 36px rows.
    const compact = hostRect.height > 0 && height < 200;
    popup.classList.toggle('tm-compact', compact);
    const mode = popup.querySelector('.tm-volume-options-mode');
    const parent = compact ? body : popup;
    if (mode.parentElement !== parent) {
      const before = compact ? body.firstChild : popup.querySelector('.tm-volume-options-tabs');
      const focused = document.activeElement;
      if (parent.moveBefore) parent.moveBefore(mode, before);
      else {
        parent.insertBefore(mode, before);
        if (mode.contains(focused)) focused.focus({ preventScroll: true });
      }
    }
    if (resetScroll) body.scrollTop = 0;
  }

  function openVolumeOptionsPopup() {
    beforeOpen?.();
    ensureOptionsStyles();
    const popup = ensureOptionsPopup();
    if (!popup) return;

    opener = document.activeElement;
    popup.removeAttribute('hidden');
    refreshOptionsPopupState();
    positionOptionsPopup(popup, true);
    onOpen?.(popup);
    document.getElementById(optionsButtonId)?.setAttribute('aria-expanded', 'true');
    popup.focus({ preventScroll: true });

    if (!outsideHandler) {
      outsideHandler = (event) => {
        const btn = document.getElementById(optionsButtonId);
        if (popup.contains(event.target) || btn?.contains(event.target)) return;
        onOutsideClick(event, closeVolumeOptionsPopup);
      };
      document.addEventListener('click', outsideHandler, true);
    }
    if (!keyboardCleanup) {
      keyboardCleanup = bindOptionsPopupKeyboard({ document, popup, closePopup: closeVolumeOptionsPopup });
    }
    if (!repositionHandler) {
      const host = getHost();
      repositionHandler = () => {
        if (resizeFrame !== null) return;
        resizeFrame = window.requestAnimationFrame(() => {
          resizeFrame = null;
          if (!popup.isConnected || getHost() !== host) {
            closeVolumeOptionsPopup();
            return;
          }
          positionOptionsPopup(popup);
        });
      };
      if (window.ResizeObserver) {
        resizeObserver = new window.ResizeObserver(repositionHandler);
        resizeObserver.observe(host);
      }
      window.addEventListener('resize', repositionHandler, true);
      window.visualViewport?.addEventListener('resize', repositionHandler, true);
      window.visualViewport?.addEventListener('scroll', repositionHandler, true);
    }
  }

  function closeVolumeOptionsPopup(restoreFocus = false) {
    stopOptionsPreview();
    const popup = getOptionsPopup();
    if (popup) {
      if (popup.contains(document.activeElement)) document.activeElement.blur();
      popup.setAttribute('hidden', '');
    }
    onClose?.();
    document.getElementById(optionsButtonId)?.setAttribute('aria-expanded', 'false');

    if (outsideHandler) {
      document.removeEventListener('click', outsideHandler, true);
      outsideHandler = null;
    }
    keyboardCleanup?.();
    keyboardCleanup = null;
    if (repositionHandler) {
      resizeObserver?.disconnect();
      resizeObserver = null;
      if (resizeFrame !== null) window.cancelAnimationFrame(resizeFrame);
      resizeFrame = null;
      window.removeEventListener('resize', repositionHandler, true);
      window.visualViewport?.removeEventListener('resize', repositionHandler, true);
      window.visualViewport?.removeEventListener('scroll', repositionHandler, true);
      repositionHandler = null;
    }
    if (restoreFocus) {
      const fallback = document.getElementById(optionsButtonId);
      (opener?.isConnected ? opener : fallback)?.focus();
    }
    opener = null;
  }

  function toggleVolumeOptionsPopup() {
    if (isOptionsPopupOpen()) closeVolumeOptionsPopup();
    else openVolumeOptionsPopup();
  }

  return {
    getOptionsPopup,
    isOptionsPopupOpen,
    refreshOptionsPopupState,
    syncNormalizationStatus,
    stopOptionsPreview,
    ensureOptionsPopup,
    positionOptionsPopup,
    openVolumeOptionsPopup,
    closeVolumeOptionsPopup,
    toggleVolumeOptionsPopup
  };
}

export function bindSharedOverlayControls({
  document,
  window,
  overlay,
  cleanupRegistry,
  sliderId,
  valueLabelId,
  makeVolumeIndicatorSvg,
  populateSliderTicks,
  getVolumeStep,
  readSteppedSliderValue,
  setOverlayExpanded,
  updateOverlayOpacity,
  collapseOverlayIfIdle,
  clearExpandedHold,
  isVideoSurfaceClick,
  onMouseEnter,
  onMuteClick,
  beforeWheelApply,
  onBeforeSliderInput,
  onAfterSliderChange,
  onPointerFinish,
  finishPointerLayout,
  applySliderValue,
  cancelScheduledSaveVolume,
  saveVolume
}) {
  let hasPointerIntent = false;
  const markPointerIntent = () => {
    hasPointerIntent = true;
    window.removeEventListener('pointermove', markPointerIntent, true);
  };
  cleanupRegistry.listen(window, 'pointermove', markPointerIntent, true);

  overlay.addEventListener('mouseenter', () => {
    if (!hasPointerIntent) return;
    overlay.dataset.tmHovering = 'true';
    setOverlayExpanded(overlay, true);
    updateOverlayOpacity(overlay);
    onMouseEnter?.(overlay);
  });
  overlay.addEventListener('mouseleave', () => {
    overlay.dataset.tmHovering = 'false';
    collapseOverlayIfIdle(overlay);
    updateOverlayOpacity(overlay);
  });
  overlay.addEventListener('focusin', () => {
    setOverlayExpanded(overlay, true);
    updateOverlayOpacity(overlay);
  });
  overlay.addEventListener('focusout', () => {
    collapseOverlayIfIdle(overlay);
    updateOverlayOpacity(overlay);
  });
  cleanupRegistry.listen(document, 'click', (event) => {
    if (overlay.dataset.tmKeepExpanded !== 'true' || !isVideoSurfaceClick(event)) return;
    clearExpandedHold(overlay);
    setOverlayExpanded(overlay, false);
  }, true);

  const elements = createVolumeControlElements({
    document,
    overlay,
    sliderId,
    valueLabelId,
    makeVolumeIndicatorSvg,
    populateSliderTicks,
    getVolumeStep
  });
  const { iconCell, tickOverlay, slider } = elements;
  cleanupRegistry.add(() => tickOverlay._tmSliderTicksCleanup?.());

  iconCell.addEventListener('mousedown', (event) => {
    event.preventDefault();
  });
  iconCell.addEventListener('click', (event) => {
    event.stopPropagation();
    event.preventDefault();
    onMuteClick(elements);
  });

  cleanupRegistry.add(bindWheelVolumeStep({
    target: overlay,
    slider,
    getVolumeStep,
    beforeApply: beforeWheelApply,
    applyValue: applySliderValue
  }));

  const rangePointer = bindRangePointerInteraction({
    window,
    slider,
    overlay,
    getVolumeStep,
    readSteppedValue: readSteppedSliderValue,
    snapValue: (value) => snapToStep(value, getVolumeStep()),
    applyValue: applySliderValue,
    setExpanded: () => setOverlayExpanded(overlay, true),
    updateOpacity: () => updateOverlayOpacity(overlay),
    collapseIfIdle: () => collapseOverlayIfIdle(overlay),
    onFinish: onPointerFinish,
    finishLayout: finishPointerLayout
  });
  cleanupRegistry.add(() => rangePointer.dispose());

  slider.addEventListener('input', () => {
    onBeforeSliderInput?.();
    applySliderValue(rangePointer.readPressAwareValue());
  });
  slider.addEventListener('change', () => {
    onBeforeSliderInput?.();
    applySliderValue(rangePointer.readCommittedValue());
    cancelScheduledSaveVolume();
    saveVolume(Number(slider.value) || 0);
    onAfterSliderChange?.(overlay);
  });

  return elements;
}

export function createSliderStylesInstaller({ document, platform, overlayId, valueLabelId, panelDropShadow }) {
  return () => installVolumeSliderStyles({ document, platform, overlayId, valueLabelId, panelDropShadow });
}

export function createAttachObserverController({
  document,
  window,
  getRoot,
  onMutations,
  onRootAttached,
  onBootstrapReady,
  attemptAttach,
  maxAttempts = 20,
  retryMs = 500
}) {
  let attachObserver = null;
  let attachObserverTarget = null;
  let bootstrapObserver = null;

  function disconnectAttachObserver() {
    attachObserver?.disconnect();
    attachObserver = null;
    attachObserverTarget = null;
    bootstrapObserver?.disconnect();
    bootstrapObserver = null;
  }

  function ensureAttachObserver() {
    if (!window.MutationObserver) return;
    const root = getRoot();
    if (!root) return;

    bootstrapObserver?.disconnect();
    bootstrapObserver = null;

    if (attachObserverTarget === root) return;
    attachObserver?.disconnect();
    attachObserverTarget = root;
    attachObserver = new window.MutationObserver(onMutations);
    attachObserver.observe(root, { childList: true, subtree: true });
    onRootAttached?.();
  }

  function setupAttachObserver() {
    if (!window.MutationObserver) return;
    ensureAttachObserver();
    if (attachObserverTarget || bootstrapObserver) return;

    const bootstrapRoot = document.body || document.documentElement;
    if (!bootstrapRoot) return;
    bootstrapObserver = new window.MutationObserver(() => {
      if (!getRoot()) return;
      ensureAttachObserver();
      onBootstrapReady?.();
    });
    bootstrapObserver.observe(bootstrapRoot, { childList: true, subtree: true });
  }

  function setupInitialAttempts() {
    const attempt = (count) => {
      if (attemptAttach() || count >= maxAttempts) return;
      window.setTimeout(() => attempt(count + 1), retryMs);
    };
    attempt(0);
  }

  return {
    disconnectAttachObserver,
    ensureAttachObserver,
    setupAttachObserver,
    setupInitialAttempts
  };
}
