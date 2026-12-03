import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInContext } from 'node:vm';
import { createRuntime } from '../helpers/runtime.js';
import { twitchFixture, youtubeFixture } from '../helpers/fixtures.js';

function selectMode(popup, value) {
  const select = popup.querySelector('#tm-volume-options-mode');
  select.value = value;
  select.dispatchEvent(new popup.ownerDocument.defaultView.Event('change', { bubbles: true }));
}

function showAppearance(popup) {
  popup.querySelector('#tm-volume-options-tab-appearance').click();
}

const platforms = [
  { name:'YouTube', file:'youtube', url:'https://www.youtube.com/watch?v=test', fixture:youtubeFixture, modeKey:'tm-yt-volume-slider-mode', locationKey:'tm-yt-volume-slider-location', expandedKey:'tm-yt-volume-slider-always-expanded', stepKey:'tm-yt-volume-slider-step', legacySnapKey:'tm-yt-volume-slider-snap-to-5', sizeKey:'tm-yt-volume-slider-size', thicknessKey:'tm-yt-volume-slider-thickness', appearanceKey:'tm-yt-volume-slider-appearance' },
  { name:'Twitch', file:'twitch', url:'https://www.twitch.tv/test', fixture:twitchFixture, modeKey:'tm-twitch-volume-slider-mode', locationKey:'tm-twitch-volume-slider-location', expandedKey:'tm-twitch-volume-slider-always-expanded', stepKey:'tm-twitch-volume-slider-step', legacySnapKey:'tm-twitch-volume-slider-snap-to-5', sizeKey:'tm-twitch-volume-slider-size', thicknessKey:'tm-twitch-volume-slider-thickness', appearanceKey:'tm-twitch-volume-slider-appearance' }
];

for (const config of platforms) {
  for (const failure of ['writes', 'access']) {
    test(`${config.name}: options remain usable with failed storage ${failure}`, async (t) => {
      const runtime = createRuntime(config.url, { runScripts: 'outside-only' });
      t.after(() => runtime.close());
      config.fixture(runtime.document);
      const storage = runtime.window.localStorage;
      storage.setItem(config.stepKey, '2');
      storage.setItem(config.thicknessKey, '100');
      const deny = () => { throw new Error('Storage denied'); };
      if (failure === 'access') {
        Object.defineProperty(runtime.window, 'localStorage', { get: deny });
      } else {
        const prototype = Object.getPrototypeOf(storage);
        Object.defineProperty(prototype, 'setItem', { value: deny });
        Object.defineProperty(prototype, 'removeItem', { value: deny });
      }
      runInContext(await readFile(new URL(`../../dist/${config.file}-volume-slider.user.js`, import.meta.url), 'utf8'), runtime.dom.getInternalVMContext());
      runtime.document.getElementById('tm-volume-options-button').click();
      const popup = runtime.document.getElementById('tm-volume-options-popup');
      popup.querySelector('#tm-volume-options-step-10').click();
      showAppearance(popup);
      popup.querySelector('#tm-volume-options-appearance-classic').click();
      assert.equal(popup.querySelector('#tm-volume-options-step-10').getAttribute('aria-checked'), 'true');
      assert.equal(runtime.document.getElementById('tm-volume-slider-overlay').dataset.tmAppearance, 'classic');
      popup.querySelector('#tm-volume-options-thickness-section button').click();
      assert.equal(popup.querySelector('#tm-volume-options-thickness-section input').value, '75');

      selectMode(popup, 'off');
      assert.equal(runtime.document.getElementById('tm-volume-slider-overlay'), null);
      selectMode(popup, 'on');
      const slider = runtime.document.getElementById('tm-volume-slider-range');
      assert.equal(slider.dataset.tmVolumeStep, '10');
      assert.equal(runtime.document.getElementById('tm-volume-slider-overlay').dataset.tmAppearance, 'classic');
      const before = Number(slider.value);
      runtime.document.querySelector('.tm-volume-icon-cell').dispatchEvent(new runtime.window.WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }));
      assert.equal(Number(slider.value), Math.min(100, (Math.floor(before / 10) + 1) * 10));
      if (failure === 'writes') {
        assert.equal(storage.getItem(config.stepKey), '2', 'session choices override stale saved values');
        assert.equal(storage.getItem(config.thicknessKey), '100', 'failed resets do not restore stale saved values');
      }
    });
  }
}

