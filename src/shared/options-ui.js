import { VOLUME_STEPS } from './volume.js';

const MODE_OPTIONS = [
  ['on', 'On'],
  ['off', 'Off'],
  ['replace-native', 'Replace native']
];

const APPEARANCE_OPTIONS = [
  ['new', 'New'],
  ['classic', 'Classic']
];

const PREVIEW_END_EVENTS = ['pointerup', 'pointercancel', 'mouseup', 'touchend', 'touchcancel'];

function getNormalizationStatusState(status) {
  if (status.startsWith('Active')) return 'active';
  if (status.includes('unavailable') || status.includes('Another audio processor')) return 'error';
  if (status.includes('Click the player')) return 'warning';
  return 'idle';
}

export function createOptionsUi(dependencies) {
  const {
    document,
    optionsPopupId: OPTIONS_POPUP_ID,
    refreshOptionsPopupState,
    getVolumeSliderMode, setVolumeSliderMode,
    getVolumeAppearance, setVolumeAppearance,
    isNormalizationEnabled, setNormalizationEnabled,
    getNormalizationStatus, getNormalizationDetails,
    getVolumeStep, setVolumeStep,
    isAlwaysExpandedEnabled, setAlwaysExpandedEnabled,
    isSliderOnVideo, setSliderLocation,
    getSavedOverlayOpacityPercent, setSavedOverlayOpacityPercent, resetSavedOverlayOpacityPercent,
    getSavedOverlaySizePercent, setSavedOverlaySizePercent, resetSavedOverlaySizePercent,
    getSavedSliderThicknessPercent, setSavedSliderThicknessPercent, resetSavedSliderThicknessPercent,
    beginThicknessSliderPreview, endThicknessSliderPreview,
    beginSizeSliderPreview, endSizeSliderPreview,
    beginOpacitySliderPreview, endOpacitySliderPreview
  } = dependencies;

  const previewTargets = [document, document.defaultView].filter(Boolean);
  let activePreview = null;

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null) continue;
      if (key === 'attrs') {
        for (const [attr, attrVal] of Object.entries(value)) node.setAttribute(attr, String(attrVal));
      } else if (key === 'on') {
        for (const [type, handler] of Object.entries(value)) node.addEventListener(type, handler);
      } else {
        node[key] = value;
      }
    }
    for (const child of children) {
      if (child !== undefined && child !== null && child !== false) node.append(child);
    }
    return node;
  }

  const buttonLabel = (text) => el('span', { className: 'tm-volume-options-button-label', textContent: text });
  const sectionLabel = (text) => el('div', { className: 'tm-volume-options-section-label', textContent: text });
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
      const tabStop = radios.find((radio) => radio.getAttribute('aria-checked') === 'true') || radios[0];
      group.querySelectorAll('[role="radio"]').forEach((radio) => {
        radio.tabIndex = radio === tabStop ? 0 : -1;
      });
    });
  }

  function syncNormalizationStatus(popup) {
    if (!popup || popup.hidden) return;
    const enabled = isNormalizationEnabled();
    const statusEl = popup.querySelector('#tm-volume-options-normalization-status');
    const status = getNormalizationStatus();
    if (statusEl) {
      if (statusEl.textContent !== status) statusEl.textContent = status;
      const state = getNormalizationStatusState(status);
      if (statusEl.dataset.state !== state) statusEl.dataset.state = state;
    }
    const collapse = popup.querySelector('.tm-volume-options-normalization-collapse');
    if (collapse) {
      if (collapse.dataset.open !== String(enabled)) collapse.dataset.open = String(enabled);
      if (collapse.getAttribute('aria-hidden') !== String(!enabled)) collapse.setAttribute('aria-hidden', String(!enabled));
    }
    const detailsEl = popup.querySelector('#tm-volume-options-normalization-details');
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

    const setChecked = (selector, checked) => {
      popup.querySelector(selector)?.setAttribute('aria-checked', checked ? 'true' : 'false');
    };

    setChecked('#tm-volume-options-normalization', isNormalizationEnabled());
    syncNormalizationStatus(popup);

    const modeSelect = popup.querySelector('#tm-volume-options-mode');
    if (modeSelect) modeSelect.value = selectedMode;

    for (const [value] of APPEARANCE_OPTIONS) {
      setChecked(`#tm-volume-options-appearance-${value}`, selectedAppearance === value);
    }
    for (const step of VOLUME_STEPS) {
      setChecked(`#tm-volume-options-step-${step}`, selectedStep === step);
    }
    setChecked('#tm-volume-options-always-expanded', isAlwaysExpandedEnabled());
    setChecked('#tm-volume-options-location-video', onVideo);

    const onVideoDisplay = onVideo ? '' : 'none';
    for (const id of ['#tm-volume-options-opacity-section', '#tm-volume-options-size-section']) {
      const section = popup.querySelector(id);
      if (section) section.style.display = onVideoDisplay;
    }
    const hint = popup.querySelector('.tm-volume-options-appearance-hint');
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
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + radios.length) % radios.length;
    else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % radios.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = radios.length - 1;
    else return;

    event.preventDefault();
    event.stopPropagation();
    const next = radios[nextIndex];
    next.click();
    next.focus();
  }

  function checkboxRow({ id, label, checked, onToggle, describedBy }) {
    const row = el('button', {
      type: 'button',
      id,
      className: 'tm-volume-options-row',
      attrs: {
        role: 'checkbox',
        'aria-checked': checked ? 'true' : 'false',
        ...(describedBy ? { 'aria-describedby': describedBy } : {})
      },
      on: {
        click: (event) => {
          event.preventDefault();
          event.stopPropagation();
          const next = row.getAttribute('aria-checked') !== 'true';
          row.setAttribute('aria-checked', next ? 'true' : 'false');
          onToggle(next);
          refreshOptionsPopupState();
        }
      }
    },
      buttonLabel(label),
      el('span', { className: 'tm-volume-options-checkbox', attrs: { 'aria-hidden': 'true' } })
    );
    return row;
  }

  function radioGroup({ ariaLabel, options }) {
    return el('div', {
      className: 'tm-volume-options-segment',
      attrs: { role: 'radiogroup', 'aria-label': ariaLabel }
    },
      ...options.map(({ id, label, checked, onSelect }) => el('button', {
        type: 'button',
        id,
        className: 'tm-volume-options-radio',
        tabIndex: checked ? 0 : -1,
        attrs: { role: 'radio', 'aria-checked': checked ? 'true' : 'false' },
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
    label, ariaLabel, resetAriaLabel, min, max, step, fallback,
    getValue, setValue, resetValue, onPreviewStart, onPreviewEnd,
    getFillPercent = (value) => value
  }) {
    const valueEl = el('span', { className: 'tm-volume-options-opacity-value' });
    const slider = el('input', {
      type: 'range',
      min: String(min),
      max: String(max),
      step: String(step),
      className: 'tm-volume-options-opacity-slider',
      attrs: { 'aria-label': ariaLabel }
    });

    const refresh = () => {
      const pct = getValue();
      slider.value = String(pct);
      slider.style.setProperty('--tm-opacity-fill', `${getFillPercent(pct)}%`);
      valueEl.textContent = `${Math.round(pct)}%`;
    };
    refresh();

    for (const type of ['click', 'mousedown', 'pointerdown', 'keydown']) {
      slider.addEventListener(type, (event) => event.stopPropagation());
    }
    if (onPreviewStart || onPreviewEnd) {
      const startPreview = (event) => {
        if (activePreview?.slider === slider || (event.type === 'mousedown' && event.button !== 0)) return;
        stopOptionsPreview();
        // Starting a preview may recreate the overlay and dispose its old state.
        onPreviewStart?.();
        activePreview = { slider, onEnd: onPreviewEnd };
        for (const target of previewTargets) {
          for (const type of PREVIEW_END_EVENTS) target.addEventListener(type, stopOptionsPreview, true);
        }
      };
      for (const type of ['pointerdown', 'mousedown', 'touchstart']) slider.addEventListener(type, startPreview);
      slider.addEventListener('blur', (event) => {
        if (activePreview?.slider !== slider || document.getElementById(OPTIONS_POPUP_ID)?.contains(event.relatedTarget)) return;
        stopOptionsPreview();
      });
    }
    slider.addEventListener('input', () => {
      const value = Number(slider.value);
      const pct = Number.isFinite(value) ? value : fallback;
      slider.style.setProperty('--tm-opacity-fill', `${getFillPercent(pct)}%`);
      valueEl.textContent = `${Math.round(pct)}%`;
      setValue(pct);
    });

    const resetBtn = el('button', {
      type: 'button',
      className: 'tm-volume-options-opacity-reset',
      attrs: { 'aria-label': resetAriaLabel },
      on: {
        click: (event) => {
          event.preventDefault();
          event.stopPropagation();
          resetValue();
          refresh();
        }
      }
    }, buttonLabel('Reset'));

    return el('div', { className: 'tm-volume-options-opacity-row' },
      el('div', { className: 'tm-volume-options-opacity-label-group' },
        el('span', { className: 'tm-volume-options-opacity-name', textContent: label }),
        valueEl
      ),
      el('div', { className: 'tm-volume-options-opacity-controls' }, slider, resetBtn)
    );
  }

  function buildModeSection() {
    const select = el('select', {
      id: 'tm-volume-options-mode',
      on: {
        change: () => {
          setVolumeSliderMode(select.value);
          refreshOptionsPopupState();
        },
        keydown: (event) => event.stopPropagation()
      }
    }, ...MODE_OPTIONS.map(([value, textContent]) => el('option', { value, textContent })));
    select.value = getVolumeSliderMode();
    return el('div', { className: 'tm-volume-options-mode' },
      el('label', { htmlFor: 'tm-volume-options-mode', textContent: 'Mode' }),
      select
    );
  }

  function buildGeneralPanel() {
    const detailsText = getNormalizationDetails();
    return [
      el('div', { className: 'tm-volume-options-section' },
        sectionLabel('Audio'),
        el('div', { className: 'tm-volume-options-checklist' },
          checkboxRow({
            id: 'tm-volume-options-normalization',
            label: 'Auto-normalize volume',
            checked: isNormalizationEnabled(),
            onToggle: setNormalizationEnabled,
            describedBy: 'tm-volume-options-normalization-help tm-volume-options-normalization-status'
          })
        ),
        el('p', {
          id: 'tm-volume-options-normalization-help',
          className: 'tm-volume-options-help',
          textContent: 'Keeps sources closer in loudness. Your slider sets the listening level. Increases are limited to normal player volume.',
          hidden: true
        }),
        el('div', {
          className: 'tm-volume-options-normalization-collapse',
          attrs: {
            'data-open': isNormalizationEnabled() ? 'true' : 'false',
            'aria-hidden': isNormalizationEnabled() ? 'false' : 'true'
          }
        },
          el('div', { className: 'tm-volume-options-normalization-collapse-inner' },
            el('div', { className: 'tm-volume-options-normalization-feedback' },
              el('p', {
                id: 'tm-volume-options-normalization-status',
                className: 'tm-volume-options-help',
                attrs: { role: 'status' },
                textContent: getNormalizationStatus()
              }),
              el('p', {
                id: 'tm-volume-options-normalization-details',
                className: 'tm-volume-options-help',
                attrs: { 'aria-live': 'off' },
                textContent: detailsText,
                hidden: !detailsText
              })
            )
          )
        ),
        el('div', { className: 'tm-volume-options-step-setting', id: 'tm-volume-options-step-section' },
          sectionLabel('Adjustment step'),
          radioGroup({
            ariaLabel: 'Volume adjustment step',
            options: VOLUME_STEPS.map((step) => ({
              id: `tm-volume-options-step-${step}`,
              label: `${step}%`,
              checked: getVolumeStep() === step,
              onSelect: () => setVolumeStep(step)
            }))
          })
        )
      ),
      el('div', { className: 'tm-volume-options-section' },
        sectionLabel('Behavior'),
        el('div', { className: 'tm-volume-options-checklist' },
          checkboxRow({
            id: 'tm-volume-options-location-video',
            label: 'Show on video',
            checked: isSliderOnVideo(),
            onToggle: (next) => setSliderLocation(next ? 'video' : 'controls')
          }),
          checkboxRow({
            id: 'tm-volume-options-always-expanded',
            label: 'Always expanded',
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
      min: 0, max: 100, step: 1, fallback: 0,
      getValue: () => getSavedOverlayOpacityPercent(focused),
      setValue: (pct) => setSavedOverlayOpacityPercent(focused, pct),
      resetValue: () => resetSavedOverlayOpacityPercent(focused),
      onPreviewStart: () => beginOpacitySliderPreview?.(focused),
      onPreviewEnd: endOpacitySliderPreview
    });

    return [
      el('div', { className: 'tm-volume-options-section', id: 'tm-volume-options-appearance-section' },
        sectionLabel('Icon style'),
        radioGroup({
          ariaLabel: 'Icon style',
          options: APPEARANCE_OPTIONS.map(([value, label]) => ({
            id: `tm-volume-options-appearance-${value}`,
            label,
            checked: getVolumeAppearance() === value,
            onSelect: () => setVolumeAppearance(value)
          }))
        })
      ),
      el('div', { className: 'tm-volume-options-section', id: 'tm-volume-options-thickness-section' },
        sectionLabel('Bar thickness'),
        rangeRow({
          label: 'Thickness',
          ariaLabel: 'Bar thickness',
          resetAriaLabel: 'Reset bar thickness',
          min: 25, max: 125, step: 5, fallback: 75,
          getValue: getSavedSliderThicknessPercent,
          setValue: setSavedSliderThicknessPercent,
          resetValue: resetSavedSliderThicknessPercent,
          onPreviewStart: beginThicknessSliderPreview,
          onPreviewEnd: endThicknessSliderPreview,
          getFillPercent: (pct) => pct - 25
        })
      ),
      el('div', { className: 'tm-volume-options-section', id: 'tm-volume-options-size-section' },
        sectionLabel('On-video size'),
        rangeRow({
          label: 'Size',
          ariaLabel: 'On-video size',
          resetAriaLabel: 'Reset on-video size',
          min: 100, max: 200, step: 5, fallback: 100,
          getValue: getSavedOverlaySizePercent,
          setValue: setSavedOverlaySizePercent,
          resetValue: resetSavedOverlaySizePercent,
          onPreviewStart: beginSizeSliderPreview,
          onPreviewEnd: endSizeSliderPreview,
          getFillPercent: (pct) => pct - 100
        })
      ),
      el('div', { className: 'tm-volume-options-section', id: 'tm-volume-options-opacity-section' },
        sectionLabel('On-video opacity'),
        opacityRow('Idle', false),
        opacityRow('Active', true)
      ),
      el('p', { className: 'tm-volume-options-help tm-volume-options-appearance-hint' },
        'To adjust size and opacity,', el('br'), 'enable “Show on video” in General.'
      )
    ];
  }

  function buildOptionsPopup() {
    stopOptionsPreview();
    const body = el('div', { className: 'tm-volume-options-body' });
    const tabSpecs = [
      ['general', 'General', buildGeneralPanel],
      ['appearance', 'Appearance', buildAppearancePanel]
    ];
    const panels = tabSpecs.map(([name, , buildContent]) => el('div', {
      id: `tm-volume-options-panel-${name}`,
      attrs: { role: 'tabpanel', 'aria-labelledby': `tm-volume-options-tab-${name}` }
    }, ...buildContent()));
    body.append(...panels);

    const tabs = tabSpecs.map(([name, label], index) => el('button', {
      type: 'button',
      id: `tm-volume-options-tab-${name}`,
      className: 'tm-volume-options-tab',
      attrs: { role: 'tab', 'aria-controls': panels[index].id },
      on: {
        click: () => selectTab(index),
        keydown: (event) => {
          let next;
          if (event.key === 'ArrowLeft') next = (index + panels.length - 1) % panels.length;
          else if (event.key === 'ArrowRight') next = (index + 1) % panels.length;
          else if (event.key === 'Home') next = 0;
          else if (event.key === 'End') next = panels.length - 1;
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
        tab.setAttribute('aria-selected', i === index ? 'true' : 'false');
        tab.tabIndex = i === index ? 0 : -1;
        panels[i].hidden = i !== index;
      });
      body.scrollTop = 0;
    }

    selectTab(0);
    return el('div', {
      id: OPTIONS_POPUP_ID,
      tabIndex: -1,
      hidden: true,
      attrs: { role: 'dialog', 'aria-label': 'Volume Slider Options' },
      on: { click: (event) => event.stopPropagation() }
    },
      el('div', { className: 'tm-volume-options-header' },
        el('div', { className: 'tm-volume-options-title', textContent: 'Volume Slider Options' })
      ),
      buildModeSection(),
      el('div', {
        className: 'tm-volume-options-tabs',
        attrs: { role: 'tablist', 'aria-label': 'Volume settings' }
      }, ...tabs),
      body
    );
  }

  return { buildOptionsPopup, syncOptionsPopupState, syncNormalizationStatus, stopOptionsPreview };
}
