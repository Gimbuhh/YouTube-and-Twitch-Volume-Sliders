import { installPlayerTooltips } from '../shared/player-tooltips.js';
import { createVolumeNormalizer } from '../shared/normalization.js';
import { bindNativeVolumeInput } from '../shared/native-volume-input.js';
import { createVolumeFeedback } from '../shared/volume-feedback.js';
import { focusedTwitchExtensionKey } from './twitch-extension-keys.js';
import { updateNormalizationIcon } from '../shared/normalization-ui.js';
import { createOverlayUi, createVolumeOverlay } from '../shared/overlay-ui.js';
import { createOptionsUi } from '../shared/options-ui.js';
import { createVolumeSettings } from '../shared/settings.js';
import { clampVolume, createMutePersistence, createVolumePersistence, snapToStep } from '../shared/volume.js';
import { bindOptionsPopupKeyboard, createOptionsButtonIconSvg } from '../shared/options.js';
import { createCleanupRegistry, createOverlayLifecycle, createVideoLocator } from '../shared/lifecycle.js';
import { installOptionsStyles } from '../shared/options-styles.js';
import { installVolumeSliderStyles } from '../shared/slider-styles.js';
import { bindRangePointerInteraction, bindWheelVolumeStep, createVolumeControlElements, syncVolumeControl } from '../shared/slider-interactions.js';
import { createTwitchControlsVisibilityManager } from './twitch-controls-visibility.js';
import { registerExistingTwitchAudio, syncTwitchAudioCompatibility } from './twitch-audio-compatibility.js';