async function openOptions(config, mode = 'on', location = 'controls', setup = () => {}) {
  const runtime=createRuntime(config.url,{runScripts:'outside-only'});
  config.fixture(runtime.document);
  runtime.window.localStorage.setItem(config.modeKey, mode);
  runtime.window.localStorage.setItem(config.locationKey, location);
  setup(runtime.window.localStorage);
  runtime.window.eval(await readFile(new URL(`../../dist/${config.file}-volume-slider.user.js`,import.meta.url),'utf8'));
  const button=runtime.document.getElementById('tm-volume-options-button');
  button.focus(); button.click();
  const popup=runtime.document.getElementById('tm-volume-options-popup');
  return { runtime, button, popup };
}

function waitForTimers(runtime) {
  return new Promise((resolve)=>runtime.window.setTimeout(resolve,0));
}

async function trackedOptions(config, t) {
  const runtime = createRuntime(config.url, { runScripts: 'outside-only' });
  t.after(() => runtime.close());
  config.fixture(runtime.document);
  runtime.window.localStorage.setItem(config.locationKey, 'video');
  runInContext(await readFile(new URL(`../../dist/${config.file}-volume-slider.user.js`, import.meta.url), 'utf8'), runtime.dom.getInternalVMContext());
  await waitForTimers(runtime);
  const releaseEvents = ['pointerup', 'pointercancel', 'mouseup', 'touchend', 'touchcancel'];
  const listeners = [];
  for (const target of [runtime.document, runtime.window]) {
    const add = target.addEventListener.bind(target);
    const remove = target.removeEventListener.bind(target);
    const active = new Map(releaseEvents.map(type => [type, new Set()]));
    listeners.push(active);
    target.addEventListener = (type, handler, options) => {
      active.get(type)?.add(handler);
      return add(type, handler, options);
    };
    target.removeEventListener = (type, handler, options) => {
      active.get(type)?.delete(handler);
      return remove(type, handler, options);
    };
  }
  const listenerCount = () => listeners.reduce((sum, active) => sum + [...active.values()].reduce((count, set) => count + set.size, 0), 0);
  const open = () => {
    runtime.document.getElementById('tm-volume-options-button').click();
    return runtime.document.getElementById('tm-volume-options-popup');
  };
  const close = () => runtime.document.dispatchEvent(new runtime.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  return { runtime, listenerCount, open, close };
}

for (const config of platforms) test(`${config.name}: replacing idle options popups does not accumulate release listeners`, async (t) => {
  const { runtime, listenerCount, open, close } = await trackedOptions(config, t);
  for (let index = 0; index < 3; index++) {
    const popup = open();
    assert.equal(listenerCount(), 0, 'idle options need no page-level release listeners');
    showAppearance(popup);
    const size = popup.querySelector('#tm-volume-options-size-section input');
    const overlay = runtime.document.getElementById('tm-volume-slider-overlay');
    size.dispatchEvent(new runtime.window.Event('pointerdown', { bubbles: true }));
    assert.equal(overlay.dataset.tmOptionsPreview, 'size', 'size drag starts an expanded preview');
    assert.ok(listenerCount() > 0, 'active size preview listens for release');
    runtime.window.dispatchEvent(new runtime.window.Event('pointerup'));
    assert.equal(listenerCount(), 0, 'releasing size preview cleans up listeners');
    assert.equal(overlay.dataset.tmOptionsPreview, undefined);
    close();
    popup.remove();
  }
});

for (const config of platforms) test(`${config.name}: active preview listeners are released on completion, close, and replacement`, async (t) => {
  const { runtime, listenerCount, open, close } = await trackedOptions(config, t);
  let popup = open();
  const overlay = runtime.document.getElementById('tm-volume-slider-overlay');
  const start = () => {
    showAppearance(popup);
    const slider = popup.querySelector('#tm-volume-options-thickness-section input');
    slider.dispatchEvent(new runtime.window.Event('pointerdown', { bubbles: true }));
    assert.equal(overlay.dataset.tmOptionsPreview, 'thickness');
    const count = listenerCount();
    assert.ok(count > 0, 'preview listens for release outside the slider');
    slider.dispatchEvent(new runtime.window.MouseEvent('mousedown', { bubbles: true, button: 0 }));
    assert.equal(listenerCount(), count, 'compatibility events do not duplicate listeners');
  };
  for (const type of ['pointerup', 'pointercancel', 'mouseup', 'touchend', 'touchcancel']) {
    start();
    runtime.window.dispatchEvent(new runtime.window.Event(type));
    assert.equal(listenerCount(), 0);
    assert.equal(overlay.dataset.tmOptionsPreview, undefined);
  }
  start();
  close();
  assert.equal(listenerCount(), 0, 'closing options ends an active preview');
  assert.equal(overlay.dataset.tmOptionsPreview, undefined);
  popup = open();
  start();
  popup.remove();
  popup = open();
  assert.equal(listenerCount(), 0, 'rebuilding options disposes the previous preview');
  assert.equal(overlay.dataset.tmOptionsPreview, undefined);
  close();
  assert.equal(popup.hidden, true, 'Escape targets the replacement popup');
});

function hideAndRevealControls(runtime, config) {
  if (config.file === 'youtube') {
    const player=runtime.document.getElementById('movie_player');
    player.classList.add('ytp-autohide');
    return waitForTimers(runtime).then(()=>{
      player.classList.remove('ytp-autohide','ytp-hide-controls');
      return waitForTimers(runtime);
    });
  }
  const controls=runtime.document.querySelector('[data-a-target="player-controls"]');
  controls.setAttribute('data-a-visible','false');
  controls.setAttribute('aria-hidden','true');
  return waitForTimers(runtime).then(()=>{
    controls.setAttribute('data-a-visible','true');
    controls.setAttribute('aria-hidden','false');
    return waitForTimers(runtime);
  });
}

for (const config of platforms) test(`${config.name}: options dialog contains focus and restores it on Escape`,async()=>{
  const {runtime,button,popup}=await openOptions(config);
  assert.equal(popup.hidden,false); assert.equal(popup.contains(runtime.document.activeElement),true);
  assert.equal(runtime.document.activeElement,popup,'opening focuses the dialog without selecting a setting');
  runtime.document.dispatchEvent(new runtime.window.KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true}));
  assert.equal(runtime.document.activeElement.id,'tm-volume-options-mode','Tab enters the first setting');

  const hiddenOpacity=popup.querySelector('#tm-volume-options-opacity-section');
  assert.equal(hiddenOpacity.style.display,'none');
  const hiddenSize=popup.querySelector('#tm-volume-options-size-section');
  assert.equal(hiddenSize.style.display,'none');
  const thicknessSection=popup.querySelector('#tm-volume-options-thickness-section');
  assert.equal(thicknessSection.style.display,'');
  assert.equal(popup.querySelectorAll('button').length,popup.querySelectorAll('button > .tm-volume-options-button-label').length);
  assert.equal(popup.querySelector('#tm-volume-options-mode option[value="replace-native"]')?.textContent,'Replace native');
  assert.equal(popup.querySelector('#tm-volume-options-thickness-section .tm-volume-options-opacity-reset .tm-volume-options-button-label')?.textContent,'Reset');
  assert.equal(popup.querySelector('#tm-volume-options-appearance-new')?.getAttribute('aria-checked'),'true');
  assert.equal(popup.querySelector('#tm-volume-options-appearance-classic')?.getAttribute('aria-checked'),'false');
  const lastVisible=popup.querySelector('#tm-volume-options-always-expanded');
  lastVisible.focus();
  const forward=new runtime.window.KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true});
  runtime.document.dispatchEvent(forward);
  assert.equal(forward.defaultPrevented,true);
  assert.equal(runtime.document.activeElement.id,'tm-volume-options-mode');

  const backward=new runtime.window.KeyboardEvent('keydown',{key:'Tab',shiftKey:true,bubbles:true,cancelable:true});
  runtime.document.dispatchEvent(backward);
  assert.equal(backward.defaultPrevented,true);
  assert.equal(runtime.document.activeElement,lastVisible);

  runtime.document.dispatchEvent(new runtime.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
  assert.equal(popup.hidden,true); assert.equal(runtime.document.activeElement,button);
  runtime.close();
});

