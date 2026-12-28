import { createSpeakerIconGroup, getSpeakerIconMode } from './speaker-icon.js';
import { getVolumeTickInterval } from './volume.js';
import { createVolumeNumberRenderer, VOLUME_NUMBER_FONT_FAMILY, VOLUME_NUMBER_FONT_SIZE, VOLUME_NUMBER_FONT_WEIGHT } from './volume-number.js';

export function createVolumeOverlay({ document, overlayId }) {
  const overlay = document.createElement('div');
  overlay.id = overlayId;
  overlay.className = 'tm-collapsed';
  Object.assign(overlay.style, {
    position: 'relative',
    transform: 'translateY(0)',
    width: '40px',
    minWidth: '0',
    maxWidth: 'none',
    height: '40px',
    minHeight: '40px',
    padding: '0',
    background: 'transparent',
    backdropFilter: 'none',
    WebkitBackdropFilter: 'none',
    borderRadius: '20px',
    border: 'none',
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: '0',
    zIndex: '2',
    pointerEvents: 'auto',
    boxSizing: 'border-box',
    overflow: 'hidden',
    opacity: '1',
    flex: '0 0 auto',
    margin: '0 4px',
    alignSelf: 'center',
    transition: 'width 0.22s cubic-bezier(0.16, 1, 0.3, 1)'
  });
  return overlay;
}

