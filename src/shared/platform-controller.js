import { bindOptionsPopupKeyboard } from './options.js';
import { createOptionsUi } from './options-ui.js';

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
      normalizationBoost: `tm-${prefix}-volume-slider-normalization-boost`,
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
      `tm-${prefix}-volume-slider-replace-placement`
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
    normalizeVolume: 'saved',
    normalizeBoostQuiet: 'saved'
  };
}

export function mutationAddsVideo(mutations) {
  return mutations.some((mutation) =>
    Array.from(mutation.addedNodes).some((node) =>
      node.nodeType === 1 && (
        node.tagName === 'VIDEO' ||
        Boolean(node.querySelector?.('video'))
      )
    )
  );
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

    popup.style.right = `${Math.max(8, hostRect.right - btnRect.right)}px`;
    popup.style.bottom = `${Math.max(8, bottomPx)}px`;
    popup.style.left = 'auto';
    popup.style.top = 'auto';

    const margin = 8;
    // Scrolling must not change the player's menu height or its anchor.
    const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
    const hostHeight = hostRect.height - Math.max(margin, bottomPx) - margin;
    popup.style.maxHeight = `${Math.floor(Math.max(120, Math.min(hostHeight, viewportHeight - margin * 2)))}px`;

    const body = popup.querySelector('.tm-volume-options-body');
    if (!body) return;
    if (resetScroll) body.scrollTop = 0;
    else body.scrollTop = Math.min(body.scrollTop, Math.max(0, body.scrollHeight - body.clientHeight));
  }

  function openVolumeOptionsPopup() {
    beforeOpen?.();
    ensureOptionsStyles();
    const popup = ensureOptionsPopup();
    if (!popup) return;

    opener = document.activeElement;
    refreshOptionsPopupState();
    popup.removeAttribute('hidden');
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
      repositionHandler = () => positionOptionsPopup(popup);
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