for (const config of platforms) test(`${config.name}: icon style option switches between new and classic`,async()=>{
  const {runtime,popup}=await openOptions(config);
  showAppearance(popup);
  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  const classic=popup.querySelector('#tm-volume-options-appearance-classic');
  const modern=popup.querySelector('#tm-volume-options-appearance-new');
  assert.equal(overlay.dataset.tmAppearance,'new');
  assert.equal(runtime.window.localStorage.getItem(config.appearanceKey),null);

  classic.click();
  assert.equal(runtime.window.localStorage.getItem(config.appearanceKey),'classic');
  assert.equal(overlay.dataset.tmAppearance,'classic');
  assert.equal(classic.getAttribute('aria-checked'),'true');
  assert.equal(modern.getAttribute('aria-checked'),'false');

  modern.click();
  assert.equal(runtime.window.localStorage.getItem(config.appearanceKey),'new');
  assert.equal(overlay.dataset.tmAppearance,'new');
  assert.equal(modern.getAttribute('aria-checked'),'true');
  assert.equal(classic.getAttribute('aria-checked'),'false');
  runtime.close();
});

for (const config of platforms) test(`${config.name}: adjustment step updates interaction granularity and adaptive ticks`,async()=>{
  const {runtime,popup}=await openOptions(config);
  const slider=runtime.document.getElementById('tm-volume-slider-range');
  const ticks=()=>Array.from(runtime.document.querySelectorAll('.tm-slider-tick'));
  const selectStep=(step)=>popup.querySelector(`#tm-volume-options-step-${step}`).click();

  assert.equal(popup.querySelector('#tm-volume-options-step-1').getAttribute('aria-checked'),'true');
  assert.equal(slider.step,'1');
  assert.equal(slider.dataset.tmVolumeStep,'1');
  assert.deepEqual(ticks().map(tick=>Number(tick.dataset.tmTickPct)),[10,20,30,40,50,60,70,80,90]);

  selectStep(2);
  assert.equal(runtime.window.localStorage.getItem(config.stepKey),'2');
  assert.equal(slider.step,'1');
  assert.equal(slider.dataset.tmVolumeStep,'2');
  assert.deepEqual(ticks().map(tick=>Number(tick.dataset.tmTickPct)),Array.from({length:49},(_,index)=>(index+1)*2));
  assert.deepEqual(ticks().filter(tick=>tick.classList.contains('tm-slider-tick-major')).map(tick=>Number(tick.dataset.tmTickPct)),[10,20,30,40,50,60,70,80,90]);

  selectStep(5);
  assert.equal(slider.step,'1');
  assert.equal(slider.dataset.tmVolumeStep,'5');
  assert.equal(ticks().length,19);
  assert.deepEqual(ticks().filter(tick=>tick.classList.contains('tm-slider-tick-major')).map(tick=>Number(tick.dataset.tmTickPct)),[10,20,30,40,50,60,70,80,90]);

  selectStep(10);
  assert.equal(slider.step,'1');
  assert.equal(slider.dataset.tmVolumeStep,'10');
  assert.equal(ticks().length,9);
  assert.equal(ticks().every(tick=>tick.classList.contains('tm-slider-tick-major')),true);
  runtime.close();
});