export function createOverlayUi(dependencies) {
  const {
    document, window, isAlwaysExpandedEnabled, isSliderOnVideo,
    updateOverlayOpacity, getVolumeStep,
    accentLight: VOLUME_ACCENT_LIGHT, accentDark: VOLUME_ACCENT_DARK, accentMid: VOLUME_ACCENT_MID,
    arcTrack: VOLUME_ARC_TRACK, expandedHoldMs: VOLUME_CHANGE_EXPANDED_HOLD_MS
  } = dependencies;

    const DEFAULT_VISUAL_THUMB_SIZE_PX = 22;
    const VOLUME_INDICATOR_CENTER = '20';
    const VOLUME_INDICATOR_TEXT_Y = '20';
    const VOLUME_ARC_RADIUS = '14.5';
    const VOLUME_ARC_STROKE_WIDTH = '3';
    const renderVolumeNumber = createVolumeNumberRenderer(document, Number(VOLUME_INDICATOR_CENTER));

    function updateSliderBar(slider) {
        const value = Number(slider.value) || 0;
        const pct = Math.min(Math.max(value, 0), 100);
        const fadeStart = Math.max(0, pct - 1);
        const fadeEnd = Math.min(100, pct + 1);
        const background = `linear-gradient(to right,
            ${VOLUME_ACCENT_LIGHT} 0%,
            ${VOLUME_ACCENT_DARK} ${getThumbAlignedTrackStop(fadeStart)},
            ${VOLUME_ACCENT_MID} ${getThumbAlignedTrackStop(pct)},
            rgba(255, 255, 255, 0.15) ${getThumbAlignedTrackStop(fadeEnd)},
            rgba(255, 255, 255, 0.15) 100%)`;
        const track = slider.parentElement?.querySelector?.('.tm-slider-track');
        if (track) {
            track.style.background = background;
            slider.style.background = 'transparent';
        } else {
            slider.style.background = background;
            slider.style.backgroundSize = '100% 100%';
            slider.style.backgroundPosition = 'center';
            slider.style.backgroundRepeat = 'no-repeat';
        }
    }

    function getThumbAlignedTrackStop(pct) {
        if (pct <= 0) return '0%';
        if (pct >= 100) return '100%';
        const factor = Number((0.5 - (pct / 100)).toFixed(4));
        if (factor === 0) return `${pct}%`;
        return `calc(${pct}% + var(--tm-thumb-size, ${DEFAULT_VISUAL_THUMB_SIZE_PX}px) * ${factor})`;
    }

    function updateVolumeIndicator(overlay, value, muted) {
        if (!overlay) return;
        const pct = Math.min(Math.max(Number(value) || 0, 0), 100);
        overlay.removeAttribute('title');
        overlay.setAttribute('aria-label', muted ? `Muted, volume ${Math.round(pct)}%` : `Volume ${Math.round(pct)}%`);
        const muteButton = overlay.querySelector('.tm-volume-icon-cell');
        if (muteButton) {
            const action = muted ? 'Unmute' : 'Mute';
            muteButton.setAttribute('aria-label', action);
            muteButton.removeAttribute('title');
        }

        const indicator = overlay.querySelector('.tm-volume-indicator');
        if (indicator) {
            indicator.classList.toggle('muted', muted);
            indicator.dataset.volumeIcon = getSpeakerIconMode(pct, muted);
        }
        const percent = overlay.querySelector('.tm-volume-percent');
        if (percent) {
            renderVolumeNumber(percent, muted ? 'M' : String(Math.round(pct)));
        }
        const arc = overlay.querySelector('.tm-volume-arc');
        if (arc) {
            arc.style.visibility = pct <= 0 ? 'hidden' : 'visible';
            arc.style.strokeLinecap = pct <= 0 ? 'butt' : 'round';
            const dash = pct >= 100 ? 100.01 : pct;
            const dashValue = `${dash} 100`;
            arc.setAttribute('stroke-dasharray', dashValue);
            arc.style.strokeDasharray = dashValue;
        }
    }

    function setOverlayExpanded(overlay, expanded, force = false, options = {}) {
        if (!overlay) return;
        if (!expanded && isAlwaysExpandedEnabled() && !options.ignoreAlwaysExpanded) {
            expanded = true;
        }
        if (!force && (
            (expanded && overlay.classList.contains('tm-expanded')) ||
            (!expanded && overlay.classList.contains('tm-collapsed'))
        )) {
            return;
        }
        const onVideo = isSliderOnVideo();
        overlay.classList.toggle('tm-on-video', onVideo);
        overlay.classList.toggle('tm-in-controls', !onVideo);
        const baseStyle = onVideo ? {
            position: 'absolute',
            left: '50%',
            zIndex: '10000',
            margin: '0',
            alignSelf: 'auto',
            flex: '0 0 auto',
            transition: 'width 0.22s cubic-bezier(0.16, 1, 0.3, 1), bottom 0.25s ease'
        } : {
            position: 'relative',
            left: 'auto',
            bottom: '',
            zIndex: '2',
            margin: '0 4px',
            alignSelf: 'center',
            flex: '0 0 auto',
            transition: 'width 0.22s cubic-bezier(0.16, 1, 0.3, 1)'
        };
        const pillStyle = {
            ...baseStyle,
            minWidth: '0',
            maxWidth: 'none',
            height: '40px',
            minHeight: '40px',
            borderRadius: '20px',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'flex-start',
            gap: '0',
            background: 'transparent',
            transform: onVideo ? 'translateX(-50%) scale(var(--tm-overlay-scale, 1))' : 'translateY(0)',
            transformOrigin: onVideo ? 'center bottom' : 'center center'
        };

        overlay.classList.toggle('tm-expanded', expanded);
        overlay.classList.toggle('tm-collapsed', !expanded);
        Object.assign(overlay.style, pillStyle, {
            width: expanded ? 'var(--tm-pill-expanded-width)' : '40px',
            padding: '0'
        });
        updateOverlayOpacity(overlay);
    }

    function shouldKeepOverlayExpanded(overlay) {
        // A range can retain pointer focus after release. Only keyboard focus
        // should keep the pill open once the pointer and drag have left it.
        return isAlwaysExpandedEnabled() ||
            overlay.matches(':hover') ||
            (overlay.contains(document.activeElement) && document.activeElement.matches(':focus-visible')) ||
            overlay.dataset.tmDragging === 'true';
    }

    function clearExpandedHoldTimer(overlay) {
        if (overlay._expandedHoldTimer) {
            clearTimeout(overlay._expandedHoldTimer);
            overlay._expandedHoldTimer = 0;
        }
    }

    function finishExpandedHoldIfDue(overlay) {
        if (!overlay) return;
        if (!overlay.isConnected) {
            clearExpandedHold(overlay);
            return;
        }
        if (shouldKeepOverlayExpanded(overlay)) return;
        if (Date.now() < (overlay._expandedHoldUntil || 0)) {
            scheduleExpandedHoldRelease(overlay);
            return;
        }
        clearExpandedHold(overlay);
        setOverlayExpanded(overlay, false);
    }

    function collapseOverlayIfIdle(overlay) {
        // Focus may move elsewhere in this event. Keep the original deadline.
        window.setTimeout(() => finishExpandedHoldIfDue(overlay), 0);
    }

    function clearExpandedHold(overlay) {
        if (overlay.dataset.tmKeepExpanded !== 'false') overlay.dataset.tmKeepExpanded = 'false';
        overlay._expandedHoldUntil = 0;
        clearExpandedHoldTimer(overlay);
    }

    function scheduleExpandedHoldRelease(overlay) {
        clearExpandedHoldTimer(overlay);
        const delay = Math.max(0, (overlay._expandedHoldUntil || 0) - Date.now());
        if (delay === 0) {
            finishExpandedHoldIfDue(overlay);
            return;
        }
        overlay._expandedHoldTimer = window.setTimeout(() => {
            overlay._expandedHoldTimer = 0;
            finishExpandedHoldIfDue(overlay);
        }, delay);
    }

    function markVolumeChangedWhileExpanded(overlay) {
        if (!overlay) return;
        if (isAlwaysExpandedEnabled()) {
            setOverlayExpanded(overlay, true);
            return;
        }
        if (overlay.dataset.tmKeepExpanded !== 'true') overlay.dataset.tmKeepExpanded = 'true';
        overlay._expandedHoldUntil = Date.now() + VOLUME_CHANGE_EXPANDED_HOLD_MS;
        setOverlayExpanded(overlay, true);
        scheduleExpandedHoldRelease(overlay);
    }

    function formatCssPx(value) {
        if (!Number.isFinite(value)) return '0px';
        const rounded = Number(value.toFixed(3));
        return `${rounded}px`;
    }

    function getDevicePixelRatio() {
        const ratio = Number(window.devicePixelRatio);
        return Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
    }

    function getTickOverlayScale(tickOverlay) {
        const overlay = tickOverlay?.closest?.('#tm-volume-slider-overlay');
        if (!overlay?.classList?.contains('tm-on-video')) return 1;
        const scales = [
            window.getComputedStyle?.(overlay)?.getPropertyValue('--tm-overlay-scale'),
            overlay.style?.getPropertyValue?.('--tm-overlay-scale')
        ];
        for (const rawScale of scales) {
            const scale = Number.parseFloat(rawScale);
            if (Number.isFinite(scale) && scale > 0) return scale;
        }
        return 1;
    }

    function syncSliderTicksToDevicePixels(tickOverlay, ticks) {
        if (!tickOverlay || !ticks?.length) return false;
        const rect = tickOverlay.getBoundingClientRect?.();
        const scale = getTickOverlayScale(tickOverlay);
        const rectLeft = Number(rect?.left) || 0;
        const width = (Number(rect?.width) || 0) / scale;
        const ratio = getDevicePixelRatio();
        const tickWidth = 1 / (ratio * scale);
        const layoutKey = `${width.toFixed(3)}|${rectLeft.toFixed(3)}|${scale}|${ratio}|${ticks.length}`;
        if (tickOverlay._tmLastTickLayout === layoutKey) return width > 0;
        tickOverlay.style.setProperty('--tm-slider-tick-width', formatCssPx(tickWidth));
        if (width <= 0) return false;

        ticks.forEach((tick) => {
            const pct = Number(tick.dataset.tmTickPct);
            if (!Number.isFinite(pct)) return;
            const rawCenter = width * (pct / 100);
            const rawLeft = rawCenter - (tickWidth / 2);
            const rawScreenLeft = rectLeft + (rawLeft * scale);
            const snappedScreenLeft = Math.round(rawScreenLeft * ratio) / ratio;
            const snappedLeft = (snappedScreenLeft - rectLeft) / scale;
            tick.style.left = formatCssPx(snappedLeft);
        });
        tickOverlay._tmLastTickLayout = layoutKey;
        tickOverlay.style.visibility = '';
        return true;
    }

    function populateSliderTicks(tickOverlay) {
        if (!tickOverlay) return;
        tickOverlay._tmSliderTicksCleanup?.();
        delete tickOverlay._tmLastTickLayout;
        tickOverlay.textContent = '';
        const ticks = [];
        const fragment = document.createDocumentFragment();
        const interval = getVolumeTickInterval(getVolumeStep());
        tickOverlay.dataset.tmTickInterval = String(interval);
        for (let pct = interval; pct < 100; pct += interval) {
            const tick = document.createElement('span');
            tick.className = 'tm-slider-tick';
            tick.classList.toggle('tm-slider-tick-major', pct % 10 === 0);
            tick.dataset.tmTickPct = String(pct);
            tick.setAttribute('aria-hidden', 'true');
            tick.style.left = `${pct}%`;
            fragment.appendChild(tick);
            ticks.push(tick);
        }
        tickOverlay.appendChild(fragment);

        let frame = 0;
        const sync = () => {
            frame = 0;
            return syncSliderTicksToDevicePixels(tickOverlay, ticks);
        };
        const scheduleSync = () => {
            if (frame) return;
            if (typeof window.requestAnimationFrame === 'function') {
                frame = window.requestAnimationFrame(sync);
                return;
            }
            sync();
        };
        const resizeObserver = typeof window.ResizeObserver === 'function'
            ? new window.ResizeObserver(scheduleSync)
            : null;
        resizeObserver?.observe(tickOverlay);
        window.addEventListener('resize', scheduleSync, { passive: true });
        tickOverlay._tmSliderTicksPopulate = () => populateSliderTicks(tickOverlay);
        tickOverlay._tmSliderTicksSync = sync;
        tickOverlay._tmSliderTicksCleanup = () => {
            if (frame && typeof window.cancelAnimationFrame === 'function') {
                window.cancelAnimationFrame(frame);
            }
            frame = 0;
            resizeObserver?.disconnect();
            window.removeEventListener('resize', scheduleSync);
            delete tickOverlay._tmSliderTicksPopulate;
            delete tickOverlay._tmSliderTicksSync;
        };
        scheduleSync();
    }

    function makeVolumeIndicatorSvg() {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('width', '40');
        svg.setAttribute('height', '40');
        svg.setAttribute('viewBox', '0 0 40 40');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');

        const makeCircle = (className, attrs) => {
            const circle = document.createElementNS(ns, 'circle');
            if (className) circle.setAttribute('class', className);
            Object.entries(attrs).forEach(([key, value]) => {
                circle.setAttribute(key, value);
            });
            svg.appendChild(circle);
            return circle;
        };

        const appendSpeakerIcon = (className, mode, transform) => {
            const group = createSpeakerIconGroup(document, mode);
            group.setAttribute('class', `${className} tm-volume-speaker-icon`);
            group.setAttribute('transform', transform);
            svg.appendChild(group);
        };

        makeCircle('tm-volume-arc-track', {
            cx: VOLUME_INDICATOR_CENTER,
            cy: VOLUME_INDICATOR_CENTER,
            r: VOLUME_ARC_RADIUS,
            fill: 'none',
            stroke: VOLUME_ARC_TRACK,
            'stroke-width': VOLUME_ARC_STROKE_WIDTH,
            transform: 'rotate(-90 20 20)'
        });
        makeCircle('tm-volume-arc', {
            cx: VOLUME_INDICATOR_CENTER,
            cy: VOLUME_INDICATOR_CENTER,
            r: VOLUME_ARC_RADIUS,
            fill: 'none',
            stroke: VOLUME_ACCENT_LIGHT,
            'stroke-width': VOLUME_ARC_STROKE_WIDTH,
            'stroke-dasharray': '0 100',
            'visibility': 'hidden',
            'pathLength': '100',
            transform: 'rotate(-90 20 20)'
        });
        const percent = document.createElementNS(ns, 'text');
        percent.setAttribute('class', 'tm-volume-percent');
        percent.setAttribute('x', VOLUME_INDICATOR_CENTER);
        percent.setAttribute('y', VOLUME_INDICATOR_TEXT_Y);
        percent.setAttribute('text-anchor', 'middle');
        percent.setAttribute('dominant-baseline', 'central');
        percent.setAttribute('alignment-baseline', 'central');
        percent.setAttribute('font-family', VOLUME_NUMBER_FONT_FAMILY);
        percent.setAttribute('font-size', String(VOLUME_NUMBER_FONT_SIZE));
        percent.setAttribute('font-weight', String(VOLUME_NUMBER_FONT_WEIGHT));
        percent.textContent = '0';
        svg.appendChild(percent);

        appendSpeakerIcon('tm-volume-speaker-muted', 'muted', 'translate(8 8)');
        appendSpeakerIcon('tm-volume-speaker-low', 'low', 'translate(8 8)');
        appendSpeakerIcon('tm-volume-speaker-high', 'high', 'translate(8 8)');

        return svg;
    }

  return { updateSliderBar, updateVolumeIndicator, setOverlayExpanded, shouldKeepOverlayExpanded, clearExpandedHold, collapseOverlayIfIdle, markVolumeChangedWhileExpanded, makeVolumeIndicatorSvg, populateSliderTicks };
}
