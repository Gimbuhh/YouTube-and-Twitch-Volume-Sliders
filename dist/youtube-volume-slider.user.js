// ==UserScript==
// @name         YouTube Volume Slider
// @namespace    https://github.com/Gimbuhh/YouTube-and-Twitch-Volume-Sliders
// @version      3.2
// @description  Compact YouTube volume controls with optional automatic volume normalization.
// @author       Gimbuhh (Made using AI)
// @icon         https://www.youtube.com/favicon.ico
// @match        https://www.youtube.com/*
// @updateURL    https://github.com/Gimbuhh/YouTube-and-Twitch-Volume-Sliders/releases/latest/download/youtube-volume-slider.user.js
// @downloadURL  https://github.com/Gimbuhh/YouTube-and-Twitch-Volume-Sliders/releases/latest/download/youtube-volume-slider.user.js
// @run-at       document-start
// @grant        none
// ==/UserScript==
"use strict";

(() => {
  // src/shared/styles.js
  function createStyleElement(document2, id) {
    if (document2.getElementById(id)) return null;
    const parent = document2.head || document2.documentElement;
    if (!parent) return null;
    const style = document2.createElement("style");
    style.id = id;
    parent.appendChild(style);
    return style;
  }
  var fillStyleTemplate = (template, values) => template.replace(/\{\{([A-Za-z0-9]+)\}\}/g, (_, key) => {
    if (!(key in values)) throw new Error(`Missing style token ${key}`);
    return values[key];
  });

  // src/shared/player-tooltips.js
  var selector = "[data-tm-tooltip]";
  var tooltipId = "tm-volume-player-tooltip";
  var css = `
.tm-player-tooltip {
  box-sizing:border-box; position:absolute; z-index:10002; width:max-content;
  max-width:320px; padding:5px 9px; border:0; border-radius:8px;
  background:rgba(0,0,0,.3); color:#eee; backdrop-filter:blur(12px);
  font:500 13px/15px "YouTube Noto",Roboto,Arial,Helvetica,sans-serif;
  letter-spacing:normal; text-align:left; text-shadow:none; text-transform:none;
  white-space:normal; overflow-wrap:anywhere; pointer-events:none;
  animation:none; transition:none;
}
.tm-player-tooltip[data-platform="twitch"] {
  position:fixed;
  padding:4px 8px; border-radius:4px; backdrop-filter:none;
  background:var(--color-background-tooltip,#fff); color:var(--color-text-tooltip,#0e0e10);
  font:600 14px/1.4 var(--font-base,Inter,Roobert,"Helvetica Neue",Helvetica,Arial,sans-serif);
  animation:tm-tooltip-pop-in 100ms ease backwards;
  transform-origin:center;
}
@keyframes tm-tooltip-pop-in {
  from { opacity:0; transform:scale(.9); }
  to { opacity:1; transform:scale(1); }
}
@media (prefers-reduced-motion:reduce) {
  .tm-player-tooltip[data-platform="twitch"] { animation:none; }
}
.tm-player-tooltip[data-platform="twitch"]::after {
  content:""; position:absolute; top:100%; left:var(--tm-tooltip-arrow-x,50%);
  transform:translateX(-50%); border:5px solid transparent; border-bottom:0;
  border-top-color:var(--color-background-tooltip,#fff);
}
.tm-player-tooltip[data-platform="twitch"][data-placement="bottom"]::after {
  top:auto; bottom:100%; border-top:0; border-bottom:5px solid var(--color-background-tooltip,#fff);
}
/* YouTube keeps its previous tooltip fading after entering a custom control.
   Keep one label visible and make control-button handoffs immediate. Seek
   previews retain their own transitions. Display remains owned by YouTube. */
#movie_player:has(.tm-player-tooltip[data-platform="youtube"]) .ytp-tooltip {
  visibility:hidden !important;
}
#movie_player:has(.ytp-chrome-bottom button:hover:not([data-tm-tooltip])) .ytp-tooltip.ytp-bottom:not(.ytp-preview):not(.ytp-tooltip-progress-bar-style) {
  opacity:1 !important; transition:none !important;
}`;
  function installPlayerTooltips(window2, platform) {
    const { document: document2 } = window2;
    let target = null, tooltip = null, observer = null, showTimer = null;
    const rootSelector = platform === "youtube" ? "#movie_player" : '.video-player,[data-a-target="player-overlay-click-handler"]';
    function getVisiblePlayer(element) {
      if (!element?.isConnected || element.hidden || !element.dataset.tmTooltip) {
        return null;
      }
      const root = element.closest(rootSelector);
      if (!root) {
        return null;
      }
      if (platform === "youtube") {
        if (element.getAttribute("aria-expanded") === "true" || document2.getElementById("tm-volume-options-popup")?.hasAttribute("hidden") === false) {
          return null;
        }
        if (root.classList.contains("ytp-settings-shown")) {
          return null;
        }
        for (const menu of root.querySelectorAll(".ytp-popup:not(button)")) {
          if (menu.getClientRects().length && window2.getComputedStyle(menu).visibility !== "hidden") {
            return null;
          }
        }
      } else if (element.closest('[data-a-target="player-controls"]')?.getAttribute("data-a-visible") === "false") {
        return null;
      }
      for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
        const style = window2.getComputedStyle(ancestor);
        if (ancestor.hidden || style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
          return null;
        }
        if (ancestor === root && platform === "youtube") {
          break;
        }
      }
      return root;
    }
    function hide() {
      if (!showTimer && !observer && !tooltip && !target) {
        return;
      }
      window2.clearTimeout(showTimer);
      showTimer = null;
      observer?.disconnect();
      observer = null;
      tooltip?.remove();
      tooltip = null;
      target = null;
    }
    function show() {
      const root = getVisiblePlayer(target);
      if (!root) {
        hide();
        return;
      }
      const style = createStyleElement(document2, "tm-volume-player-tooltip-style");
      if (style) {
        style.textContent = css;
      }
      tooltip = document2.createElement("div");
      tooltip.id = tooltipId;
      tooltip.className = "tm-player-tooltip";
      tooltip.dataset.platform = platform;
      tooltip.setAttribute("role", "tooltip");
      tooltip.textContent = target.dataset.tmTooltip;
      const nativeText = platform === "youtube" && root.querySelector(".ytp-tooltip .ytp-tooltip-bottom-text");
      if (nativeText) {
        const native = window2.getComputedStyle(nativeText);
        for (const property of ["font", "color", "backgroundColor", "borderRadius", "padding", "backdropFilter", "boxShadow"]) {
          tooltip.style[property] = native[property];
        }
      }
      const fixed = platform === "twitch";
      const host = fixed ? document2.fullscreenElement || document2.body : root;
      host.appendChild(tooltip);
      const box = root.getBoundingClientRect(), anchor = target.getBoundingClientRect();
      const sx = fixed ? 1 : box.width / root.offsetWidth || 1, sy = fixed ? 1 : box.height / root.offsetHeight || 1;
      const originX = fixed ? 0 : box.left + root.clientLeft * sx, originY = fixed ? 0 : box.top + root.clientTop * sy;
      const leftEdge = Math.max(fixed ? box.left + 8 : 8, (8 - originX) / sx);
      const rightEdge = Math.min(fixed ? box.right - 8 : root.clientWidth - 8, (window2.innerWidth - 8 - originX) / sx);
      tooltip.style.maxWidth = `${Math.max(0, Math.min(320, rightEdge - leftEdge))}px`;
      const width = tooltip.offsetWidth, height = tooltip.offsetHeight;
      const center = ((anchor.left + anchor.right) / 2 - originX) / sx;
      const desiredLeft = platform === "twitch" ? (anchor.right - originX) / sx - width : center - width / 2;
      const left = Math.max(leftEdge, Math.min(desiredLeft, rightEdge - width));
      const controls = platform === "youtube" && target.closest(".ytp-chrome-bottom");
      const anchorTop = controls ? controls.getBoundingClientRect().top : anchor.top;
      const above = Math.floor((anchorTop - originY) / sy - height - 10);
      const below = above < (fixed ? Math.max(0, box.top) : Math.max(0, -originY / sy));
      tooltip.dataset.placement = below ? "bottom" : "top";
      tooltip.style.left = `${left}px`;
      tooltip.style.top = `${below ? (anchor.bottom - originY) / sy + 10 : above}px`;
      tooltip.style.setProperty("--tm-tooltip-arrow-x", `${Math.max(8, Math.min(width - 8, center - left))}px`);
      const ignoredYoutubeProgressSelector = ".ytp-progress-bar-container, .ytp-time-display";
      observer = new window2.MutationObserver((mutations) => {
        if (platform === "youtube" && mutations.every((mutation) => mutation.type === "attributes" && mutation.attributeName === "style" && mutation.target.nodeType === 1 && mutation.target.closest?.(ignoredYoutubeProgressSelector))) {
          return;
        }
        if (!getVisiblePlayer(target)) {
          hide();
          return;
        }
        const nextText = target.dataset.tmTooltip;
        if (tooltip.textContent !== nextText) {
          tooltip.textContent = nextText;
        }
      });
      observer.observe(root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["hidden", "aria-expanded", "data-tm-tooltip", "data-a-visible", "class", "style"]
      });
      if (fixed) {
        for (let ancestor = root.parentElement; ancestor; ancestor = ancestor.parentElement) {
          observer.observe(ancestor, { childList: true, attributes: true, attributeFilter: ["hidden", "class", "style"] });
        }
      }
    }
    function enter(element, delay) {
      if (element === target) {
        return;
      }
      hide();
      if (!getVisiblePlayer(element)) {
        return;
      }
      target = element;
      if (delay) {
        showTimer = window2.setTimeout(show, delay);
      } else {
        show();
      }
    }
    document2.addEventListener("pointerover", (event) => {
      if (event.pointerType === "touch") {
        return;
      }
      const eventTarget = event.target;
      if (!eventTarget || eventTarget.nodeType !== 1) {
        return;
      }
      if (!target && platform === "youtube") {
        const player = document2.getElementById("movie_player");
        if (player && !player.contains(eventTarget)) {
          return;
        }
      }
      const element = eventTarget.closest?.(selector);
      if (element) {
        enter(element, platform === "youtube" ? 0 : 200);
      } else if (target && !target.contains(eventTarget)) {
        hide();
      }
    }, true);
    document2.addEventListener("pointerout", (event) => {
      if (!target?.contains(event.target) || target.contains(event.relatedTarget)) {
        return;
      }
      hide();
    }, true);
    document2.addEventListener("focusin", (event) => {
      const element = event.target.closest?.(selector);
      if (element?.matches(":focus-visible")) {
        enter(element, 0);
      }
    }, true);
    document2.addEventListener("focusout", (event) => {
      if (target?.contains(event.target)) {
        hide();
      }
    }, true);
    for (const type of ["pointerdown", "click"]) {
      document2.addEventListener(type, hide, true);
    }
    document2.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        hide();
      }
    }, true);
    window2.addEventListener("scroll", (event) => {
      if (!target && !showTimer) {
        return;
      }
      if (event.target === document2 || event.target === window2 || event.target.contains?.(target)) {
        hide();
      }
    }, { capture: true, passive: true });
    window2.addEventListener("resize", hide, { passive: true });
    document2.addEventListener("fullscreenchange", hide);
  }

  // src/shared/volume.js
  var clampVolume = (value) => Math.min(100, Math.max(0, Number(value) || 0));
  var VOLUME_STEPS = [1, 2, 5, 10];
  function normalizeVolumeStep(value) {
    const step = Number(value);
    return VOLUME_STEPS.includes(step) ? step : null;
  }
  function snapToStep(value, step) {
    const normalizedStep = normalizeVolumeStep(step) || 1;
    return clampVolume(Math.round(clampVolume(value) / normalizedStep) * normalizedStep);
  }
  function stepVolume(value, direction, step) {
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
  function getVolumeTickInterval(step) {
    const normalizedStep = normalizeVolumeStep(step) || 1;
    return normalizedStep === 1 ? 10 : normalizedStep;
  }
  function createVolumePersistence({ window: window2, storage, storageKey, debounceMs, getVolumeStep }) {
    let saveTimer = 0;
    let scheduledVolume = 0;
    let sessionVolume = null;
    let hasUnsavedSessionVolume = false;
    function getSavedVolume() {
      if (hasUnsavedSessionVolume) return sessionVolume;
      if (!storage?.getItem) return sessionVolume;
      try {
        const saved = storage.getItem(storageKey);
        if (saved === null || saved === void 0) {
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
      } catch {
      }
    }
    function cancelScheduledSaveVolume() {
      if (!saveTimer) return;
      window2.clearTimeout(saveTimer);
      saveTimer = 0;
    }
    function scheduleSaveVolume(value) {
      cancelScheduledSaveVolume();
      scheduledVolume = value;
      saveTimer = window2.setTimeout(flushScheduledSaveVolume, debounceMs);
    }
    function flushScheduledSaveVolume() {
      if (!saveTimer) return;
      cancelScheduledSaveVolume();
      saveVolume(scheduledVolume);
    }
    return { getSavedVolume, readSteppedSliderValue, saveVolume, scheduleSaveVolume, cancelScheduledSaveVolume, flushScheduledSaveVolume };
  }
  function createMutePersistence({ storage, storageKey }) {
    let sessionMute = null;
    let hasUnsavedSessionMute = false;
    function readSavedMute() {
      if (hasUnsavedSessionMute) return sessionMute;
      if (!storage?.getItem) return sessionMute;
      try {
        const saved = storage.getItem(storageKey);
        if (saved === "true") {
          sessionMute = true;
          return true;
        }
        if (saved === "false") {
          sessionMute = false;
          return false;
        }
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
        storage.setItem(storageKey, next ? "true" : "false");
        hasUnsavedSessionMute = false;
      } catch {
      }
    }
    return { readSavedMute, saveMute };
  }

  // src/shared/lufs-meter.js
  function createLufsMeter(sampleRate) {
    if (!Number.isFinite(sampleRate) || sampleRate < 8e3) throw new RangeError("Invalid audio sample rate");
    const shelfK = Math.tan(Math.PI * 1681.974450955533 / sampleRate);
    const shelfQ = 0.7071752369554196;
    const high = 10 ** (3.999843853973347 / 20);
    const middle = high ** 0.4996667741545416;
    const shelfDenominator = 1 + shelfK / shelfQ + shelfK * shelfK;
    const shelf = [
      (high + middle * shelfK / shelfQ + shelfK * shelfK) / shelfDenominator,
      2 * (shelfK * shelfK - high) / shelfDenominator,
      (high - middle * shelfK / shelfQ + shelfK * shelfK) / shelfDenominator,
      2 * (shelfK * shelfK - 1) / shelfDenominator,
      (1 - shelfK / shelfQ + shelfK * shelfK) / shelfDenominator
    ];
    const highPassK = Math.tan(Math.PI * 38.13547087602444 / sampleRate);
    const highPassDenominator = 1 + highPassK / 0.5003270373238773 + highPassK * highPassK;
    const highPass = [
      1,
      -2,
      1,
      2 * (highPassK * highPassK - 1) / highPassDenominator,
      (1 - highPassK / 0.5003270373238773 + highPassK * highPassK) / highPassDenominator
    ];
    const frameLength = Math.round(sampleRate / 20);
    const attackLength = Math.round(sampleRate / 200);
    const powers = new Float64Array(60);
    const [s0, s1, s2, sa1, sa2] = shelf;
    const [h0, h1, h2, ha1, ha2] = highPass;
    let states = [], weights = [], rawEnergy = [], frameEnergy = [], attackEnergy = [];
    let frameSamples = 0, frameCount = 0, attackSamples = 0;
    let previousAttack = 0, rapidSamples = 0, reportEnergy = 0, reportSamples = 0;
    let trackingAttack = false;
    const lufs = (power) => power > 0 ? -0.691 + 10 * Math.log10(power) : -Infinity;
    return {
      process(channels, onFrame, onAttack) {
        if (!channels.length || !channels[0]?.length) return;
        if (trackingAttack && !onAttack) {
          attackSamples = previousAttack = rapidSamples = reportEnergy = reportSamples = 0;
          attackEnergy.fill(0);
        }
        trackingAttack = !!onAttack;
        if (channels.length !== states.length) {
          if (channels.length > 6) throw new RangeError("Unsupported channel layout");
          states = channels.map(() => new Float64Array(4));
          weights = channels.length === 6 ? [1, 1, 1, 0, 1.41, 1.41] : channels.length === 5 ? [1, 1, 1, 1.41, 1.41] : channels.length === 4 ? [1, 1, 1.41, 1.41] : channels.map(() => 1);
          rawEnergy = channels.map(() => 0);
          frameEnergy = channels.map(() => 0);
          attackEnergy = channels.map(() => 0);
          powers.fill(0);
          frameSamples = frameCount = attackSamples = 0;
          previousAttack = rapidSamples = reportEnergy = reportSamples = 0;
        }
        let offset = 0;
        while (offset < channels[0].length) {
          const count = Math.min(channels[0].length - offset, frameLength - frameSamples, trackingAttack ? attackLength - attackSamples : Infinity);
          const end = offset + count;
          for (let channel = 0; channel < channels.length; channel++) {
            const input = channels[channel], state = states[channel], weight = weights[channel];
            let z0 = state[0], z1 = state[1], z2 = state[2], z3 = state[3];
            let raw = rawEnergy[channel], energy = frameEnergy[channel], attack = attackEnergy[channel];
            for (let index = offset; index < end; index++) {
              const value = input[index];
              raw += value * value;
              const filtered = s0 * value + z0;
              z0 = s1 * value - sa1 * filtered + z1;
              z1 = s2 * value - sa2 * filtered;
              const weighted = h0 * filtered + z2;
              z2 = h1 * filtered - ha1 * weighted + z3;
              z3 = h2 * filtered - ha2 * weighted;
              const power2 = weight * weighted * weighted;
              energy += power2;
              if (trackingAttack) attack += power2;
            }
            if (!Number.isFinite(raw) || !Number.isFinite(energy)) throw new RangeError("Invalid audio sample");
            state[0] = z0;
            state[1] = z1;
            state[2] = z2;
            state[3] = z3;
            rawEnergy[channel] = raw;
            frameEnergy[channel] = energy;
            attackEnergy[channel] = attack;
          }
          offset = end;
          frameSamples += count;
          if (trackingAttack) attackSamples += count;
          if (trackingAttack && attackSamples === attackLength) {
            const energy = attackEnergy.reduce((sum, value) => sum + value, 0);
            const power2 = energy / attackLength;
            if (power2 > 1e-8 && power2 > previousAttack * 2) rapidSamples = Math.round(sampleRate * 0.1);
            previousAttack = power2;
            reportEnergy += energy;
            reportSamples += attackLength;
            if (rapidSamples > 0) onAttack?.(power2);
            else if (reportSamples >= attackLength * 4) onAttack?.(reportEnergy / reportSamples);
            if (reportSamples >= attackLength * 4) reportEnergy = reportSamples = 0;
            rapidSamples = Math.max(0, rapidSamples - attackLength);
            attackSamples = 0;
            attackEnergy.fill(0);
          }
          if (frameSamples !== frameLength) continue;
          const power = frameEnergy.reduce((sum, value) => sum + value, 0) / frameLength;
          powers[frameCount % powers.length] = power;
          frameCount++;
          let momentary = 0, shortTerm = 0;
          for (let age = 0; age < Math.min(frameCount, powers.length); age++) {
            const value = powers[(frameCount - 1 - age) % powers.length];
            shortTerm += value;
            if (age < 8) momentary += value;
          }
          onFrame({
            power,
            rawPower: Math.max(...rawEnergy) / frameLength,
            duration: frameLength / sampleRate,
            momentaryPower: momentary / Math.min(frameCount, 8),
            momentaryLufs: frameCount >= 8 ? lufs(momentary / 8) : null,
            shortTermLufs: frameCount >= 60 ? lufs(shortTerm / 60) : null
          });
          rawEnergy.fill(0);
          frameSamples = 0;
          frameEnergy.fill(0);
        }
      }
    };
  }

  // src/shared/normalization-gain.js
  var MIN_STARTUP_POWER = 1e-9;
  var NORMALIZATION_PROFILE = Object.freeze({
    targetLufs: -18,
    energyHeadroomLu: 3,
    lookaheadMs: 20,
    attackMs: 1,
    releaseMs: 180,
    holdMs: 20,
    riseDbPerSecond: 24,
    peakDb: -10,
    temporaryWindowMs: 800,
    referenceDecayLuPerSecond: 6,
    programmeRecoveryMs: 700,
    recoveryConfirmationMs: 3e3
  });
  function createProgrammeState(selected = 0.3, energyHeadroomLu = NORMALIZATION_PROFILE.energyHeadroomLu) {
    const history = [];
    const ordered = [];
    const targetPower = 10 ** ((NORMALIZATION_PROFILE.targetLufs + 0.691) / 10);
    const energyCeiling = targetPower * 10 ** (energyHeadroomLu / 10);
    const maxBoostGain = 10 ** (6 / 20);
    const quieterRatio = 10 ** (-1 / 10);
    let startupGain = 0, waiting = true, programmeGain = 1, temporaryLimit = Infinity;
    let time = 0, referenceHold = 0, lowerDuration = 0, historyDuration = 0;
    function insertOrdered(entry) {
      let low = 0, high = ordered.length;
      while (low < high) {
        const mid = low + high >> 1;
        if (ordered[mid].power <= entry.power) low = mid + 1;
        else high = mid;
      }
      ordered.splice(low, 0, entry);
    }
    return {
      setSelected(value) {
        selected = Math.max(0, Math.min(1, value));
      },
      getProgrammeGain() {
        return selected <= 0 ? 0 : Math.min(waiting ? startupGain : programmeGain, temporaryLimit, 1 / selected);
      },
      frame(frame) {
        if (waiting && (frame.rawPower < MIN_STARTUP_POWER || frame.power < MIN_STARTUP_POWER)) return;
        waiting = false;
        time += frame.duration;
        while (history.length && history[0].time <= time - 3) {
          const expired = history.shift();
          historyDuration = Math.max(0, historyDuration - expired.duration);
          const index = ordered.indexOf(expired);
          if (index !== -1) ordered.splice(index, 1);
        }
        if (frame.rawPower < 1e-4 || frame.power <= 0) return;
        const entry = { time, power: frame.power, duration: frame.duration };
        history.push(entry);
        historyDuration += entry.duration;
        insertOrdered(entry);
        const duration = historyDuration;
        let cumulative = 0, reference = 0;
        for (const item of ordered) {
          cumulative += item.duration;
          if (cumulative >= duration * 0.65) {
            reference = item.power;
            break;
          }
        }
        const threshold = referenceHold * quieterRatio;
        const confirmation = NORMALIZATION_PROFILE.recoveryConfirmationMs / 1e3;
        lowerDuration = frame.power < threshold ? Math.min(confirmation + 0.5, lowerDuration + frame.duration) : Math.max(0, lowerDuration - 2 * frame.duration);
        const recovering = lowerDuration >= confirmation && reference < threshold;
        const releasingCut = recovering && referenceHold > targetPower;
        const decay = releasingCut ? NORMALIZATION_PROFILE.referenceDecayLuPerSecond : 0.5;
        referenceHold *= 10 ** (-decay * frame.duration / 10);
        if (releasingCut) referenceHold = Math.max(targetPower, referenceHold);
        if (duration >= 1) referenceHold = Math.max(referenceHold, reference);
        reference = Math.max(reference, referenceHold);
        let desired = Math.min(1 / selected, maxBoostGain, Math.max(0.1, Math.sqrt(targetPower / reference)));
        if (!referenceHold) desired = Math.min(1, desired);
        const provisional = referenceHold > 0 && duration < NORMALIZATION_PROFILE.temporaryWindowMs / 1e3;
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
        if (recovering && programmeGain < 0.99) desired = Math.min(1, desired);
        const recovery = time < 3 ? 0.9 : recovering && desired <= 1 ? NORMALIZATION_PROFILE.programmeRecoveryMs / 1e3 : 3;
        const blend = 1 - Math.exp(-frame.duration / recovery);
        programmeGain *= (desired / programmeGain) ** blend;
      },
      short(power) {
        if (waiting && power >= MIN_STARTUP_POWER) startupGain = Math.min(1, Math.sqrt(energyCeiling / power));
      }
    };
  }

  // src/shared/normalization-graph.js
  var GAIN_DB_RANGE = 60;
  var CONTROL_RANGE = 8;
  var curves;
  function controlCurves() {
    if (curves) return curves;
    const sample = (count, fn) => Float32Array.from({ length: count }, (_, i) => fn(i / (count - 1) * 2 - 1));
    const peak = 10 ** (NORMALIZATION_PROFILE.peakDb / 20);
    const energy = 10 ** ((NORMALIZATION_PROFILE.targetLufs + 0.691 + NORMALIZATION_PROFILE.energyHeadroomLu) / 10);
    curves = {
      absolute: new Float32Array([1, 0, 1]),
      square: sample(4097, (x) => x * x),
      peak: sample(65537, (x) => x > peak / CONTROL_RANGE ? Math.min(1, 20 * Math.log10(x * CONTROL_RANGE / peak) / GAIN_DB_RANGE) : 0),
      energy: sample(131073, (x) => x > energy / CONTROL_RANGE ** 2 ? Math.min(1, 10 * Math.log10(x * CONTROL_RANGE ** 2 / energy) / GAIN_DB_RANGE) : 0),
      gain: sample(4097, (x) => 10 ** (-Math.max(0, x) * GAIN_DB_RANGE / 20))
    };
    return curves;
  }
  function createNativeGainGraph(context, { selected = 0.3 } = {}) {
    const rate = context.sampleRate, nodes = [], tables = controlCurves();
    const own = (node) => {
      nodes.push(node);
      return node;
    };
    function gain(value, mono = true) {
      const node = own(context.createGain());
      node.gain.value = value;
      if (mono) {
        node.channelCount = 1;
        node.channelCountMode = "explicit";
      }
      return node;
    }
    function shape(curve, mono = true) {
      const node = own(context.createWaveShaper());
      node.curve = curve;
      if (mono) {
        node.channelCount = 1;
        node.channelCountMode = "explicit";
      }
      return node;
    }
    function maximum(a, b) {
      const negative = gain(-1), absolute2 = shape(tables.absolute), out = gain(0.5);
      b.connect(negative);
      negative.connect(absolute2);
      a.connect(absolute2);
      a.connect(out);
      b.connect(out);
      absolute2.connect(out);
      return out;
    }
    function delay(input, samples) {
      const node = own(context.createDelay(0.1));
      node.delayTime.value = samples / rate;
      input.connect(node);
      return node;
    }
    const programme = gain(0, false);
    programme.channelCount = 2;
    programme.channelCountMode = "explicit";
    programme.channelInterpretation = "speakers";
    const k = Math.tan(Math.PI * 1681.974450955533 / rate), q = 0.7071752369554196;
    const high = 10 ** (3.999843853973347 / 20), middle = high ** 0.4996667741545416, denominator = 1 + k / q + k * k;
    const shelf = own(context.createIIRFilter([
      (high + middle * k / q + k * k) / denominator,
      2 * (k * k - high) / denominator,
      (high - middle * k / q + k * k) / denominator
    ], [1, 2 * (k * k - 1) / denominator, (1 - k / q + k * k) / denominator]));
    const h = Math.tan(Math.PI * 38.13547087602444 / rate), highPassDenominator = 1 + h / 0.5003270373238773 + h * h;
    const highPass = own(context.createIIRFilter([1, -2, 1], [
      1,
      2 * (h * h - 1) / highPassDenominator,
      (1 - h / 0.5003270373238773 + h * h) / highPassDenominator
    ]));
    programme.connect(shelf);
    shelf.connect(highPass);
    const scale = gain(1 / CONTROL_RANGE, false), square = shape(tables.square, false), sum = gain(2);
    highPass.connect(scale);
    scale.connect(square);
    square.connect(sum);
    const energy = own(context.createConvolver()), count = Math.round(rate * 5e-3), impulse = context.createBuffer(1, count, rate);
    impulse.getChannelData(0).fill(1 / count);
    energy.normalize = false;
    energy.buffer = impulse;
    sum.connect(energy);
    const energyAttenuation = shape(tables.energy);
    energy.connect(energyAttenuation);
    const peakScale = gain(1 / CONTROL_RANGE, false), absolute = shape(tables.absolute, false), split = own(context.createChannelSplitter(2));
    programme.connect(peakScale);
    peakScale.connect(absolute);
    absolute.connect(split);
    const left = gain(1), right = gain(1);
    split.connect(left, 0);
    split.connect(right, 1);
    const peak = maximum(left, right), peakAttenuation = shape(tables.peak);
    peak.connect(peakAttenuation);
    let held = maximum(energyAttenuation, peakAttenuation);
    const lookahead = 2 ** Math.ceil(Math.log2(rate * NORMALIZATION_PROFILE.lookaheadMs / 1e3));
    const window2 = 2 ** Math.ceil(Math.log2(lookahead + Math.round(rate * NORMALIZATION_PROFILE.holdMs / 1e3)));
    for (let span = 1; span < window2; span *= 2) held = maximum(held, delay(held, span));
    const memory = own(context.createDelay(0.1));
    memory.delayTime.value = 0;
    const attack = Math.exp(-1 / (rate * NORMALIZATION_PROFILE.attackMs / 1e3));
    const release = Math.exp(-1 / (rate * NORMALIZATION_PROFILE.releaseMs / 1e3));
    const decay = gain((release - attack) * release ** 127 / (1 - attack)), linear = gain(1);
    memory.connect(decay);
    memory.connect(linear);
    const offset = own(context.createConstantSource());
    offset.offset.value = -NORMALIZATION_PROFILE.riseDbPerSecond * (128 + attack / (1 - attack)) / rate / GAIN_DB_RANGE;
    offset.start();
    offset.connect(linear);
    const requested = maximum(held, maximum(decay, linear));
    const envelope = own(context.createIIRFilter([1 - attack], [1, -attack]));
    requested.connect(envelope);
    envelope.connect(memory);
    const multiplier = shape(tables.gain);
    envelope.connect(multiplier);
    const monitor = own(context.createAnalyser());
    monitor.fftSize = 32;
    multiplier.connect(monitor);
    const gainSamples = new Float32Array(32);
    const audio = delay(programme, lookahead), attenuated = gain(0, false), level = gain(selected, false);
    audio.connect(attenuated);
    multiplier.connect(attenuated.gain);
    attenuated.connect(level);
    let targetGain = 0;
    return {
      input: programme,
      output: level,
      lookaheadMs: lookahead / rate * 1e3,
      nodeCount: nodes.length,
      setGain(value, at = context.currentTime) {
        if (value === targetGain) return;
        targetGain = value;
        programme.gain.setTargetAtTime(value, at, 3e-3);
      },
      setSelected(value, at = context.currentTime) {
        level.gain.setTargetAtTime(value, at, 5e-3);
      },
      readGain() {
        monitor.getFloatTimeDomainData(gainSamples);
        return programme.gain.value * level.gain.value * Math.max(0, gainSamples[gainSamples.length - 1]);
      },
      dispose() {
        try {
          offset.stop();
        } catch {
        }
        for (const node of nodes) node.disconnect();
      }
    };
  }

  // src/shared/normalization-output.js
  var documents = /* @__PURE__ */ new WeakMap();
  function hasUnsafeOutputLatency(window2) {
    const match = /Firefox\/(\d+)/.exec(window2.navigator?.userAgent || "");
    return !!match && Number(match[1]) < 164;
  }
  function readOutputLatency(window2, context) {
    if (hasUnsafeOutputLatency(window2)) return null;
    const latency = context.outputLatency;
    return Number.isFinite(latency) && latency >= 0 ? latency : null;
  }
  function mediaTransitionTime(window2, context) {
    const latency = hasUnsafeOutputLatency(window2) ? 0.04 : readOutputLatency(window2, context) || 0;
    return context.currentTime + Math.max(context.baseLatency || 0, latency, 128 / context.sampleRate);
  }
  function waitForMediaRender(window2, context, time) {
    return new Promise((resolve) => {
      const check = () => {
        if (context.state !== "running" || context.currentTime >= time) resolve();
        else window2.setTimeout(check, 2);
      };
      check();
    });
  }
  function fadeInMediaOutput(window2, video) {
    const document2 = documents.get(window2), route = document2?.routes.get(video), gate = route?.ordinary;
    if (!gate || route.pending) return Promise.resolve();
    const context = document2.context;
    return waitForMediaRender(window2, context, context.currentTime + (context.baseLatency || 0) + 256 / context.sampleRate).then(() => {
      if (route.ordinary !== gate || route.pending) return;
      const at = mediaTransitionTime(window2, context);
      gate.gain.setValueAtTime(0, at);
      gate.gain.linearRampToValueAtTime(1, at + 5e-3);
    });
  }
  function registry(window2) {
    let state = documents.get(window2);
    if (!state) {
      state = { sources: /* @__PURE__ */ new WeakMap(), routes: /* @__PURE__ */ new WeakMap(), active: /* @__PURE__ */ new Set(), reserved: /* @__PURE__ */ new WeakSet(), external: /* @__PURE__ */ new WeakSet() };
      documents.set(window2, state);
    }
    return state;
  }
  function installMediaOutputGuard(window2) {
    const state = registry(window2);
    const Context = window2.AudioContext || window2.webkitAudioContext;
    if (state.createSource || !Context?.prototype.createMediaElementSource) {
      return;
    }
    state.createSource = Context.prototype.createMediaElementSource;
    function externalSource(video, create) {
      if (state.reserved.has(video) || state.sources.has(video)) {
        throw new window2.DOMException("Volume Slider already owns this media element", "InvalidStateError");
      }
      const source = create();
      state.external.add(video);
      return source;
    }
    Context.prototype.createMediaElementSource = function(video) {
      return externalSource(video, () => state.createSource.call(this, video));
    };
    if (window2.MediaElementAudioSourceNode) {
      window2.MediaElementAudioSourceNode = new Proxy(window2.MediaElementAudioSourceNode, {
        construct(target, args, newTarget) {
          return externalSource(args[1]?.mediaElement, () => Reflect.construct(target, args, newTarget));
        }
      });
    }
  }
  function assertMediaOutputAvailable(window2, video) {
    if (registry(window2).external.has(video)) {
      throw mediaOutputConflict();
    }
  }
  function reserveMediaOutput(window2, video) {
    assertMediaOutputAvailable(window2, video);
    registry(window2).reserved.add(video);
  }
  function mediaOutputConflict() {
    const error = new Error("Another audio processor already owns this player");
    error.name = "AudioSourceConflict";
    return error;
  }
  function reconcile(document2) {
    for (const route of document2.active) {
      if (!route.video.isConnected) {
        document2.sources.get(route.video)?.disconnect();
        route.ordinary?.disconnect();
        route.ordinary = null;
        document2.active.delete(route);
      }
    }
    const context = document2.context;
    if (context.state === "running") document2.activated = true;
    if (document2.resuming) return document2.resuming;
    if (document2.active.size) {
      if (document2.suspending) return document2.suspending.then(() => reconcile(document2));
      if (context.state === "suspended") {
        document2.resuming = context.resume().finally(() => {
          document2.resuming = null;
        }).then(() => {
          if (context.state === "running") return reconcile(document2);
        });
        return document2.resuming;
      }
      return Promise.resolve();
    }
    if (context.state === "running" && !document2.suspending && context.suspend) {
      document2.suspending = context.suspend().finally(() => {
        document2.suspending = null;
        if (document2.active.size) {
          reconcile(document2).catch(() => {
          });
        }
      });
      return document2.suspending;
    }
    return Promise.resolve();
  }
  function activity(document2, route, paused) {
    if (!paused && (route.pending || document2.sources.has(route.video))) document2.active.add(route);
    else document2.active.delete(route);
    return reconcile(document2);
  }
  function acquireMediaOutput(window2, video, { onPause } = {}) {
    installMediaOutputGuard(window2);
    assertMediaOutputAvailable(window2, video);
    const url = video.currentSrc && new URL(video.currentSrc, window2.location.href);
    if (video.mediaKeys || !video.srcObject && (!url || url.origin !== window2.location.origin && !video.crossOrigin)) {
      throw new Error("Direct audio processing requires an accessible media source");
    }
    const document2 = registry(window2);
    if (!document2.context) {
      const Context = window2.AudioContext || window2.webkitAudioContext;
      const context = new Context({ latencyHint: "interactive" });
      document2.context = context;
      const resume = () => {
        if (document2.context.state === "running" || !document2.active.size) return;
        reconcile(document2).catch(() => {
        });
      };
      window2.document.addEventListener("pointerdown", resume, true);
      window2.document.addEventListener("keydown", resume, true);
    }
    let route = document2.routes.get(video);
    if (!route) {
      route = { video, pending: false };
      document2.routes.set(video, route);
      for (const type of ["play", "playing", "pause", "ended"]) {
        video.addEventListener(type, () => {
          const paused = video.paused || video.ended;
          if (paused && route.pending) route.onPause?.();
          if (!paused) route.pausing = null;
          if (!route.pausing) {
            activity(document2, route, paused).catch(() => {
            });
          }
        });
      }
    }
    route.pending = true;
    route.onPause = onPause;
    let source = document2.sources.get(video);
    function restoreRoute() {
      route.pending = false;
      route.ordinary?.disconnect();
      route.ordinary = null;
      if (source) {
        source.disconnect();
        if (video.isConnected) {
          const gate = route.ordinary = document2.context.createGain();
          gate.gain.value = 0;
          gate.connect(document2.context.destination);
          source.connect(gate);
        }
      }
      activity(document2, route, video.paused || video.ended).catch(() => {
      });
    }
    return {
      context: document2.context,
      get source() {
        return source;
      },
      setPaused(paused, after) {
        if (paused && after && document2.context.state === "running") {
          if (route.pausing === after) return;
          route.pausing = after;
          after.then(() => {
            if (route.pausing !== after) return;
            route.pausing = null;
            activity(document2, route, video.paused || video.ended).catch(() => {
            });
          });
        } else {
          route.pausing = null;
          activity(document2, route, paused).catch(() => {
          });
        }
      },
      resume() {
        return route.restoring ? route.restoring.then(() => activity(document2, route, video.paused || video.ended)) : activity(document2, route, video.paused || video.ended);
      },
      connect(input) {
        const context = document2.context;
        const activatedPause = context.state === "suspended" && document2.activated && (video.paused || video.ended);
        if (context.state !== "running" && !activatedPause) throw new Error("Audio processing requires player activation");
        if (!source) {
          assertMediaOutputAvailable(window2, video);
          try {
            source = document2.createSource.call(document2.context, video);
          } catch (error) {
            if (error.name === "InvalidStateError") {
              throw mediaOutputConflict();
            }
            throw error;
          }
          document2.sources.set(video, source);
        }
        route.ordinary?.disconnect();
        route.ordinary = null;
        source.disconnect();
        source.connect(input);
      },
      restore(after) {
        if (route.onPause === onPause) route.onPause = null;
        if (after) {
          route.pending = false;
          route.restoring = after.then(() => {
            route.restoring = null;
            if (route.pending) {
              source?.disconnect();
            } else {
              restoreRoute();
            }
          });
          return route.restoring;
        }
        if (route.restoring) {
          route.pending = false;
          return route.restoring;
        }
        restoreRoute();
      }
    };
  }

  // src/shared/normalization-playback.js
  var registeredWorkletModules = /* @__PURE__ */ new WeakMap();
  function ensureMeterWorkletModule(window2, context) {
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
    const url = window2.URL.createObjectURL(new window2.Blob([code], { type: "application/javascript" }));
    pending = Promise.resolve().then(() => context.audioWorklet.addModule(url)).catch((error) => {
      if (registeredWorkletModules.get(context) === pending) {
        registeredWorkletModules.delete(context);
      }
      throw error;
    }).finally(() => {
      window2.URL.revokeObjectURL(url);
    });
    registeredWorkletModules.set(context, pending);
    return pending;
  }
  function createAudiblePlayback({ window: window2, video, selected, onMetrics, onFailure }) {
    const output = acquireMediaOutput(window2, video, {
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
    let meterBackend = "starting";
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
      const now = window2.performance.now();
      const settled = now - selectionAt >= 25;
      const percent = Math.round(selected * 100);
      const freshSelection = settled && reading?.selected !== percent;
      if (!freshSelection && now - lastReport < 100) return;
      lastReport = now;
      if (settled || !reading) reading = { selected: percent, gain: graph.readGain() };
      const outputLatency = readOutputLatency(window2, context);
      onMetrics({
        ...reading,
        samples,
        delayMs: graph.lookaheadMs,
        backend: "native graph",
        meterBackend,
        baseLatencyMs: (context.baseLatency || 0) * 1e3,
        outputLatencyMs: outputLatency === null ? null : outputLatency * 1e3
      });
    }
    const owned = {
      context,
      backend: "native graph",
      get connected() {
        return connected;
      },
      get analyzing() {
        return !!analysis;
      },
      get running() {
        return !stopped && !!analysis && context.state === "running";
      },
      startAnalysis(track) {
        if (stopped) return Promise.resolve();
        return analysis || (analysis = (async () => {
          let native = false;
          if (window2.MediaStreamTrackProcessor) {
            try {
              nativeAnalysis(track);
              native = true;
            } catch {
            }
          }
          if (!native) await workletAnalysis();
        })().catch(fail));
      },
      setState(next) {
        if (stopped) return;
        if (selected !== next.selected) {
          selectionAt = window2.performance.now();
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
            gate.gain.linearRampToValueAtTime(0, now + 5e-3);
            silenced = waitForMediaRender(window2, context, mediaTransitionTime(window2, context) + 5e-3 + 128 / context.sampleRate);
          } else {
            silenced = null;
            const at = mediaTransitionTime(window2, context);
            gate.gain.setValueAtTime(0, now);
            gate.gain.setValueAtTime(0, at);
            gate.gain.linearRampToValueAtTime(1, at + 5e-3);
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
        const at = mediaTransitionTime(window2, context);
        gate.gain.cancelScheduledValues(at);
        gate.gain.setValueAtTime(gate.gain.value, at);
        gate.gain.linearRampToValueAtTime(0, at + 5e-3);
        reader?.cancel().catch(() => {
        });
        if (node) {
          node.port.onmessage = null;
          node.onprocessorerror = null;
          node.port.postMessage("stop");
          node.disconnect();
          node.port.close();
        }
        const silenced2 = waitForMediaRender(window2, context, at + 5e-3 + 128 / context.sampleRate).then(() => {
          video.volume = 0;
          return waitForMediaRender(window2, context, context.currentTime + (context.baseLatency || 0) + 256 / context.sampleRate);
        });
        disposal = output.restore(silenced2).then(() => {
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
      reader = new window2.MediaStreamTrackProcessor({ track, maxBufferSize: 8 }).readable.getReader();
      meterBackend = "native frames";
      (async () => {
        let meter;
        let planes = [];
        let input = [];
        try {
          while (!stopped) {
            const { value: data, done } = await reader.read();
            if (done) break;
            try {
              if (stopped || paused || context.state !== "running") continue;
              if (!meter || rate !== data.sampleRate) {
                rate = data.sampleRate;
                meter = createLufsMeter(rate);
              }
              const count = data.numberOfFrames;
              if (planes.length !== data.numberOfChannels || planes[0]?.length !== count) {
                planes = Array.from({ length: data.numberOfChannels }, () => new Float32Array(count));
                input = planes.length === 1 ? [planes[0], planes[0]] : planes.length === 2 ? planes : Array.from({ length: 2 }, () => new Float32Array(count));
              }
              for (let channel = 0; channel < planes.length; channel++) {
                data.copyTo(planes[channel], { planeIndex: channel, format: "f32-planar" });
              }
              const channels = planes.length;
              if (channels > 2) {
                for (let i = 0; i < count; i++) {
                  input[0][i] = channels === 4 ? 0.5 * (planes[0][i] + planes[2][i]) : planes[0][i] + Math.SQRT1_2 * (planes[2][i] + (channels >= 5 ? planes[channels - 2][i] : 0));
                  input[1][i] = channels === 4 ? 0.5 * (planes[1][i] + planes[3][i]) : planes[1][i] + Math.SQRT1_2 * (planes[2][i] + (channels >= 5 ? planes[channels - 1][i] : 0));
                }
              }
              samples += count;
              meter.process(input, frame, hasFrame ? void 0 : short);
            } finally {
              data.close();
            }
          }
          if (!stopped) fail(new Error("Audio analysis ended"));
        } catch (error) {
          fail(error);
        } finally {
          reader?.releaseLock();
        }
      })();
    }
    async function workletAnalysis() {
      if (!context.audioWorklet || !window2.AudioWorkletNode) {
        throw new Error("No supported audio analysis input");
      }
      await ensureMeterWorkletModule(window2, context);
      if (stopped) return;
      node = new window2.AudioWorkletNode(context, "tm-native-graph-meter", {
        numberOfInputs: 1,
        numberOfOutputs: 0,
        channelCount: 2,
        channelCountMode: "explicit",
        channelInterpretation: "speakers"
      });
      meterBackend = "audio worklet";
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
      node.onprocessorerror = () => fail(new Error("Audio analysis failed"));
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

  // src/shared/normalization.js
  function createVolumeNormalizer({ window: window2, getVolume, setVolume, isMuted, onStatusChanged = () => {
  } }) {
    installMediaOutputGuard(window2);
    const retiring = /* @__PURE__ */ new WeakMap();
    let enabled = false, sourceChanging = false, session = null, status = "Off", lastUiAt = -Infinity, lastDiagnostic = null, lastUiState = null;
    const now = () => window2.performance.now();
    function report(next, immediate = false) {
      const changed = status !== next;
      status = next;
      schedule();
      if (!changed && !immediate && now() - lastUiAt < 500) return;
      const output = session ? session.preferred === 0 ? 0 : session.blocked ? session.preferred : Math.round(100 * (session.metrics?.gain || 0)) : null;
      if (session) {
        const diagnostic = JSON.stringify({
          status,
          selected: session.preferred,
          output,
          backend: session.playback?.backend || "starting",
          context: session.playback?.context.state,
          metrics: session.metrics || null,
          error: session.error || null
        });
        if (diagnostic !== lastDiagnostic) {
          lastDiagnostic = diagnostic;
          window2.document.documentElement.dataset.tmAudioNormalization = diagnostic;
        }
      }
      const uiState = session ? `${status}|${session.preferred}|${output}|${session.sourceConflict ? 1 : 0}` : status;
      const uiChanged = uiState !== lastUiState;
      if (!changed && !immediate && !uiChanged) {
        lastUiAt = now();
        return;
      }
      lastUiState = uiState;
      lastUiAt = now();
      onStatusChanged();
    }
    function schedule() {
      const owned = session;
      if (!owned) return;
      const cadence = owned.blocked || owned.video.paused || owned.video.ended ? 500 : sourceChanging || owned.track?.muted || owned.track?.readyState === "ended" || !owned.metrics || !owned.playback?.running ? 50 : 250;
      if (owned.cadence === cadence) return;
      window2.clearInterval(owned.timer);
      owned.cadence = cadence;
      owned.timer = window2.setInterval(tick, cadence);
    }
    function nativeWrite(owned, value, options = { preserveMute: true }) {
      owned.writing = true;
      try {
        owned.video.volume = value / 100;
        setVolume(owned.video, value, options);
      } finally {
        owned.writing = false;
      }
    }
    function silence(owned) {
      if (owned.releasing) return;
      const volume = owned.playback?.connected ? 100 : 0;
      if (getVolume(owned.video) !== volume || volume === 0 && owned.video.volume !== 0) nativeWrite(owned, volume);
    }
    function sync(owned) {
      if (!owned.playback) return;
      owned.playback.setState({ selected: owned.preferred / 100, muted: isMuted(owned.video), paused: owned.video.paused || owned.video.ended });
    }
    function release(owned) {
      owned.generation++;
      const finishing = owned.playback?.dispose() || owned.releasing;
      owned.playback = null;
      const stream = owned.stream;
      owned.stream = null;
      const stopTracks = () => {
        if (stream) {
          for (const track of stream.getTracks()) track.stop();
        }
      };
      if (finishing) {
        const releasing = Promise.resolve(finishing).then(() => {
          stopTracks();
          if (owned.releasing === releasing) {
            owned.releasing = null;
            if (session === owned) tick();
          }
        });
        owned.releasing = releasing;
      } else {
        stopTracks();
      }
      owned.track = null;
      owned.connecting = false;
      owned.metrics = null;
      owned.trackMutedAt = 0;
      owned.pausedSettled = false;
      return owned.releasing || Promise.resolve();
    }
    function reset(owned) {
      release(owned);
      reserveMediaOutput(window2, owned.video);
      owned.blocked = false;
      owned.started = now();
      owned.lastFrame = 0;
      silence(owned);
      report("Starting audio analysis");
    }
    function unavailable(owned, error) {
      if (session !== owned) return;
      const released = release(owned);
      owned.blocked = true;
      owned.error = String(error?.message || error || "Audio unavailable");
      owned.sourceConflict = error?.name === "AudioSourceConflict";
      owned.retryAt = now() + (owned.retryDelay || 1e3);
      owned.retryDelay = Math.min(3e4, (owned.retryDelay || 1e3) * 2);
      released.then(() => {
        if (session !== owned || !owned.blocked) return;
        try {
          nativeWrite(owned, owned.preferred);
        } catch {
        }
        fadeInMediaOutput(window2, owned.video);
      });
      report(owned.sourceConflict ? "Another audio processor is active \u2014 normal volume" : "Audio unavailable \u2014 normal volume");
    }
    async function connect(owned) {
      if (owned.connecting || owned.playback?.analyzing || owned.blocked) return;
      owned.connecting = true;
      const generation = owned.generation;
      try {
        const capture = owned.video.captureStream || owned.video.mozCaptureStream;
        if (!capture || owned.video.mediaKeys) throw new Error("Audio capture is unavailable");
        owned.playback || (owned.playback = createAudiblePlayback({
          window: window2,
          video: owned.video,
          selected: owned.preferred / 100,
          onMetrics(metrics) {
            if (session !== owned || owned.generation !== generation || owned.blocked) return;
            const selectionChanged = owned.metrics?.selected !== metrics.selected;
            owned.metrics = metrics;
            owned.lastFrame = now();
            sync(owned);
            if (now() - owned.started > 3e3) owned.retryDelay = 1e3;
            owned.error = null;
            report(owned.video.paused || owned.video.ended || owned.video.readyState < 2 || sourceChanging ? "Waiting for playback" : owned.track?.muted ? "Waiting for accessible audio" : isMuted(owned.video) || owned.preferred === 0 ? "Waiting for audio" : "Active", selectionChanged);
          },
          onFailure: (error) => {
            if (session === owned && owned.generation === generation) unavailable(owned, error);
          }
        }));
        await owned.playback.ready;
        if (session !== owned || owned.generation !== generation || owned.blocked) return;
        silence(owned);
        sync(owned);
        if (owned.video.paused || owned.video.ended || owned.video.readyState < 2) {
          owned.connecting = false;
          return;
        }
        owned.stream || (owned.stream = capture.call(owned.video));
        for (const track2 of owned.stream.getVideoTracks()) track2.stop();
        const track = owned.stream.getAudioTracks().find((item) => item.readyState === "live");
        if (!track) {
          owned.connecting = false;
          return;
        }
        if (track.muted) throw new Error("Captured audio is inaccessible");
        owned.track = track;
        owned.started = now();
        await owned.playback.startAnalysis(track);
        if (session !== owned || owned.generation !== generation || owned.blocked) return;
        owned.connecting = false;
        silence(owned);
        sync(owned);
      } catch (error) {
        if (session === owned && owned.generation === generation) unavailable(owned, error);
      }
    }
    function tick() {
      try {
        check();
      } finally {
        schedule();
      }
    }
    function check() {
      const owned = session;
      if (!owned) return;
      if (!owned.video.isConnected) {
        bind(null);
        return;
      }
      if (owned.pausedSettled && (owned.video.paused || owned.video.ended) && !owned.blocked && !sourceChanging) return;
      owned.pausedSettled = false;
      if (owned.blocked) {
        if (owned.sourceConflict) {
          return;
        }
        if (sourceChanging || owned.video.paused || owned.video.readyState < 2 || now() < owned.retryAt) return;
        try {
          reset(owned);
        } catch (error) {
          unavailable(owned, error);
          return;
        }
      }
      try {
        silence(owned);
        sync(owned);
        if (sourceChanging) {
          if (now() - owned.changingAt > 3e3) {
            sourceChanging = false;
            unavailable(owned, new Error("Source transition did not complete"));
          } else report("Waiting for playback");
          return;
        }
        if (owned.video.paused || owned.video.ended || owned.video.readyState < 2) {
          owned.lastFrame = 0;
          owned.started = now();
          if ((owned.video.paused || owned.video.ended) && !owned.releasing) owned.pausedSettled = true;
          report("Waiting for playback");
          return;
        }
        if (owned.track?.readyState === "ended") reset(owned);
        connect(owned);
        if (owned.blocked) return;
        if (owned.track?.muted) {
          owned.trackMutedAt || (owned.trackMutedAt = now());
          if (now() - owned.trackMutedAt > 1500) unavailable(owned, new Error("Captured audio is inaccessible"));
          else report("Waiting for accessible audio");
          return;
        }
        owned.trackMutedAt = 0;
        if (!owned.playback?.running) {
          if (now() - owned.started > 3e3) unavailable(owned, new Error("Click the player to activate audio processing"));
          else report(owned.metrics ? "Waiting for playback" : owned.playback?.connected && owned.playback.context.state === "suspended" ? "Click the player to activate" : "Starting audio analysis");
          return;
        }
        if (now() - (owned.lastFrame || owned.started) > (owned.metrics ? 1500 : 3e3)) {
          unavailable(owned, new Error(owned.metrics ? "Live audio processing stalled" : "Audio analysis did not start"));
        }
      } catch (error) {
        unavailable(owned, error);
      }
    }
    function bind(video, preferredVolume) {
      if (session?.video === video) return;
      if (session) {
        const owned2 = session;
        session = null;
        window2.clearInterval(owned2.timer);
        for (const type of ["emptied", "loadstart", "seeking"]) owned2.video.removeEventListener(type, owned2.reset);
        for (const type of ["play", "playing", "loadedmetadata", "seeked", "pause", "ended", "volumechange"]) owned2.video.removeEventListener(type, owned2.update);
        window2.document.removeEventListener("pointerdown", owned2.gesture, true);
        window2.document.removeEventListener("keydown", owned2.gesture, true);
        retiring.set(owned2.video, owned2);
        release(owned2).then(() => {
          if (retiring.get(owned2.video) !== owned2) return;
          if (owned2.video.isConnected && session?.video !== owned2.video) {
            try {
              nativeWrite(owned2, owned2.preferred, owned2.restoreOptions);
            } catch {
            }
            fadeInMediaOutput(window2, owned2.video);
          }
          retiring.delete(owned2.video);
        });
        delete window2.document.documentElement.dataset.tmAudioNormalization;
        lastDiagnostic = null;
      }
      if (!enabled || !video) {
        report(enabled ? "Waiting for playback" : "Off");
        return;
      }
      retiring.delete(video);
      const owned = session = { video, preferred: clampVolume(preferredVolume ?? getVolume(video)), generation: 0, started: now(), changingAt: now(), lastFrame: 0 };
      owned.reset = (event) => {
        if (event?.type !== "seeking") sourceChanging = false;
        try {
          reset(owned);
        } catch (error) {
          unavailable(owned, error);
        }
      };
      owned.update = (event) => {
        if (owned.writing || owned.blocked) return;
        owned.pausedSettled = false;
        if (event.type === "play" || event.type === "playing") {
          owned.started = now();
          owned.lastFrame = 0;
        }
        if (owned.updateQueued) return;
        owned.updateQueued = true;
        window2.queueMicrotask(() => {
          owned.updateQueued = false;
          if (session === owned) tick();
        });
      };
      owned.gesture = () => {
        if (owned.sourceConflict) {
          return;
        }
        if (!owned.blocked && owned.playback?.running) {
          return;
        }
        if (owned.blocked) reset(owned);
        owned.playback?.resume().catch(() => {
        });
        tick();
      };
      for (const type of ["emptied", "loadstart", "seeking"]) video.addEventListener(type, owned.reset);
      for (const type of ["play", "playing", "loadedmetadata", "seeked", "pause", "ended", "volumechange"]) video.addEventListener(type, owned.update);
      window2.document.addEventListener("pointerdown", owned.gesture, true);
      window2.document.addEventListener("keydown", owned.gesture, true);
      try {
        reset(owned);
        tick();
      } catch (error) {
        unavailable(owned, error);
      }
    }
    return {
      bind,
      isBoundTo: (video) => session?.video === video,
      setEnabled(value) {
        enabled = !!value;
        if (!enabled) bind(null);
        else if (!session) report("Waiting for playback");
      },
      setSourceChanging(value) {
        const next = !!value;
        if (sourceChanging === next) return;
        sourceChanging = next;
        if (session) {
          if (next) {
            session.changingAt = now();
            reset(session);
          } else tick();
        }
      },
      getStatus: () => status,
      getDetails() {
        if (session?.sourceConflict) {
          return "Turn off the other audio processor, then reload to use Auto-normalize volume.";
        }
        if (!session?.metrics || !status.startsWith("Active")) return "";
        const { selected, gain } = session.metrics;
        const output = Math.round(100 * gain);
        return `${output < selected ? "Reducing loud audio" : output > selected ? "Raising quiet audio" : "No volume adjustment"}
Output ${output}% \xB7 Selected ${selected}%`;
      },
      getPreferredVolume(video, raw) {
        return (session?.video === video ? session : retiring.get(video))?.preferred ?? raw;
      },
      acceptNativeVolume(video) {
        const owned = session?.video === video ? session : retiring.get(video);
        if (!owned || owned.writing) return;
        owned.preferred = clampVolume(getVolume(video));
        if (retiring.get(video) === owned) return;
        if (!owned.blocked) {
          silence(owned);
          sync(owned);
        }
        report(status, true);
      },
      setPreferredVolume(video, value, options) {
        const owned = session?.video === video ? session : retiring.get(video);
        if (!owned) {
          setVolume(video, value, options);
          return;
        }
        owned.preferred = clampVolume(value);
        owned.pausedSettled = false;
        if (retiring.get(video) === owned) {
          owned.restoreOptions = options;
          return;
        }
        if (owned.blocked) nativeWrite(owned, owned.preferred, options);
        else {
          nativeWrite(owned, owned.playback?.connected ? 100 : 0, options);
          sync(owned);
        }
        report(status, true);
      }
    };
  }

  // src/shared/native-volume-input.js
  function bindNativeVolumeInput({ window: window2, video, player, selector: selector2, excludeSelector, normalizer, onChange }) {
    let active = true;
    const types = ["pointerdown", "pointermove", "input", "change", "wheel", "keydown"];
    const onInput = (event) => {
      if (!event.target?.closest?.(selector2) || !player.contains(event.target)) return;
      if (excludeSelector && event.target.closest(excludeSelector)) return;
      if (event.type === "pointermove" && !event.buttons) return;
      if (event.type === "keydown" && !["ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(event.key)) return;
      window2.queueMicrotask(() => {
        if (!active || !video.isConnected) return;
        normalizer.acceptNativeVolume(video);
        onChange();
      });
    };
    for (const type of types) window2.document.addEventListener(type, onInput, true);
    return () => {
      active = false;
      for (const type of types) window2.document.removeEventListener(type, onInput, true);
    };
  }

  // src/shared/speaker-icon.js
  function getSpeakerIconMode(pct, muted) {
    if (muted || pct <= 0) return "muted";
    if (pct >= 50) return "high";
    return "low";
  }
  function createSpeakerIconGroup(document2, mode) {
    const ns = "http://www.w3.org/2000/svg";
    const group = document2.createElementNS(ns, "g");
    const addPath = (d) => {
      const path = document2.createElementNS(ns, "path");
      path.setAttribute("fill", "currentColor");
      path.setAttribute("d", d);
      group.appendChild(path);
    };
    if (mode === "muted") {
      addPath("M11.48 2.14L3.91 6.68C3.02 7.21 2.28 7.97 1.77 8.87C1.26 9.77 1 10.79 1 11.83V12.16C1 13.20 1.26 14.22 1.77 15.12C2.28 16.02 3.02 16.78 3.91 17.31L11.48 21.85C11.63 21.94 11.80 21.99 11.98 21.99C12.25 22 12.51 21.90 12.70 21.71C12.89 21.52 13 21.26 13 21V3C13 2.73 12.89 2.48 12.70 2.29C12.51 2.10 12.25 2 11.98 2C11.80 2 11.63 2.05 11.48 2.14ZM4.94 8.40L11 4.76V19.22L4.94 15.59C4.35 15.23 3.85 14.73 3.51 14.13C3.17 13.53 3 12.85 3 12.16V11.83C3 11.14 3.18 10.46 3.52 9.86C3.86 9.26 4.35 8.76 4.94 8.40Z");
      addPath("M16.05 7.65L18.75 10.35L21.45 7.65L22.85 9.05L20.15 11.75L22.85 14.45L21.45 15.85L18.75 13.15L16.05 15.85L14.65 14.45L17.35 11.75L14.65 9.05L16.05 7.65Z");
      return group;
    }
    addPath("M11.60 2.08L11.48 2.14L3.91 6.68C3.02 7.21 2.28 7.97 1.77 8.87C1.26 9.77 1 10.79 1 11.83V12.16L1.01 12.56C1.07 13.52 1.37 14.46 1.87 15.29C2.38 16.12 3.08 16.81 3.91 17.31L11.48 21.85C11.63 21.94 11.80 21.99 11.98 21.99C12.16 22 12.33 21.95 12.49 21.87C12.64 21.78 12.77 21.65 12.86 21.50C12.95 21.35 13 21.17 13 21V3C12.99 2.83 12.95 2.67 12.87 2.52C12.80 2.37 12.68 2.25 12.54 2.16C12.41 2.07 12.25 2.01 12.08 2C11.92 1.98 11.75 2.01 11.60 2.08Z");
    addPath("M15.53 7.05C15.35 7.22 15.25 7.45 15.24 7.70C15.23 7.95 15.31 8.19 15.46 8.38L15.53 8.46L15.70 8.64C16.09 9.06 16.39 9.55 16.61 10.08L16.70 10.31C16.90 10.85 17 11.42 17 12L16.99 12.24C16.96 12.73 16.87 13.22 16.70 13.68L16.61 13.91C16.36 14.51 15.99 15.07 15.53 15.53C15.35 15.72 15.25 15.97 15.26 16.23C15.26 16.49 15.37 16.74 15.55 16.92C15.73 17.11 15.98 17.21 16.24 17.22C16.50 17.22 16.76 17.12 16.95 16.95C17.60 16.29 18.11 15.52 18.46 14.67L18.59 14.35C18.82 13.71 18.95 13.03 18.99 12.34L19 12C18.99 11.19 18.86 10.39 18.59 9.64L18.46 9.32C18.15 8.57 17.72 7.89 17.18 7.30L16.95 7.05L16.87 6.98C16.68 6.82 16.43 6.74 16.19 6.75C15.94 6.77 15.71 6.87 15.53 7.05Z");
    if (mode === "high") {
      addPath("M18.36 4.22C18.18 4.39 18.08 4.62 18.07 4.87C18.05 5.12 18.13 5.36 18.29 5.56L18.36 5.63L18.66 5.95C19.36 6.72 19.91 7.60 20.31 8.55L20.47 8.96C20.82 9.94 21 10.96 21 11.99L20.98 12.44C20.94 13.32 20.77 14.19 20.47 15.03L20.31 15.44C19.86 16.53 19.19 17.52 18.36 18.36C18.17 18.55 18.07 18.80 18.07 19.07C18.07 19.33 18.17 19.59 18.36 19.77C18.55 19.96 18.80 20.07 19.07 20.07C19.33 20.07 19.59 19.96 19.77 19.77C20.79 18.75 21.61 17.54 22.16 16.20L22.35 15.70C22.72 14.68 22.93 13.62 22.98 12.54L23 12C22.99 10.73 22.78 9.48 22.35 8.29L22.16 7.79C21.67 6.62 20.99 5.54 20.15 4.61L19.77 4.22L19.70 4.15C19.51 3.99 19.26 3.91 19.02 3.93C18.77 3.94 18.53 4.04 18.36 4.22Z");
    }
    return group;
  }

  // src/shared/volume-feedback.js
  function createVolumeFeedback({ window: window2, player, platform } = {}) {
    const document2 = player.ownerDocument;
    const fontFamily = platform === "twitch" ? 'var(--font-base, Inter, Roobert, "Helvetica Neue", Helvetica, Arial, sans-serif)' : platform === "youtube" ? '"YouTube Noto", Roboto, Arial, Helvetica, sans-serif' : 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    let popup = null;
    let timer = 0;
    const clear = () => {
      window2.clearTimeout(timer);
      timer = 0;
      popup?.remove();
      popup = null;
    };
    const onKey = (event) => {
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") clear();
    };
    player.addEventListener("pointerdown", clear, true);
    player.addEventListener("keydown", onKey, true);
    function show(value, muted = false, label) {
      const percent = Math.round(clampVolume(value));
      if (!popup) {
        popup = document2.createElement("div");
        popup.dataset.tmVolumeFeedback = "true";
        popup.setAttribute("role", "status");
        popup.setAttribute("aria-live", "polite");
        popup.setAttribute("aria-atomic", "true");
        Object.assign(popup.style, {
          all: "initial",
          position: "absolute",
          top: "10%",
          left: "50%",
          transform: "translateX(-50%)",
          display: "flex",
          alignItems: "center",
          gap: "8px",
          boxSizing: "border-box",
          maxWidth: "calc(100% - 24px)",
          padding: "8px 12px",
          borderRadius: "8px",
          background: "rgba(0, 0, 0, 0.72)",
          backdropFilter: "blur(8px)",
          WebkitBackdropFilter: "blur(8px)",
          color: "#fff",
          font: `600 20px/1.2 ${fontFamily}`,
          fontVariantNumeric: "tabular-nums",
          whiteSpace: "nowrap",
          pointerEvents: "none",
          zIndex: "20"
        });
        const icon = document2.createElementNS("http://www.w3.org/2000/svg", "svg");
        icon.setAttribute("viewBox", "0 0 24 24");
        icon.setAttribute("aria-hidden", "true");
        icon.setAttribute("focusable", "false");
        Object.assign(icon.style, { display: "block", flex: "none", width: "24px", height: "24px", color: "inherit" });
        popup.append(icon, document2.createTextNode(""));
        player.appendChild(popup);
      }
      const mode = getSpeakerIconMode(percent, muted);
      if (popup.dataset.volumeIcon !== mode) {
        popup.firstElementChild.replaceChildren(createSpeakerIconGroup(document2, mode));
        popup.dataset.volumeIcon = mode;
      }
      popup.setAttribute("aria-label", label ? `${label}, volume ${percent}%` : `${muted ? "Muted, volume" : "Volume"} ${percent}%`);
      popup.lastChild.nodeValue = label || `${percent}%`;
      window2.clearTimeout(timer);
      timer = window2.setTimeout(clear, 500);
    }
    return {
      show,
      showMute(value, muted) {
        show(value, muted, muted ? "Muted" : "Unmuted");
      },
      clear,
      dispose() {
        clear();
        player.removeEventListener("pointerdown", clear, true);
        player.removeEventListener("keydown", onKey, true);
      }
    };
  }

  // src/shared/normalization-ui.js
  function createNormalizationIcon(document2) {
    const icon = document2.createElement("span");
    icon.className = "tm-normalization-icon";
    icon.hidden = true;
    icon.dataset.tmTooltip = "Auto-normalize volume is on";
    icon.setAttribute("aria-hidden", "true");
    const ns = "http://www.w3.org/2000/svg";
    const svg = document2.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 14 14");
    svg.setAttribute("focusable", "false");
    const frame = document2.createElementNS(ns, "circle");
    frame.setAttribute("cx", "7");
    frame.setAttribute("cy", "7");
    frame.setAttribute("r", "6.5");
    const waveform = document2.createElementNS(ns, "path");
    waveform.setAttribute("d", "M3.5 5.5v3 M7 3.5v7 M10.5 5.5v3");
    svg.append(frame, waveform);
    icon.append(svg);
    return icon;
  }
  function updateNormalizationIcon(overlay, status, details = "") {
    if (!overlay) return;
    const visible = status.startsWith("Active") || status === "Waiting for playback" || status === "Starting audio analysis" || status === "Waiting for audio" || status === "Waiting for accessible audio";
    const icon = overlay.querySelector(".tm-normalization-icon");
    const description = overlay.querySelector(".tm-normalization-description");
    if (!icon || !description) return;
    const summaryLine = status.startsWith("Active") && details ? details.split("\n").at(-1) : "";
    const tooltip = summaryLine ? `Auto-normalize: ${summaryLine}` : "Auto-normalize volume is on";
    if (icon.dataset.tmTooltip !== tooltip) {
      icon.dataset.tmTooltip = tooltip;
    }
    if (icon.hidden === !visible) return;
    overlay.classList.toggle("tm-normalization-enabled", visible);
    icon.hidden = !visible;
    for (const control of overlay.querySelectorAll('.tm-volume-icon-cell, input[type="range"]')) {
      const ids = (control.getAttribute("aria-describedby") || "").split(/\s+/).filter((id) => id && id !== description.id);
      if (visible) ids.push(description.id);
      if (ids.length) control.setAttribute("aria-describedby", ids.join(" "));
      else control.removeAttribute("aria-describedby");
    }
  }

  // src/shared/volume-number.js
  var VOLUME_NUMBER_FONT_FAMILY = '"Segoe UI", system-ui, sans-serif';
  var VOLUME_NUMBER_FONT_WEIGHT = 600;
  var VOLUME_NUMBER_FONT_SIZE = 16;
  var VOLUME_NUMBER_COMPACT_SIZE = 15;
  var VOLUME_NUMBER_COMPACT_SPACING = -0.25;
  var COMPACT_MAX_WIDTH = 22.5;
  function createVolumeNumberRenderer(document2, center) {
    let context;
    let pixelRatio;
    const positions = /* @__PURE__ */ new Map();
    return (element, text) => {
      const compact = text.length > 2;
      const size = compact ? VOLUME_NUMBER_COMPACT_SIZE : VOLUME_NUMBER_FONT_SIZE;
      const ratio = document2.defaultView?.devicePixelRatio || 1;
      if (ratio !== pixelRatio) {
        positions.clear();
        pixelRatio = ratio;
      }
      if (element.textContent !== text) {
        element.textContent = text;
      }
      element.toggleAttribute("data-compact", compact);
      if (context === void 0) {
        context = document2.defaultView?.CanvasRenderingContext2D ? document2.createElement("canvas").getContext("2d") : null;
      }
      if (!context) {
        return;
      }
      let position = positions.get(text);
      if (!position) {
        context.font = `${VOLUME_NUMBER_FONT_WEIGHT} ${size}px ${VOLUME_NUMBER_FONT_FAMILY}`;
        let metrics = context.measureText(text);
        const spacing = compact ? VOLUME_NUMBER_COMPACT_SPACING * (text.length - 1) : 0;
        const width = metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight + spacing;
        let fittedSize = size;
        if (compact && width > COMPACT_MAX_WIDTH) {
          fittedSize = Number((size * COMPACT_MAX_WIDTH / width).toFixed(3));
          context.font = `${VOLUME_NUMBER_FONT_WEIGHT} ${fittedSize}px ${VOLUME_NUMBER_FONT_FAMILY}`;
          metrics = context.measureText(text);
        }
        const {
          actualBoundingBoxLeft: left,
          actualBoundingBoxRight: right,
          actualBoundingBoxAscent: ascent,
          actualBoundingBoxDescent: descent
        } = metrics;
        if (![left, right, ascent, descent].every(Number.isFinite) || left + right <= 0 || ascent + descent <= 0) {
          return;
        }
        position = {
          x: center + (left - right - spacing) / 2,
          y: center + (ascent - descent) / 2,
          fontSize: fittedSize
        };
        positions.set(text, position);
      }
      element.setAttribute("text-anchor", "start");
      element.setAttribute("dominant-baseline", "alphabetic");
      element.setAttribute("alignment-baseline", "alphabetic");
      element.style.fontSize = position.fontSize < size ? `${position.fontSize}px` : "";
      element.setAttribute("x", String(Number(position.x.toFixed(3))));
      element.setAttribute("y", String(Number(position.y.toFixed(3))));
    };
  }

  // src/shared/overlay-ui.js
  function createVolumeOverlay({ document: document2, overlayId }) {
    const overlay = document2.createElement("div");
    overlay.id = overlayId;
    overlay.className = "tm-collapsed";
    Object.assign(overlay.style, {
      position: "relative",
      transform: "translateY(0)",
      width: "40px",
      minWidth: "0",
      maxWidth: "none",
      height: "40px",
      minHeight: "40px",
      padding: "0",
      background: "transparent",
      backdropFilter: "none",
      WebkitBackdropFilter: "none",
      borderRadius: "20px",
      border: "none",
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "flex-start",
      gap: "0",
      zIndex: "2",
      pointerEvents: "auto",
      boxSizing: "border-box",
      overflow: "hidden",
      opacity: "1",
      flex: "0 0 auto",
      margin: "0 4px",
      alignSelf: "center",
      transition: "width 0.22s cubic-bezier(0.16, 1, 0.3, 1)"
    });
    return overlay;
  }
  function createOverlayUi(dependencies) {
    const {
      document: document2,
      window: window2,
      isAlwaysExpandedEnabled,
      isSliderOnVideo,
      updateOverlayOpacity,
      getVolumeStep,
      accentLight: VOLUME_ACCENT_LIGHT,
      accentDark: VOLUME_ACCENT_DARK,
      accentMid: VOLUME_ACCENT_MID,
      arcTrack: VOLUME_ARC_TRACK,
      expandedHoldMs: VOLUME_CHANGE_EXPANDED_HOLD_MS
    } = dependencies;
    const DEFAULT_VISUAL_THUMB_SIZE_PX = 22;
    const VOLUME_INDICATOR_CENTER = "20";
    const VOLUME_INDICATOR_TEXT_Y = "20";
    const VOLUME_ARC_RADIUS = "14.5";
    const VOLUME_ARC_STROKE_WIDTH = "3";
    const renderVolumeNumber = createVolumeNumberRenderer(document2, Number(VOLUME_INDICATOR_CENTER));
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
      const track = slider.parentElement?.querySelector?.(".tm-slider-track");
      if (track) {
        track.style.background = background;
        slider.style.background = "transparent";
      } else {
        slider.style.background = background;
        slider.style.backgroundSize = "100% 100%";
        slider.style.backgroundPosition = "center";
        slider.style.backgroundRepeat = "no-repeat";
      }
    }
    function getThumbAlignedTrackStop(pct) {
      if (pct <= 0) return "0%";
      if (pct >= 100) return "100%";
      const factor = Number((0.5 - pct / 100).toFixed(4));
      if (factor === 0) return `${pct}%`;
      return `calc(${pct}% + var(--tm-thumb-size, ${DEFAULT_VISUAL_THUMB_SIZE_PX}px) * ${factor})`;
    }
    function updateVolumeIndicator(overlay, value, muted) {
      if (!overlay) return;
      const pct = Math.min(Math.max(Number(value) || 0, 0), 100);
      overlay.removeAttribute("title");
      overlay.setAttribute("aria-label", muted ? `Muted, volume ${Math.round(pct)}%` : `Volume ${Math.round(pct)}%`);
      const muteButton = overlay.querySelector(".tm-volume-icon-cell");
      if (muteButton) {
        const action = muted ? "Unmute" : "Mute";
        muteButton.setAttribute("aria-label", action);
        muteButton.removeAttribute("title");
      }
      const indicator = overlay.querySelector(".tm-volume-indicator");
      if (indicator) {
        indicator.classList.toggle("muted", muted);
        indicator.dataset.volumeIcon = getSpeakerIconMode(pct, muted);
      }
      const percent = overlay.querySelector(".tm-volume-percent");
      if (percent) {
        renderVolumeNumber(percent, muted ? "M" : String(Math.round(pct)));
      }
      const arc = overlay.querySelector(".tm-volume-arc");
      if (arc) {
        arc.style.visibility = pct <= 0 ? "hidden" : "visible";
        arc.style.strokeLinecap = pct <= 0 ? "butt" : "round";
        const dash = pct >= 100 ? 100.01 : pct;
        const dashValue = `${dash} 100`;
        arc.setAttribute("stroke-dasharray", dashValue);
        arc.style.strokeDasharray = dashValue;
      }
    }
    function setOverlayExpanded(overlay, expanded, force = false, options = {}) {
      if (!overlay) return;
      if (!expanded && isAlwaysExpandedEnabled() && !options.ignoreAlwaysExpanded) {
        expanded = true;
      }
      if (!force && (expanded && overlay.classList.contains("tm-expanded") || !expanded && overlay.classList.contains("tm-collapsed"))) {
        return;
      }
      const onVideo = isSliderOnVideo();
      overlay.classList.toggle("tm-on-video", onVideo);
      overlay.classList.toggle("tm-in-controls", !onVideo);
      const baseStyle = onVideo ? {
        position: "absolute",
        left: "50%",
        zIndex: "10000",
        margin: "0",
        alignSelf: "auto",
        flex: "0 0 auto",
        transition: "width 0.22s cubic-bezier(0.16, 1, 0.3, 1), bottom 0.25s ease"
      } : {
        position: "relative",
        left: "auto",
        bottom: "",
        zIndex: "2",
        margin: "0 4px",
        alignSelf: "center",
        flex: "0 0 auto",
        transition: "width 0.22s cubic-bezier(0.16, 1, 0.3, 1)"
      };
      const pillStyle = {
        ...baseStyle,
        minWidth: "0",
        maxWidth: "none",
        height: "40px",
        minHeight: "40px",
        borderRadius: "20px",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "flex-start",
        gap: "0",
        background: "transparent",
        transform: onVideo ? "translateX(-50%) scale(var(--tm-overlay-scale, 1))" : "translateY(0)",
        transformOrigin: onVideo ? "center bottom" : "center center"
      };
      overlay.classList.toggle("tm-expanded", expanded);
      overlay.classList.toggle("tm-collapsed", !expanded);
      Object.assign(overlay.style, pillStyle, {
        width: expanded ? "var(--tm-pill-expanded-width)" : "40px",
        padding: "0"
      });
      updateOverlayOpacity(overlay);
    }
    function shouldKeepOverlayExpanded(overlay) {
      return isAlwaysExpandedEnabled() || overlay.matches(":hover") || overlay.contains(document2.activeElement) && document2.activeElement.matches(":focus-visible") || overlay.dataset.tmDragging === "true";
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
      window2.setTimeout(() => finishExpandedHoldIfDue(overlay), 0);
    }
    function clearExpandedHold(overlay) {
      if (overlay.dataset.tmKeepExpanded !== "false") overlay.dataset.tmKeepExpanded = "false";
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
      overlay._expandedHoldTimer = window2.setTimeout(() => {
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
      if (overlay.dataset.tmKeepExpanded !== "true") overlay.dataset.tmKeepExpanded = "true";
      overlay._expandedHoldUntil = Date.now() + VOLUME_CHANGE_EXPANDED_HOLD_MS;
      setOverlayExpanded(overlay, true);
      scheduleExpandedHoldRelease(overlay);
    }
    function formatCssPx(value) {
      if (!Number.isFinite(value)) return "0px";
      const rounded = Number(value.toFixed(3));
      return `${rounded}px`;
    }
    function getDevicePixelRatio() {
      const ratio = Number(window2.devicePixelRatio);
      return Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
    }
    function getTickOverlayScale(tickOverlay) {
      const overlay = tickOverlay?.closest?.("#tm-volume-slider-overlay");
      if (!overlay?.classList?.contains("tm-on-video")) return 1;
      const scales = [
        window2.getComputedStyle?.(overlay)?.getPropertyValue("--tm-overlay-scale"),
        overlay.style?.getPropertyValue?.("--tm-overlay-scale")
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
      tickOverlay.style.setProperty("--tm-slider-tick-width", formatCssPx(tickWidth));
      if (width <= 0) return false;
      ticks.forEach((tick) => {
        const pct = Number(tick.dataset.tmTickPct);
        if (!Number.isFinite(pct)) return;
        const rawCenter = width * (pct / 100);
        const rawLeft = rawCenter - tickWidth / 2;
        const rawScreenLeft = rectLeft + rawLeft * scale;
        const snappedScreenLeft = Math.round(rawScreenLeft * ratio) / ratio;
        const snappedLeft = (snappedScreenLeft - rectLeft) / scale;
        tick.style.left = formatCssPx(snappedLeft);
      });
      tickOverlay._tmLastTickLayout = layoutKey;
      tickOverlay.style.visibility = "";
      return true;
    }
    function populateSliderTicks(tickOverlay) {
      if (!tickOverlay) return;
      tickOverlay._tmSliderTicksCleanup?.();
      delete tickOverlay._tmLastTickLayout;
      tickOverlay.textContent = "";
      const ticks = [];
      const fragment = document2.createDocumentFragment();
      const interval = getVolumeTickInterval(getVolumeStep());
      tickOverlay.dataset.tmTickInterval = String(interval);
      for (let pct = interval; pct < 100; pct += interval) {
        const tick = document2.createElement("span");
        tick.className = "tm-slider-tick";
        tick.classList.toggle("tm-slider-tick-major", pct % 10 === 0);
        tick.dataset.tmTickPct = String(pct);
        tick.setAttribute("aria-hidden", "true");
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
        if (typeof window2.requestAnimationFrame === "function") {
          frame = window2.requestAnimationFrame(sync);
          return;
        }
        sync();
      };
      const resizeObserver = typeof window2.ResizeObserver === "function" ? new window2.ResizeObserver(scheduleSync) : null;
      resizeObserver?.observe(tickOverlay);
      window2.addEventListener("resize", scheduleSync, { passive: true });
      tickOverlay._tmSliderTicksPopulate = () => populateSliderTicks(tickOverlay);
      tickOverlay._tmSliderTicksSync = sync;
      tickOverlay._tmSliderTicksCleanup = () => {
        if (frame && typeof window2.cancelAnimationFrame === "function") {
          window2.cancelAnimationFrame(frame);
        }
        frame = 0;
        resizeObserver?.disconnect();
        window2.removeEventListener("resize", scheduleSync);
        delete tickOverlay._tmSliderTicksPopulate;
        delete tickOverlay._tmSliderTicksSync;
      };
      scheduleSync();
    }
    function makeVolumeIndicatorSvg() {
      const ns = "http://www.w3.org/2000/svg";
      const svg = document2.createElementNS(ns, "svg");
      svg.setAttribute("width", "40");
      svg.setAttribute("height", "40");
      svg.setAttribute("viewBox", "0 0 40 40");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("focusable", "false");
      const makeCircle = (className, attrs) => {
        const circle = document2.createElementNS(ns, "circle");
        if (className) circle.setAttribute("class", className);
        Object.entries(attrs).forEach(([key, value]) => {
          circle.setAttribute(key, value);
        });
        svg.appendChild(circle);
        return circle;
      };
      const appendSpeakerIcon = (className, mode, transform) => {
        const group = createSpeakerIconGroup(document2, mode);
        group.setAttribute("class", `${className} tm-volume-speaker-icon`);
        group.setAttribute("transform", transform);
        svg.appendChild(group);
      };
      makeCircle("tm-volume-arc-track", {
        cx: VOLUME_INDICATOR_CENTER,
        cy: VOLUME_INDICATOR_CENTER,
        r: VOLUME_ARC_RADIUS,
        fill: "none",
        stroke: VOLUME_ARC_TRACK,
        "stroke-width": VOLUME_ARC_STROKE_WIDTH,
        transform: "rotate(-90 20 20)"
      });
      makeCircle("tm-volume-arc", {
        cx: VOLUME_INDICATOR_CENTER,
        cy: VOLUME_INDICATOR_CENTER,
        r: VOLUME_ARC_RADIUS,
        fill: "none",
        stroke: VOLUME_ACCENT_LIGHT,
        "stroke-width": VOLUME_ARC_STROKE_WIDTH,
        "stroke-dasharray": "0 100",
        "visibility": "hidden",
        "pathLength": "100",
        transform: "rotate(-90 20 20)"
      });
      const percent = document2.createElementNS(ns, "text");
      percent.setAttribute("class", "tm-volume-percent");
      percent.setAttribute("x", VOLUME_INDICATOR_CENTER);
      percent.setAttribute("y", VOLUME_INDICATOR_TEXT_Y);
      percent.setAttribute("text-anchor", "middle");
      percent.setAttribute("dominant-baseline", "central");
      percent.setAttribute("alignment-baseline", "central");
      percent.setAttribute("font-family", VOLUME_NUMBER_FONT_FAMILY);
      percent.setAttribute("font-size", String(VOLUME_NUMBER_FONT_SIZE));
      percent.setAttribute("font-weight", String(VOLUME_NUMBER_FONT_WEIGHT));
      percent.textContent = "0";
      svg.appendChild(percent);
      appendSpeakerIcon("tm-volume-speaker-muted", "muted", "translate(8 8)");
      appendSpeakerIcon("tm-volume-speaker-low", "low", "translate(8 8)");
      appendSpeakerIcon("tm-volume-speaker-high", "high", "translate(8 8)");
      return svg;
    }
    return { updateSliderBar, updateVolumeIndicator, setOverlayExpanded, shouldKeepOverlayExpanded, clearExpandedHold, collapseOverlayIfIdle, markVolumeChangedWhileExpanded, makeVolumeIndicatorSvg, populateSliderTicks };
  }

  // src/shared/settings.js
  var MODES = ["off", "on", "replace-native"];
  var LOCATIONS = ["controls", "video"];
  var APPEARANCES = ["new", "classic"];
  var normalizeChoice = (value, choices) => choices.includes(value) ? value : null;
  function normalizeClampedPercent(value, min, max, fallback) {
    if (value === null || value === void 0 || value === "") return fallback;
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
  }
  function normalizeBooleanSetting(value) {
    if (value === true || value === "true") return true;
    if (value === false || value === "false") return false;
    return null;
  }
  var normalizeVolumeSliderMode = (mode) => normalizeChoice(mode, MODES);
  var normalizeSliderLocation = (location) => normalizeChoice(location, LOCATIONS);
  var normalizeVolumeAppearance = (appearance) => normalizeChoice(appearance, APPEARANCES);
  var normalizeOpacityPercent = (value, fallback) => normalizeClampedPercent(value, 0, 100, fallback);
  var normalizeOverlaySizePercent = (value, fallback) => normalizeClampedPercent(value, 100, 200, fallback);
  var normalizeSliderThicknessPercent = (value, fallback) => normalizeClampedPercent(value, 25, 125, fallback);
  var CLASSIC_LABEL_STYLE = {
    left: "36px",
    top: "50%",
    width: "58px",
    height: "auto",
    overflow: "visible",
    clipPath: "none",
    transform: "translateY(-50%)",
    whiteSpace: "nowrap"
  };
  var NEW_LABEL_STYLE = {
    left: "0",
    top: "0",
    width: "1px",
    height: "1px",
    overflow: "hidden",
    clipPath: "inset(50%)",
    transform: "none",
    whiteSpace: "nowrap"
  };
  function createVolumeSettings({
    document: document2,
    window: hostWindow = document2?.defaultView,
    storage,
    userSettings,
    keys,
    legacyCleanupKeys = [],
    defaults,
    overlayId,
    onPlacementChanged,
    onModeChanged,
    onNormalizationChanged = () => {
    },
    onExternalChange = () => {
    },
    clearExpandedHold,
    setOverlayExpanded,
    collapseOverlayIfIdle,
    ensureOverlay
  }) {
    const sessionValues = /* @__PURE__ */ new Map();
    const pendingSizeFrames = /* @__PURE__ */ new WeakSet();
    for (const legacyKey of legacyCleanupKeys) {
      try {
        storage?.removeItem?.(legacyKey);
      } catch {
      }
    }
    const read = (key) => {
      const cached = sessionValues.get(key);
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
      } catch {
      }
    };
    const remove = (key) => write(key, null);
    const getOverlay = () => ensureOverlay?.() || document2.getElementById(overlayId);
    const getExistingOverlay = () => document2.getElementById(overlayId);
    const syncOverlayTicks = (overlay) => overlay?.querySelector?.(".tm-slider-ticks")?._tmSliderTicksSync?.();
    const readChoice = (override, storageKey, normalize, fallback) => normalize(override) || normalize(read(storageKey)) || fallback;
    const readBool = (override, storageKey) => normalizeBooleanSetting(override) ?? read(storageKey) === "true";
    const readPercent = (override, storageKey, normalize, fallback) => normalize(override !== "saved" ? override : read(storageKey), fallback);
    const getVolumeSliderMode = () => readChoice(userSettings.volumeSliderMode, keys.mode, normalizeVolumeSliderMode, "on");
    const getSliderLocation = () => readChoice(userSettings.sliderLocation, keys.location, normalizeSliderLocation, "controls");
    const isSliderOnVideo = () => getSliderLocation() === "video";
    const getVolumeAppearance = () => readChoice(userSettings.volumeAppearance, keys.appearance, normalizeVolumeAppearance, "new");
    const isNormalizationEnabled = () => readBool(userSettings.normalizeVolume, keys.normalization);
    const isAlwaysExpandedEnabled = () => readBool(userSettings.alwaysExpanded, keys.expanded);
    const isOverlayEnabled = () => getVolumeSliderMode() !== "off";
    const isNativeVolumeReplacementEnabled = () => getVolumeSliderMode() === "replace-native";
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
      userSettings.overlaySize,
      keys.overlaySize,
      normalizeOverlaySizePercent,
      defaults.overlaySize
    );
    const getSavedSliderThicknessPercent = () => readPercent(
      userSettings.sliderThickness,
      keys.sliderThickness,
      normalizeSliderThicknessPercent,
      defaults.sliderThickness
    );
    function updateOverlayAppearance(overlay) {
      if (!overlay) return;
      const appearance = getVolumeAppearance();
      const classic = appearance === "classic";
      overlay.dataset.tmAppearance = appearance;
      overlay.classList.toggle("tm-volume-appearance-classic", classic);
      overlay.classList.toggle("tm-volume-appearance-new", !classic);
      const topRow = overlay.querySelector?.(".tm-volume-top-row");
      if (topRow) topRow.style.width = classic ? "96px" : "50px";
      const arcTrack = overlay.querySelector?.(".tm-volume-arc-track");
      if (arcTrack) {
        arcTrack.setAttribute("r", classic ? "13" : "14.5");
        arcTrack.setAttribute("stroke-width", classic ? "4" : "3");
        if (classic) {
          arcTrack.setAttribute("stroke-dasharray", "100 100");
          arcTrack.setAttribute("pathLength", "100");
        } else {
          arcTrack.removeAttribute("stroke-dasharray");
          arcTrack.removeAttribute("pathLength");
        }
      }
      const arc = overlay.querySelector?.(".tm-volume-arc");
      if (arc) {
        arc.setAttribute("r", classic ? "13" : "14.5");
        arc.setAttribute("stroke-width", classic ? "4" : "3");
      }
      const label = overlay.querySelector?.("#tm-volume-slider-value");
      if (label) Object.assign(label.style, classic ? CLASSIC_LABEL_STYLE : NEW_LABEL_STYLE);
    }
    function updateVolumeStepUi(overlay) {
      if (!overlay) return;
      const slider = overlay.querySelector?.("#tm-volume-slider-range");
      if (slider) slider.dataset.tmVolumeStep = String(getVolumeStep());
      overlay.querySelector?.(".tm-slider-ticks")?._tmSliderTicksPopulate?.();
    }
    function updateOverlaySize(overlay) {
      if (!overlay) return;
      const scale = isSliderOnVideo() ? getSavedOverlaySizePercent() / 100 : 1;
      overlay.style.setProperty("--tm-overlay-scale", String(scale));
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
      return overlay?.dataset.tmOptionsPreview === "thickness" || overlay?.dataset.tmOptionsPreview === "size" || overlay?.dataset.tmOptionsPreview === "opacity-active" || overlay?.dataset.tmDragging === "true" || overlay?.dataset.tmHovering === "true" || overlay?.matches?.(":hover") || overlay?.contains?.(document2.activeElement) && document2.activeElement.matches(":focus-visible");
    }
    function updateOverlayOpacity(overlay) {
      if (!overlay) return;
      overlay.style.opacity = isSliderOnVideo() ? String(getSavedOverlayOpacityPercent(isOverlayInteractionFocused(overlay)) / 100) : "1";
      updateOverlaySize(overlay);
    }
    function updateSliderThickness(overlay) {
      if (!overlay) return;
      const trackPx = getSavedSliderThicknessPercent() * 0.11;
      const thumbPx = Math.min(28, Math.max(14, trackPx * 2));
      const thickness = `${trackPx.toFixed(2)}px`;
      const thumbSize = `${thumbPx.toFixed(2)}px`;
      overlay.style.setProperty("--tm-visual-track-h", thickness);
      overlay.style.setProperty("--tm-thumb-size", thumbSize);
      overlay.querySelectorAll?.(".tm-volume-slider-row").forEach((row) => {
        row.style.setProperty("--tm-visual-track-h", thickness);
        row.style.setProperty("--tm-thumb-size", thumbSize);
      });
      syncOverlayTicks(overlay);
    }
    function setVolumeSliderMode(mode) {
      const normalized = normalizeVolumeSliderMode(mode) || "on";
      write(keys.mode, normalized);
      onModeChanged(normalized);
    }
    function setSliderLocation(location) {
      write(keys.location, normalizeSliderLocation(location) || "controls");
      onPlacementChanged();
    }
    function setVolumeAppearance(appearance) {
      write(keys.appearance, normalizeVolumeAppearance(appearance) || "new");
      updateOverlayAppearance(getOverlay());
    }
    function setVolumeStep(step) {
      write(keys.step, String(normalizeVolumeStep(step) || 1));
      if (keys.legacySnap) remove(keys.legacySnap);
      updateVolumeStepUi(getOverlay());
    }
    function setNormalizationEnabled(enabled) {
      write(keys.normalization, enabled ? "true" : "false");
      onNormalizationChanged();
    }
    function applyExpandedSetting(overlay) {
      if (!overlay) return;
      clearExpandedHold?.(overlay);
      if (isAlwaysExpandedEnabled()) setOverlayExpanded?.(overlay, true);
      else collapseOverlayIfIdle?.(overlay);
    }
    function setAlwaysExpandedEnabled(enabled) {
      write(keys.expanded, enabled ? "true" : "false");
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
      overlay.dataset.tmOptionsPreview = focused ? "opacity-active" : "opacity-idle";
      clearExpandedHold(overlay);
      setOverlayExpanded(overlay, focused, true, focused ? {} : { ignoreAlwaysExpanded: true });
      updateOverlayOpacity(overlay);
    }
    function endOpacitySliderPreview() {
      const overlay = getExistingOverlay();
      if (!overlay?.dataset.tmOptionsPreview?.startsWith("opacity-")) return;
      restoreOverlayPreview(overlay);
    }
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
    hostWindow?.addEventListener?.("storage", (event) => {
      if (storage && event.storageArea && event.storageArea !== storage) return;
      syncFromStorage(event.key ?? null);
    });
    return {
      isNormalizationEnabled,
      setNormalizationEnabled,
      getVolumeSliderMode,
      setVolumeSliderMode,
      isSliderOnVideo,
      setSliderLocation,
      getVolumeAppearance,
      setVolumeAppearance,
      updateOverlayAppearance,
      getVolumeStep,
      setVolumeStep,
      isAlwaysExpandedEnabled,
      setAlwaysExpandedEnabled,
      getSavedOverlayOpacityPercent,
      setSavedOverlayOpacityPercent,
      resetSavedOverlayOpacityPercent,
      getSavedOverlaySizePercent,
      setSavedOverlaySizePercent,
      resetSavedOverlaySizePercent,
      getSavedSliderThicknessPercent,
      setSavedSliderThicknessPercent,
      resetSavedSliderThicknessPercent,
      beginThicknessSliderPreview: () => beginExpandedSliderPreview("thickness"),
      endThicknessSliderPreview: () => endExpandedSliderPreview("thickness"),
      beginSizeSliderPreview: () => beginExpandedSliderPreview("size"),
      endSizeSliderPreview: () => endExpandedSliderPreview("size"),
      beginOpacitySliderPreview,
      endOpacitySliderPreview,
      updateSliderThickness,
      isOverlayInteractionFocused,
      updateOverlayOpacity,
      isOverlayEnabled,
      isNativeVolumeReplacementEnabled,
      syncFromStorage
    };
  }

  // src/shared/lifecycle.js
  function createOverlayLifecycle() {
    let active = null;
    return {
      get active() {
        return active;
      },
      owns(root) {
        return active?.root === root;
      },
      set(root, cleanup) {
        active = { root, cleanup };
      },
      dispose() {
        const owned = active;
        active = null;
        if (!owned) return;
        owned.cleanup();
        owned.root.remove();
      }
    };
  }
  function createCleanupRegistry() {
    const cleanups = [];
    let disposed = false;
    function add(cleanup) {
      if (typeof cleanup !== "function") return cleanup;
      if (disposed) cleanup();
      else cleanups.push(cleanup);
      return cleanup;
    }
    function listen(target, type, handler, options) {
      target?.addEventListener?.(type, handler, options);
      add(() => target?.removeEventListener?.(type, handler, options));
      return handler;
    }
    function dispose() {
      if (disposed) return;
      disposed = true;
      for (let index = cleanups.length - 1; index >= 0; index -= 1) {
        cleanups[index]();
      }
      cleanups.length = 0;
    }
    return { add, listen, dispose, get disposed() {
      return disposed;
    } };
  }
  function createVideoLocator(document2, window2) {
    let cachedVideo = null;
    function getVideoElement() {
      if (cachedVideo?.isConnected) return cachedVideo;
      const videos = document2.querySelectorAll("video");
      if (!videos.length) {
        cachedVideo = null;
        return null;
      }
      cachedVideo = [...videos].reduce((largest, video) => {
        const area = video.clientWidth * video.clientHeight;
        const largestArea = largest.clientWidth * largest.clientHeight;
        return area > largestArea ? video : largest;
      }, videos[0]);
      return cachedVideo;
    }
    function resetVideoElement() {
      cachedVideo = null;
    }
    function ensurePlayerPositioning(player) {
      if (player && window2.getComputedStyle(player).position === "static") player.style.position = "relative";
    }
    return { getVideoElement, resetVideoElement, ensurePlayerPositioning };
  }

  // src/shared/slider-interactions.js
  function createVolumeControlElements({
    document: document2,
    overlay,
    sliderId,
    valueLabelId,
    makeVolumeIndicatorSvg,
    populateSliderTicks,
    getVolumeStep
  }) {
    const iconCell = document2.createElement("button");
    iconCell.type = "button";
    iconCell.className = "tm-volume-icon-cell";
    const indicator = document2.createElement("div");
    indicator.className = "tm-volume-indicator";
    indicator.appendChild(makeVolumeIndicatorSvg());
    iconCell.appendChild(indicator);
    const normalizationIcon = createNormalizationIcon(document2);
    const normalizationDescription = document2.createElement("span");
    normalizationDescription.className = "tm-normalization-description";
    normalizationDescription.id = `${overlay.id}-normalization-description`;
    normalizationDescription.textContent = normalizationIcon.dataset.tmTooltip;
    iconCell.append(normalizationIcon, normalizationDescription);
    const panelBg = document2.createElement("div");
    panelBg.className = "tm-volume-panel-bg";
    const topRow = document2.createElement("div");
    topRow.className = "tm-volume-controls tm-volume-top-row";
    const label = document2.createElement("div");
    label.id = valueLabelId;
    label.textContent = "100%";
    topRow.appendChild(label);
    const sliderWrap = document2.createElement("div");
    sliderWrap.className = "tm-volume-controls tm-volume-slider-row";
    Object.assign(sliderWrap.style, {
      position: "relative",
      height: "40px",
      display: "flex",
      alignItems: "center"
    });
    const tickOverlay = document2.createElement("div");
    tickOverlay.className = "tm-slider-ticks";
    populateSliderTicks(tickOverlay);
    const sliderTrack = document2.createElement("div");
    sliderTrack.className = "tm-slider-track";
    const slider = document2.createElement("input");
    slider.id = sliderId;
    slider.type = "range";
    slider.min = "0";
    slider.max = "100";
    slider.step = "1";
    slider.dataset.tmVolumeStep = String(getVolumeStep());
    Object.assign(slider.style, {
      width: "100%",
      display: "block",
      margin: "0",
      cursor: "pointer"
    });
    slider.setAttribute("aria-label", "Volume");
    slider.setAttribute("aria-describedby", valueLabelId);
    sliderWrap.append(sliderTrack, slider, tickOverlay);
    overlay.append(panelBg, iconCell, topRow, sliderWrap);
    return { iconCell, topRow, label, tickOverlay, slider };
  }
  function syncVolumeControl({ slider, label, overlay, value, muted, updateSliderBar, updateVolumeIndicator }) {
    slider.value = String(value);
    label.textContent = muted ? "Muted" : `${value}%`;
    updateSliderBar(slider);
    updateVolumeIndicator(overlay, value, muted);
  }
  function bindWheelVolumeStep({ target, slider, getVolumeStep, beforeApply, applyValue }) {
    const pixelThreshold = 40;
    const gestureGapMs = 250;
    let accumulatedPixels = 0;
    let lastDirection = 0;
    let lastTime = 0;
    const handler = (event) => {
      if (event.ctrlKey || event.metaKey || event.defaultPrevented || !Number.isFinite(event.deltaY) || event.deltaY === 0) {
        accumulatedPixels = 0;
        lastDirection = 0;
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const direction = event.deltaY < 0 ? 1 : -1;
      if (direction !== lastDirection || event.timeStamp - lastTime > gestureGapMs) {
        accumulatedPixels = 0;
      }
      lastDirection = direction;
      lastTime = event.timeStamp;
      accumulatedPixels += (event.deltaMode || 0) === 0 ? Math.min(Math.abs(event.deltaY), pixelThreshold) : pixelThreshold;
      if (accumulatedPixels < pixelThreshold) {
        return;
      }
      accumulatedPixels -= pixelThreshold;
      const currentValue = Number(slider.value) || 0;
      const step = event.shiftKey ? 1 : getVolumeStep();
      const nextValue = stepVolume(currentValue, direction, step);
      if (nextValue === currentValue) {
        return;
      }
      beforeApply?.(event, nextValue);
      slider.value = String(nextValue);
      applyValue(nextValue);
    };
    target.addEventListener("wheel", handler, { passive: false });
    return () => target.removeEventListener("wheel", handler, { passive: false });
  }
  function getMajorTickPressValue(slider, clientX, volumeStep) {
    if (volumeStep !== 1 && volumeStep !== 2) return null;
    if (!Number.isFinite(clientX)) return null;
    const tickOverlay = slider?.parentElement?.querySelector?.(".tm-slider-ticks");
    const overlayRect = tickOverlay?.getBoundingClientRect?.();
    if (!overlayRect || !Number.isFinite(overlayRect.width) || overlayRect.width <= 0) return null;
    const majorTicks = Array.from(tickOverlay.querySelectorAll?.(".tm-slider-tick-major") || []);
    let nearestValue = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const tick of majorTicks) {
      const value = Number(tick.dataset?.tmTickPct);
      const rect = tick.getBoundingClientRect?.();
      if (!Number.isFinite(value) || !rect) continue;
      const center = Number(rect.left) + Number(rect.width) / 2;
      const distance = Math.abs(clientX - center);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestValue = value;
      }
    }
    const majorTickSpacing = overlayRect.width / 10;
    const hitRadius = Math.max(4, Math.min(8, majorTickSpacing * 0.3));
    return nearestDistance <= hitRadius ? nearestValue : null;
  }
  function bindRangePointerInteraction({
    window: window2,
    slider,
    overlay,
    getVolumeStep,
    readSteppedValue,
    snapValue,
    applyValue,
    setExpanded,
    updateOpacity,
    collapseIfIdle,
    onFinish,
    finishLayout
  }) {
    let pointerStartX = 0;
    let pointerStartY = 0;
    let pointerStartValue = 0;
    let pointerMoved = false;
    let pointerDisplaced = false;
    let clickSnapHandled = false;
    let majorTickPressHandled = false;
    let pointerActive = false;
    let pointerShiftFine = false;
    let lastReleaseShiftFine = false;
    const snapMajorTickPressIfNeeded = (event) => {
      if (pointerShiftFine || !pointerActive || pointerDisplaced || majorTickPressHandled) return false;
      const pressedValue = getMajorTickPressValue(slider, event?.clientX ?? pointerStartX, getVolumeStep?.());
      if (pressedValue === null) return false;
      majorTickPressHandled = true;
      clickSnapHandled = true;
      const currentValue = Number(slider.value) || 0;
      if (pressedValue !== currentValue) {
        slider.value = String(pressedValue);
        applyValue(pressedValue);
      }
      return true;
    };
    const snapDirectClickIfNeeded = (event) => {
      if (event?.shiftKey || pointerShiftFine || lastReleaseShiftFine) return;
      if (snapMajorTickPressIfNeeded(event)) return;
      const currentValue = Number(slider.value) || 0;
      if (clickSnapHandled || pointerMoved || currentValue === pointerStartValue) return;
      const snappedValue = snapValue(currentValue);
      slider.value = String(snappedValue);
      applyValue(snappedValue);
      clickSnapHandled = true;
    };
    const readPressAwareValue = () => {
      if (pointerShiftFine || !pointerActive && lastReleaseShiftFine) {
        const fineValue = clampVolume(Math.round(Number(slider.value) || 0));
        slider.value = String(fineValue);
        return fineValue;
      }
      const value = readSteppedValue(slider);
      if (pointerActive && !pointerDisplaced && !majorTickPressHandled) {
        const pressedValue = getMajorTickPressValue(slider, pointerStartX, getVolumeStep?.());
        if (pressedValue !== null) {
          slider.value = String(pressedValue);
          majorTickPressHandled = true;
          clickSnapHandled = true;
          return pressedValue;
        }
      }
      if (pointerActive && !pointerMoved && !clickSnapHandled && value !== pointerStartValue) {
        clickSnapHandled = true;
      }
      return value;
    };
    const finish = (event) => {
      if (!pointerActive) return;
      const wasDragging = overlay.dataset.tmDragging === "true";
      if (event?.shiftKey) pointerShiftFine = true;
      lastReleaseShiftFine = pointerShiftFine;
      if (event?.type === "pointerup" && wasDragging) snapDirectClickIfNeeded(event);
      overlay.dataset.tmDragging = "false";
      pointerActive = false;
      pointerShiftFine = false;
      onFinish?.(event, wasDragging);
      if (finishLayout) {
        finishLayout();
        return;
      }
      updateOpacity();
      collapseIfIdle();
    };
    const start = (event) => {
      pointerStartX = event.clientX;
      pointerStartY = event.clientY;
      pointerStartValue = Number(slider.value) || 0;
      pointerMoved = false;
      pointerDisplaced = false;
      clickSnapHandled = false;
      majorTickPressHandled = false;
      pointerActive = true;
      pointerShiftFine = Boolean(event.shiftKey);
      lastReleaseShiftFine = false;
      overlay.dataset.tmDragging = "true";
      setExpanded();
      updateOpacity();
    };
    const move = (event) => {
      if (pointerActive) {
        pointerShiftFine = Boolean(event.shiftKey);
      }
      if (Math.abs(event.clientX - pointerStartX) > 1 || Math.abs(event.clientY - pointerStartY) > 1) {
        pointerDisplaced = true;
      }
      if (Math.abs(event.clientX - pointerStartX) > 3 || Math.abs(event.clientY - pointerStartY) > 3) {
        pointerMoved = true;
      }
    };
    slider.addEventListener("pointerdown", start);
    slider.addEventListener("pointermove", move);
    slider.addEventListener("click", snapDirectClickIfNeeded);
    window2.addEventListener("pointerup", finish, true);
    window2.addEventListener("pointercancel", finish, true);
    window2.addEventListener("blur", finish);
    return {
      readPressAwareValue,
      readCommittedValue() {
        const value = lastReleaseShiftFine ? clampVolume(Math.round(Number(slider.value) || 0)) : readSteppedValue(slider);
        lastReleaseShiftFine = false;
        slider.value = String(value);
        return value;
      },
      dispose() {
        slider.removeEventListener("pointerdown", start);
        slider.removeEventListener("pointermove", move);
        slider.removeEventListener("click", snapDirectClickIfNeeded);
        window2.removeEventListener("pointerup", finish, true);
        window2.removeEventListener("pointercancel", finish, true);
        window2.removeEventListener("blur", finish);
      }
    };
  }

  // src/shared/options.js
  var focusableSelector = [
    'input:not(:disabled):not([tabindex="-1"])',
    'button:not(:disabled):not([tabindex="-1"])',
    'select:not(:disabled):not([tabindex="-1"])',
    'textarea:not(:disabled):not([tabindex="-1"])',
    '[tabindex]:not([tabindex="-1"])'
  ].join(",");
  function isHiddenFromFocus(element, boundary) {
    const view = element.ownerDocument?.defaultView;
    for (let current = element; current; current = current.parentElement) {
      if (current.hidden || current.getAttribute?.("aria-hidden") === "true") return true;
      const style = view?.getComputedStyle?.(current);
      if (style?.display === "none" || style?.visibility === "hidden" || style?.visibility === "collapse") return true;
      if (current === boundary) break;
    }
    return false;
  }
  function getOptionsPopupFocusable(popup) {
    return Array.from(popup.querySelectorAll(focusableSelector)).filter((element) => !isHiddenFromFocus(element, popup));
  }
  function bindOptionsPopupKeyboard({ document: document2, popup, closePopup }) {
    const handler = (event) => {
      if (event.key !== "Escape" && event.key !== "Tab") return;
      const target = event.target === document2 ? document2.activeElement : event.target;
      const unfocused = !target || target === document2.body || target === document2.documentElement;
      if (!unfocused && !popup.contains(target)) return;
      if (!popup.isConnected || isHiddenFromFocus(popup, document2.documentElement)) {
        closePopup(false);
        return;
      }
      if (event.key === "Escape") {
        try {
          if (popup.querySelector("select:open")) return;
        } catch {
        }
        event.preventDefault();
        event.stopPropagation();
        closePopup(true);
        return;
      }
      const focusable = getOptionsPopupFocusable(popup);
      if (!focusable.length) {
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (unfocused || document2.activeElement === first || document2.activeElement === popup)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (unfocused || document2.activeElement === last || document2.activeElement === popup)) {
        event.preventDefault();
        first.focus();
      }
    };
    document2.addEventListener("keydown", handler, true);
    return () => document2.removeEventListener("keydown", handler, true);
  }
  function createOptionsButtonIconSvg(document2) {
    const namespace = "http://www.w3.org/2000/svg";
    const svg = document2.createElementNS(namespace, "svg");
    svg.setAttribute("fill", "none");
    svg.setAttribute("height", "24");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    for (const [row, x, y] of [["top", 15, 5], ["middle", 7, 11], ["bottom", 11, 17]]) {
      const track = document2.createElementNS(namespace, "rect");
      track.setAttribute("x", "3");
      track.setAttribute("y", String(y));
      track.setAttribute("width", "18");
      track.setAttribute("height", "2");
      track.setAttribute("fill", "#fff");
      const handle = document2.createElementNS(namespace, "rect");
      handle.setAttribute("class", `tm-options-handle tm-options-handle-${row}`);
      handle.setAttribute("x", String(x));
      handle.setAttribute("y", String(y - 2));
      handle.setAttribute("width", "2");
      handle.setAttribute("height", "6");
      handle.setAttribute("fill", "#fff");
      svg.append(track, handle);
    }
    return svg;
  }

  // src/shared/options-styles.js
  var OPTIONS_STYLE_TEMPLATE = String.raw`
            #{{optionsButtonId}} {
                opacity: 0.94;
            }
            #{{optionsButtonId}}:hover,
            #{{optionsButtonId}}:focus-visible,
            #{{optionsButtonId}}[aria-expanded="true"] {
                opacity: 1;
            }
            #{{optionsButtonId}}[data-tm-volume-mode="off"] svg {
                opacity: 0.58;
            }
            #{{optionsButtonId}} svg {
                display: block;
                height: {{optionsIconSize}};
                width: {{optionsIconSize}};
            }
            #{{optionsButtonId}} .tm-options-handle {
                transform: translateX(0);
                transition: transform 180ms cubic-bezier(0.2, 0, 0.2, 1);
            }
            #{{optionsButtonId}}[aria-expanded="true"] .tm-options-handle-top {
                transform: translateX(-8px);
            }
            #{{optionsButtonId}}[aria-expanded="true"] .tm-options-handle-middle {
                transform: translateX(8px);
            }
            #{{optionsButtonId}}[aria-expanded="true"] .tm-options-handle-bottom {
                transform: translateX(-6px);
            }
            @media (prefers-reduced-motion: reduce) {
                #{{optionsButtonId}} .tm-options-handle,
                #{{optionsPopupId}} .tm-volume-options-normalization-collapse,
                .tm-volume-options-checkbox,
                .tm-volume-options-checkbox::after {
                    animation: none;
                    transition: none;
                }
                .tm-volume-options-row:active .tm-volume-options-checkbox::after {
                    width: 14px;
                }
                .tm-volume-options-row[aria-checked="true"]:active .tm-volume-options-checkbox::after {
                    transform: translateX(14px);
                }
            }
            #{{optionsPopupId}} {
                background: rgba(20, 20, 22, 0.92);
                backdrop-filter: blur(14px);
                -webkit-backdrop-filter: blur(14px);
                border: 1px solid rgba(255, 255, 255, 0.14);
                border-radius: 10px;
                box-shadow: 0 10px 34px rgba(0, 0, 0, 0.52);
                color: #fff;
                display: flex;
                flex-direction: column;
                font-family: {{optionsFontFamily}};
                font-size: 14px;
                line-height: 1;
                max-height: 70vh;
                max-width: calc(100vw - 16px);
                min-width: 0;
                outline: none;
                overflow: hidden;
                position: absolute;
                user-select: none;
                width: 320px;
                z-index: 10001;
            }
            #{{optionsPopupId}},
            #{{optionsPopupId}} * {
                box-sizing: border-box;
            }
            #{{optionsPopupId}} button {
                -webkit-appearance: none;
                appearance: none;
                font-family: inherit;
                letter-spacing: normal;
                margin: 0;
                text-transform: none;
            }
            #{{optionsPopupId}} .tm-volume-options-button-label {
                display: block;
                font-size: 14px;
                font-weight: 400;
                min-width: 0;
            }
            #{{optionsPopupId}}[hidden] {
                display: none;
            }
            #{{optionsPopupId}} [hidden] {
                display: none !important;
            }
            #{{optionsPopupId}} .tm-volume-options-mode {
                align-items: center;
                display: flex;
                flex-shrink: 0;
                justify-content: space-between;
                gap: 12px;
                padding: 8px 16px 10px;
                line-height: 20px;
            }
            #{{optionsPopupId}}.tm-compact .tm-volume-options-header {
                display: none;
            }
            #{{optionsPopupId}}.tm-compact .tm-volume-options-body {
                padding-top: 0;
            }
            #{{optionsPopupId}}.tm-compact .tm-volume-options-mode {
                padding-block: 4px;
            }
            #{{optionsPopupId}} select {
                min-width: 0;
                -webkit-appearance: none;
                appearance: none;
                background-color: rgba(255, 255, 255, 0.08);
                background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Cpath d='m3 4.5 3 3 3-3' fill='none' stroke='%23fff' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
                background-position: right 12px center;
                background-repeat: no-repeat;
                background-size: 12px 12px;
                border: 0;
                border-radius: 6px;
                color: #fff;
                color-scheme: dark;
                cursor: pointer;
                font: inherit;
                line-height: 20px;
                outline: none;
                padding: 7px 32px 7px 10px;
                width: 176px;
            }
            #{{optionsPopupId}} select:open {
                background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Cpath d='m3 7.5 3-3 3 3' fill='none' stroke='%23fff' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
            }
            #{{optionsPopupId}} select:focus-visible {
                background-color: rgba(255, 255, 255, 0.16);
            }
            #{{optionsPopupId}} select option {
                background-color: #242424;
                color: #fff;
            }
            #{{optionsPopupId}} .tm-volume-options-tabs {
                border-bottom: 1px solid rgba(255, 255, 255, 0.1);
                display: grid;
                flex-shrink: 0;
                grid-template-columns: 1fr 1fr;
                padding: 0 16px;
            }
            #{{optionsPopupId}} .tm-volume-options-tab {
                background: transparent;
                border: 0;
                color: rgba(255, 255, 255, 0.65);
                cursor: pointer;
                display: grid;
                padding: 11px 0;
                place-items: center;
            }
            #{{optionsPopupId}} .tm-volume-options-tab[aria-selected="true"] {
                box-shadow: inset 0 -2px {{accentDark}};
                color: #fff;
            }
            #{{optionsPopupId}} .tm-volume-options-tab:hover {
                color: #fff;
            }
            #{{optionsPopupId}} :is(button, input):focus-visible {
                outline: 2px solid {{accentDark}};
                outline-offset: -2px;
            }
            #{{optionsPopupId}} .tm-volume-options-normalization-collapse {
                display: grid;
                grid-template-rows: 0fr;
                margin-top: 0;
                pointer-events: none;
                transition: grid-template-rows 200ms cubic-bezier(0.22, 1, 0.36, 1), margin-top 200ms cubic-bezier(0.22, 1, 0.36, 1), visibility 0s linear 200ms;
                visibility: hidden;
            }
            #{{optionsPopupId}} .tm-volume-options-normalization-collapse[data-open="true"] {
                grid-template-rows: 1fr;
                margin-top: 6px;
                pointer-events: auto;
                transition: grid-template-rows 220ms cubic-bezier(0.22, 1, 0.36, 1), margin-top 220ms cubic-bezier(0.22, 1, 0.36, 1), visibility 0s linear 0s;
                visibility: visible;
            }
            #{{optionsPopupId}} .tm-volume-options-normalization-collapse-inner {
                min-height: 0;
                overflow: hidden;
            }
            #{{optionsPopupId}} .tm-volume-options-normalization-feedback {
                background: rgba(255, 255, 255, 0.05);
                border: 1px solid rgba(255, 255, 255, 0.09);
                border-radius: 6px;
                box-sizing: border-box;
                min-height: calc(24px + 3 * 12px * 1.4);
                padding: 8px 10px;
            }
            #{{optionsPopupId}} #tm-volume-options-normalization-status {
                color: rgba(255, 255, 255, 0.9);
                margin: 0;
            }
            #{{optionsPopupId}} #tm-volume-options-normalization-status::before {
                background: rgba(255, 255, 255, 0.45);
                border-radius: 50%;
                content: '';
                display: inline-block;
                height: 6px;
                margin-right: 7px;
                transition: background-color 180ms ease;
                vertical-align: 1px;
                width: 6px;
            }
            #{{optionsPopupId}} #tm-volume-options-normalization-status[data-state="active"]::before {
                background: #60cf83;
            }
            #{{optionsPopupId}} #tm-volume-options-normalization-status[data-state="warning"]::before {
                background: #f0b429;
            }
            #{{optionsPopupId}} #tm-volume-options-normalization-status[data-state="error"]::before {
                background: #e85d5d;
            }
            #{{optionsPopupId}} #tm-volume-options-normalization-details {
                white-space: pre-line;
            }
            #{{optionsPopupId}} .tm-volume-options-step-setting {
                margin-top: 14px;
            }
            #{{optionsPopupId}} .tm-volume-options-step-setting .tm-volume-options-section-label {
                color: rgba(255, 255, 255, 0.75);
                font-size: 12px;
                font-weight: 400;
                margin-bottom: 8px;
            }
            #{{optionsPopupId}} .tm-volume-options-appearance-hint {
                padding: 8px 16px 0;
            }
{{platformOptionsCss}}
            .tm-volume-options-header {
                align-items: center;
                display: flex;
                flex-shrink: 0;
                padding: 10px 16px 4px;
            }
            .tm-volume-options-title {
                color: #fff;
                font-size: 15px;
                font-weight: 600;
                line-height: 20px;
            }
            .tm-volume-options-body {
                flex: 1 1 auto;
                min-height: 0;
                overflow-x: hidden;
                overflow-y: auto;
                overscroll-behavior: contain;
                padding: 10px 0 8px;
                scrollbar-color: rgba(255, 255, 255, 0.34) rgba(255, 255, 255, 0.08);
                scrollbar-width: thin;
            }
            .tm-volume-options-body::-webkit-scrollbar {
                width: 8px;
            }
            .tm-volume-options-body::-webkit-scrollbar-track {
                background: rgba(255, 255, 255, 0.06);
                border-radius: 4px;
            }
            .tm-volume-options-body::-webkit-scrollbar-thumb {
                background: rgba(255, 255, 255, 0.28);
                background-clip: padding-box;
                border: 2px solid transparent;
                border-radius: 4px;
            }
            .tm-volume-options-body::-webkit-scrollbar-thumb:hover {
                background: rgba(255, 255, 255, 0.42);
                background-clip: padding-box;
            }
            .tm-volume-options-section {
                padding: 10px 16px;
            }
            .tm-volume-options-section:first-child {
                padding-top: 0;
            }
            .tm-volume-options-section:last-child {
                padding-bottom: 0;
            }
            .tm-volume-options-section + .tm-volume-options-section {
                border-top: 1px solid rgba(255, 255, 255, 0.08);
                padding-top: 12px;
            }
            .tm-volume-options-section-label {
                color: #fff;
                font-size: 14px;
                font-weight: 600;
                line-height: 20px;
                margin: 0 0 10px;
            }
            .tm-volume-options-checklist {
                display: flex;
                flex-direction: column;
            }
            #{{optionsPopupId}} .tm-volume-options-help {
                color: rgba(255, 255, 255, 0.7);
                font-size: 12px;
                line-height: 1.4;
                margin: 6px 0 0;
                white-space: normal;
            }
            #{{optionsPopupId}} .tm-volume-options-checklist .tm-volume-options-row {
                align-items: center;
                column-gap: 12px;
                display: grid;
                grid-template-columns: 1fr 32px;
                justify-content: stretch;
                margin: 0 -8px;
                min-height: 36px;
                padding: 5px 8px;
                width: calc(100% + 16px);
            }
            .tm-volume-options-checklist .tm-volume-options-row > .tm-volume-options-button-label {
                justify-self: start;
                min-width: 0;
            }
            .tm-volume-options-checklist .tm-volume-options-checkbox {
                justify-self: end;
            }
            .tm-volume-options-row {
                align-items: center;
                background: transparent;
                border: 0;
                border-radius: 6px;
                color: #fff;
                cursor: pointer;
                display: flex;
                font-size: 13px;
                font-weight: 400;
                line-height: 18px;
                min-height: 34px;
                padding: 7px 8px;
                text-align: left;
                transition: background 0.12s ease;
            }
            .tm-volume-options-row > .tm-volume-options-button-label {
                display: block;
                line-height: 18px;
            }
            .tm-volume-options-row:hover,
            .tm-volume-options-row:focus-visible {
                background: rgba(255, 255, 255, 0.08);
                outline: none;
            }
            .tm-volume-options-row:disabled {
                cursor: not-allowed;
                opacity: 0.45;
            }
            .tm-volume-options-checkbox {
                background: rgba(255, 255, 255, 0.22);
                border: 0;
                border-radius: 10px;
                box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.28);
                display: block;
                flex-shrink: 0;
                height: 18px;
                position: relative;
                transition: background-color 180ms cubic-bezier(0.2, 0, 0, 1);
                width: 32px;
            }
            .tm-volume-options-checkbox::after {
                background: #fff;
                border-radius: 999px;
                box-shadow: 0 1px 3px rgba(0, 0, 0, 0.36);
                content: '';
                height: 14px;
                left: 2px;
                position: absolute;
                top: 2px;
                transform: translateX(0);
                transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1), width 140ms ease;
                width: 14px;
            }
            .tm-volume-options-row:active .tm-volume-options-checkbox::after {
                width: 17px;
            }
            .tm-volume-options-row[aria-checked="true"] .tm-volume-options-checkbox {
                background: {{accentDark}};
            }
            .tm-volume-options-row[aria-checked="true"] .tm-volume-options-checkbox::after {
                transform: translateX(14px);
            }
            .tm-volume-options-row[aria-checked="true"]:active .tm-volume-options-checkbox::after {
                transform: translateX(11px);
            }
            .tm-volume-options-section-label + * {
                padding-top: 2px;
            }
            .tm-volume-options-segment {
                display: flex;
                gap: 8px;
                width: 100%;
            }
            .tm-volume-options-segment .tm-volume-options-radio {
                background: rgba(255, 255, 255, 0.08);
                border: 1px solid rgba(255, 255, 255, 0.14);
            }
            .tm-volume-options-segment .tm-volume-options-radio:hover,
            .tm-volume-options-segment .tm-volume-options-radio:focus-visible {
                background: rgba(255, 255, 255, 0.14);
                border-color: rgba(255, 255, 255, 0.2);
            }
            .tm-volume-options-radio {
                align-items: center;
                background: transparent;
                border: 0;
                border-radius: 6px;
                color: rgba(255, 255, 255, 0.82);
                cursor: pointer;
                display: grid;
                flex: 1 1 0;
                font-size: 12px;
                font-weight: 600;
                line-height: 16px;
                min-height: 34px;
                min-width: 0;
                padding: 0 10px;
                place-items: center;
                text-align: center;
                transition: background 0.12s ease, color 0.12s ease, box-shadow 0.12s ease;
            }
            .tm-volume-options-radio > .tm-volume-options-button-label {
                line-height: 16px;
                max-width: 100%;
                text-align: center;
                width: 100%;
            }
            .tm-volume-options-radio:hover,
            .tm-volume-options-radio:focus-visible {
                background: rgba(255, 255, 255, 0.1);
                outline: none;
            }
            .tm-volume-options-radio[aria-checked="true"] {
                background: {{accentDark}};
                border-color: {{accentDark}};
                box-shadow: none;
                color: #fff;
                text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
            }
            .tm-volume-options-opacity-row {
                display: flex;
                flex-direction: column;
                gap: 6px;
            }
            .tm-volume-options-section-label + .tm-volume-options-opacity-row {
                margin-top: 2px;
            }
            .tm-volume-options-opacity-row + .tm-volume-options-opacity-row {
                margin-top: 12px;
            }
            .tm-volume-options-opacity-label-group {
                align-items: baseline;
                display: flex;
                gap: 6px;
                min-width: 0;
            }
            .tm-volume-options-opacity-name {
                color: #fff;
                font-size: 13px;
                line-height: 18px;
            }
            .tm-volume-options-opacity-value {
                color: rgba(255, 255, 255, 0.65);
                font-size: 12px;
                line-height: 18px;
            }
            .tm-volume-options-opacity-controls {
                align-items: center;
                display: flex;
                gap: 12px;
            }
            .tm-volume-options-opacity-reset {
                align-items: center;
                background: rgba(255, 255, 255, 0.12);
                border: 0;
                border-radius: 6px;
                color: rgba(255, 255, 255, 0.9);
                cursor: pointer;
                display: grid;
                flex-shrink: 0;
                font-size: 11px;
                font-weight: 500;
                height: 28px;
                line-height: 16px;
                min-width: 52px;
                padding: 0 10px;
                place-items: center;
                text-align: center;
            }
            .tm-volume-options-opacity-reset > .tm-volume-options-button-label {
                line-height: 16px;
                text-align: center;
            }
            .tm-volume-options-opacity-reset:hover,
            .tm-volume-options-opacity-reset:focus-visible {
                background: rgba(255, 255, 255, 0.26);
            }
            .tm-volume-options-opacity-slider {
                -webkit-appearance: none;
                appearance: none;
                background: linear-gradient(to right,
                    rgba(255, 255, 255, 0.92) 0%,
                    rgba(255, 255, 255, 0.92) var(--tm-opacity-fill, 0%),
                    rgba(255, 255, 255, 0.22) var(--tm-opacity-fill, 0%),
                    rgba(255, 255, 255, 0.22) 100%);
                border-radius: 3px;
                cursor: pointer;
                display: block;
                flex: 1 1 auto;
                height: 4px;
                margin: 0;
                min-width: 0;
                outline: none;
                width: 100%;
            }
            .tm-volume-options-opacity-slider::-webkit-slider-runnable-track {
                background: transparent;
                border: none;
                height: 4px;
            }
            .tm-volume-options-opacity-slider::-moz-range-track {
                background: transparent;
                border: none;
                height: 4px;
            }
            .tm-volume-options-opacity-slider::-webkit-slider-thumb {
                -webkit-appearance: none;
                appearance: none;
                background: #fff;
                border: 0;
                border-radius: 50%;
                box-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
                cursor: pointer;
                height: 14px;
                margin-top: -5px;
                width: 14px;
            }
            .tm-volume-options-opacity-slider::-moz-range-thumb {
                background: #fff;
                border: 0;
                border-radius: 50%;
                box-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
                cursor: pointer;
                height: 14px;
                width: 14px;
            }
        `;
  function getPlatformOptionsCss(platform, optionsButtonId, closeHideControlsClass) {
    if (platform === "twitch") {
      return `            #${optionsButtonId}-wrapper {
                align-items: center;
                display: inline-flex;
                flex: 0 0 auto;
                position: relative;
            }
            #${optionsButtonId} {
                align-items: center;
                display: inline-flex;
                justify-content: center;
            }
            .tm-volume-options-controls-shell-hold,
            [data-a-target="player-controls"].tm-volume-options-controls-hold,
            [data-a-target="player-controls"].tm-volume-options-controls-hold #channel-player {
                opacity: 1 !important;
                pointer-events: auto !important;
                visibility: visible !important;
            }`;
    }
    return `            .tm-volume-options-open .ytp-tooltip {
                display: none !important;
            }
            #movie_player.ytp-autohide:not(.tm-volume-options-controls-hold) .ytp-chrome-bottom,
            #movie_player.ytp-hide-controls:not(.tm-volume-options-controls-hold) .ytp-chrome-bottom {
                pointer-events: none !important;
            }
            #movie_player.${closeHideControlsClass}:not(.tm-volume-options-controls-hold) .ytp-chrome-bottom {
                opacity: 0 !important;
                pointer-events: none !important;
            }
            .tm-volume-options-controls-hold .ytp-chrome-bottom {
                opacity: 1 !important;
                pointer-events: auto !important;
                visibility: visible !important;
            }`;
  }
  function installOptionsStyles({
    document: document2,
    platform,
    styleId,
    optionsButtonId,
    optionsPopupId,
    accentDark,
    closeHideControlsClass = ""
  }) {
    const style = createStyleElement(document2, styleId);
    if (!style) return;
    style.textContent = fillStyleTemplate(OPTIONS_STYLE_TEMPLATE, {
      optionsButtonId,
      optionsPopupId,
      accentDark,
      optionsIconSize: platform === "twitch" ? "20px" : "24px",
      optionsFontFamily: platform === "twitch" ? 'var(--font-base, Inter, Roobert, "Helvetica Neue", Helvetica, Arial, sans-serif)' : '"YouTube Noto", Roboto, Arial, Helvetica, sans-serif',
      platformOptionsCss: getPlatformOptionsCss(platform, optionsButtonId, closeHideControlsClass)
    });
  }

  // src/shared/options-ui.js
  var MODE_OPTIONS = [
    ["on", "On"],
    ["off", "Off"],
    ["replace-native", "Replace native"]
  ];
  var APPEARANCE_OPTIONS = [
    ["new", "New"],
    ["classic", "Classic"]
  ];
  var PREVIEW_END_EVENTS = ["pointerup", "pointercancel", "mouseup", "touchend", "touchcancel"];
  function getNormalizationStatusState(status) {
    if (status.startsWith("Active")) return "active";
    if (status.includes("unavailable") || status.includes("Another audio processor")) return "error";
    if (status.includes("Click the player")) return "warning";
    return "idle";
  }
  function createOptionsUi(dependencies) {
    const {
      document: document2,
      optionsPopupId: OPTIONS_POPUP_ID,
      refreshOptionsPopupState,
      getVolumeSliderMode,
      setVolumeSliderMode,
      getVolumeAppearance,
      setVolumeAppearance,
      isNormalizationEnabled,
      setNormalizationEnabled,
      getNormalizationStatus,
      getNormalizationDetails,
      getVolumeStep,
      setVolumeStep,
      isAlwaysExpandedEnabled,
      setAlwaysExpandedEnabled,
      isSliderOnVideo,
      setSliderLocation,
      getSavedOverlayOpacityPercent,
      setSavedOverlayOpacityPercent,
      resetSavedOverlayOpacityPercent,
      getSavedOverlaySizePercent,
      setSavedOverlaySizePercent,
      resetSavedOverlaySizePercent,
      getSavedSliderThicknessPercent,
      setSavedSliderThicknessPercent,
      resetSavedSliderThicknessPercent,
      beginThicknessSliderPreview,
      endThicknessSliderPreview,
      beginSizeSliderPreview,
      endSizeSliderPreview,
      beginOpacitySliderPreview,
      endOpacitySliderPreview
    } = dependencies;
    const previewTargets = [document2, document2.defaultView].filter(Boolean);
    let activePreview = null;
    function el(tag, props = {}, ...children) {
      const node = document2.createElement(tag);
      for (const [key, value] of Object.entries(props)) {
        if (value === void 0 || value === null) continue;
        if (key === "attrs") {
          for (const [attr, attrVal] of Object.entries(value)) node.setAttribute(attr, String(attrVal));
        } else if (key === "on") {
          for (const [type, handler] of Object.entries(value)) node.addEventListener(type, handler);
        } else {
          node[key] = value;
        }
      }
      for (const child of children) {
        if (child !== void 0 && child !== null && child !== false) node.append(child);
      }
      return node;
    }
    const buttonLabel = (text) => el("span", { className: "tm-volume-options-button-label", textContent: text });
    const sectionLabel = (text) => el("div", { className: "tm-volume-options-section-label", textContent: text });
    const getEnabledRadios = (group) => Array.from(group.querySelectorAll('[role="radio"]:not(:disabled)'));
    function stopOptionsPreview() {
      const preview = activePreview;
      if (!preview) return;
      activePreview = null;
      for (const target of previewTargets) {
        for (const type of PREVIEW_END_EVENTS) target.removeEventListener(type, stopOptionsPreview, true);
      }
      preview.onEnd?.();
    }
    function syncOptionsRadioGroups(popup) {
      popup?.querySelectorAll('[role="radiogroup"]').forEach((group) => {
        const radios = getEnabledRadios(group);
        const tabStop = radios.find((radio) => radio.getAttribute("aria-checked") === "true") || radios[0];
        group.querySelectorAll('[role="radio"]').forEach((radio) => {
          radio.tabIndex = radio === tabStop ? 0 : -1;
        });
      });
    }
    function syncNormalizationStatus(popup) {
      if (!popup || popup.hidden) return;
      const enabled = isNormalizationEnabled();
      const statusEl = popup.querySelector("#tm-volume-options-normalization-status");
      const status = getNormalizationStatus();
      if (statusEl) {
        if (statusEl.textContent !== status) statusEl.textContent = status;
        const state = getNormalizationStatusState(status);
        if (statusEl.dataset.state !== state) statusEl.dataset.state = state;
      }
      const collapse = popup.querySelector(".tm-volume-options-normalization-collapse");
      if (collapse) {
        if (collapse.dataset.open !== String(enabled)) collapse.dataset.open = String(enabled);
        if (collapse.getAttribute("aria-hidden") !== String(!enabled)) collapse.setAttribute("aria-hidden", String(!enabled));
      }
      const detailsEl = popup.querySelector("#tm-volume-options-normalization-details");
      const details = getNormalizationDetails();
      if (detailsEl) {
        if (detailsEl.textContent !== details) detailsEl.textContent = details;
        if (detailsEl.hidden !== !details) detailsEl.hidden = !details;
      }
    }
    function syncOptionsPopupState(popup) {
      if (!popup) return;
      const selectedMode = getVolumeSliderMode();
      const selectedAppearance = getVolumeAppearance();
      const selectedStep = getVolumeStep();
      const onVideo = isSliderOnVideo();
      const setChecked = (selector2, checked) => {
        popup.querySelector(selector2)?.setAttribute("aria-checked", checked ? "true" : "false");
      };
      setChecked("#tm-volume-options-normalization", isNormalizationEnabled());
      syncNormalizationStatus(popup);
      const modeSelect = popup.querySelector("#tm-volume-options-mode");
      if (modeSelect) modeSelect.value = selectedMode;
      for (const [value] of APPEARANCE_OPTIONS) {
        setChecked(`#tm-volume-options-appearance-${value}`, selectedAppearance === value);
      }
      for (const step of VOLUME_STEPS) {
        setChecked(`#tm-volume-options-step-${step}`, selectedStep === step);
      }
      setChecked("#tm-volume-options-always-expanded", isAlwaysExpandedEnabled());
      setChecked("#tm-volume-options-location-video", onVideo);
      const onVideoDisplay = onVideo ? "" : "none";
      for (const id of ["#tm-volume-options-opacity-section", "#tm-volume-options-size-section"]) {
        const section = popup.querySelector(id);
        if (section) section.style.display = onVideoDisplay;
      }
      const hint = popup.querySelector(".tm-volume-options-appearance-hint");
      if (hint) hint.hidden = onVideo;
      syncOptionsRadioGroups(popup);
    }
    function handleRadioNavigation(event) {
      const radio = event.currentTarget;
      const group = radio.closest('[role="radiogroup"]');
      if (!group) return;
      const radios = getEnabledRadios(group);
      const currentIndex = radios.indexOf(radio);
      if (currentIndex < 0) return;
      let nextIndex;
      if (event.key === "ArrowLeft" || event.key === "ArrowUp") nextIndex = (currentIndex - 1 + radios.length) % radios.length;
      else if (event.key === "ArrowRight" || event.key === "ArrowDown") nextIndex = (currentIndex + 1) % radios.length;
      else if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = radios.length - 1;
      else return;
      event.preventDefault();
      event.stopPropagation();
      const next = radios[nextIndex];
      next.click();
      next.focus();
    }
    function checkboxRow({ id, label, checked, onToggle, describedBy }) {
      const row = el(
        "button",
        {
          type: "button",
          id,
          className: "tm-volume-options-row",
          attrs: {
            role: "checkbox",
            "aria-checked": checked ? "true" : "false",
            ...describedBy ? { "aria-describedby": describedBy } : {}
          },
          on: {
            click: (event) => {
              event.preventDefault();
              event.stopPropagation();
              const next = row.getAttribute("aria-checked") !== "true";
              row.setAttribute("aria-checked", next ? "true" : "false");
              onToggle(next);
              refreshOptionsPopupState();
            }
          }
        },
        buttonLabel(label),
        el("span", { className: "tm-volume-options-checkbox", attrs: { "aria-hidden": "true" } })
      );
      return row;
    }
    function radioGroup({ ariaLabel, options }) {
      return el(
        "div",
        {
          className: "tm-volume-options-segment",
          attrs: { role: "radiogroup", "aria-label": ariaLabel }
        },
        ...options.map(({ id, label, checked, onSelect }) => el("button", {
          type: "button",
          id,
          className: "tm-volume-options-radio",
          tabIndex: checked ? 0 : -1,
          attrs: { role: "radio", "aria-checked": checked ? "true" : "false" },
          on: {
            click: (event) => {
              event.preventDefault();
              event.stopPropagation();
              onSelect();
              refreshOptionsPopupState();
            },
            keydown: handleRadioNavigation
          }
        }, buttonLabel(label)))
      );
    }
    function rangeRow({
      label,
      ariaLabel,
      resetAriaLabel,
      min,
      max,
      step,
      fallback,
      getValue,
      setValue,
      resetValue,
      onPreviewStart,
      onPreviewEnd,
      getFillPercent = (value) => value
    }) {
      const valueEl = el("span", { className: "tm-volume-options-opacity-value" });
      const slider = el("input", {
        type: "range",
        min: String(min),
        max: String(max),
        step: String(step),
        className: "tm-volume-options-opacity-slider",
        attrs: { "aria-label": ariaLabel }
      });
      const refresh = () => {
        const pct = getValue();
        slider.value = String(pct);
        slider.style.setProperty("--tm-opacity-fill", `${getFillPercent(pct)}%`);
        valueEl.textContent = `${Math.round(pct)}%`;
      };
      refresh();
      for (const type of ["click", "mousedown", "pointerdown", "keydown"]) {
        slider.addEventListener(type, (event) => event.stopPropagation());
      }
      if (onPreviewStart || onPreviewEnd) {
        const startPreview = (event) => {
          if (activePreview?.slider === slider || event.type === "mousedown" && event.button !== 0) return;
          stopOptionsPreview();
          onPreviewStart?.();
          activePreview = { slider, onEnd: onPreviewEnd };
          for (const target of previewTargets) {
            for (const type of PREVIEW_END_EVENTS) target.addEventListener(type, stopOptionsPreview, true);
          }
        };
        for (const type of ["pointerdown", "mousedown", "touchstart"]) slider.addEventListener(type, startPreview);
        slider.addEventListener("blur", (event) => {
          if (activePreview?.slider !== slider || document2.getElementById(OPTIONS_POPUP_ID)?.contains(event.relatedTarget)) return;
          stopOptionsPreview();
        });
      }
      slider.addEventListener("input", () => {
        const value = Number(slider.value);
        const pct = Number.isFinite(value) ? value : fallback;
        slider.style.setProperty("--tm-opacity-fill", `${getFillPercent(pct)}%`);
        valueEl.textContent = `${Math.round(pct)}%`;
        setValue(pct);
      });
      const resetBtn = el("button", {
        type: "button",
        className: "tm-volume-options-opacity-reset",
        attrs: { "aria-label": resetAriaLabel },
        on: {
          click: (event) => {
            event.preventDefault();
            event.stopPropagation();
            resetValue();
            refresh();
          }
        }
      }, buttonLabel("Reset"));
      return el(
        "div",
        { className: "tm-volume-options-opacity-row" },
        el(
          "div",
          { className: "tm-volume-options-opacity-label-group" },
          el("span", { className: "tm-volume-options-opacity-name", textContent: label }),
          valueEl
        ),
        el("div", { className: "tm-volume-options-opacity-controls" }, slider, resetBtn)
      );
    }
    function buildModeSection() {
      const select = el("select", {
        id: "tm-volume-options-mode",
        on: {
          change: () => {
            setVolumeSliderMode(select.value);
            refreshOptionsPopupState();
          },
          keydown: (event) => event.stopPropagation()
        }
      }, ...MODE_OPTIONS.map(([value, textContent]) => el("option", { value, textContent })));
      select.value = getVolumeSliderMode();
      return el(
        "div",
        { className: "tm-volume-options-mode" },
        el("label", { htmlFor: "tm-volume-options-mode", textContent: "Mode" }),
        select
      );
    }
    function buildGeneralPanel() {
      const detailsText = getNormalizationDetails();
      return [
        el(
          "div",
          { className: "tm-volume-options-section" },
          sectionLabel("Audio"),
          el(
            "div",
            { className: "tm-volume-options-checklist" },
            checkboxRow({
              id: "tm-volume-options-normalization",
              label: "Auto-normalize volume",
              checked: isNormalizationEnabled(),
              onToggle: setNormalizationEnabled,
              describedBy: "tm-volume-options-normalization-help tm-volume-options-normalization-status"
            })
          ),
          el("p", {
            id: "tm-volume-options-normalization-help",
            className: "tm-volume-options-help",
            textContent: "Keeps sources closer in loudness. Your slider sets the listening level. Increases are limited to normal player volume.",
            hidden: true
          }),
          el(
            "div",
            {
              className: "tm-volume-options-normalization-collapse",
              attrs: {
                "data-open": isNormalizationEnabled() ? "true" : "false",
                "aria-hidden": isNormalizationEnabled() ? "false" : "true"
              }
            },
            el(
              "div",
              { className: "tm-volume-options-normalization-collapse-inner" },
              el(
                "div",
                { className: "tm-volume-options-normalization-feedback" },
                el("p", {
                  id: "tm-volume-options-normalization-status",
                  className: "tm-volume-options-help",
                  attrs: { role: "status" },
                  textContent: getNormalizationStatus()
                }),
                el("p", {
                  id: "tm-volume-options-normalization-details",
                  className: "tm-volume-options-help",
                  attrs: { "aria-live": "off" },
                  textContent: detailsText,
                  hidden: !detailsText
                })
              )
            )
          ),
          el(
            "div",
            { className: "tm-volume-options-step-setting", id: "tm-volume-options-step-section" },
            sectionLabel("Adjustment step"),
            radioGroup({
              ariaLabel: "Volume adjustment step",
              options: VOLUME_STEPS.map((step) => ({
                id: `tm-volume-options-step-${step}`,
                label: `${step}%`,
                checked: getVolumeStep() === step,
                onSelect: () => setVolumeStep(step)
              }))
            })
          )
        ),
        el(
          "div",
          { className: "tm-volume-options-section" },
          sectionLabel("Behavior"),
          el(
            "div",
            { className: "tm-volume-options-checklist" },
            checkboxRow({
              id: "tm-volume-options-location-video",
              label: "Show on video",
              checked: isSliderOnVideo(),
              onToggle: (next) => setSliderLocation(next ? "video" : "controls")
            }),
            checkboxRow({
              id: "tm-volume-options-always-expanded",
              label: "Always expanded",
              checked: isAlwaysExpandedEnabled(),
              onToggle: setAlwaysExpandedEnabled
            })
          )
        )
      ];
    }
    function buildAppearancePanel() {
      const opacityRow = (label, focused) => rangeRow({
        label,
        ariaLabel: `${label} opacity`,
        resetAriaLabel: `Reset ${label} opacity`,
        min: 0,
        max: 100,
        step: 1,
        fallback: 0,
        getValue: () => getSavedOverlayOpacityPercent(focused),
        setValue: (pct) => setSavedOverlayOpacityPercent(focused, pct),
        resetValue: () => resetSavedOverlayOpacityPercent(focused),
        onPreviewStart: () => beginOpacitySliderPreview?.(focused),
        onPreviewEnd: endOpacitySliderPreview
      });
      return [
        el(
          "div",
          { className: "tm-volume-options-section", id: "tm-volume-options-appearance-section" },
          sectionLabel("Icon style"),
          radioGroup({
            ariaLabel: "Icon style",
            options: APPEARANCE_OPTIONS.map(([value, label]) => ({
              id: `tm-volume-options-appearance-${value}`,
              label,
              checked: getVolumeAppearance() === value,
              onSelect: () => setVolumeAppearance(value)
            }))
          })
        ),
        el(
          "div",
          { className: "tm-volume-options-section", id: "tm-volume-options-thickness-section" },
          sectionLabel("Bar thickness"),
          rangeRow({
            label: "Thickness",
            ariaLabel: "Bar thickness",
            resetAriaLabel: "Reset bar thickness",
            min: 25,
            max: 125,
            step: 5,
            fallback: 75,
            getValue: getSavedSliderThicknessPercent,
            setValue: setSavedSliderThicknessPercent,
            resetValue: resetSavedSliderThicknessPercent,
            onPreviewStart: beginThicknessSliderPreview,
            onPreviewEnd: endThicknessSliderPreview,
            getFillPercent: (pct) => pct - 25
          })
        ),
        el(
          "div",
          { className: "tm-volume-options-section", id: "tm-volume-options-size-section" },
          sectionLabel("On-video size"),
          rangeRow({
            label: "Size",
            ariaLabel: "On-video size",
            resetAriaLabel: "Reset on-video size",
            min: 100,
            max: 200,
            step: 5,
            fallback: 100,
            getValue: getSavedOverlaySizePercent,
            setValue: setSavedOverlaySizePercent,
            resetValue: resetSavedOverlaySizePercent,
            onPreviewStart: beginSizeSliderPreview,
            onPreviewEnd: endSizeSliderPreview,
            getFillPercent: (pct) => pct - 100
          })
        ),
        el(
          "div",
          { className: "tm-volume-options-section", id: "tm-volume-options-opacity-section" },
          sectionLabel("On-video opacity"),
          opacityRow("Idle", false),
          opacityRow("Active", true)
        ),
        el(
          "p",
          { className: "tm-volume-options-help tm-volume-options-appearance-hint" },
          "To adjust size and opacity,",
          el("br"),
          "enable \u201CShow on video\u201D in General."
        )
      ];
    }
    function buildOptionsPopup() {
      stopOptionsPreview();
      const body = el("div", { className: "tm-volume-options-body" });
      const tabSpecs = [
        ["general", "General", buildGeneralPanel],
        ["appearance", "Appearance", buildAppearancePanel]
      ];
      const panels = tabSpecs.map(([name, , buildContent]) => el("div", {
        id: `tm-volume-options-panel-${name}`,
        attrs: { role: "tabpanel", "aria-labelledby": `tm-volume-options-tab-${name}` }
      }, ...buildContent()));
      body.append(...panels);
      const tabs = tabSpecs.map(([name, label], index) => el("button", {
        type: "button",
        id: `tm-volume-options-tab-${name}`,
        className: "tm-volume-options-tab",
        attrs: { role: "tab", "aria-controls": panels[index].id },
        on: {
          click: () => selectTab(index),
          keydown: (event) => {
            let next;
            if (event.key === "ArrowLeft") next = (index + panels.length - 1) % panels.length;
            else if (event.key === "ArrowRight") next = (index + 1) % panels.length;
            else if (event.key === "Home") next = 0;
            else if (event.key === "End") next = panels.length - 1;
            else return;
            event.preventDefault();
            event.stopPropagation();
            selectTab(next);
            tabs[next].focus();
          }
        }
      }, buttonLabel(label)));
      function selectTab(index) {
        stopOptionsPreview();
        tabs.forEach((tab, i) => {
          tab.setAttribute("aria-selected", i === index ? "true" : "false");
          tab.tabIndex = i === index ? 0 : -1;
          panels[i].hidden = i !== index;
        });
        body.scrollTop = 0;
      }
      selectTab(0);
      return el(
        "div",
        {
          id: OPTIONS_POPUP_ID,
          tabIndex: -1,
          hidden: true,
          attrs: { role: "dialog", "aria-label": "Volume Slider Options" },
          on: { click: (event) => event.stopPropagation() }
        },
        el(
          "div",
          { className: "tm-volume-options-header" },
          el("div", { className: "tm-volume-options-title", textContent: "Volume Slider Options" })
        ),
        buildModeSection(),
        el("div", {
          className: "tm-volume-options-tabs",
          attrs: { role: "tablist", "aria-label": "Volume settings" }
        }, ...tabs),
        body
      );
    }
    return { buildOptionsPopup, syncOptionsPopupState, syncNormalizationStatus, stopOptionsPreview };
  }

  // src/shared/slider-styles.js
  var SLIDER_STYLE_TEMPLATE = String.raw`
#{{overlayId}} {
  --tm-pill-min-width: 228px;
  --tm-pill-zoom-adaptive-width: calc(34vw - 92px);
  --tm-pill-max-width: 368px;
  /* Browser zoom reduces the CSS viewport width, so this shrinks the expanded pill before it clips offscreen. */
  --tm-pill-expanded-width: clamp(var(--tm-pill-min-width), var(--tm-pill-zoom-adaptive-width), var(--tm-pill-max-width));
  --tm-label-row-width: 50px;
  --tm-slider-row-offset: 62px;
  --tm-normalization-accent: {{normalizationAccent}};
  filter: {{panelDropShadow}};
}
{{platformFootprintCss}}
#{{overlayId}}.tm-volume-appearance-classic {
  --tm-pill-min-width: 274px;
  --tm-pill-zoom-adaptive-width: calc(34vw - 46px);
  --tm-pill-max-width: 414px;
  --tm-label-row-width: 96px;
  --tm-slider-row-offset: 108px;
}{{compactCss}}
@media (max-width: 320px) {
  {{smallDefaultSelectors}} {
    --tm-pill-min-width: 176px;
    --tm-pill-zoom-adaptive-width: min(216px, calc(64vw - 14px));
  }

  {{smallClassicSelectors}} {
    --tm-pill-min-width: 196px;
    --tm-pill-zoom-adaptive-width: min(262px, calc(64vw + 6px));
  }

  #{{overlayId}} .tm-volume-slider-row {
    --tm-active-track-h: 9px;
    --tm-visual-track-h: 4px;
    --tm-thumb-size: 18px;
  }
}

#{{overlayId}} input[type=range] {
  -webkit-appearance: none;
  appearance: none;
  background: transparent;
  height: 42px;
  border: none;
  border-radius: 999px;
  box-sizing: border-box;
  outline: none;
  position: relative;
  transition: box-shadow 0.2s ease, transform 0.2s ease;
  z-index: 2;
  overflow: visible;
}

#{{overlayId}} input[type=range]::-webkit-slider-runnable-track {
  border: none;
  background: transparent;
  height: var(--tm-active-track-h, 9px);
  border-radius: var(--tm-track-radius);
}

#{{overlayId}} input[type=range]::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: var(--tm-thumb-size);
  height: var(--tm-thumb-size);
  border-radius: 50%;
  background: linear-gradient(145deg, #ffffff, #f0f0f0);
  border: none;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
  transition: box-shadow 0.2s ease, transform 0.2s ease;
  margin-top: calc((var(--tm-active-track-h, 9px) - var(--tm-thumb-size, 22px)) / 2);
}

#{{overlayId}} input[type=range]::-webkit-slider-thumb:hover {
  transform: scale(1.15);
  box-shadow: 0 3px 12px rgba(0, 0, 0, 0.4);
}

#{{overlayId}} input[type=range]::-webkit-slider-thumb:active {
  transform: scale(1.05);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4);
}

#{{overlayId}} input[type=range]::-moz-range-thumb {
  width: var(--tm-thumb-size);
  height: var(--tm-thumb-size);
  border-radius: 50%;
  background: linear-gradient(145deg, #ffffff, #f0f0f0);
  border: none;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
  transition: box-shadow 0.2s ease, transform 0.2s ease;
}

#{{overlayId}} input[type=range]::-moz-range-thumb:hover {
  transform: scale(1.15);
  box-shadow: 0 3px 12px rgba(0, 0, 0, 0.4);
}

#{{overlayId}} input[type=range]::-moz-range-thumb:active {
  transform: scale(1.05);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4);
}

#{{overlayId}} input[type=range]::-moz-range-track {
  background: transparent;
  height: var(--tm-active-track-h, 9px);
  border-radius: var(--tm-track-radius);
  border: none;
  outline: none;
}

#{{overlayId}} input[type=range]::-moz-range-progress {
  background: transparent;
  border: none;
}

#{{overlayId}} input[type=range]::-moz-focus-outer {
  border: none;
  outline: none;
}

#{{overlayId}} .tm-volume-panel-bg {
  position: absolute;
  inset: 0;
  z-index: 0;
  border-radius: inherit;
  border: none;
  background: {{panelBackground}};
  box-sizing: border-box;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  opacity: 1;
  pointer-events: none;
  transform: none;
  transition: none;
}

#{{overlayId}} .tm-volume-icon-cell {
  position: absolute;
  left: 0;
  top: 0;
  width: 40px;
  height: 40px;
  z-index: 4;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: auto;
  opacity: 1;
  transition: opacity 0.1s ease;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

#{{overlayId}} .tm-volume-icon-cell:focus-visible {
  outline: 2px solid #fff;
  outline-offset: -4px;
  border-radius: 50%;
}

#{{overlayId}}.tm-normalization-enabled {
  /* Keep the inset waveform visible at the pill's rounded edge. */
  overflow: clip !important;
  overflow-clip-margin: 8px;
}

#{{overlayId}} .tm-normalization-icon {
  position: absolute;
  left: 28px;
  top: 0;
  width: 12px;
  height: 12px;
  display: block;
  pointer-events: auto;
}

#{{overlayId}} .tm-normalization-icon svg {
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

#{{overlayId}} .tm-normalization-icon circle {
  fill: #17171b;
  stroke: var(--tm-normalization-accent);
  stroke-width: 1;
}

#{{overlayId}} .tm-normalization-icon path {
  fill: none;
  stroke: #fff;
  stroke-width: 1.25;
  stroke-linecap: round;
}

#{{overlayId}} .tm-normalization-icon[hidden] {
  display: none;
}

#{{overlayId}} .tm-normalization-description {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

#{{overlayId}} .tm-volume-indicator {
  position: relative;
  width: 40px;
  height: 40px;
  opacity: 1;
  pointer-events: none;
  display: flex;
  align-items: center;
  justify-content: center;
}

#{{overlayId}} .tm-volume-indicator svg {
  display: block;
  width: 40px;
  height: 40px;
  overflow: visible;
  shape-rendering: geometricPrecision;
}

#{{overlayId}} .tm-volume-arc-track,
#{{overlayId}} .tm-volume-arc {
  shape-rendering: geometricPrecision;
}

#{{overlayId}} .tm-volume-arc {
  stroke-linecap: round;
}

#{{overlayId}} .tm-volume-speaker-icon {
  color: rgba(255, 255, 255, 0.94);
  display: none;
}

#{{overlayId}}.tm-volume-appearance-classic .tm-volume-percent {
  display: none;
}

#{{overlayId}}.tm-volume-appearance-classic .tm-volume-indicator[data-volume-icon="muted"] .tm-volume-speaker-muted,
#{{overlayId}}.tm-volume-appearance-classic .tm-volume-indicator[data-volume-icon="low"] .tm-volume-speaker-low,
#{{overlayId}}.tm-volume-appearance-classic .tm-volume-indicator[data-volume-icon="high"] .tm-volume-speaker-high {
  display: block;
}

#{{overlayId}} .tm-volume-percent {
  fill: rgba(255, 255, 255, 0.96);
  font: {{numberFont}};
  font-variant-numeric: normal;
  font-feature-settings: normal;
  font-synthesis: none;
  letter-spacing: 0;
  text-shadow: none;
  filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.95));
  text-rendering: geometricPrecision;
  user-select: none;
}

#{{overlayId}} .tm-volume-percent[data-compact] {
  font-size: {{numberCompactSize}}px;
  letter-spacing: {{numberCompactSpacing}}px;
}

#{{overlayId}} .tm-volume-indicator.muted {
  filter: saturate(0.45);
  opacity: 0.78;
}

#{{overlayId}} .tm-volume-controls {
  position: relative;
  z-index: 2;
  opacity: 0;
  pointer-events: none;
  visibility: hidden;
  transform: translateX(-6px);
  transition: opacity 0.11s ease-out 0s, transform 0.16s cubic-bezier(0.4, 0, 1, 1) 0s, visibility 0s linear 0.22s;
}

#{{overlayId}}.tm-collapsed .tm-volume-controls {
  opacity: 0;
  pointer-events: none;
  visibility: hidden;
  transform: translateX(-6px);
  transition: opacity 0.11s ease-out 0s, transform 0.16s cubic-bezier(0.4, 0, 1, 1) 0s, visibility 0s linear 0.22s;
}

#{{overlayId}}.tm-expanded .tm-volume-controls {
  opacity: 1;
  pointer-events: auto;
  visibility: visible;
  transform: translateX(0);
  transition: opacity 0.16s ease 0.035s, transform 0.22s cubic-bezier(0.16, 1, 0.3, 1) 0.02s, visibility 0s linear 0s;
}

#{{overlayId}} .tm-volume-top-row {
  flex: 0 0 auto;
  position: relative;
  width: var(--tm-label-row-width);
  height: 40px;
  box-sizing: border-box;
  pointer-events: {{topRowPointerEvents}};
}

#{{overlayId}} #{{valueLabelId}} {
  position: absolute;
  left: 0;
  top: 0;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
{{labelVisualCss}}}

#{{overlayId}}.tm-volume-appearance-classic #{{valueLabelId}} {
  left: 36px;
  top: 50%;
  width: 58px;
  height: auto;
  overflow: visible;
  clip-path: none;
  transform: translateY(-50%);
}

#{{overlayId}} .tm-volume-slider-row {
  --tm-active-track-h: 11px;
  --tm-visual-track-h: 5px;
  --tm-thumb-size: 22px;
  --tm-track-radius: calc(var(--tm-visual-track-h, 5px) / 2);
  flex: 0 0 calc(var(--tm-pill-expanded-width) - var(--tm-slider-row-offset));
  width: calc(var(--tm-pill-expanded-width) - var(--tm-slider-row-offset));
  min-width: 0;
  height: 40px;
}

#{{overlayId}} .tm-slider-track {
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  height: var(--tm-visual-track-h, 5px);
  border-radius: 999px;
  overflow: hidden;
  pointer-events: none;
  z-index: 0;
}

#{{overlayId}} .tm-slider-ticks {
  position: absolute;
  left: calc(var(--tm-thumb-size, 22px) / 2);
  right: calc(var(--tm-thumb-size, 22px) / 2);
  top: 50%;
  transform: translateY(-50%);
  height: var(--tm-visual-track-h, 5px);
  overflow: visible;
  pointer-events: none;
  opacity: 1;
  transition: none;
  z-index: 1;
}

#{{overlayId}} .tm-slider-tick {
  position: absolute;
  top: 25%;
  bottom: 25%;
  width: var(--tm-slider-tick-width, 1px);
  height: auto;
  background: rgba(255,255,255,0.18);
  transform: none;
}

#{{overlayId}} .tm-slider-tick-major {
  top: 0;
  bottom: 0;
  background: rgba(255,255,255,0.46);
}

@media (prefers-reduced-motion: reduce) {
  #{{overlayId}},
  #{{overlayId}} .tm-volume-controls,
  #{{overlayId}} .tm-volume-icon-cell,
  #{{overlayId}} input[type=range],
  #{{overlayId}} input[type=range]::-webkit-slider-thumb,
  #{{overlayId}} input[type=range]::-moz-range-thumb {
    transition: none !important;
  }
  #{{overlayId}} .tm-volume-controls {
    transform: none;
  }
}

        `;
  var YOUTUBE_LABEL_VISUAL_CSS = '  font: 500 14px/40px "YouTube Noto", Roboto, Arial, Helvetica, sans-serif;\n  color: #fff;\n  text-align: center;\n  text-shadow: 0 0 2px rgb(0, 0, 0);\n  user-select: none;\n  letter-spacing: 0;\n';
  function getSliderPlatformStyles(platform, overlayId) {
    if (platform !== "twitch") {
      return {
        platformFootprintCss: `
#movie_player.ytp-delhi-modern #${overlayId} .tm-volume-panel-bg {
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}
`,
        compactCss: "\n",
        smallDefaultSelectors: `#${overlayId}`,
        smallClassicSelectors: `#${overlayId}.tm-volume-appearance-classic`,
        panelBackground: "rgba(8, 13, 15, 0.34)",
        topRowPointerEvents: "none !important",
        labelVisualCss: YOUTUBE_LABEL_VISUAL_CSS
      };
    }
    return {
      platformFootprintCss: `
/* Match Twitch's native control footprint so the custom control does not raise the control row. */
#${overlayId}.tm-in-controls {
  height: 32px !important;
  min-height: 32px !important;
  overflow: clip !important;
  overflow-clip-margin: 4px;
  transform: translateY(0) !important;
}

#${overlayId}.tm-in-controls .tm-volume-panel-bg {
  top: -4px;
  bottom: auto;
  height: 40px;
}

#${overlayId}.tm-in-controls .tm-volume-icon-cell {
  top: -4px;
  left: 0;
}
`,
      compactCss: `

#${overlayId}.tm-volume-compact-layout {
  --tm-pill-min-width: 208px;
  --tm-pill-zoom-adaptive-width: min(252px, calc(64vw - 14px));
}

#${overlayId}.tm-volume-compact-layout.tm-volume-appearance-classic {
  --tm-pill-min-width: 228px;
  --tm-pill-zoom-adaptive-width: min(292px, calc(64vw + 6px));
}

#${overlayId}.tm-volume-compact-layout .tm-volume-slider-row {
  --tm-active-track-h: 9px;
  --tm-visual-track-h: 4px;
  --tm-thumb-size: 18px;
}
`,
      smallDefaultSelectors: `#${overlayId},
  #${overlayId}.tm-volume-compact-layout`,
      smallClassicSelectors: `#${overlayId}.tm-volume-appearance-classic,
  #${overlayId}.tm-volume-compact-layout.tm-volume-appearance-classic`,
      panelBackground: "rgba(55, 48, 62, 0.34)",
      topRowPointerEvents: "none",
      labelVisualCss: ""
    };
  }
  function installVolumeSliderStyles({ document: document2, platform, overlayId, valueLabelId, panelDropShadow }) {
    const style = createStyleElement(document2, "tm-volume-slider-style");
    if (!style) return;
    style.textContent = fillStyleTemplate(SLIDER_STYLE_TEMPLATE, {
      overlayId,
      valueLabelId,
      panelDropShadow,
      normalizationAccent: platform === "twitch" ? "#a970ff" : "#cc4444",
      numberFont: `${VOLUME_NUMBER_FONT_WEIGHT} ${VOLUME_NUMBER_FONT_SIZE}px/1 ${VOLUME_NUMBER_FONT_FAMILY}`,
      numberCompactSize: VOLUME_NUMBER_COMPACT_SIZE,
      numberCompactSpacing: VOLUME_NUMBER_COMPACT_SPACING,
      ...getSliderPlatformStyles(platform, overlayId)
    });
  }

  // src/shared/platform-controller.js
  var SHARED_IDS = Object.freeze({
    overlayId: "tm-volume-slider-overlay",
    sliderId: "tm-volume-slider-range",
    valueLabelId: "tm-volume-slider-value",
    optionsStyleId: "tm-volume-options-style",
    optionsButtonId: "tm-volume-options-button",
    optionsPopupId: "tm-volume-options-popup"
  });
  var SHARED_DEFAULTS = Object.freeze({
    idleOpacity: 45,
    activeOpacity: 95,
    overlaySize: 100,
    sliderThickness: 75
  });
  function createPlatformStorageConfig(prefix) {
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
  function createDefaultUserSettings() {
    return {
      volumeSliderMode: "saved",
      sliderLocation: "saved",
      volumeStep: "saved",
      alwaysExpanded: "saved",
      overlayOpacityUnfocused: "saved",
      overlayOpacityFocused: "saved",
      overlaySize: "saved",
      sliderThickness: "saved",
      volumeAppearance: "saved",
      normalizeVolume: "saved"
    };
  }
  function isEditableTarget(target) {
    return Boolean(
      target?.isContentEditable || target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')
    );
  }
  function mutationAddsVideo(mutations) {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node.nodeType === 1 && (node.tagName === "VIDEO" || Boolean(node.querySelector?.("video")))) {
          return true;
        }
      }
    }
    return false;
  }
  function createOptionsButtonController({
    document: document2,
    platform,
    styleId,
    optionsButtonId,
    optionsPopupId,
    accentDark,
    closeHideControlsClass = "",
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
        document: document2,
        platform,
        styleId,
        optionsButtonId,
        optionsPopupId,
        accentDark,
        closeHideControlsClass
      });
    }
    function updateOptionsButtonState(btn = document2.getElementById(optionsButtonId)) {
      if (!btn) return;
      const mode = getVolumeSliderMode();
      const label = "Volume Slider Options";
      if (btn.dataset.tmVolumeMode !== mode) btn.dataset.tmVolumeMode = mode;
      if (btn.getAttribute("aria-label") !== label) btn.setAttribute("aria-label", label);
      if (btn.dataset.tmTooltip !== label) btn.dataset.tmTooltip = label;
      if (btn.hasAttribute("title")) btn.removeAttribute("title");
    }
    function isOptionsButtonInPreferredSlot() {
      const slot = getSlot();
      if (!slot?.host || !slot?.anchor) return false;
      const mounted = document2.getElementById(wrapButton ? wrapperId : optionsButtonId);
      return Boolean(mounted && mounted.parentElement === slot.host && mounted.nextElementSibling === slot.anchor);
    }
    function removeVolumeOptionsButton() {
      document2.getElementById(wrapButton ? wrapperId : optionsButtonId)?.remove();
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
      const existing = document2.getElementById(mountedId);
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
      const btn = document2.createElement("button");
      btn.id = optionsButtonId;
      btn.type = "button";
      btn.setAttribute("aria-haspopup", "dialog");
      btn.setAttribute("aria-expanded", "false");
      configureButton?.(btn, slot);
      btn.appendChild(createOptionsButtonIconSvg(document2));
      updateOptionsButtonState(btn);
      btn.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        onTogglePopup();
      });
      if (wrapButton) {
        const wrapper = document2.createElement("div");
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
  function createOptionsPopupController({
    document: document2,
    window: window2,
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
    const getOptionsPopup = () => document2.getElementById(optionsPopupId);
    const isOptionsPopupOpen = () => {
      const popup = getOptionsPopup();
      return Boolean(popup) && !popup.hasAttribute("hidden");
    };
    const {
      buildOptionsPopup,
      syncOptionsPopupState,
      syncNormalizationStatus,
      stopOptionsPreview
    } = createOptionsUi({
      document: document2,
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
      const btn = document2.getElementById(optionsButtonId);
      const host = getHost();
      if (!btn || !host || !popup) return;
      const hostRect = host.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      const bottomPx = getAnchorBottomPx ? getAnchorBottomPx(hostRect, btnRect, host) : hostRect.bottom - btnRect.top + 8;
      const margin = 8;
      const viewport = window2.visualViewport;
      const viewportLeft = viewport?.offsetLeft ?? 0;
      const left = Math.max(hostRect.left, viewportLeft) + margin;
      const right = Math.min(hostRect.right, viewportLeft + (viewport?.width ?? window2.innerWidth)) - margin;
      const width = Math.max(0, Math.min(320, right - left));
      const edge = Math.max(left + width, Math.min(right, btnRect.right));
      popup.style.maxWidth = `${width}px`;
      popup.style.right = `${hostRect.right - edge}px`;
      popup.style.bottom = `${Math.max(8, bottomPx)}px`;
      popup.style.left = "auto";
      popup.style.top = "auto";
      const viewportHeight = window2.visualViewport?.height ?? window2.innerHeight;
      const hostHeight = hostRect.height - Math.max(margin, bottomPx) - margin;
      const height = Math.max(0, Math.floor(Math.min(hostHeight, viewportHeight - margin * 2)));
      popup.style.maxHeight = `${height}px`;
      const body = popup.querySelector(".tm-volume-options-body");
      if (!body) return;
      const compact = hostRect.height > 0 && height < 200;
      popup.classList.toggle("tm-compact", compact);
      const mode = popup.querySelector(".tm-volume-options-mode");
      const parent = compact ? body : popup;
      if (mode.parentElement !== parent) {
        const before = compact ? body.firstChild : popup.querySelector(".tm-volume-options-tabs");
        const focused = document2.activeElement;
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
      opener = document2.activeElement;
      popup.removeAttribute("hidden");
      refreshOptionsPopupState();
      positionOptionsPopup(popup, true);
      onOpen?.(popup);
      document2.getElementById(optionsButtonId)?.setAttribute("aria-expanded", "true");
      popup.focus({ preventScroll: true });
      if (!outsideHandler) {
        outsideHandler = (event) => {
          const btn = document2.getElementById(optionsButtonId);
          if (popup.contains(event.target) || btn?.contains(event.target)) return;
          onOutsideClick(event, closeVolumeOptionsPopup);
        };
        document2.addEventListener("click", outsideHandler, true);
      }
      if (!keyboardCleanup) {
        keyboardCleanup = bindOptionsPopupKeyboard({ document: document2, popup, closePopup: closeVolumeOptionsPopup });
      }
      if (!repositionHandler) {
        const host = getHost();
        repositionHandler = () => {
          if (resizeFrame !== null) return;
          resizeFrame = window2.requestAnimationFrame(() => {
            resizeFrame = null;
            if (!popup.isConnected || getHost() !== host) {
              closeVolumeOptionsPopup();
              return;
            }
            positionOptionsPopup(popup);
          });
        };
        if (window2.ResizeObserver) {
          resizeObserver = new window2.ResizeObserver(repositionHandler);
          resizeObserver.observe(host);
        }
        window2.addEventListener("resize", repositionHandler, true);
        window2.visualViewport?.addEventListener("resize", repositionHandler, true);
        window2.visualViewport?.addEventListener("scroll", repositionHandler, true);
      }
    }
    function closeVolumeOptionsPopup(restoreFocus = false) {
      stopOptionsPreview();
      const popup = getOptionsPopup();
      if (popup) {
        if (popup.contains(document2.activeElement)) document2.activeElement.blur();
        popup.setAttribute("hidden", "");
      }
      onClose?.();
      document2.getElementById(optionsButtonId)?.setAttribute("aria-expanded", "false");
      if (outsideHandler) {
        document2.removeEventListener("click", outsideHandler, true);
        outsideHandler = null;
      }
      keyboardCleanup?.();
      keyboardCleanup = null;
      if (repositionHandler) {
        resizeObserver?.disconnect();
        resizeObserver = null;
        if (resizeFrame !== null) window2.cancelAnimationFrame(resizeFrame);
        resizeFrame = null;
        window2.removeEventListener("resize", repositionHandler, true);
        window2.visualViewport?.removeEventListener("resize", repositionHandler, true);
        window2.visualViewport?.removeEventListener("scroll", repositionHandler, true);
        repositionHandler = null;
      }
      if (restoreFocus) {
        const fallback = document2.getElementById(optionsButtonId);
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
  function bindSharedOverlayControls({
    document: document2,
    window: window2,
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
      window2.removeEventListener("pointermove", markPointerIntent, true);
    };
    cleanupRegistry.listen(window2, "pointermove", markPointerIntent, true);
    overlay.addEventListener("mouseenter", () => {
      if (!hasPointerIntent) return;
      overlay.dataset.tmHovering = "true";
      setOverlayExpanded(overlay, true);
      updateOverlayOpacity(overlay);
      onMouseEnter?.(overlay);
    });
    overlay.addEventListener("mouseleave", () => {
      overlay.dataset.tmHovering = "false";
      collapseOverlayIfIdle(overlay);
      updateOverlayOpacity(overlay);
    });
    overlay.addEventListener("focusin", () => {
      setOverlayExpanded(overlay, true);
      updateOverlayOpacity(overlay);
    });
    overlay.addEventListener("focusout", () => {
      collapseOverlayIfIdle(overlay);
      updateOverlayOpacity(overlay);
    });
    cleanupRegistry.listen(document2, "click", (event) => {
      if (overlay.dataset.tmKeepExpanded !== "true" || !isVideoSurfaceClick(event)) return;
      clearExpandedHold(overlay);
      setOverlayExpanded(overlay, false);
    }, true);
    const elements = createVolumeControlElements({
      document: document2,
      overlay,
      sliderId,
      valueLabelId,
      makeVolumeIndicatorSvg,
      populateSliderTicks,
      getVolumeStep
    });
    const { iconCell, tickOverlay, slider } = elements;
    cleanupRegistry.add(() => tickOverlay._tmSliderTicksCleanup?.());
    iconCell.addEventListener("mousedown", (event) => {
      event.preventDefault();
    });
    iconCell.addEventListener("click", (event) => {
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
      window: window2,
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
    slider.addEventListener("input", () => {
      onBeforeSliderInput?.();
      applySliderValue(rangePointer.readPressAwareValue());
    });
    slider.addEventListener("change", () => {
      onBeforeSliderInput?.();
      applySliderValue(rangePointer.readCommittedValue());
      cancelScheduledSaveVolume();
      saveVolume(Number(slider.value) || 0);
      onAfterSliderChange?.(overlay);
    });
    return elements;
  }
  function createSliderStylesInstaller({ document: document2, platform, overlayId, valueLabelId, panelDropShadow }) {
    return () => installVolumeSliderStyles({ document: document2, platform, overlayId, valueLabelId, panelDropShadow });
  }
  function createAttachObserverController({
    document: document2,
    window: window2,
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
      if (!window2.MutationObserver) return;
      const root = getRoot();
      if (!root) return;
      bootstrapObserver?.disconnect();
      bootstrapObserver = null;
      if (attachObserverTarget === root) return;
      attachObserver?.disconnect();
      attachObserverTarget = root;
      attachObserver = new window2.MutationObserver(onMutations);
      attachObserver.observe(root, { childList: true, subtree: true });
      onRootAttached?.();
    }
    function setupAttachObserver() {
      if (!window2.MutationObserver) return;
      ensureAttachObserver();
      if (attachObserverTarget || bootstrapObserver) return;
      const bootstrapRoot = document2.body || document2.documentElement;
      if (!bootstrapRoot) return;
      bootstrapObserver = new window2.MutationObserver(() => {
        if (!getRoot()) return;
        ensureAttachObserver();
        onBootstrapReady?.();
      });
      bootstrapObserver.observe(bootstrapRoot, { childList: true, subtree: true });
    }
    function setupInitialAttempts() {
      const attempt = (count) => {
        if (attemptAttach() || count >= maxAttempts) return;
        window2.setTimeout(() => attempt(count + 1), retryMs);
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

  // src/platforms/youtube.js
  function startYouTubeVolumeSlider() {
    "use strict";
    if (!document.documentElement) {
      const observer = new MutationObserver(() => {
        if (!document.documentElement) return;
        observer.disconnect();
        startYouTubeVolumeSlider();
      });
      observer.observe(document, { childList: true });
      return;
    }
    installPlayerTooltips(window, "youtube");
    let storage = null;
    try {
      storage = localStorage;
    } catch {
    }
    const {
      overlayId: OVERLAY_ID,
      sliderId: SLIDER_ID,
      valueLabelId: VALUE_LABEL_ID,
      optionsStyleId: OPTIONS_STYLE_ID,
      optionsButtonId: OPTIONS_BUTTON_ID,
      optionsPopupId: OPTIONS_POPUP_ID
    } = SHARED_IDS;
    const OPTIONS_CLOSE_HIDE_CONTROLS_CLASS = "tm-volume-options-close-hide-controls";
    const {
      volumeKey: STORAGE_KEY,
      muteKey: MUTE_STORAGE_KEY,
      keys: SETTINGS_KEYS,
      legacyCleanupKeys: LEGACY_CLEANUP_KEYS
    } = createPlatformStorageConfig("yt");
    const STORAGE_WRITE_DEBOUNCE_MS = 150;
    const VOLUME_CHANGE_EXPANDED_HOLD_MS = 1200;
    const KEYBOARD_VOLUME_STEP = 5;
    const NAV_REATTACH_DELAY_MS = 700;
    const NAV_DEBOUNCE_MS = 180;
    const INITIAL_ATTACH_RETRY_MS = 50;
    const INITIAL_ATTACH_MAX_ATTEMPTS = 80;
    const USER_VOLUME_INTENT_GRACE_MS = 5e3;
    const USER_VOLUME_TOLERANCE = 1;
    const ON_VIDEO_IDLE_BOTTOM_PX = 12;
    const ON_VIDEO_MAX_CONTROLS_OFFSET_PX = 140;
    const VOLUME_ACCENT_LIGHT = "#cc4444";
    const VOLUME_ACCENT_DARK = "#bb3333";
    const VOLUME_ACCENT_MID = "#cc5555";
    const VOLUME_ARC_TRACK = "rgba(255, 255, 255, 0.38)";
    const VOLUME_PANEL_DROP_SHADOW = "drop-shadow(0 2px 5px rgba(0, 0, 0, 0.06))";
    const USER_SETTINGS = createDefaultUserSettings();
    let cachedYtPlayer = null;
    const nativeVolumeOwners = /* @__PURE__ */ new WeakSet();
    const nativeMuteOwners = /* @__PURE__ */ new WeakSet();
    let navReattachTimer = 0;
    let navDebounceTimer = 0;
    let playerControlsObserver = null;
    let playerControlsObserverTarget = null;
    let activeOverlayLayoutHandler = null;
    let requestedVolumeIntent = null;
    const overlayLifecycle = createOverlayLifecycle();
    const { getVideoElement, resetVideoElement, ensurePlayerPositioning } = createVideoLocator(document, window);
    const settings = createVolumeSettings({
      document,
      window,
      storage,
      userSettings: USER_SETTINGS,
      overlayId: OVERLAY_ID,
      keys: SETTINGS_KEYS,
      legacyCleanupKeys: LEGACY_CLEANUP_KEYS,
      defaults: SHARED_DEFAULTS,
      onPlacementChanged: () => {
        attachSliderIfPossible();
        applyNativeVolumeVisibility();
      },
      onNormalizationChanged: () => syncNormalization(),
      onModeChanged: (mode) => {
        if (mode === "off") removeOverlay();
        else attachSliderIfPossible();
        applyNativeVolumeVisibility();
        injectVolumeOptionsButton();
        refreshOptionsPopupState();
        updateOptionsButtonState();
        syncNormalization();
      },
      onExternalChange: () => {
        refreshOptionsPopupState();
        updateOptionsButtonState();
      },
      clearExpandedHold: (overlay) => clearExpandedHold(overlay),
      setOverlayExpanded: (overlay, expanded, force, options) => setOverlayExpanded(overlay, expanded, force, options),
      collapseOverlayIfIdle: (overlay) => collapseOverlayIfIdle(overlay),
      ensureOverlay: () => {
        attachSliderIfPossible();
        return document.getElementById(OVERLAY_ID);
      }
    });
    const {
      isNormalizationEnabled,
      getVolumeSliderMode,
      isSliderOnVideo,
      updateOverlayAppearance,
      getVolumeStep,
      isAlwaysExpandedEnabled,
      updateSliderThickness,
      isOverlayInteractionFocused,
      updateOverlayOpacity,
      isOverlayEnabled,
      isNativeVolumeReplacementEnabled
    } = settings;
    const normalizer = createVolumeNormalizer({
      window,
      getVolume: getRawVolume,
      setVolume: setRawVolume,
      isMuted,
      onStatusChanged: () => {
        syncNormalizationStatus(getOptionsPopup());
        syncNormalizationIcon();
      }
    });
    function syncNormalization(video = overlayLifecycle.active?.root?._tmVolumeVideo || null, preferredVolume) {
      const enabled = isNormalizationEnabled() && isOverlayEnabled();
      normalizer.setEnabled(enabled);
      normalizer.bind(video, preferredVolume);
      refreshOptionsPopupState();
      syncNormalizationIcon();
    }
    function syncNormalizationIcon() {
      updateNormalizationIcon(document.getElementById(OVERLAY_ID), normalizer.getStatus(), normalizer.getDetails());
    }
    const { getSavedVolume, readSteppedSliderValue, saveVolume, scheduleSaveVolume, cancelScheduledSaveVolume, flushScheduledSaveVolume } = createVolumePersistence({
      window,
      storage,
      storageKey: STORAGE_KEY,
      debounceMs: STORAGE_WRITE_DEBOUNCE_MS,
      getVolumeStep
    });
    const { readSavedMute, saveMute } = createMutePersistence({ storage, storageKey: MUTE_STORAGE_KEY });
    function shouldHideNativeVolume() {
      return isYouTubeSupportedPage() && isOverlayEnabled() && isNativeVolumeReplacementEnabled();
    }
    function ensureNativeVolumeVisibilityGuard() {
      const style = createStyleElement(document, "tm-volume-native-visibility-style");
      if (style) {
        style.textContent = `
html.tm-yt-volume-native-replacement-active .ytp-volume-area {
  display: none !important;
}
            `;
      }
      document.documentElement.classList.toggle(
        "tm-yt-volume-native-replacement-active",
        shouldHideNativeVolume()
      );
    }
    function applyNativeVolumeVisibility() {
      ensureNativeVolumeVisibilityGuard();
      const shouldHideNative = shouldHideNativeVolume();
      if (shouldHideNative) {
        const overlay = document.getElementById(OVERLAY_ID);
        const player = getPlayerContainer();
        const controlsHost = getYouTubeControlsHost(player);
        if (overlay && player) {
          placeOverlay(overlay, player, controlsHost);
        }
      }
    }
    function getPlayerContainer(video = getVideoElement()) {
      const moviePlayer = document.getElementById("movie_player");
      if (moviePlayer) {
        return moviePlayer;
      }
      return video ? video.parentElement : null;
    }
    function getYouTubeControlsHost(player) {
      if (!player) return null;
      return player.querySelector(".ytp-left-controls") || document.querySelector(".ytp-left-controls");
    }
    function getNativeVolumeArea(controlsHost) {
      return controlsHost?.querySelector?.(".ytp-volume-area") || document.querySelector(".ytp-volume-area");
    }
    function positionOverlayAboveScrubber(overlay, player) {
      const progressBar = document.querySelector(".ytp-progress-bar-padding");
      const barEl = progressBar ? progressBar.closest(".ytp-progress-bar") || progressBar.parentElement : null;
      const ref = barEl || progressBar;
      if (!overlay || !player || !ref) {
        if (overlay) overlay.style.bottom = `${ON_VIDEO_IDLE_BOTTOM_PX}px`;
        return;
      }
      const playerRect = player.getBoundingClientRect();
      const barRect = ref.getBoundingClientRect();
      const hasUsableBarRect = barRect.width > 0 && barRect.height > 0 && barRect.top >= playerRect.top && barRect.top < playerRect.bottom;
      if (!hasUsableBarRect) {
        overlay.style.bottom = `${ON_VIDEO_IDLE_BOTTOM_PX}px`;
        return;
      }
      const bottomPx = playerRect.bottom - barRect.top + 8;
      const safeBottomPx = Math.min(Math.max(20, bottomPx), ON_VIDEO_MAX_CONTROLS_OFFSET_PX);
      overlay.style.bottom = `${safeBottomPx}px`;
    }
    function updateVideoOverlayPosition(overlay, player) {
      if (!overlay || !player || !isSliderOnVideo()) return;
      if (player.classList.contains("ytp-autohide")) {
        overlay.style.bottom = `${ON_VIDEO_IDLE_BOTTOM_PX}px`;
        return;
      }
      positionOverlayAboveScrubber(overlay, player);
    }
    function placeOverlayInControls(overlay, controlsHost) {
      if (!overlay || !controlsHost) return;
      const nativeVolumeArea = getNativeVolumeArea(controlsHost);
      if (isNativeVolumeReplacementEnabled() && nativeVolumeArea && nativeVolumeArea.parentElement === controlsHost) {
        if (overlay.parentElement !== controlsHost || overlay.nextElementSibling !== nativeVolumeArea) {
          controlsHost.insertBefore(overlay, nativeVolumeArea);
        }
      } else if (overlay.parentElement !== controlsHost || overlay.nextElementSibling) {
        controlsHost.appendChild(overlay);
      }
    }
    function placeOverlay(overlay, player, controlsHost) {
      if (!overlay || !player) return;
      if (isSliderOnVideo()) {
        ensurePlayerPositioning(player);
        if (overlay.parentElement !== player) {
          player.appendChild(overlay);
        }
        updateVideoOverlayPosition(overlay, player);
      } else if (controlsHost) {
        placeOverlayInControls(overlay, controlsHost);
        overlay.style.bottom = "";
      }
      const expanded = overlay.classList.contains("tm-expanded") || isAlwaysExpandedEnabled();
      setOverlayExpanded(overlay, expanded, true);
      updateOverlayOpacity(overlay);
    }
    const createStylesIfNeeded = createSliderStylesInstaller({
      document,
      platform: "youtube",
      overlayId: OVERLAY_ID,
      valueLabelId: VALUE_LABEL_ID,
      panelDropShadow: VOLUME_PANEL_DROP_SHADOW
    });
    const { updateSliderBar, updateVolumeIndicator, setOverlayExpanded, shouldKeepOverlayExpanded, clearExpandedHold, collapseOverlayIfIdle, markVolumeChangedWhileExpanded, makeVolumeIndicatorSvg, populateSliderTicks } = createOverlayUi({
      document,
      window,
      isAlwaysExpandedEnabled,
      isSliderOnVideo,
      updateOverlayOpacity,
      getVolumeStep,
      accentLight: VOLUME_ACCENT_LIGHT,
      accentDark: VOLUME_ACCENT_DARK,
      accentMid: VOLUME_ACCENT_MID,
      arcTrack: VOLUME_ARC_TRACK,
      expandedHoldMs: VOLUME_CHANGE_EXPANDED_HOLD_MS
    });
    function areYouTubeControlsHidden() {
      const player = getPlayerContainer();
      return !!player?.classList?.contains("ytp-autohide") || !!player?.classList?.contains("ytp-hide-controls");
    }
    function getYouTubePlayer() {
      if (cachedYtPlayer && cachedYtPlayer.isConnected && typeof cachedYtPlayer.getVolume === "function" && typeof cachedYtPlayer.setVolume === "function") {
        return cachedYtPlayer;
      }
      const player = document.getElementById("movie_player");
      if (player && typeof player.getVolume === "function" && typeof player.setVolume === "function") {
        cachedYtPlayer = player;
        return player;
      }
      cachedYtPlayer = null;
      return null;
    }
    function getVolume(video) {
      return isMuted(video) ? 0 : getUnderlyingVolume(video);
    }
    function getUnderlyingVolume(video) {
      return normalizer.getPreferredVolume(video, getRawVolume(video));
    }
    function getRawVolume(video) {
      if (!nativeVolumeOwners.has(video)) {
        try {
          const ytPlayer = getYouTubePlayer();
          if (ytPlayer) return Math.round(ytPlayer.getVolume());
        } catch {
        }
      }
      return Math.round((Number(video?.volume) || 0) * 100);
    }
    function isMuted(video) {
      if (!nativeMuteOwners.has(video)) {
        try {
          const ytPlayer = getYouTubePlayer();
          if (ytPlayer && typeof ytPlayer.isMuted === "function") return ytPlayer.isMuted();
        } catch {
        }
      }
      return !!video.muted;
    }
    function toggleMute(video) {
      setMuted(video, !isMuted(video));
    }
    function setMuted(video, muted) {
      try {
        const ytPlayer = getYouTubePlayer();
        const method = muted ? "mute" : "unMute";
        if (typeof ytPlayer?.[method] === "function") {
          ytPlayer[method]();
          nativeMuteOwners.delete(video);
          return;
        }
      } catch {
      }
      nativeMuteOwners.add(video);
      video.muted = !!muted;
    }
    function setVolume(video, value, options = {}) {
      normalizer.setPreferredVolume(video, value, options);
    }
    function setRawVolume(video, value, options = {}) {
      if (!options.preserveMute && isMuted(video)) setMuted(video, false);
      const ytPlayer = getYouTubePlayer();
      try {
        if (ytPlayer) {
          ytPlayer.setVolume(value);
          nativeVolumeOwners.delete(video);
          return;
        }
      } catch {
      }
      nativeVolumeOwners.add(video);
      video.volume = value / 100;
      if (!options.preserveMute) video.muted = false;
    }
    function restoreSavedVolume(video) {
      const wasMuted = isMuted(video);
      const value = getSavedVolume();
      if (value !== null) {
        setVolume(video, value);
      }
      const savedMute = readSavedMute();
      if (savedMute === true) {
        setMuted(video, true);
      } else if (savedMute === false) {
        setMuted(video, false);
      } else if (wasMuted && !isMuted(video)) {
        setMuted(video, true);
      }
    }
    function setSliderFromPlayer(slider, label, video) {
      const muted = isMuted(video);
      const displayValue = muted ? getUnderlyingVolume(video) : getVolume(video);
      slider.value = String(displayValue);
      if (label) {
        label.textContent = muted ? "Muted" : `${displayValue}%`;
      }
      updateSliderBar(slider);
      updateVolumeIndicator(document.getElementById(OVERLAY_ID), displayValue, muted);
    }
    function closeYouTubeSettingsPopupIfOpen() {
      const isOpen = Array.from(document.querySelectorAll(".ytp-settings-menu")).some((popup) => popup.style.display !== "none" && popup.offsetParent !== null);
      if (isOpen) {
        document.querySelector(".ytp-settings-button")?.click();
      }
    }
    function getRightControlsHost(player) {
      if (!player) return null;
      return player.querySelector(".ytp-right-controls-left") || player.querySelector(".ytp-right-controls");
    }
    const {
      ensureOptionsStyles,
      updateOptionsButtonState,
      isOptionsButtonInPreferredSlot,
      injectVolumeOptionsButton,
      removeVolumeOptionsButton
    } = createOptionsButtonController({
      document,
      platform: "youtube",
      styleId: OPTIONS_STYLE_ID,
      optionsButtonId: OPTIONS_BUTTON_ID,
      optionsPopupId: OPTIONS_POPUP_ID,
      accentDark: VOLUME_ACCENT_DARK,
      closeHideControlsClass: OPTIONS_CLOSE_HIDE_CONTROLS_CLASS,
      getVolumeSliderMode,
      getSlot: () => {
        const host = getRightControlsHost(getPlayerContainer());
        const anchor = host?.querySelector?.(".ytp-settings-button");
        return host && anchor ? { host, anchor } : null;
      },
      configureButton: (btn) => {
        btn.className = "ytp-button";
        btn.dataset.priority = "6";
      },
      onTogglePopup: () => toggleVolumeOptionsPopup(),
      onClosePopup: () => closeVolumeOptionsPopup(),
      onInjected: () => ensurePlayerControlsObserver()
    });
    let optionsCloseHideControlsHandler = null;
    function keepYouTubeControlsVisible() {
      const player = getPlayerContainer();
      if (!player) return;
      clearOptionsCloseControlsHide();
      player.classList.add("tm-volume-options-controls-hold");
      if (typeof player.wakeUpControls === "function") {
        try {
          player.wakeUpControls();
        } catch {
        }
      }
      if (typeof player.showControls === "function") {
        try {
          player.showControls();
        } catch {
        }
      }
      player.classList.remove("ytp-autohide", "ytp-hide-controls");
    }
    function releaseYouTubeControlsVisibility() {
      getPlayerContainer()?.classList?.remove("tm-volume-options-controls-hold");
    }
    function clearOptionsCloseControlsHide() {
      getPlayerContainer()?.classList?.remove(OPTIONS_CLOSE_HIDE_CONTROLS_CLASS);
      if (!optionsCloseHideControlsHandler) return;
      document.removeEventListener("pointermove", optionsCloseHideControlsHandler, true);
      document.removeEventListener("pointerdown", optionsCloseHideControlsHandler, true);
      optionsCloseHideControlsHandler = null;
    }
    function hideControlsUntilPlayerPointerReturn() {
      const player = getPlayerContainer();
      if (!player) return;
      clearOptionsCloseControlsHide();
      player.classList.add(OPTIONS_CLOSE_HIDE_CONTROLS_CLASS);
      optionsCloseHideControlsHandler = (event) => {
        if (getPlayerContainer()?.contains?.(event.target)) {
          clearOptionsCloseControlsHide();
        }
      };
      document.addEventListener("pointermove", optionsCloseHideControlsHandler, true);
      document.addEventListener("pointerdown", optionsCloseHideControlsHandler, true);
    }
    function isYouTubeVideoSurfaceClick(event) {
      const target = event.target;
      const player = getPlayerContainer();
      if (!target || !player?.contains?.(target)) return false;
      return !target.closest?.(
        '.ytp-chrome-bottom, .ytp-chrome-top, button, a, input, select, textarea, [role="button"], [role="slider"], [role="menuitem"]'
      );
    }
    const {
      getOptionsPopup,
      isOptionsPopupOpen,
      refreshOptionsPopupState,
      syncNormalizationStatus,
      stopOptionsPreview,
      closeVolumeOptionsPopup,
      toggleVolumeOptionsPopup
    } = createOptionsPopupController({
      document,
      window,
      optionsButtonId: OPTIONS_BUTTON_ID,
      optionsPopupId: OPTIONS_POPUP_ID,
      ensureOptionsStyles,
      ensurePlayerPositioning,
      getHost: () => getPlayerContainer(),
      getAnchorBottomPx: (playerRect, btnRect, player) => {
        const barRect = Array.from(player.querySelectorAll(".ytp-progress-bar-padding")).map((bar) => (bar.closest(".ytp-progress-bar") || bar.parentElement)?.getBoundingClientRect()).find((rect) => rect && rect.width > 0 && rect.height > 0);
        return barRect ? playerRect.bottom - barRect.top + 8 : playerRect.bottom - btnRect.top + 8;
      },
      beforeOpen: () => closeYouTubeSettingsPopupIfOpen(),
      onOpen: () => {
        getPlayerContainer()?.classList?.add("tm-volume-options-open");
        keepYouTubeControlsVisible();
        ensurePlayerControlsObserver();
      },
      onClose: () => {
        getPlayerContainer()?.classList?.remove("tm-volume-options-open");
        releaseYouTubeControlsVisibility();
      },
      onOutsideClick: (event, closePopup) => {
        if (event.target?.closest?.(".ytp-settings-button")) {
          window.setTimeout(() => closePopup(), 0);
          return;
        }
        const clickedOutsidePlayer = !getPlayerContainer()?.contains?.(event.target);
        const clickedVideoSurface = isYouTubeVideoSurfaceClick(event);
        closePopup();
        if (clickedOutsidePlayer) hideControlsUntilPlayerPointerReturn();
        if (clickedVideoSurface) {
          event.preventDefault();
          event.stopPropagation();
        }
      },
      optionsUiConfig: {
        ...settings,
        getNormalizationStatus: () => normalizer.getStatus(),
        getNormalizationDetails: () => normalizer.getDetails()
      }
    });
    function disconnectPlayerControlsObserver() {
      playerControlsObserver?.disconnect();
      playerControlsObserver = null;
      playerControlsObserverTarget = null;
    }
    function onPlayerControlsMutation() {
      if (isOptionsPopupOpen() && areYouTubeControlsHidden()) {
        keepYouTubeControlsVisible();
      }
      const overlay = document.getElementById(OVERLAY_ID);
      if (overlay?.dataset?.tmKeepExpanded === "true" && areYouTubeControlsHidden() && !shouldKeepOverlayExpanded(overlay)) {
        clearExpandedHold(overlay);
        setOverlayExpanded(overlay, false);
      }
      activeOverlayLayoutHandler?.();
    }
    function ensurePlayerControlsObserver() {
      const player = getPlayerContainer();
      if (!player) return;
      if (playerControlsObserverTarget === player) return;
      disconnectPlayerControlsObserver();
      playerControlsObserverTarget = player;
      playerControlsObserver = new MutationObserver(onPlayerControlsMutation);
      playerControlsObserver.observe(player, { attributes: true, attributeFilter: ["class"] });
    }
    function createOverlay(video, player, controlsHost) {
      const existing = document.getElementById(OVERLAY_ID);
      if (existing) {
        return existing;
      }
      createStylesIfNeeded();
      const overlay = createVolumeOverlay({ document, overlayId: OVERLAY_ID });
      const cleanupRegistry = createCleanupRegistry();
      const keyboardFeedback = createVolumeFeedback({ window, player, platform: "youtube" });
      cleanupRegistry.add(() => keyboardFeedback.dispose());
      let slider;
      let label;
      const applySliderValue = (value, { markInteraction = true } = {}) => {
        requestedVolumeIntent = { value, until: Date.now() + USER_VOLUME_INTENT_GRACE_MS, overlay };
        setVolume(video, value);
        saveMute(false);
        label.textContent = `${value}%`;
        updateSliderBar(slider);
        updateVolumeIndicator(overlay, value, isMuted(video));
        scheduleSaveVolume(value);
        if (markInteraction) markVolumeChangedWhileExpanded(overlay);
      };
      ({ label, slider } = bindSharedOverlayControls({
        document,
        window,
        overlay,
        cleanupRegistry,
        sliderId: SLIDER_ID,
        valueLabelId: VALUE_LABEL_ID,
        makeVolumeIndicatorSvg,
        populateSliderTicks,
        getVolumeStep,
        readSteppedSliderValue,
        setOverlayExpanded,
        updateOverlayOpacity,
        collapseOverlayIfIdle,
        clearExpandedHold,
        isVideoSurfaceClick: isYouTubeVideoSurfaceClick,
        onMuteClick: () => {
          toggleMute(video);
          saveMute(isMuted(video));
          setSliderFromPlayer(slider, label, video);
          markVolumeChangedWhileExpanded(overlay);
        },
        applySliderValue,
        cancelScheduledSaveVolume,
        saveVolume
      }));
      const syncInitialSliderState = (value, muted = false) => {
        syncVolumeControl({ slider, label, overlay, value, muted, updateSliderBar, updateVolumeIndicator });
      };
      const initVol = getSavedVolume();
      if (initVol !== null) {
        syncInitialSliderState(initVol, isMuted(video));
      } else {
        syncInitialSliderState(getVolume(video), isMuted(video));
      }
      const applyKeyboardVolumeStep = (event, { markInteraction = true, useConfiguredStep = false } = {}) => {
        const direction = event.key === "ArrowUp" || useConfiguredStep && event.key === "ArrowRight" ? 1 : event.key === "ArrowDown" || useConfiguredStep && event.key === "ArrowLeft" ? -1 : 0;
        if (!direction) return;
        event.preventDefault();
        event.stopPropagation();
        if (requestedVolumeIntent?.overlay === overlay) requestedVolumeIntent = null;
        const currentValue = Number(slider.value) || 0;
        const nextValue = useConfiguredStep ? stepVolume(currentValue, direction, getVolumeStep()) : clampVolume(currentValue + direction * KEYBOARD_VOLUME_STEP);
        if (nextValue === currentValue) return;
        slider.value = String(nextValue);
        applySliderValue(nextValue, { markInteraction });
      };
      slider.addEventListener("keydown", (event) => {
        const horizontal = event.key === "ArrowLeft" || event.key === "ArrowRight";
        applyKeyboardVolumeStep(event, { useConfiguredStep: horizontal });
      });
      const applyPlayerKeyboardVolumeInput = (event) => {
        if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const muteKey = event.key.toLowerCase() === "m";
        if (!muteKey && event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        if (isOptionsPopupOpen()) return;
        if (isEditableTarget(event.target)) return;
        if (muteKey) {
          event.preventDefault();
          event.stopImmediatePropagation();
          if (event.repeat) return;
          toggleMute(video);
          saveMute(isMuted(video));
          setSliderFromPlayer(slider, label, video);
          keyboardFeedback.showMute(getUnderlyingVolume(video), isMuted(video));
          return;
        }
        if (event.target.closest?.('.ytp-settings-menu, .ytp-popup:not(button), [role="menu"]')) return;
        if (!player.contains(event.target) && !player.contains(document.activeElement)) return;
        slider.value = String(getUnderlyingVolume(video));
        applyKeyboardVolumeStep(event, { markInteraction: false });
        keyboardFeedback.show(Number(slider.value), isMuted(video));
      };
      window.addEventListener("keydown", applyPlayerKeyboardVolumeInput, true);
      cleanupRegistry.add(() => window.removeEventListener("keydown", applyPlayerKeyboardVolumeInput, true));
      const onVideoVolumeChange = () => {
        if (!document.getElementById(OVERLAY_ID)) return;
        const muted = isMuted(video);
        saveMute(muted);
        const playerVolume = getVolume(video);
        const intent = requestedVolumeIntent;
        if (intent?.overlay === overlay) {
          if (Math.abs(playerVolume - intent.value) <= USER_VOLUME_TOLERANCE) {
            requestedVolumeIntent = null;
          } else if (Date.now() <= intent.until && !muted) {
            return;
          } else {
            requestedVolumeIntent = null;
          }
        }
        setSliderFromPlayer(slider, label, video);
        if (!muted) scheduleSaveVolume(playerVolume);
      };
      video.addEventListener("volumechange", onVideoVolumeChange);
      cleanupRegistry.add(bindNativeVolumeInput({ window, video, player, selector: ".ytp-volume-area", excludeSelector: ".ytp-mute-button", normalizer, onChange: onVideoVolumeChange }));
      updateOverlayAppearance(overlay);
      if (isAlwaysExpandedEnabled()) {
        setOverlayExpanded(overlay, true, true);
      }
      placeOverlay(overlay, player, controlsHost);
      if (initVol === null) setSliderFromPlayer(slider, label, video);
      else syncInitialSliderState(initVol, isMuted(video));
      updateSliderThickness(overlay);
      const onLayoutChange = () => {
        if (!overlay.isConnected || isOverlayInteractionFocused(overlay)) return;
        if (isSliderOnVideo()) {
          updateVideoOverlayPosition(overlay, player);
        } else if (controlsHost && overlay.parentElement !== controlsHost) {
          placeOverlay(overlay, player, controlsHost);
        }
      };
      let resizeFrame = 0;
      const onWindowResize = () => {
        if (resizeFrame) return;
        resizeFrame = window.requestAnimationFrame(() => {
          resizeFrame = 0;
          if (!overlay.isConnected || isOverlayInteractionFocused(overlay)) return;
          placeOverlay(overlay, player, controlsHost);
        });
      };
      window.addEventListener("resize", onWindowResize, { passive: true });
      activeOverlayLayoutHandler = onLayoutChange;
      ensurePlayerControlsObserver();
      const cleanup = () => {
        if (resizeFrame) {
          window.cancelAnimationFrame(resizeFrame);
          resizeFrame = 0;
        }
        if (requestedVolumeIntent?.overlay === overlay) requestedVolumeIntent = null;
        if (activeOverlayLayoutHandler === onLayoutChange) activeOverlayLayoutHandler = null;
        video.removeEventListener("volumechange", onVideoVolumeChange);
        window.removeEventListener("resize", onWindowResize);
        cleanupRegistry.dispose();
        clearExpandedHold(overlay);
      };
      overlayLifecycle.set(overlay, cleanup);
      return overlay;
    }
    function disposeActiveOverlay() {
      normalizer.bind(null);
      flushScheduledSaveVolume();
      stopOptionsPreview();
      requestedVolumeIntent = null;
      overlayLifecycle.dispose();
    }
    function removeOverlay() {
      cancelScheduledSaveVolume();
      disposeActiveOverlay();
      document.getElementById(OVERLAY_ID)?.remove();
      applyNativeVolumeVisibility();
    }
    function attachSliderIfPossible() {
      if (!isYouTubeSupportedPage()) {
        removeOverlay();
        removeVolumeOptionsButton();
        disconnectPlayerControlsObserver();
        disconnectAttachObserver();
        return false;
      }
      const video = getVideoElement();
      const player = getPlayerContainer(video);
      const controlsHost = getYouTubeControlsHost(player);
      if (!player) {
        return false;
      }
      if (!isOverlayEnabled()) {
        removeOverlay();
        applyNativeVolumeVisibility();
        injectVolumeOptionsButton();
        return !!document.getElementById(OPTIONS_BUTTON_ID);
      }
      if (!video) {
        injectVolumeOptionsButton();
        return false;
      }
      if (overlayLifecycle.active && !overlayLifecycle.active.root.isConnected) disposeActiveOverlay();
      let existingOverlay = document.getElementById(OVERLAY_ID);
      if (existingOverlay && existingOverlay._tmVolumeVideo !== video) {
        disposeActiveOverlay();
        existingOverlay.remove();
        existingOverlay = null;
      }
      if (!existingOverlay && isNormalizationEnabled() && !normalizer.isBoundTo(video)) {
        syncNormalization(video, getSavedVolume() ?? getRawVolume(video));
        restoreSavedVolume(video);
      }
      if (!controlsHost && !isSliderOnVideo()) {
        injectVolumeOptionsButton();
        return false;
      }
      if (existingOverlay) {
        placeOverlay(existingOverlay, player, controlsHost);
      } else {
        restoreSavedVolume(video);
        const overlay = createOverlay(video, player, controlsHost);
        overlay._tmVolumeVideo = video;
      }
      applyNativeVolumeVisibility();
      injectVolumeOptionsButton();
      ensurePlayerControlsObserver();
      ensureAttachObserver();
      syncNormalization();
      return true;
    }
    function getAttachObserverRoot() {
      if (!isYouTubeSupportedPage()) return null;
      return document.getElementById("movie_player") || document.querySelector(".html5-video-player") || document.getElementById("primary");
    }
    let lastAttach = 0;
    const ATTACH_COOLDOWN_MS = 1e3;
    let attachQueued = false;
    let trailingAttachTimer = 0;
    function isYouTubeSupportedPage() {
      const pathname = document.location.pathname;
      return pathname === "/watch" || pathname.startsWith("/live/");
    }
    function handleAttachObserverMutations(mutations) {
      if (!isYouTubeSupportedPage()) return;
      const hasAddedNodes = mutations.some((m) => m.addedNodes && m.addedNodes.length > 0);
      const hasRemovedNodes = mutations.some((m) => m.removedNodes && m.removedNodes.length > 0);
      if (!hasAddedNodes && !hasRemovedNodes) return;
      const videoAdded = isOverlayEnabled() && mutationAddsVideo(mutations);
      if (videoAdded && isNormalizationEnabled()) {
        resetVideoElement();
        const video = getVideoElement();
        if (video && !normalizer.isBoundTo(video) && attachSliderIfPossible()) {
          lastAttach = Date.now();
          return;
        }
      }
      if (attachQueued) return;
      applyNativeVolumeVisibility();
      const overlay = document.getElementById(OVERLAY_ID);
      const button = document.getElementById(OPTIONS_BUTTON_ID);
      const overlayMissing = isOverlayEnabled() && (!overlay || !overlay.isConnected);
      const buttonMissing = !button || !button.isConnected;
      const buttonMisplaced = !buttonMissing && !isOptionsButtonInPreferredSlot();
      if (buttonMissing || buttonMisplaced) {
        injectVolumeOptionsButton();
      }
      const videoMayHaveChanged = !!overlay && videoAdded;
      if (!overlayMissing && !videoMayHaveChanged) return;
      attachQueued = true;
      requestAnimationFrame(() => {
        attachQueued = false;
        if (videoMayHaveChanged) resetVideoElement();
        const now = Date.now();
        if (now - lastAttach < ATTACH_COOLDOWN_MS) {
          clearTimeout(trailingAttachTimer);
          trailingAttachTimer = window.setTimeout(() => {
            trailingAttachTimer = 0;
            resetVideoElement();
            if (isYouTubeSupportedPage() && attachSliderIfPossible()) lastAttach = Date.now();
          }, ATTACH_COOLDOWN_MS - (now - lastAttach));
          return;
        }
        if (!isYouTubeSupportedPage()) return;
        if (attachSliderIfPossible()) {
          lastAttach = now;
        }
      });
    }
    const attachObserverController = createAttachObserverController({
      document,
      window,
      getRoot: getAttachObserverRoot,
      onMutations: handleAttachObserverMutations,
      onRootAttached: () => injectVolumeOptionsButton(),
      onBootstrapReady: () => attachSliderIfPossible(),
      attemptAttach: attachSliderIfPossible,
      maxAttempts: INITIAL_ATTACH_MAX_ATTEMPTS,
      retryMs: INITIAL_ATTACH_RETRY_MS
    });
    function disconnectAttachObserver() {
      if (trailingAttachTimer) {
        window.clearTimeout(trailingAttachTimer);
        trailingAttachTimer = 0;
      }
      attachObserverController.disconnectAttachObserver();
    }
    const { ensureAttachObserver, setupAttachObserver, setupInitialAttempts } = attachObserverController;
    function setupYtNavigationHandler() {
      if (window.__tmYtVolumeNavBound) return;
      window.__tmYtVolumeNavBound = true;
      const protectIncomingPlayback = (event) => {
        const video = event.target;
        if (!(video instanceof window.HTMLVideoElement) || !video.matches("#movie_player video.html5-main-video")) return;
        if (!isYouTubeSupportedPage() || !isOverlayEnabled() || !isNormalizationEnabled() || normalizer.isBoundTo(video)) return;
        resetVideoElement();
        cachedYtPlayer = null;
        attachSliderIfPossible();
        if (normalizer.isBoundTo(video)) normalizer.setSourceChanging(false);
      };
      for (const type of ["loadstart", "play"]) window.addEventListener(type, protectIncomingPlayback, true);
      const cancelPendingReattach = () => {
        if (navDebounceTimer) {
          clearTimeout(navDebounceTimer);
          navDebounceTimer = 0;
        }
        if (navReattachTimer) {
          clearTimeout(navReattachTimer);
          navReattachTimer = 0;
        }
      };
      const runReattach = () => {
        cancelPendingReattach();
        resetVideoElement();
        cachedYtPlayer = null;
        closeVolumeOptionsPopup();
        clearOptionsCloseControlsHide();
        disconnectPlayerControlsObserver();
        disconnectAttachObserver();
        navReattachTimer = window.setTimeout(() => {
          navReattachTimer = 0;
          removeOverlay();
          removeVolumeOptionsButton();
          if (attachSliderIfPossible()) normalizer.setSourceChanging(false);
        }, NAV_REATTACH_DELAY_MS);
      };
      const scheduleReattach = () => {
        cancelPendingReattach();
        navDebounceTimer = window.setTimeout(() => {
          navDebounceTimer = 0;
          runReattach();
        }, NAV_DEBOUNCE_MS);
      };
      const handleNavigationStart = () => {
        normalizer.setSourceChanging(true);
        if (isOverlayEnabled() && isNativeVolumeReplacementEnabled()) {
          document.documentElement.classList.add("tm-yt-volume-native-replacement-active");
        }
      };
      const handleNavigationComplete = () => {
        resetVideoElement();
        cachedYtPlayer = null;
        applyNativeVolumeVisibility();
        const attached = attachSliderIfPossible();
        if (attached || !isYouTubeSupportedPage()) {
          normalizer.setSourceChanging(false);
          cancelPendingReattach();
          return;
        }
        scheduleReattach();
      };
      window.addEventListener("yt-navigate-start", handleNavigationStart, true);
      window.addEventListener("yt-navigate-finish", handleNavigationComplete, true);
      window.addEventListener("yt-page-data-updated", handleNavigationComplete, true);
      window.addEventListener("popstate", handleNavigationComplete, true);
    }
    function init() {
      applyNativeVolumeVisibility();
      setupInitialAttempts();
      setupAttachObserver();
      setupYtNavigationHandler();
    }
    init();
  }

  // src/entries/youtube.user.js
  startYouTubeVolumeSlider();
})();