for (const config of platforms) test(`${config.name}: legacy snap-to-five preference migrates when a step is selected`,async()=>{
  const {runtime,popup}=await openOptions(config,'on','controls',storage=>{
    storage.setItem(config.legacySnapKey,'true');
  });
  assert.equal(popup.querySelector('#tm-volume-options-step-5').getAttribute('aria-checked'),'true');
  popup.querySelector('#tm-volume-options-step-2').click();
  assert.equal(runtime.window.localStorage.getItem(config.stepKey),'2');
  assert.equal(runtime.window.localStorage.getItem(config.legacySnapKey),null);
  runtime.close();
});

test('YouTube: native settings click is not swallowed while volume options are open',async()=>{
  const {runtime,popup}=await openOptions(platforms[0]);
  const settingsButton=runtime.document.querySelector('.ytp-settings-button');
  let nativeHandlerSawOptionsOpen=false;
  runtime.document.addEventListener('click',(event)=>{
    if(event.target===settingsButton) nativeHandlerSawOptionsOpen=!popup.hidden;
  });

  settingsButton.click();

  assert.equal(nativeHandlerSawOptionsOpen,true);
  await waitForTimers(runtime);
  assert.equal(popup.hidden,true);
  runtime.close();
});

test('YouTube: volume options stay open after closing native settings',async()=>{
  const config=platforms[0];
  const runtime=createRuntime(config.url,{runScripts:'outside-only'});
  const {player}=config.fixture(runtime.document);
  runtime.window.localStorage.setItem(config.modeKey,'on');
  runtime.window.localStorage.setItem(config.locationKey,'controls');

  const nativeMenu=runtime.document.createElement('div');
  nativeMenu.className='ytp-settings-menu';
  nativeMenu.style.display='block';
  Object.defineProperty(nativeMenu,'offsetParent',{value:player});
  player.appendChild(nativeMenu);

  const settingsButton=runtime.document.querySelector('.ytp-settings-button');
  settingsButton.addEventListener('click',()=>{
    nativeMenu.style.display='none';
  });

  runtime.window.eval(await readFile(new URL('../../dist/youtube-volume-slider.user.js',import.meta.url),'utf8'));
  runtime.document.getElementById('tm-volume-options-button').click();

  const popup=runtime.document.getElementById('tm-volume-options-popup');
  assert.equal(nativeMenu.style.display,'none');
  assert.equal(popup.hidden,false);
  await waitForTimers(runtime);
  assert.equal(popup.hidden,false);
  runtime.close();
});