export function startTwitchVolumeSlider() {
    'use strict';

    installPlayerTooltips(window, 'twitch');

    let storage = null;
    try {
        storage = localStorage;
    } catch { /* settings can still work for this page session */ }

    const OVERLAY_ID = 'tm-volume-slider-overlay';
    const SLIDER_ID = 'tm-volume-slider-range';
    const VALUE_LABEL_ID = 'tm-volume-slider-value';
    const OPTIONS_STYLE_ID = 'tm-volume-options-style';
    const OPTIONS_BUTTON_ID = 'tm-volume-options-button';
    const OPTIONS_POPUP_ID = 'tm-volume-options-popup';
    const STORAGE_KEY = 'tm-twitch-volume';
    const MUTE_STORAGE_KEY = 'tm-twitch-muted';
    const VOLUME_MODE_KEY = 'tm-twitch-volume-slider-mode';
    const SLIDER_LOCATION_KEY = 'tm-twitch-volume-slider-location';
    const VOLUME_STEP_KEY = 'tm-twitch-volume-slider-step';
    const LEGACY_SNAP_TO_5_KEY = 'tm-twitch-volume-slider-snap-to-5';
    const ALWAYS_EXPANDED_KEY = 'tm-twitch-volume-slider-always-expanded';
    const OVERLAY_OPACITY_IDLE_KEY = 'tm-twitch-volume-slider-opacity-idle';
    const OVERLAY_OPACITY_ACTIVE_KEY = 'tm-twitch-volume-slider-opacity-active';
    const OVERLAY_SIZE_KEY = 'tm-twitch-volume-slider-size';
    const SLIDER_THICKNESS_KEY = 'tm-twitch-volume-slider-thickness';
    const VOLUME_APPEARANCE_KEY = 'tm-twitch-volume-slider-appearance';
    const DEFAULT_OVERLAY_OPACITY_IDLE = 45;
    const DEFAULT_OVERLAY_OPACITY_ACTIVE = 95;
    const DEFAULT_OVERLAY_SIZE = 100;
    const DEFAULT_SLIDER_THICKNESS = 75;
    const STORAGE_WRITE_DEBOUNCE_MS = 150;
    const VOLUME_CHANGE_EXPANDED_HOLD_MS = 1200;
    const KEYBOARD_VOLUME_STEP = 5;
    const VOLUME_LABEL_ROW_WIDTH_PX = 50;
    const TWITCH_CONTROLS_OUTSIDE_CLOSE_HOLD_MS = 5000;
    const KEYBOARD_CONTROLS_HOLD_MS = 3000;
    const TWITCH_NATIVE_SETTINGS_BUTTON_SELECTOR =
        '[data-a-target="player-settings-button"], button[aria-label="Settings"]';
    const TWITCH_NATIVE_SETTINGS_UI_SELECTOR =
        `${TWITCH_NATIVE_SETTINGS_BUTTON_SELECTOR}, ` +
        '[data-a-target="player-settings-menu"], ' +
        '[data-a-target="player-settings-submenu"], ' +
        '[data-a-target="player-settings-submenu-back-button"]';
    const TWITCH_PREVIEW_PLAYER_MAX_WIDTH_PX = 720;
    const ON_VIDEO_IDLE_BOTTOM_PX = 12;
    const ON_VIDEO_MAX_CONTROLS_OFFSET_PX = 140;
    const COMPACT_CONTROLS_MAX_WIDTH_PX = 640;
    const VOLUME_ACCENT_LIGHT = '#a970ff';
    const VOLUME_ACCENT_DARK = '#9146ff';
    const VOLUME_ACCENT_MID = '#b38cff';
    const VOLUME_ARC_TRACK = 'rgba(255, 255, 255, 0.38)';
    const VOLUME_PANEL_DROP_SHADOW = 'drop-shadow(0 2px 5px rgba(0, 0, 0, 0.06))';
    const STARTUP_MUTE_GUARD_MS = 4000;
    const STARTUP_MUTE_GUARD_INTERVAL_MS = 50;
    const USER_SETTINGS = {
        // Volume slider mode: 'saved', 'off', 'on', or 'replace-native'. Default: 'saved'
        volumeSliderMode: 'saved',
        // Slider location: 'saved', 'controls', or 'video'. Default: 'saved'
        sliderLocation: 'saved',
        // Volume adjustment step: 'saved', 1, 2, 5, or 10. Default: 'saved'
        volumeStep: 'saved',
        // Keep the volume pill expanded: 'saved', true, or false. Default: 'saved'
        alwaysExpanded: 'saved',
        // Opacity for the on-video slider when idle/focused: 'saved' or 0-100. Default: 'saved'
        overlayOpacityUnfocused: 'saved',
        overlayOpacityFocused: 'saved',
        // On-video slider size: 'saved' or 100-200 as a percentage. Default: 100
        overlaySize: 'saved',
        // Bar thickness: 'saved' or 25-125 as a percentage of the 2.5 bar. Default: 75
        sliderThickness: 'saved',
        // Volume icon style: 'saved', 'new', or 'classic'. Default: 'saved'
        volumeAppearance: 'saved',
        // Loudness normalization: 'saved', true, or false. Default: off
        normalizeVolume: 'saved',
        // Boost quiet audio during normalization: 'saved', true, or false. Default: on
        normalizeBoostQuiet: 'saved'
    };

    let cachedApi = null;
    let cachedApiFromElement = null;
    const nativeVolumeOwners = new WeakSet();
    const nativeMuteOwners = new WeakSet();
    let startupLockUntil = 0;
    let startupCorrectionApplied = false;
    let stopActiveStartupMuteGuard = null;
    let userIntentUntil = 0;
    let navReattachTimer = 0;
    let navLateRestoreTimer = 0;
    let navDebounceTimer = 0;
    let lastKnownPath = window.location.pathname;
    let attachObserver = null;
    let attachObserverTarget = null;
    let attachBootstrapObserver = null;
    let nativeSettingsObserver = null;
    let nativeSettingsObserverTarget = null;
    let delayedFirstAttachRestoreTimer = 0;
    let playerBoundaryResizeFrame = 0;
    const overlayLifecycle = createOverlayLifecycle();
    const { getVideoElement, resetVideoElement, ensurePlayerPositioning } = createVideoLocator(document, window);
    const USER_INTENT_GRACE_MS = 5000;
    const NAV_REATTACH_DELAY_MS = 700;
    const NAV_LATE_RESTORE_DELAY_MS = 4200;
    const NAV_DEBOUNCE_MS = 180;

    // -------------------------------
    // Overlay State
    // -------------------------------

    const { isNormalizationEnabled, setNormalizationEnabled, isNormalizationBoostEnabled, setNormalizationBoostEnabled, getVolumeSliderMode, isSliderOnVideo, setSliderLocation, getVolumeAppearance, setVolumeAppearance, updateOverlayAppearance, getVolumeStep, setVolumeStep, isAlwaysExpandedEnabled, setAlwaysExpandedEnabled, getSavedOverlayOpacityPercent, setSavedOverlayOpacityPercent, resetSavedOverlayOpacityPercent, getSavedOverlaySizePercent, setSavedOverlaySizePercent, resetSavedOverlaySizePercent, getSavedSliderThicknessPercent, setSavedSliderThicknessPercent, resetSavedSliderThicknessPercent, beginThicknessSliderPreview, endThicknessSliderPreview, beginSizeSliderPreview, endSizeSliderPreview, beginOpacitySliderPreview, endOpacitySliderPreview, updateSliderThickness, isOverlayInteractionFocused, updateOverlayOpacity, setVolumeSliderMode, isOverlayEnabled, isNativeVolumeReplacementEnabled } = createVolumeSettings({
        document, window, storage, userSettings: USER_SETTINGS, overlayId: OVERLAY_ID,
        keys: { normalization: 'tm-twitch-volume-slider-normalization', normalizationBoost: 'tm-twitch-volume-slider-normalization-boost', mode: VOLUME_MODE_KEY, location: SLIDER_LOCATION_KEY, step: VOLUME_STEP_KEY, legacySnap: LEGACY_SNAP_TO_5_KEY, expanded: ALWAYS_EXPANDED_KEY, idleOpacity: OVERLAY_OPACITY_IDLE_KEY, activeOpacity: OVERLAY_OPACITY_ACTIVE_KEY, overlaySize: OVERLAY_SIZE_KEY, sliderThickness: SLIDER_THICKNESS_KEY, appearance: VOLUME_APPEARANCE_KEY },
        legacyCleanupKeys: ['tm-twitch-overlay-enabled', 'tm-twitch-volume-slider-replace-placement'],
        defaults: { idleOpacity: DEFAULT_OVERLAY_OPACITY_IDLE, activeOpacity: DEFAULT_OVERLAY_OPACITY_ACTIVE, overlaySize: DEFAULT_OVERLAY_SIZE, sliderThickness: DEFAULT_SLIDER_THICKNESS },
        onPlacementChanged: () => { attachSliderIfPossible(); applyNativeVolumeVisibility(); },
        onNormalizationChanged: () => syncNormalization(),
        onModeChanged: (mode) => { if (mode === 'off') removeOverlay(); else attachSliderIfPossible(); applyNativeVolumeVisibility(); injectVolumeOptionsButton(); refreshOptionsPopupState(); updateOptionsButtonState(); syncNormalization(); },
        onExternalChange: () => { refreshOptionsPopupState(); updateOptionsButtonState(); },
        clearExpandedHold: (overlay) => clearExpandedHold(overlay),
        setOverlayExpanded: (overlay, expanded, force, options) => setOverlayExpanded(overlay, expanded, force, options),
        collapseOverlayIfIdle: overlay => collapseOverlayIfIdle(overlay),
        ensureOverlay: () => {
            attachSliderIfPossible();
            return document.getElementById(OVERLAY_ID);
        }
    });
    registerExistingTwitchAudio(window, getVideoElement());
    const normalizer = createVolumeNormalizer({
        window, getVolume: getRawVolume, setVolume: setRawVolume, isMuted,
        onStatusChanged: () => { syncNormalizationStatus(getOptionsPopup()); syncNormalizationIcon(); syncTwitchAudioCompatibility(window, getVideoElement()); }
    });

    function syncNormalization(video = overlayLifecycle.active?.root?._tmVolumeVideo || null) {
        const enabled = isNormalizationEnabled() && isOverlayEnabled();
        normalizer.setBoostQuiet(isNormalizationBoostEnabled());
        normalizer.setEnabled(enabled);
        normalizer.bind(video);
        refreshOptionsPopupState();
        syncNormalizationIcon();
    }

    function syncNormalizationIcon() {
        updateNormalizationIcon(document.getElementById(OVERLAY_ID), normalizer.getStatus(), normalizer.getDetails());
    }

    const { getSavedVolume, readSteppedSliderValue, saveVolume, scheduleSaveVolume, cancelScheduledSaveVolume, flushScheduledSaveVolume } = createVolumePersistence({
        window, storage, storageKey: STORAGE_KEY, debounceMs: STORAGE_WRITE_DEBOUNCE_MS,
        getVolumeStep
    });
    const { readSavedMute, saveMute } = createMutePersistence({ storage, storageKey: MUTE_STORAGE_KEY });
    const makeControlsVisibilityManager = () => createTwitchControlsVisibilityManager({
            window,
            MutationObserver: window.MutationObserver,
            getTargets: () => ({
                root: getTwitchPlayerControlsRoot(),
                shell: getTwitchPlayerControlsShell(),
                controls: getTwitchPlayerControlsSection()
            }),
            areControlsHidden: () => areTwitchControlsHidden()
        });
    let controlsVisibility = makeControlsVisibilityManager();

    /**
     * Find a suitable container to host the overlay.
     */
    function getPlayerContainer(video = getVideoElement()) {
        if (!video) {
            return null;
        }

        return (
            video.closest('[data-a-target="video-player"], .video-player') ||
            video.closest('.video-player__container') ||
            video.parentElement
        );
    }

    function getVideoOverlayContainer(video = getVideoElement(), player = getPlayerContainer(video)) {
        return video?.closest?.('.video-player__container') || player;
    }

    function isTwitchPreviewPlayer(player = getPlayerContainer()) {
        // Narrow channel/VOD players are still full players at high page zoom.
        const isBrowsePage = /^\/(?:$|(?:directory|following|search)(?:\/|$))/.test(window.location.pathname);
        const rect = player?.getBoundingClientRect?.();
        const width = Number(rect?.width);
        return isBrowsePage && Number.isFinite(width) && width > 0 && width <= TWITCH_PREVIEW_PLAYER_MAX_WIDTH_PX;
    }

    function getTwitchControlsHost(player = getPlayerContainer()) {
        return (
            player?.querySelector?.('.player-controls__left-control-group') ||
            document.querySelector('#channel-player .player-controls__left-control-group') ||
            document.querySelector('[aria-label="Player Controls"] .player-controls__left-control-group') ||
            document.querySelector('.player-controls__left-control-group')
        );
    }

    function getTwitchPlayerControlsRoot(player = getPlayerContainer()) {
        return (
            player?.querySelector?.('[data-a-target="player-controls"].player-controls') ||
            player?.querySelector?.('[data-a-target="player-controls"]') ||
            document.querySelector('[data-a-target="player-controls"].player-controls') ||
            document.querySelector('[data-a-target="player-controls"]')
        );
    }

    function getTwitchPlayerControlsShell(player = getPlayerContainer()) {
        return getTwitchPlayerControlsRoot(player)?.closest?.('.tw-transition') || null;
    }

    function getTwitchPlayerControlsSection(player = getPlayerContainer()) {
        return (
            player?.querySelector?.('#channel-player, [aria-label="Player Controls"]') ||
            document.querySelector('#channel-player, [aria-label="Player Controls"]')
        );
    }

    function getTwitchRightControlsHost(player = getPlayerContainer()) {
        return (
            player?.querySelector?.('.player-controls__right-control-group') ||
            document.querySelector('#channel-player .player-controls__right-control-group') ||
            document.querySelector('[aria-label="Player Controls"] .player-controls__right-control-group') ||
            document.querySelector('.player-controls__right-control-group')
        );
    }

    function getTwitchSettingsButton(host = getTwitchRightControlsHost()) {
        return (
            host?.querySelector?.('[data-a-target="player-settings-button"]') ||
            host?.querySelector?.('button[aria-label="Settings"]') ||
            null
        );
    }

    function getLayoutWidth(element) {
        const rectWidth = element?.getBoundingClientRect?.().width || 0;
        return rectWidth > 0 ? rectWidth : (element?.clientWidth || 0);
    }

    function updateControlsCompactLayout(overlay, controlsHost) {
        if (!overlay) return;
        const controlsWidth =
            getLayoutWidth(getTwitchPlayerControlsRoot()) ||
            getLayoutWidth(getTwitchPlayerControlsSection()) ||
            getLayoutWidth(controlsHost);
        overlay.classList.toggle(
            'tm-volume-compact-layout',
            !isSliderOnVideo() && controlsWidth > 0 && controlsWidth <= COMPACT_CONTROLS_MAX_WIDTH_PX
        );
    }

    function isNativeSettingsMenuOpen() {
        return getTwitchSettingsButton()?.getAttribute('aria-expanded') === 'true';
    }

    function isClickOnNativeSettingsUi(event) {
        return !!event.target?.closest?.(TWITCH_NATIVE_SETTINGS_UI_SELECTOR);
    }

    function getDirectChildOf(parent, child) {
        let node = child;
        while (node && node.parentElement && node.parentElement !== parent) {
            node = node.parentElement;
        }
        return node && node.parentElement === parent ? node : null;
    }

    function getNativeVolumeGroup(controlsHost = getTwitchControlsHost()) {
        if (!controlsHost) return null;
        const muteButton = controlsHost.querySelector('[data-a-target="player-mute-unmute-button"]');
        return muteButton ? getDirectChildOf(controlsHost, muteButton) : null;
    }

    function getTwitchSettingsWrapper(host = getTwitchRightControlsHost()) {
        const settingsBtn = getTwitchSettingsButton(host);
        return host && settingsBtn ? getDirectChildOf(host, settingsBtn) : null;
    }

    function positionOverlayAboveControls(overlay, overlayHost, player = getPlayerContainer()) {
        const controls = getTwitchPlayerControlsSection(player);
        if (!overlay || !overlayHost || !controls) {
            if (overlay) overlay.style.bottom = `${ON_VIDEO_IDLE_BOTTOM_PX}px`;
            return;
        }

        const playerRect = overlayHost.getBoundingClientRect();
        const controlsRect = controls.getBoundingClientRect();
        const hasUsableControlsRect =
            controlsRect.width > 0 &&
            controlsRect.height > 0 &&
            controlsRect.top >= playerRect.top &&
            controlsRect.top < playerRect.bottom;
        if (!hasUsableControlsRect) {
            overlay.style.bottom = `${ON_VIDEO_IDLE_BOTTOM_PX}px`;
            return;
        }
        const bottomPx = playerRect.bottom - controlsRect.top + 8;
        const safeBottomPx = Math.min(Math.max(20, bottomPx), ON_VIDEO_MAX_CONTROLS_OFFSET_PX);
        overlay.style.bottom = `${safeBottomPx}px`;
    }

    function updateVideoOverlayPosition(overlay, overlayHost, player = getPlayerContainer()) {
        if (!overlay || !overlayHost || !isSliderOnVideo()) return;
        if (areTwitchControlsHidden(player)) {
            overlay.style.bottom = `${ON_VIDEO_IDLE_BOTTOM_PX}px`;
            return;
        }
        positionOverlayAboveControls(overlay, overlayHost, player);
    }

    function placeOverlayInControls(overlay, controlsHost) {
        if (!overlay || !controlsHost) return;
        const nativeVolumeGroup = getNativeVolumeGroup(controlsHost);
        if (isNativeVolumeReplacementEnabled() && nativeVolumeGroup && nativeVolumeGroup.parentElement === controlsHost) {
            if (overlay.parentElement !== controlsHost || overlay.nextElementSibling !== nativeVolumeGroup) {
                controlsHost.insertBefore(overlay, nativeVolumeGroup);
            }
            return;
        }

        if (nativeVolumeGroup && nativeVolumeGroup.parentElement === controlsHost) {
            if (overlay.parentElement === controlsHost && overlay.previousElementSibling === nativeVolumeGroup) {
                return;
            }
            nativeVolumeGroup.insertAdjacentElement('afterend', overlay);
            return;
        }

        if (overlay.parentElement !== controlsHost || overlay.nextElementSibling) {
            controlsHost.appendChild(overlay);
        }
    }

    function placeOverlay(overlay, player, controlsHost) {
        if (!overlay || !player) return;

        if (isSliderOnVideo()) {
            const overlayHost = getVideoOverlayContainer(undefined, player);
            ensurePlayerPositioning(overlayHost);
            if (overlay.parentElement !== overlayHost) {
                overlayHost.appendChild(overlay);
            }
            updateVideoOverlayPosition(overlay, overlayHost, player);
        } else if (controlsHost) {
            placeOverlayInControls(overlay, controlsHost);
            overlay.style.bottom = '';
        }

        updateControlsCompactLayout(overlay, controlsHost);

        const expanded = overlay.classList.contains('tm-expanded') || isAlwaysExpandedEnabled();
        setOverlayExpanded(overlay, expanded, true);
        updateOverlayOpacity(overlay);
    }

    function applyNativeVolumeVisibility() {
        const video = getVideoElement();
        const player = getPlayerContainer(video);
        const controlsHost = getTwitchControlsHost(player);
        const nativeVolumeGroup = getNativeVolumeGroup(controlsHost);
        const isPreviewPlayer = isTwitchPreviewPlayer(player);
        if (nativeVolumeGroup) {
            const shouldHideNative = !isPreviewPlayer && isOverlayEnabled() && isNativeVolumeReplacementEnabled();
            const nextDisplay = shouldHideNative ? 'none' : '';
            if (nativeVolumeGroup.style.display !== nextDisplay) {
                nativeVolumeGroup.style.display = nextDisplay;
            }
        }

        const overlay = document.getElementById(OVERLAY_ID);
        if (overlay && player && !isPreviewPlayer && !isOverlayInteractionFocused(overlay)) {
            placeOverlay(overlay, player, controlsHost);
        }
    }

    function createStylesIfNeeded() {
        installVolumeSliderStyles({
            document, platform: 'twitch', overlayId: OVERLAY_ID, valueLabelId: VALUE_LABEL_ID,
            panelDropShadow: VOLUME_PANEL_DROP_SHADOW
        });
    }

    const { updateSliderBar, updateVolumeIndicator, setOverlayExpanded, shouldKeepOverlayExpanded, clearExpandedHold, collapseOverlayIfIdle, markVolumeChangedWhileExpanded, makeVolumeIndicatorSvg, populateSliderTicks } = createOverlayUi({
        document, window, isAlwaysExpandedEnabled, isSliderOnVideo,
        updateOverlayOpacity, getVolumeStep,
        accentLight: VOLUME_ACCENT_LIGHT, accentDark: VOLUME_ACCENT_DARK, accentMid: VOLUME_ACCENT_MID,
        arcTrack: VOLUME_ARC_TRACK, expandedHoldMs: VOLUME_CHANGE_EXPANDED_HOLD_MS
    });

    function areTwitchControlsHidden(player = getPlayerContainer()) {
        const controlsRoot = getTwitchPlayerControlsRoot(player);
        const controlsShell = getTwitchPlayerControlsShell(player);
        const controls = getTwitchPlayerControlsSection(player);
        if (controlsShell?.getAttribute('aria-hidden') === 'true') return true;
        if (controlsRoot?.getAttribute('data-a-visible') === 'false') return true;
        if (controlsRoot?.getAttribute('aria-hidden') === 'true') return true;
        if (!controls) return false;
        if (controls.getAttribute('aria-hidden') === 'true') return true;
        const shellStyle = controlsShell ? window.getComputedStyle(controlsShell) : null;
        const rootStyle = controlsRoot ? window.getComputedStyle(controlsRoot) : null;
        const controlsStyle = window.getComputedStyle(controls);
        return shellStyle?.display === 'none' ||
            shellStyle?.visibility === 'hidden' ||
            Number(shellStyle?.opacity) === 0 ||
            rootStyle?.display === 'none' ||
            rootStyle?.visibility === 'hidden' ||
            Number(rootStyle?.opacity) === 0 ||
            controlsStyle.display === 'none' ||
            controlsStyle.visibility === 'hidden' ||
            Number(controlsStyle.opacity) === 0;
    }

    /**
     * Get Twitch's internal player API (mediaPlayerInstance) via React fiber.
     * Returns object with getVolume(), setVolume(), isMuted(), setMuted() or null.
     */
    function getTwitchPlayerApi(video) {
        try {
            if (cachedApi && cachedApiFromElement?.isConnected &&
                (!video || cachedApiFromElement === video || cachedApiFromElement.contains(video) || video.contains(cachedApiFromElement))) {
                return cachedApi;
            }
            const playerSel = 'div[data-a-target="player-overlay-click-handler"], [data-a-target="video-player"], .video-player';
            const player = getPlayerContainer(video);
            const candidates = [
                video?.closest?.(playerSel),
                player,
                player?.closest?.(playerSel),
                player?.querySelector?.(playerSel),
                document.querySelector(playerSel)
            ].filter(Boolean);
            const uniqueCandidates = candidates.filter((candidate, index) => candidates.indexOf(candidate) === index);
            if (cachedApi && uniqueCandidates.includes(cachedApiFromElement)) {
                return cachedApi;
            }

            for (const el of uniqueCandidates) {
                let instance;
                for (const key in el) {
                    if (key.startsWith('__reactInternalInstance$') || key.startsWith('__reactFiber$')) {
                        instance = el[key];
                        break;
                    }
                }
                if (!instance) continue;

                let parent = instance.return;
                for (let i = 0; i < 50; i++) {
                    if (!parent || !parent.memoizedProps) break;
                    const player = parent.memoizedProps.mediaPlayerInstance;
                    if (player) {
                        const api = player.core ?? player.playerInstance?.core ?? player;
                        if (typeof api?.getVolume === 'function' && typeof api?.setVolume === 'function') {
                            cachedApi = api;
                            cachedApiFromElement = el;
                            return api;
                        }
                    }
                    parent = parent.return;
                }
            }
        } catch (e) { /* React structure may change */ }
        cachedApi = null;
        cachedApiFromElement = null;
        return null;
    }

    /**
     * Get effective volume (0 when muted, else 0-100). Use for display when unmuted.
     */
    function getVolume(video) {
        return isMuted(video) ? 0 : getUnderlyingVolume(video);
    }

    function getUnderlyingVolume(video) {
        return normalizer.getPreferredVolume(video, getRawVolume(video));
    }

    function getRawVolume(video) {
        try {
            const api = getTwitchPlayerApi(video);
            if (api && !nativeVolumeOwners.has(video)) {
                const vol = api.getVolume();
                return Math.round((typeof vol === 'number' ? vol : 0) * 100);
            }
        } catch (e) { /* fall through */ }
        return Math.round((Number(video?.volume) || 0) * 100);
    }

    /**
     * Set volume via Twitch API (preferred) or video element from percentage (0-100).
     */
    function setNativeVideoMuted(video, muted) {
        if (!video) return;
        video.muted = video.defaultMuted = !!muted;
    }

    function setVolume(video, value, options = {}) {
        normalizer.setPreferredVolume(video, value, options);
    }

    function setRawVolume(video, value, options = {}) {
        const preserveMute = options.preserveMute === true;
        if (!preserveMute && isMuted(video)) setMuted(video, false);
        const api = getTwitchPlayerApi(video);
        if (api) {
            try {
                // Setters may synchronously emit volumechange. Read that event
                // through the API too; a failed write returns ownership below.
                nativeVolumeOwners.delete(video);
                api.setVolume(Math.min(1, Math.max(0, value / 100)));
                return;
            } catch (e) { /* fall through */ }
        }
        nativeVolumeOwners.add(video);
        video.volume = value / 100;
        if (!preserveMute) {
            setNativeVideoMuted(video, false);
        }
    }

    /**
     * Check if muted via Twitch API or video element.
     */
    function isMuted(video) {
        try {
            const api = getTwitchPlayerApi(video);
            if (api && api.isMuted && !nativeMuteOwners.has(video)) return api.isMuted();
        } catch (e) { /* fall through */ }
        return !!video.muted;
    }

    function isMutedForDisplay(video) {
        // Twitch's initialization mute is temporary, not a listening preference.
        const savedMute = Date.now() <= startupLockUntil ? readSavedMute() : null;
        return savedMute ?? isMuted(video);
    }

    /**
     * Set mute state via Twitch API or video element.
     */
    function setMuted(video, muted) {
        const nextMuted = !!muted;
        if (!nextMuted) {
            stopStartupMuteGuard();
        }
        try {
            const api = getTwitchPlayerApi(video);
            if (api && api.setMuted) {
                nativeMuteOwners.delete(video);
                api.setMuted(nextMuted);
                setNativeVideoMuted(video, nextMuted);
                return;
            }
        } catch (e) { /* fall through */ }
        nativeMuteOwners.add(video);
        setNativeVideoMuted(video, nextMuted);
    }

    function toggleMute(video) {
        setMuted(video, !isMutedForDisplay(video));
    }

    /**
     * Restore volume and mute from localStorage. Call before syncing slider.
     */
    function restoreSavedVolume(video) {
        const savedMute = readSavedMute();
        const wasMuted = savedMute === null ? isMuted(video) : savedMute;
        if (savedMute === true) {
            setMuted(video, true);
        }
        const value = getSavedVolume();
        if (value !== null) {
            setVolume(video, value, { preserveMute: wasMuted });
        }
        setMuted(video, wasMuted);
        if (wasMuted) {
            startStartupMuteGuard(video);
        }
    }

    function restoreSavedVolumeBeforeControls(video = getVideoElement()) {
        if (!video) return false;
        startupLockUntil = Math.max(startupLockUntil, Date.now() + 2000);
        restoreSavedVolume(video);
        return true;
    }

    function stopStartupMuteGuard() {
        stopActiveStartupMuteGuard?.();
        stopActiveStartupMuteGuard = null;
    }

    function startStartupMuteGuard(video) {
        if (!shouldHoldSavedMute(video)) return;
        stopStartupMuteGuard();

        const guardUntil = Math.max(startupLockUntil, Date.now() + STARTUP_MUTE_GUARD_MS);
        const enforceSavedMute = () => {
            if (Date.now() > guardUntil || !shouldHoldSavedMute(video)) {
                stopStartupMuteGuard();
                return;
            }
            try {
                const api = getTwitchPlayerApi(video);
                if (api?.setMuted && (!api.isMuted || !api.isMuted())) {
                    api.setMuted(true);
                }
            } catch (e) { /* Twitch API may still be initializing */ }
            if (!video.muted || !video.defaultMuted) {
                setNativeVideoMuted(video, true);
            }
        };

        const timer = window.setInterval(enforceSavedMute, STARTUP_MUTE_GUARD_INTERVAL_MS);
        stopActiveStartupMuteGuard = () => {
            window.clearInterval(timer);
        };
        enforceSavedMute();
    }

    function shouldHoldSavedMute(video) {
        return !!video?.isConnected && readSavedMute() === true && Date.now() > userIntentUntil;
    }

    function markUserVolumeIntent() {
        cancelDelayedFirstAttachRestore();
        stopStartupMuteGuard();
        userIntentUntil = Date.now() + USER_INTENT_GRACE_MS;
    }

    function setSliderFromPlayer(slider, label, video) {
        try {
            const muted = isMutedForDisplay(video);
            const displayValue = getUnderlyingVolume(video);
            slider.value = String(displayValue);
            if (label) {
                label.textContent = muted ? 'Muted' : `${displayValue}%`;
            }
            updateSliderBar(slider);
            updateVolumeIndicator(document.getElementById(OVERLAY_ID), displayValue, muted);
        } catch (e) { /* prevent crash */ }
    }

    function ensureOptionsStyles() {
        installOptionsStyles({
            document, platform: 'twitch', styleId: OPTIONS_STYLE_ID,
            optionsButtonId: OPTIONS_BUTTON_ID, optionsPopupId: OPTIONS_POPUP_ID,
            accentDark: VOLUME_ACCENT_DARK
        });
    }

    function updateOptionsButtonState(btn = document.getElementById(OPTIONS_BUTTON_ID)) {
        if (!btn) return;
        const mode = getVolumeSliderMode();
        const label = 'Volume Slider Options';
        if (btn.dataset.tmVolumeMode !== mode) { btn.dataset.tmVolumeMode = mode; }
        if (btn.getAttribute('aria-label') !== label) { btn.setAttribute('aria-label', label); }
        if (btn.dataset.tmTooltip !== label) { btn.dataset.tmTooltip = label; }
        if (btn.hasAttribute('title')) { btn.removeAttribute('title'); }
    }

    function injectVolumeOptionsButton() {
        ensureOptionsStyles();
        const player = getPlayerContainer();
        if (isTwitchPreviewPlayer(player)) {
            removeVolumeOptionsButton();
            return;
        }
        const host = getTwitchRightControlsHost(player || undefined);
        const settingsWrapper = getTwitchSettingsWrapper(host);
        const settingsBtn = getTwitchSettingsButton(host);
        if (!host || !settingsWrapper || !settingsBtn) return;
        ensureNativeSettingsHoldIsolation();

        let wrapper = document.getElementById(`${OPTIONS_BUTTON_ID}-wrapper`);
        if (wrapper && wrapper.parentElement === host && wrapper.nextElementSibling === settingsWrapper) {
            updateOptionsButtonState();
            return;
        }
        if (wrapper && wrapper.querySelector(`#${OPTIONS_BUTTON_ID}`)) {
            host.insertBefore(wrapper, settingsWrapper);
            updateOptionsButtonState();
            return;
        }
        wrapper?.remove();

        wrapper = document.createElement('div');
        wrapper.id = `${OPTIONS_BUTTON_ID}-wrapper`;

        const btn = document.createElement('button');
        btn.id = OPTIONS_BUTTON_ID;
        btn.type = 'button';
        btn.className = settingsBtn.className || 'ScCoreButton-sc-ocjdkq-0 ScButtonIcon-sc-9yap0r-0';
        btn.setAttribute('aria-haspopup', 'true');
        btn.setAttribute('aria-expanded', 'false');
        btn.appendChild(createOptionsButtonIconSvg(document));
        updateOptionsButtonState(btn);

        btn.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            toggleVolumeOptionsPopup();
        });

        wrapper.appendChild(btn);
        host.insertBefore(wrapper, settingsWrapper);
    }

    function isOptionsButtonInPreferredSlot() {
        const host = getTwitchRightControlsHost();
        const settingsWrapper = getTwitchSettingsWrapper(host);
        const wrapper = document.getElementById(`${OPTIONS_BUTTON_ID}-wrapper`);
        return !!(host && settingsWrapper && wrapper && wrapper.parentElement === host && wrapper.nextElementSibling === settingsWrapper);
    }

    function removeVolumeOptionsButton() {
        document.getElementById(`${OPTIONS_BUTTON_ID}-wrapper`)?.remove();
        closeVolumeOptionsPopup();
    }

    let optionsPopupOutsideHandler = null;
    let optionsPopupKeyboardCleanup = null;
    let optionsPopupRepositionHandler = null;
    let optionsPopupOpener = null;
    let optionsPostCloseOutsideHandler = null;

    function getOptionsPopup() {
        return document.getElementById(OPTIONS_POPUP_ID);
    }

    function isOptionsPopupOpen() {
        const popup = getOptionsPopup();
        return !!popup && !popup.hasAttribute('hidden');
    }

    const { buildOptionsPopup, syncOptionsPopupState, syncNormalizationStatus, stopOptionsPreview } = createOptionsUi({
        document, optionsPopupId: OPTIONS_POPUP_ID, refreshOptionsPopupState,
        getVolumeSliderMode, setVolumeSliderMode,
        getVolumeAppearance, setVolumeAppearance,
        isNormalizationEnabled, setNormalizationEnabled,
        isNormalizationBoostEnabled, setNormalizationBoostEnabled,
        getNormalizationStatus: () => normalizer.getStatus(),
        getNormalizationDetails: () => normalizer.getDetails(),
        getVolumeStep, setVolumeStep, isAlwaysExpandedEnabled, setAlwaysExpandedEnabled,
        isSliderOnVideo, setSliderLocation, getSavedOverlayOpacityPercent,
        setSavedOverlayOpacityPercent, resetSavedOverlayOpacityPercent,
        getSavedOverlaySizePercent, setSavedOverlaySizePercent, resetSavedOverlaySizePercent,
        getSavedSliderThicknessPercent, setSavedSliderThicknessPercent, resetSavedSliderThicknessPercent,
        beginThicknessSliderPreview, endThicknessSliderPreview,
        beginSizeSliderPreview, endSizeSliderPreview,
        beginOpacitySliderPreview, endOpacitySliderPreview
    });

    function refreshOptionsPopupState() {
        syncOptionsPopupState(getOptionsPopup());
    }

    function ensureOptionsPopup() {
        const player = getPlayerContainer();
        const overlayHost = getVideoOverlayContainer(undefined, player);
        if (!overlayHost) return null;
        let popup = getOptionsPopup();
        if (!popup || !popup.isConnected) {
            closeVolumeOptionsPopup();
            popup?.remove();
            popup = buildOptionsPopup();
            ensurePlayerPositioning(overlayHost);
            overlayHost.appendChild(popup);
        }
        return popup;
    }

    function positionOptionsPopup(popup, resetScroll = false) {
        const btn = document.getElementById(OPTIONS_BUTTON_ID);
        const player = getPlayerContainer();
        const overlayHost = getVideoOverlayContainer(undefined, player);
        if (!btn || !overlayHost || !popup) return;
        const playerRect = overlayHost.getBoundingClientRect();
        const btnRect = btn.getBoundingClientRect();
        const bottomPx = playerRect.bottom - btnRect.top + 8;

        popup.style.right = `${Math.max(8, playerRect.right - btnRect.right)}px`;
        popup.style.bottom = `${Math.max(8, bottomPx)}px`;
        popup.style.left = 'auto';
        popup.style.top = 'auto';

        const margin = 8;
        // Scrolling must not change the player's menu height or its anchor.
        const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
        const playerHeight = playerRect.height - Math.max(margin, bottomPx) - margin;
        popup.style.maxHeight = `${Math.floor(Math.max(120, Math.min(playerHeight, viewportHeight - margin * 2)))}px`;

        const body = popup.querySelector('.tm-volume-options-body');
        if (!body) return;
        if (resetScroll) body.scrollTop = 0;
        else body.scrollTop = Math.min(body.scrollTop, Math.max(0, body.scrollHeight - body.clientHeight));
    }

    function hideTwitchControls() {
        const controlsRoot = getTwitchPlayerControlsRoot();
        const controlsShell = getTwitchPlayerControlsShell();
        const controls = getTwitchPlayerControlsSection();
        if (controlsShell) {
            controlsShell.setAttribute('aria-hidden', 'true');
        }
        if (controlsRoot) {
            controlsRoot.setAttribute('data-a-visible', 'false');
            controlsRoot.setAttribute('aria-hidden', 'true');
        }
        if (controls) {
            controls.setAttribute('aria-hidden', 'true');
        }
    }

    function isPointerOverTwitchPlayerArea() {
        const player = getPlayerContainer();
        const controlsRoot = getTwitchPlayerControlsRoot();
        return !!(player?.matches?.(':hover') || controlsRoot?.matches?.(':hover'));
    }

    function isClickOutsideTwitchPlayerArea(event) {
        const target = event.target;
        if (getPlayerContainer()?.contains?.(target)) return false;
        if (getTwitchPlayerControlsRoot()?.contains?.(target)) return false;
        return true;
    }

    function isTwitchVideoSurfaceClick(event) {
        const target = event.target;
        const player = getPlayerContainer();
        if (!target || !player?.contains?.(target)) return false;

        return !target.closest?.(
            '[data-a-target="player-controls"], button, a, input, select, textarea, ' +
            '[role="button"], [role="slider"], [role="menuitem"]'
        );
    }

    function startKeyboardControlsHold() {
        controlsVisibility.hold('keyboard-volume', KEYBOARD_CONTROLS_HOLD_MS);
    }

    function startOptionsControlsHold() {
        controlsVisibility.hold('options');
    }

    function stopOptionsControlsHold() {
        controlsVisibility.release('options');
    }

    function clearPostCloseControlsHold() {
        controlsVisibility.release('post-close');
        if (optionsPostCloseOutsideHandler) {
            document.removeEventListener('click', optionsPostCloseOutsideHandler, true);
            optionsPostCloseOutsideHandler = null;
        }
    }

    function endPostCloseControlsHold(hideControls) {
        clearPostCloseControlsHold();
        if (hideControls && !isNativeSettingsMenuOpen()) {
            hideTwitchControls();
        }
    }

    function startPostCloseControlsHold() {
        if (isNativeSettingsMenuOpen()) return;
        clearPostCloseControlsHold();
        controlsVisibility.hold('post-close', TWITCH_CONTROLS_OUTSIDE_CLOSE_HOLD_MS, () => {
            endPostCloseControlsHold(!isPointerOverTwitchPlayerArea());
        });

        optionsPostCloseOutsideHandler = (event) => {
            if (isClickOnNativeSettingsUi(event)) return;
            if (!isClickOutsideTwitchPlayerArea(event)) return;
            endPostCloseControlsHold(true);
        };
        document.addEventListener('click', optionsPostCloseOutsideHandler, true);
    }

    function markTwitchVolumeInteraction(overlay) {
        markVolumeChangedWhileExpanded(overlay);
        startPostCloseControlsHold();
    }

    function releaseTwitchVolumeFocusSoon(overlay) {
        window.setTimeout(() => {
            const active = document.activeElement;
            if (active && overlay?.contains?.(active) && !active.matches(':focus-visible')) {
                active.blur();
            }
        }, 0);
    }

    function openVolumeOptionsPopup() {
        clearPostCloseControlsHold();
        ensureOptionsStyles();
        const popup = ensureOptionsPopup();
        if (!popup) return;
        optionsPopupOpener = document.activeElement;
        refreshOptionsPopupState();
        popup.removeAttribute('hidden');
        positionOptionsPopup(popup, true);
        startOptionsControlsHold();
        document.getElementById(OPTIONS_BUTTON_ID)?.setAttribute('aria-expanded', 'true');
        popup.focus({ preventScroll: true });

        if (!optionsPopupOutsideHandler) {
            optionsPopupOutsideHandler = (event) => {
                const btn = document.getElementById(OPTIONS_BUTTON_ID);
                if (popup.contains(event.target) || btn?.contains(event.target)) return;
                if (event.target?.closest?.(TWITCH_NATIVE_SETTINGS_BUTTON_SELECTOR)) {
                    window.setTimeout(() => closeVolumeOptionsPopup(), 0);
                    return;
                }
                const clickedOutsideControls = !getTwitchPlayerControlsRoot()?.contains?.(event.target);
                closeVolumeOptionsPopup();
                if (clickedOutsideControls) startPostCloseControlsHold();
            };
            document.addEventListener('click', optionsPopupOutsideHandler, true);
        }
        if (!optionsPopupKeyboardCleanup) {
            optionsPopupKeyboardCleanup = bindOptionsPopupKeyboard({ document, popup, closePopup: closeVolumeOptionsPopup });
        }
        if (!optionsPopupRepositionHandler) {
            optionsPopupRepositionHandler = () => positionOptionsPopup(popup);
            window.addEventListener('resize', optionsPopupRepositionHandler, true);
            window.visualViewport?.addEventListener('resize', optionsPopupRepositionHandler, true);
            window.visualViewport?.addEventListener('scroll', optionsPopupRepositionHandler, true);
        }
    }

    function closeVolumeOptionsPopup(restoreFocus = false) {
        stopOptionsPreview();
        const popup = getOptionsPopup();
        if (popup) {
            if (popup.contains(document.activeElement)) document.activeElement.blur();
            popup.setAttribute('hidden', '');
        }
        stopOptionsControlsHold();
        document.getElementById(OPTIONS_BUTTON_ID)?.setAttribute('aria-expanded', 'false');

        if (optionsPopupOutsideHandler) {
            document.removeEventListener('click', optionsPopupOutsideHandler, true);
            optionsPopupOutsideHandler = null;
        }
        optionsPopupKeyboardCleanup?.();
        optionsPopupKeyboardCleanup = null;
        if (optionsPopupRepositionHandler) {
            window.removeEventListener('resize', optionsPopupRepositionHandler, true);
            window.visualViewport?.removeEventListener('resize', optionsPopupRepositionHandler, true);
            window.visualViewport?.removeEventListener('scroll', optionsPopupRepositionHandler, true);
            optionsPopupRepositionHandler = null;
        }
        if (restoreFocus) {
            const fallback = document.getElementById(OPTIONS_BUTTON_ID);
            (optionsPopupOpener?.isConnected ? optionsPopupOpener : fallback)?.focus();
        }
        optionsPopupOpener = null;
    }

    function setupNativeSettingsCloseHandler() {
        if (window.__tmTwitchVolumeNativeSettingsCloseBound) return;
        window.__tmTwitchVolumeNativeSettingsCloseBound = true;
        document.addEventListener('click', (event) => {
            if (event.target?.closest?.(TWITCH_NATIVE_SETTINGS_BUTTON_SELECTOR)) {
                window.setTimeout(() => closeVolumeOptionsPopup(), 0);
            }
        }, false);
        ensureNativeSettingsHoldIsolation();
    }

    function disconnectNativeSettingsObserver() {
        nativeSettingsObserver?.disconnect();
        nativeSettingsObserver = null;
        nativeSettingsObserverTarget = null;
    }

    function ensureNativeSettingsHoldIsolation() {
        const settingsBtn = getTwitchSettingsButton();
        if (!settingsBtn) return;
        if (nativeSettingsObserverTarget === settingsBtn) return;
        disconnectNativeSettingsObserver();
        nativeSettingsObserverTarget = settingsBtn;
        nativeSettingsObserver = new MutationObserver(() => {
            if (isNativeSettingsMenuOpen()) {
                endPostCloseControlsHold(false);
            }
        });
        nativeSettingsObserver.observe(settingsBtn, { attributes: true, attributeFilter: ['aria-expanded'] });
    }

    function toggleVolumeOptionsPopup() {
        if (isOptionsPopupOpen()) {
            closeVolumeOptionsPopup();
        } else {
            openVolumeOptionsPopup();
        }
    }

    function createOverlay(video, player, controlsHost) {
        // Prevent duplicates
        const existing = document.getElementById(OVERLAY_ID);
        if (existing) {
            return existing;
        }

        createStylesIfNeeded();

        const overlay = createVolumeOverlay({ document, overlayId: OVERLAY_ID });
        overlay._tmVolumeVideo = video;
        const cleanupRegistry = createCleanupRegistry();
        const keyboardFeedback = createVolumeFeedback({ window, player });
        cleanupRegistry.add(() => keyboardFeedback.dispose());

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
            releaseTwitchVolumeFocusSoon(overlay);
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
        const collapseHeldSliderOnVideoClick = (event) => {
            if (overlay.dataset.tmKeepExpanded !== 'true' || !isTwitchVideoSurfaceClick(event)) return;
            clearExpandedHold(overlay);
            setOverlayExpanded(overlay, false);
        };
        cleanupRegistry.listen(document, 'click', collapseHeldSliderOnVideoClick, true);

        const { iconCell, topRow, label, tickOverlay, slider } = createVolumeControlElements({
            document,
            overlay,
            sliderId: SLIDER_ID,
            valueLabelId: VALUE_LABEL_ID,
            makeVolumeIndicatorSvg,
            populateSliderTicks,
            getVolumeStep
        });
        cleanupRegistry.add(() => tickOverlay._tmSliderTicksCleanup?.());
        iconCell.addEventListener('mousedown', (event) => {
            event.preventDefault();
        });
        iconCell.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            markUserVolumeIntent();
            toggleMute(video);
            saveMute(isMuted(video));
            setSliderFromPlayer(slider, label, video);
            markTwitchVolumeInteraction(overlay);
            releaseTwitchVolumeFocusSoon(overlay);
        });
        topRow.style.display = 'flex';
        topRow.style.alignItems = 'center';
        topRow.style.gap = '0';
        topRow.style.flex = '0 0 auto';
        topRow.style.position = 'relative';
        topRow.style.width = `${VOLUME_LABEL_ROW_WIDTH_PX}px`;
        topRow.style.height = '40px';
        topRow.style.boxSizing = 'border-box';

        Object.assign(label.style, {
            font: '500 14px/40px "YouTube Noto", Roboto, Arial, Helvetica, sans-serif',
            color: '#fff',
            textAlign: 'center',
            textShadow: '0 0 2px rgb(0, 0, 0)',
            userSelect: 'none',
            letterSpacing: '0',
            position: 'absolute',
            left: '0',
            top: '0',
            width: '1px',
            height: '1px',
            overflow: 'hidden',
            clipPath: 'inset(50%)',
            whiteSpace: 'nowrap'
        });

        const syncInitialSliderState = (value, muted = false) => {
            syncVolumeControl({ slider, label, overlay, value, muted, updateSliderBar, updateVolumeIndicator });
        };

        // Initialize from localStorage to avoid the 100% to actual jump on stream load
        const initVol = getSavedVolume();
        if (readSavedMute() === null) saveMute(isMuted(video));
        if (initVol !== null) {
            syncInitialSliderState(initVol, isMutedForDisplay(video));
        } else {
            syncInitialSliderState(getUnderlyingVolume(video), isMutedForDisplay(video));
        }

        const applySliderValue = (value, { preserveMute = false, markInteraction = true } = {}) => {
            setVolume(video, value, { preserveMute });
            const muted = preserveMute ? isMutedForDisplay(video) : isMuted(video);
            saveMute(muted);
            label.textContent = muted ? 'Muted' : `${value}%`;
            updateSliderBar(slider);
            updateVolumeIndicator(overlay, value, muted);
            scheduleSaveVolume(value);
            if (markInteraction) markTwitchVolumeInteraction(overlay);
        };

        const applyKeyboardVolumeStep = (event) => {
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                event.preventDefault();
                event.stopPropagation();
                return;
            }
            const direction = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
            if (!direction) return;
            event.preventDefault();
            event.stopPropagation();
            const currentValue = getUnderlyingVolume(video);
            const nextValue = clampVolume(currentValue + (direction * KEYBOARD_VOLUME_STEP));
            if (nextValue !== currentValue) {
                markUserVolumeIntent();
                slider.value = String(nextValue);
                applySliderValue(nextValue, { preserveMute: true, markInteraction: false });
                startKeyboardControlsHold();
            }
            keyboardFeedback.show(nextValue, isMutedForDisplay(video));
        };
        slider.addEventListener('keydown', applyKeyboardVolumeStep);

        let playerWasLastPressed = false;
        const trackLastPressedArea = (event) => {
            const activePlayer = getPlayerContainer(video) || player;
            playerWasLastPressed = !!activePlayer?.contains?.(event.target);
        };
        document.addEventListener('pointerdown', trackLastPressedArea, true);

        const isEditableTarget = (target) => target instanceof window.Element && (
            target.isContentEditable ||
            !!target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')
        );

        const applyPlayerKeyboardVolumeStep = (event) => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
            if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
            if (isOptionsPopupOpen()) return;
            if (isEditableTarget(event.target)) return;
            const activePlayer = getPlayerContainer(video) || player;
            if (!playerWasLastPressed && !activePlayer?.contains?.(document.activeElement)) return;
            applyKeyboardVolumeStep(event);
        };
        document.addEventListener('keydown', applyPlayerKeyboardVolumeStep, true);
        const onExtensionKey = event => {
            const key = focusedTwitchExtensionKey(event, getPlayerContainer(video) || player);
            if (!key || isOptionsPopupOpen()) return;
            if (key === ' ') {
                keyboardFeedback.clear();
                if (video.paused) {
                    video.play().catch(() => {});
                } else {
                    video.pause();
                }
            } else if (key === 'm') {
                markUserVolumeIntent();
                toggleMute(video);
                saveMute(isMuted(video));
                setSliderFromPlayer(slider, label, video);
                keyboardFeedback.showMute(getUnderlyingVolume(video), isMuted(video));
            } else {
                applyKeyboardVolumeStep({ key, preventDefault() {}, stopPropagation() {} });
            }
        };
        window.addEventListener('message', onExtensionKey);
        cleanupRegistry.add(() => window.removeEventListener('message', onExtensionKey));

        cleanupRegistry.add(bindWheelVolumeStep({
            target: overlay,
            slider,
            getVolumeStep,
            beforeApply: () => markUserVolumeIntent(),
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
            onFinish: (event, wasDragging) => {
                if (wasDragging && event?.type !== 'blur') releaseTwitchVolumeFocusSoon(overlay);
            },
            finishLayout: () => {
                collapseOverlayIfIdle(overlay);
                updateOverlayOpacity(overlay);
            }
        });
        cleanupRegistry.add(() => rangePointer.dispose());

        slider.addEventListener('input', () => {
            markUserVolumeIntent();
            applySliderValue(rangePointer.readPressAwareValue());
        });

        slider.addEventListener('change', () => {
            markUserVolumeIntent();
            applySliderValue(readSteppedSliderValue(slider));
            cancelScheduledSaveVolume();
            saveVolume(Number(slider.value) || 0);
            releaseTwitchVolumeFocusSoon(overlay);
        });

        // Sync slider UI and persist volume on native changes. In replace-native
        // mode, the custom controls own volume and unmarked player writes are resets.
        const onVideoVolumeChange = () => {
            const now = Date.now();
            if (now <= startupLockUntil) {
                if (now > userIntentUntil && !startupCorrectionApplied) {
                    // Re-apply the saved level before displaying the corrected state.
                    const savedValue = getSavedVolume();
                    const muted = isMuted(video);
                    if (savedValue !== null && Math.abs(getUnderlyingVolume(video) - savedValue) > 1) {
                        setVolume(video, savedValue, { preserveMute: muted });
                    }
                    startupCorrectionApplied = true;
                }
                // Startup locks protect persistence, not the current mute/volume display.
                setSliderFromPlayer(slider, label, video);
                return;
            }
            try {
                const muted = isMuted(video);
                const playerVolume = getVolume(video);
                const savedValue = getSavedVolume();
                if (isNativeVolumeReplacementEnabled() && now > userIntentUntil &&
                    savedValue !== null && Math.abs(playerVolume - savedValue) > 1) {
                    cancelScheduledSaveVolume();
                    setVolume(video, savedValue, { preserveMute: muted });
                    if (!isNormalizationEnabled()) saveMute(muted);
                    setSliderFromPlayer(slider, label, video);
                    return;
                }
                setSliderFromPlayer(slider, label, video);
                if (!isNormalizationEnabled()) saveMute(muted);
                if (!muted) {
                    scheduleSaveVolume(playerVolume);
                }
            } catch (e) { /* prevent crash */ }
        };
        video.addEventListener('volumechange', onVideoVolumeChange);
        let sourceMutePending = false;
        const onSourceReset = () => {
            if (!isNormalizationEnabled()) return;
            const savedMute = readSavedMute();
            if (savedMute === null) return;
            // Hard player restarts can set initialization mute before emptied.
            // Lock persistence before the normalizer's source-reset writes.
            // Keep the saved choice through metadata and the final playing event:
            // Twitch can apply initialization mute between those events.
            sourceMutePending = true;
            startupLockUntil = Math.max(startupLockUntil, Date.now() + 2000);
            startupCorrectionApplied = false;
        };
        const onSourceReady = event => {
            if (!isNormalizationEnabled() || (event.type === 'playing' && !sourceMutePending)) return;
            const savedMute = readSavedMute();
            if (savedMute !== null) setMuted(video, savedMute);
            sourceMutePending = event.type !== 'playing';
        };
        for (const type of ['emptied', 'loadstart']) video.addEventListener(type, onSourceReset, true);
        for (const type of ['loadedmetadata', 'playing']) video.addEventListener(type, onSourceReady);
        cleanupRegistry.add(() => {
            for (const type of ['emptied', 'loadstart']) video.removeEventListener(type, onSourceReset, true);
            for (const type of ['loadedmetadata', 'playing']) video.removeEventListener(type, onSourceReady);
        });
        cleanupRegistry.add(bindNativeVolumeInput({ window, video, player, selector: '[data-a-target="player-volume-slider"]', excludeSelector: '[data-a-target="player-mute-unmute-button"]', normalizer,
            onChange: () => { markUserVolumeIntent(); saveMute(isMuted(video)); onVideoVolumeChange(); } }));
        const onNativeMuteInput = event => {
            if (isOptionsPopupOpen() || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
            const target = event.target;
            if (!(target instanceof window.Element) || isEditableTarget(target)) return;
            const activePlayer = getPlayerContainer(video) || player;
            const muteButton = event.type === 'click' && target.closest('[data-a-target="player-mute-unmute-button"]') && activePlayer.contains(target);
            const muteKey = event.type === 'keydown' && !event.repeat && event.key.toLowerCase() === 'm';
            if (!muteButton && !muteKey) return;
            const before = isMuted(video);
            markUserVolumeIntent();
            window.setTimeout(() => {
                if (!overlayLifecycle.owns(overlay) || !video.isConnected) return;
                saveMute(isMuted(video));
                setSliderFromPlayer(slider, label, video);
                if (muteKey && before !== isMuted(video)) keyboardFeedback.showMute(getUnderlyingVolume(video), isMuted(video));
            }, 0);
        };
        for (const type of ['click', 'keydown']) document.addEventListener(type, onNativeMuteInput, true);
        cleanupRegistry.add(() => {
            for (const type of ['click', 'keydown']) document.removeEventListener(type, onNativeMuteInput, true);
        });

        const onLayoutChange = () => {
            if (!overlay.isConnected) return;
            const activePlayer = getPlayerContainer(video);
            if (areTwitchControlsHidden(activePlayer)) {
                if (isSliderOnVideo()) {
                    updateVideoOverlayPosition(overlay, getVideoOverlayContainer(video, activePlayer), activePlayer);
                }
                if (isOverlayInteractionFocused(overlay)) {
                    updateOverlayOpacity(overlay);
                    return;
                }
                if (!isAlwaysExpandedEnabled()) {
                    clearExpandedHold(overlay);
                    setOverlayExpanded(overlay, false, true);
                }
                updateOverlayOpacity(overlay);
                return;
            }
            if (isOverlayInteractionFocused(overlay)) return;
            placeOverlay(overlay, activePlayer, getTwitchControlsHost(activePlayer));
        };
        window.addEventListener('resize', onLayoutChange);
        const controlsObserver = new MutationObserver(onLayoutChange);
        const controlsRootForLayout = getTwitchPlayerControlsRoot(player);
        const controlsForLayout = getTwitchPlayerControlsSection(player);
        if (controlsRootForLayout) {
            controlsObserver.observe(controlsRootForLayout, { attributes: true, attributeFilter: ['data-a-visible', 'class', 'aria-hidden', 'style'] });
        }
        if (controlsForLayout) {
            controlsObserver.observe(controlsForLayout, { attributes: true, attributeFilter: ['class', 'aria-hidden', 'style'] });
        }

        updateOverlayAppearance(overlay);
        placeOverlay(overlay, player, controlsHost);
        setSliderFromPlayer(slider, label, video);
        setOverlayExpanded(overlay, false, true);
        updateSliderThickness(overlay);

        const cleanup = () => {
            video.removeEventListener('volumechange', onVideoVolumeChange);
            window.removeEventListener('resize', onLayoutChange);
            document.removeEventListener('keydown', applyPlayerKeyboardVolumeStep, true);
            document.removeEventListener('pointerdown', trackLastPressedArea, true);
            controlsObserver.disconnect();
            cleanupRegistry.dispose();
            controlsVisibility.dispose();
            controlsVisibility = makeControlsVisibilityManager();
            if (optionsPostCloseOutsideHandler) {
                document.removeEventListener('click', optionsPostCloseOutsideHandler, true);
                optionsPostCloseOutsideHandler = null;
            }
            clearExpandedHold(overlay);
        };
        overlayLifecycle.set(overlay, cleanup);

        return overlay;
    }

    function disposeActiveOverlay() {
        normalizer.bind(null);
        flushScheduledSaveVolume();
        stopOptionsPreview();
        cancelDelayedFirstAttachRestore();
        overlayLifecycle.dispose();
        cachedApi = null;
        cachedApiFromElement = null;
    }

    function removeOverlay() {
        cancelScheduledSaveVolume();
        disposeActiveOverlay();
        document.getElementById(OVERLAY_ID)?.remove();
        applyNativeVolumeVisibility();
    }

    function cancelDelayedFirstAttachRestore() {
        if (!delayedFirstAttachRestoreTimer) return;
        window.clearTimeout(delayedFirstAttachRestoreTimer);
        delayedFirstAttachRestoreTimer = 0;
    }

    function attachSliderIfPossible() {
        resetVideoElement();
        const video = getVideoElement();
        const player = getPlayerContainer(video);
        const controlsHost = getTwitchControlsHost(player);
        if (isTwitchPreviewPlayer(player)) {
            removeOverlay();
            removeVolumeOptionsButton();
            return true;
        }
        // Keep the options button available even when the slider is off.
        if (!isOverlayEnabled()) {
            removeOverlay();
            injectVolumeOptionsButton();
            return !!document.getElementById(OPTIONS_BUTTON_ID);
        }

        // Dispose the outgoing UI before starting analysis for the new video.
        if (overlayLifecycle.active && !overlayLifecycle.active.root.isConnected) disposeActiveOverlay();
        let overlay = document.getElementById(OVERLAY_ID);
        if (overlay && overlay._tmVolumeVideo !== video) {
            disposeActiveOverlay();
            overlay = null;
        }
        if (!overlay && video && !normalizer.isBoundTo(video)) {
            restoreSavedVolumeBeforeControls(video);
            if (isNormalizationEnabled()) syncNormalization(video);
        }
        if (!video || !player || !controlsHost) {
            injectVolumeOptionsButton();
            return false;
        }
        // Only restore volume and schedule fade-in on first attach
        if (!overlay) {
            // Extend to at least 2s from now; cooperates with the longer lock
            // already set by scheduleReattach on channel navigation without shortening it
            startupLockUntil = Math.max(startupLockUntil, Date.now() + 2000);
            restoreSavedVolume(video);
            const createdOverlay = createOverlay(video, player, controlsHost);
            createdOverlay._tmVolumeVideo = video;
            cancelDelayedFirstAttachRestore();
            delayedFirstAttachRestoreTimer = window.setTimeout(() => {
                delayedFirstAttachRestoreTimer = 0;
                if (!overlayLifecycle.owns(createdOverlay) || !createdOverlay.isConnected ||
                    createdOverlay._tmVolumeVideo !== video || !video.isConnected) return;
                restoreSavedVolume(video);
                updateOverlayOpacity(createdOverlay);
            }, 1500);
        } else if (!isOverlayInteractionFocused(overlay)) {
            placeOverlay(overlay, player, controlsHost);
        } else {
            updateOverlayOpacity(overlay);
        }
        applyNativeVolumeVisibility();
        injectVolumeOptionsButton();
        ensureNativeSettingsHoldIsolation();
        ensureAttachObserver();
        syncNormalization();
        return true;
    }

    function getAttachObserverRoot() {
        return document.body;
    }

    function mutationAddsVideo(mutations) {
        return mutations.some((mutation) => [...mutation.addedNodes].some((node) =>
            node.nodeName === 'VIDEO' || !!node.querySelector?.('video')
        ));
    }

    let lastAttach = 0;
    const ATTACH_COOLDOWN_MS = 1000;
    let attachFrame = 0;
    let trailingAttachTimer = 0;

    function finishPendingAttach() {
        trailingAttachTimer = 0;
        resetVideoElement();
        if (attachSliderIfPossible()) lastAttach = Date.now();
    }

    function handleAttachObserverMutations(mutations) {
        syncTwitchAudioCompatibility(window, getVideoElement(), mutations);
        // The body observer also discovers whole-player replacements. Chat and
        // our own slider/status updates do not require player layout or settings.
        const ignoredSelector = '#tm-volume-slider-overlay,#tm-volume-options-popup,[data-tm-volume-feedback],.chat-scrollable-area__message-container,[data-a-target="chat-scroller"],.chat-room,.chat-list';
        const playerSelector = '.video-player,[data-a-target="video-player"],[data-a-target="player-overlay-click-handler"]';
        const relevant = mutations.some(({ target, addedNodes, removedNodes }) => {
            if (!addedNodes.length && !removedNodes.length) return false;
            if (target.nodeType === 1 && target.closest(ignoredSelector)) return false;
            if (target.nodeType === 1 && target.closest(playerSelector)) return true;
            return [...addedNodes, ...removedNodes].some(node => node.nodeType === 1 &&
                (node.matches(playerSelector + ',video') || node.querySelector(playerSelector + ',video')));
        });
        if (!relevant) return;

        const videoAdded = mutationAddsVideo(mutations);
        if (videoAdded && isOverlayEnabled() && isNormalizationEnabled()) {
            resetVideoElement();
            const video = getVideoElement();
            // Audio protection must not wait for the UI attachment cooldown.
            if (video && !normalizer.isBoundTo(video) && attachSliderIfPossible()) {
                lastAttach = Date.now();
                return;
            }
        }

        applyNativeVolumeVisibility();
        const overlay = document.getElementById(OVERLAY_ID);
        const button = document.getElementById(OPTIONS_BUTTON_ID);
        const overlayMissing = isOverlayEnabled() && (!overlay || !overlay.isConnected);
        const videoMayHaveChanged = isOverlayEnabled() && !!overlay && videoAdded;
        const buttonMissing = !button || !button.isConnected;
        const buttonMisplaced = !buttonMissing && !isOptionsButtonInPreferredSlot();
        if (buttonMissing || buttonMisplaced) {
            injectVolumeOptionsButton();
        }
        if (!overlayMissing && !videoMayHaveChanged) return;
        if (attachFrame || trailingAttachTimer) return;

        attachFrame = requestAnimationFrame(() => {
            attachFrame = 0;
            const remaining = ATTACH_COOLDOWN_MS - (Date.now() - lastAttach);
            if (remaining > 0) trailingAttachTimer = window.setTimeout(finishPendingAttach, remaining);
            else finishPendingAttach();
        });
    }

    function disconnectAttachObserver() {
        window.cancelAnimationFrame(attachFrame);
        window.clearTimeout(trailingAttachTimer);
        attachFrame = trailingAttachTimer = 0;
        attachObserver?.disconnect();
        attachObserver = null;
        attachObserverTarget = null;
        attachBootstrapObserver?.disconnect();
        attachBootstrapObserver = null;
    }

    function ensureAttachObserver() {
        if (!window.MutationObserver) return;
        const root = getAttachObserverRoot();
        if (!root) return;

        attachBootstrapObserver?.disconnect();
        attachBootstrapObserver = null;

        if (attachObserverTarget === root) return;
        attachObserver?.disconnect();
        attachObserverTarget = root;
        attachObserver = new MutationObserver(handleAttachObserverMutations);
        attachObserver.observe(root, { childList: true, subtree: true });
        injectVolumeOptionsButton();
    }

    function setupAttachObserver() {
        if (!window.MutationObserver) return;
        ensureAttachObserver();
        if (attachObserverTarget || attachBootstrapObserver) return;

        const bootstrapRoot = document.body || document.documentElement;
        if (!bootstrapRoot) return;
        attachBootstrapObserver = new MutationObserver(() => {
            if (!getAttachObserverRoot()) return;
            ensureAttachObserver();
            attachSliderIfPossible();
        });
        attachBootstrapObserver.observe(bootstrapRoot, { childList: true, subtree: true });
    }

    function setupInitialAttempts() {
        const maxAttempts = 20;
        const delayMs = 500;
        const attemptAttach = (attempt) => {
            if (attachSliderIfPossible() || attempt >= maxAttempts) return;
            window.setTimeout(() => attemptAttach(attempt + 1), delayMs);
        };
        attemptAttach(0);
    }

    function setupPlayerBoundaryResizeHandler() {
        window.addEventListener('resize', () => {
            if (playerBoundaryResizeFrame) return;
            playerBoundaryResizeFrame = window.requestAnimationFrame(() => {
                playerBoundaryResizeFrame = 0;
                resetVideoElement();
                attachSliderIfPossible();
                applyNativeVolumeVisibility();
            });
        }, true);
    }

    function setupNavigationHandler() {
        if (window.__tmTwitchVolumeNavPatched) return;
        window.__tmTwitchVolumeNavPatched = true;
        const getPathFromUrlArg = (urlArg) => {
            try {
                if (urlArg === undefined || urlArg === null || urlArg === '') {
                    return window.location.pathname;
                }
                return new URL(String(urlArg), window.location.href).pathname;
            } catch (e) {
                return window.location.pathname;
            }
        };

        const runReattach = () => {
            if (navReattachTimer) {
                clearTimeout(navReattachTimer);
                navReattachTimer = 0;
            }
            if (navLateRestoreTimer) {
                clearTimeout(navLateRestoreTimer);
                navLateRestoreTimer = 0;
            }

            // Invalidate stale player API and video caches so we re-discover fresh instances
            // after Twitch rebuilds its React fiber tree on channel navigation
            cachedApi = null;
            cachedApiFromElement = null;
            resetVideoElement();
            closeVolumeOptionsPopup();
            controlsVisibility.dispose();
            controlsVisibility = makeControlsVisibilityManager();
            disconnectNativeSettingsObserver();
            disconnectAttachObserver();

            // Set the startup lock IMMEDIATELY (not just when the new overlay is created at 700ms).
            // On fast machines Twitch re-initializes the player in <100ms and fires volumechange
            // before our reattach timeout fires. Without this, the OLD overlay's volumechange
            // listener would run while startupLockUntil is still 0, saving Twitch's reset
            // volume (typically 100%) over our persisted value - corrupting localStorage before
            // we even get a chance to restore.
            // Use 3500ms (vs 2000ms on initial load) - channel nav takes longer for Twitch
            // to fully re-initialize its player than a full page load does.
            startupLockUntil = Date.now() + 3500;
            startupCorrectionApplied = false;

            navReattachTimer = window.setTimeout(() => {
                removeOverlay();
                removeVolumeOptionsButton();
                attachSliderIfPossible();
                navReattachTimer = 0;
            }, NAV_REATTACH_DELAY_MS);

            // Late recovery restore: catches cases where Twitch's player finishes its own
            // volume initialization after our startup lock has already expired
            navLateRestoreTimer = window.setTimeout(() => {
                navLateRestoreTimer = 0;
                if (Date.now() <= userIntentUntil) return;
                const vid = getVideoElement();
                if (!vid) return;
                if (isTwitchPreviewPlayer(getPlayerContainer(vid))) return;
                const saved = getSavedVolume();
                if (saved !== null && Math.abs(getVolume(vid) - saved) > 1) {
                    restoreSavedVolume(vid);
                    const sliderEl = document.getElementById(SLIDER_ID);
                    const labelEl = document.getElementById(VALUE_LABEL_ID);
                    if (sliderEl) setSliderFromPlayer(sliderEl, labelEl, vid);
                }
            }, NAV_LATE_RESTORE_DELAY_MS);
        };

        const scheduleReattachIfPathChanged = (nextPath) => {
            const targetPath = nextPath || window.location.pathname;
            if (targetPath === lastKnownPath) return;
            lastKnownPath = targetPath;
            if (navDebounceTimer) {
                clearTimeout(navDebounceTimer);
                navDebounceTimer = 0;
            }
            navDebounceTimer = window.setTimeout(() => {
                navDebounceTimer = 0;
                runReattach();
            }, NAV_DEBOUNCE_MS);
        };

        const originalPushState = history.pushState;
        history.pushState = function () {
            const result = originalPushState.apply(this, arguments);
            scheduleReattachIfPathChanged(getPathFromUrlArg(arguments[2]));
            return result;
        };

        const originalReplaceState = history.replaceState;
        history.replaceState = function () {
            const result = originalReplaceState.apply(this, arguments);
            scheduleReattachIfPathChanged(getPathFromUrlArg(arguments[2]));
            return result;
        };

        window.addEventListener('popstate', () => {
            scheduleReattachIfPathChanged(window.location.pathname);
        }, true);
    }

    function init() {
        setupInitialAttempts();
        setupAttachObserver();
        setupPlayerBoundaryResizeHandler();
        setupNavigationHandler();
        setupNativeSettingsCloseHandler();
    }

    init();
}