test('Twitch: native settings click is not swallowed while volume options are open',async()=>{
  const {runtime,popup}=await openOptions(platforms[1]);
  const settingsButton=runtime.document.querySelector('[data-a-target="player-settings-button"]');
  let nativeHandlerSawOptionsOpen=false;
  runtime.document.addEventListener('click',(event)=>{
    if(event.target===settingsButton) nativeHandlerSawOptionsOpen=!popup.hidden;
  });

  settingsButton.click();

  assert.equal(nativeHandlerSawOptionsOpen,true);
  await waitForTimers(runtime);
  assert.equal(popup.hidden,true);
  runtime.close();
});

for (const config of platforms) test(`${config.name}: bar thickness option updates only the visual track`,async()=>{
  const {runtime,popup}=await openOptions(config);
  showAppearance(popup);
  const slider=popup.querySelector('#tm-volume-options-thickness-section input[type="range"]');
  assert.equal(slider.value,'75');
  slider.value='125';
  slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  const row=runtime.document.querySelector('.tm-volume-slider-row');
  const volumeSlider=runtime.document.getElementById('tm-volume-slider-range');
  assert.equal(runtime.window.localStorage.getItem(config.thicknessKey),'125');
  assert.equal(overlay.style.getPropertyValue('--tm-visual-track-h'),'13.75px');
  assert.equal(overlay.style.getPropertyValue('--tm-thumb-size'),'27.50px');
  assert.equal(row.style.getPropertyValue('--tm-visual-track-h'),'13.75px');
  assert.equal(row.style.getPropertyValue('--tm-thumb-size'),'27.50px');
  assert.equal(volumeSlider.style.height,'');
  runtime.close();
});

for (const config of platforms) test(`${config.name}: thickness drag previews expansion only when not always expanded`,async()=>{
  const {runtime,popup}=await openOptions(config);
  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  showAppearance(popup);
  const slider=popup.querySelector('#tm-volume-options-thickness-section input[type="range"]');
  assert.equal(overlay.classList.contains('tm-collapsed'),true);

  slider.dispatchEvent(new runtime.window.Event('pointerdown',{bubbles:true}));
  assert.equal(overlay.classList.contains('tm-expanded'),true);
  runtime.window.dispatchEvent(new runtime.window.Event('pointerup'));
  await waitForTimers(runtime);
  assert.equal(overlay.classList.contains('tm-collapsed'),true);
  runtime.close();
});

for (const config of platforms) test(`${config.name}: thickness hold ignores transient blur after controls reveal`,async()=>{
  const {runtime,popup}=await openOptions(config,'on','video');
  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  showAppearance(popup);
  const slider=popup.querySelector('#tm-volume-options-thickness-section input[type="range"]');
  const reset=popup.querySelector('#tm-volume-options-thickness-section button');
  await hideAndRevealControls(runtime, config);
  assert.equal(overlay.classList.contains('tm-collapsed'),true);

  slider.dispatchEvent(new runtime.window.Event('pointerdown',{bubbles:true}));
  assert.equal(overlay.classList.contains('tm-expanded'),true);
  runtime.window.dispatchEvent(new runtime.window.Event('blur'));
  assert.equal(overlay.classList.contains('tm-expanded'),true);
  slider.dispatchEvent(new runtime.window.FocusEvent('blur',{relatedTarget:reset}));
  assert.equal(overlay.classList.contains('tm-expanded'),true);

  runtime.window.dispatchEvent(new runtime.window.Event('pointerup'));
  await waitForTimers(runtime);
  assert.equal(overlay.classList.contains('tm-collapsed'),true);
  runtime.close();
});

for (const config of platforms) test(`${config.name}: thickness blur ends preview when focus leaves options`,async()=>{
  const {runtime,popup}=await openOptions(config,'on','video');
  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  showAppearance(popup);
  const slider=popup.querySelector('#tm-volume-options-thickness-section input[type="range"]');
  const outside=runtime.document.createElement('button');
  runtime.document.body.appendChild(outside);

  slider.dispatchEvent(new runtime.window.Event('pointerdown',{bubbles:true}));
  assert.equal(overlay.classList.contains('tm-expanded'),true);
  slider.dispatchEvent(new runtime.window.FocusEvent('blur',{relatedTarget:outside}));
  await waitForTimers(runtime);
  assert.equal(overlay.classList.contains('tm-collapsed'),true);
  runtime.close();
});

for (const config of platforms) test(`${config.name}: thickness drag preview works on the first hold when overlay is recreated`,async()=>{
  const {runtime,popup}=await openOptions(config);
  const originalOverlay=runtime.document.getElementById('tm-volume-slider-overlay');
  showAppearance(popup);
  const slider=popup.querySelector('#tm-volume-options-thickness-section input[type="range"]');
  originalOverlay.remove();

  slider.dispatchEvent(new runtime.window.Event('pointerdown',{bubbles:true}));
  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  assert.ok(overlay);
  assert.equal(overlay.classList.contains('tm-expanded'),true);
  runtime.window.dispatchEvent(new runtime.window.Event('pointerup'));
  await waitForTimers(runtime);
  assert.equal(overlay.classList.contains('tm-collapsed'),true);
  runtime.close();
});

for (const config of platforms) test(`${config.name}: thickness drag does not collapse always-expanded slider`,async()=>{
  const {runtime,popup}=await openOptions(config,'on','controls',(storage)=>storage.setItem(config.expandedKey,'true'));
  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  showAppearance(popup);
  const slider=popup.querySelector('#tm-volume-options-thickness-section input[type="range"]');
  assert.equal(overlay.classList.contains('tm-expanded'),true);

  slider.dispatchEvent(new runtime.window.Event('pointerdown',{bubbles:true}));
  assert.equal(overlay.classList.contains('tm-expanded'),true);
  runtime.window.dispatchEvent(new runtime.window.Event('pointerup'));
  await waitForTimers(runtime);
  assert.equal(overlay.classList.contains('tm-expanded'),true);
  runtime.close();
});

for (const config of platforms) test(`${config.name}: on-video opacity drags preview idle and active states`,async()=>{
  const {runtime,popup}=await openOptions(config,'on','video',(storage)=>storage.setItem(config.expandedKey,'true'));
  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  showAppearance(popup);
  const [idleSlider, activeSlider]=popup.querySelectorAll('#tm-volume-options-opacity-section input[type="range"]');
  assert.equal(overlay.classList.contains('tm-expanded'),true);

  idleSlider.dispatchEvent(new runtime.window.Event('pointerdown',{bubbles:true}));
  assert.equal(overlay.classList.contains('tm-collapsed'),true);
  runtime.window.dispatchEvent(new runtime.window.Event('pointerup'));
  assert.equal(overlay.classList.contains('tm-expanded'),true);

  popup.querySelector('#tm-volume-options-tab-general').click();
  runtime.document.getElementById('tm-volume-options-always-expanded').click();
  showAppearance(popup);
  await waitForTimers(runtime);
  assert.equal(overlay.classList.contains('tm-collapsed'),true);

  activeSlider.dispatchEvent(new runtime.window.Event('pointerdown',{bubbles:true}));
  assert.equal(overlay.classList.contains('tm-expanded'),true);
  runtime.window.dispatchEvent(new runtime.window.Event('pointerup'));
  await waitForTimers(runtime);
  assert.equal(overlay.classList.contains('tm-collapsed'),true);
  runtime.close();
});

for (const config of platforms) test(`${config.name}: on-video size option is active only for video placement`,async()=>{
  const {runtime,popup}=await openOptions(config,'on','video');
  showAppearance(popup);
  const opacitySection=popup.querySelector('#tm-volume-options-opacity-section');
  const sizeSection=popup.querySelector('#tm-volume-options-size-section');
  assert.equal(opacitySection.style.display,'');
  assert.equal(sizeSection.style.display,'');

  const slider=popup.querySelector('#tm-volume-options-size-section input[type="range"]');
  assert.equal(slider.value,'100');
  slider.value='150';
  slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
  assert.equal(runtime.window.localStorage.getItem(config.sizeKey),'150');
  assert.equal(runtime.document.getElementById('tm-volume-slider-overlay').style.getPropertyValue('--tm-overlay-scale'),'1.5');

  popup.querySelector('#tm-volume-options-tab-general').click();
  const location=popup.querySelector('#tm-volume-options-location-video');
  location.click();
  assert.equal(sizeSection.style.display,'none');
  assert.equal(runtime.document.getElementById('tm-volume-slider-overlay').style.getPropertyValue('--tm-overlay-scale'),'1');
  runtime.close();
});

for (const config of platforms) test(`${config.name}: tabs hide inactive controls and wrap keyboard selection`, async (t) => {
  const {runtime,popup}=await openOptions(config,'off');
  t.after(()=>runtime.close());
  assert.equal(runtime.document.activeElement.id,'tm-volume-options-popup');
  const tabs=[...popup.querySelectorAll('[role="tab"]')];
  const panels=[...popup.querySelectorAll('[role="tabpanel"]')];
  assert.deepEqual(tabs.map(tab=>tab.tabIndex),[0,-1]);
  assert.deepEqual(panels.map(panel=>panel.hidden),[false,true]);
  for (const [index,key,next] of [[0,'ArrowLeft',1],[1,'ArrowRight',0],[0,'End',1],[1,'Home',0]]) {
    const event=new runtime.window.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true});
    tabs[index].dispatchEvent(event);
    assert.equal(event.defaultPrevented,true);
    assert.equal(runtime.document.activeElement,tabs[next]);
    assert.deepEqual(panels.map(panel=>panel.hidden),[next!==0,next!==1]);
    assert.equal(tabs[next].getAttribute('aria-selected'),'true');
    assert.equal(tabs[next].getAttribute('aria-controls'),panels[next].id);
  }
  const one=popup.querySelector('#tm-volume-options-step-1');
  const two=popup.querySelector('#tm-volume-options-step-2');
  one.dispatchEvent(new runtime.window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));
  assert.equal(runtime.document.activeElement,two);
  assert.equal(two.getAttribute('aria-checked'),'true');
  assert.deepEqual([one.tabIndex,two.tabIndex],[-1,0]);
});

for (const config of platforms) test(`${config.name}: changing tabs ends a held preview and resets scroll`, async (t) => {
  const {runtime,listenerCount,open}=await trackedOptions(config,t);
  const popup=open();
  showAppearance(popup);
  popup.querySelector('#tm-volume-options-thickness-section input').dispatchEvent(new runtime.window.Event('pointerdown',{bubbles:true}));
  assert.ok(listenerCount()>0);
  popup.querySelector('.tm-volume-options-body').scrollTop=100;
  popup.querySelector('#tm-volume-options-tab-general').click();
  assert.equal(listenerCount(),0);
  assert.equal(runtime.document.getElementById('tm-volume-slider-overlay').dataset.tmOptionsPreview,undefined);
  assert.equal(popup.querySelector('.tm-volume-options-body').scrollTop,0);
});

for (const config of platforms) test(`${config.name}: boost quiet audio option appears only while normalization is enabled and persists`, async (t) => {
  const { runtime, popup } = await openOptions(config);
  t.after(() => runtime.close());
  const boostKey = config.file === 'youtube' ? 'tm-yt-volume-slider-normalization-boost' : 'tm-twitch-volume-slider-normalization-boost';
  const norm = popup.querySelector('#tm-volume-options-normalization');
  const boost = popup.querySelector('#tm-volume-options-normalization-boost');
  assert.equal(boost.hidden, true);
  assert.equal(boost.getAttribute('aria-checked'), 'true');
  norm.click();
  assert.equal(boost.hidden, false);
  boost.click();
  assert.equal(boost.getAttribute('aria-checked'), 'false');
  assert.equal(runtime.window.localStorage.getItem(boostKey), 'false');
  norm.click();
  assert.equal(boost.hidden, true);
});
