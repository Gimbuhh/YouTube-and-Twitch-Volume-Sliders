import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRuntime } from '../helpers/runtime.js';
import { twitchFixture, youtubeFixture } from '../helpers/fixtures.js';
import { mockAudioCapture } from '../helpers/audio.js';

const platforms = [
  { name:'YouTube', file:'youtube', url:'https://www.youtube.com/watch?v=test', fixture:youtubeFixture, volumeKey:'tm-yt-volume', muteKey:'tm-yt-muted', modeKey:'tm-yt-volume-slider-mode', locationKey:'tm-yt-volume-slider-location', expandedKey:'tm-yt-volume-slider-always-expanded', stepKey:'tm-yt-volume-slider-step', appearanceKey:'tm-yt-volume-slider-appearance' },
  { name:'Twitch', file:'twitch', url:'https://www.twitch.tv/test', fixture:twitchFixture, volumeKey:'tm-twitch-volume', muteKey:'tm-twitch-muted', modeKey:'tm-twitch-volume-slider-mode', locationKey:'tm-twitch-volume-slider-location', expandedKey:'tm-twitch-volume-slider-always-expanded', stepKey:'tm-twitch-volume-slider-step', appearanceKey:'tm-twitch-volume-slider-appearance' }
];

const waitForTimers = (runtime, delay = 0) => new Promise(resolve=>runtime.window.setTimeout(resolve,delay));

async function startBuiltArtifact(config) {
  const runtime=createRuntime(config.url,{runScripts:'outside-only'});
  const source=await readFile(new URL(`../../dist/${config.file}-volume-slider.user.js`,import.meta.url),'utf8');
  runtime.window.eval(source);
  return runtime;
}

async function loadPlatform(config, setup = () => {}) {
  const runtime=createRuntime(config.url,{runScripts:'outside-only'});
  const fixture=config.fixture(runtime.document);
  setup(runtime,fixture);
  const source=await readFile(new URL(`../../dist/${config.file}-volume-slider.user.js`,import.meta.url),'utf8');
  runtime.window.eval(source);
  await waitForTimers(runtime);
  return {runtime,fixture};
}

function addYouTubeVideoToEarlyControls(runtime) {
  const player=runtime.document.getElementById('movie_player');
  const video=runtime.document.createElement('video');
  video.className='html5-main-video';
  let volume=50, muted=false;
  Object.assign(player,{getVolume:()=>volume,setVolume:v=>{volume=v;},isMuted:()=>muted,mute:()=>{muted=true;},unMute:()=>{muted=false;}});
  player.insertBefore(video,player.firstChild);
}

for (const config of platforms) test(`${config.name}: replacement uses the native slot despite a retired custom placement preference`, async t => {
  const {runtime}=await loadPlatform(config,(current,fixture)=>{
    current.window.localStorage.setItem(config.modeKey,'replace-native');
    current.window.localStorage.setItem(config.modeKey.replace('-mode','-replace-placement'),'custom');
    if (config.file==='twitch') {
      const mute=current.document.createElement('button');
      mute.dataset.aTarget='player-mute-unmute-button';
      fixture.player.querySelector('[data-a-target="player-volume-slider"]').appendChild(mute);
    }
  });
  t.after(()=>runtime.close());
  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  const native=runtime.document.querySelector(config.file==='youtube'?'.ytp-volume-area':'[data-a-target="player-volume-slider"]');
  assert.equal(overlay.nextElementSibling,native,'replacement occupies the original volume slot');
  assert.equal(runtime.window.getComputedStyle(native).display,'none');
  runtime.document.getElementById('tm-volume-options-button').click();
  const popup=runtime.document.getElementById('tm-volume-options-popup');
  assert.equal(popup.querySelector('[id^="tm-volume-options-placement"]'),null);
  const onVideo=popup.querySelector('#tm-volume-options-location-video');
  onVideo.click();
  assert.equal(overlay.parentElement,overlay._tmVolumeVideo.parentElement,'Show on video still works');
  onVideo.click();
  assert.equal(overlay.nextElementSibling,native,'returning to controls uses the native position');
});

function addTwitchVideoToEarlyControls(runtime) {
  const player=runtime.document.querySelector('.video-player');
  const video=runtime.document.createElement('video');
  let volume=.5, muted=false;
  player._tmPlayerApi={getVolume:()=>volume,setVolume:v=>{volume=v;},isMuted:()=>muted,setMuted:v=>{muted=v;}};
  player.__reactFiber$test={return:{memoizedProps:{mediaPlayerInstance:player._tmPlayerApi},return:null}};
  player.insertBefore(video,player.firstChild);
}

test('YouTube: replace-native guard hides native volume areas as soon as they appear',async()=>{
  const config=platforms[0];
  const {runtime}=await loadPlatform(config,current=>{
    current.window.localStorage.setItem(config.modeKey,'replace-native');
  });
  assert.ok(runtime.document.documentElement.classList.contains('tm-yt-volume-native-replacement-active'));

  const lateNativeArea=runtime.document.createElement('div');
  lateNativeArea.className='ytp-volume-area';
  runtime.document.body.appendChild(lateNativeArea);
  assert.equal(runtime.window.getComputedStyle(lateNativeArea).display,'none');
  runtime.close();
});

test('YouTube: replace-native guard activates at navigation start before the watch URL changes',async()=>{
  const config=platforms[0];
  const runtime=createRuntime('https://www.youtube.com/',{runScripts:'outside-only'});
  const fixture=config.fixture(runtime.document);
  const nativeArea=fixture.player.querySelector('.ytp-volume-area');
  runtime.window.localStorage.setItem(config.modeKey,'replace-native');
  const source=await readFile(new URL('../../dist/youtube-volume-slider.user.js',import.meta.url),'utf8');
  runtime.window.eval(source);
  await waitForTimers(runtime);

  assert.equal(runtime.document.documentElement.classList.contains('tm-yt-volume-native-replacement-active'),false);
  assert.equal(runtime.document.getElementById('tm-volume-slider-overlay'),null);

  runtime.window.dispatchEvent(new runtime.window.CustomEvent('yt-navigate-start'));

  assert.equal(runtime.document.documentElement.classList.contains('tm-yt-volume-native-replacement-active'),true);
  assert.equal(runtime.window.getComputedStyle(nativeArea).display,'none');
  assert.equal(runtime.document.getElementById('tm-volume-slider-overlay'),null);

  runtime.window.dispatchEvent(new runtime.window.CustomEvent('yt-navigate-finish'));
  assert.equal(runtime.document.documentElement.classList.contains('tm-yt-volume-native-replacement-active'),false);

  runtime.window.dispatchEvent(new runtime.window.CustomEvent('yt-navigate-start'));
  runtime.window.history.pushState({},'', '/watch?v=next');
  runtime.window.dispatchEvent(new runtime.window.CustomEvent('yt-navigate-finish'));
  assert.equal(runtime.document.documentElement.classList.contains('tm-yt-volume-native-replacement-active'),true);
  runtime.close();
});

test('YouTube: navigation completion mounts the custom control without the reattach delay',async()=>{
  const config=platforms[0];
  const runtime=createRuntime('https://www.youtube.com/',{runScripts:'outside-only'});
  const fixture=config.fixture(runtime.document);
  runtime.window.localStorage.setItem(config.modeKey,'replace-native');
  const source=await readFile(new URL('../../dist/youtube-volume-slider.user.js',import.meta.url),'utf8');
  runtime.window.eval(source);
  await waitForTimers(runtime);

  assert.equal(runtime.document.getElementById('tm-volume-slider-overlay'),null);
  runtime.window.dispatchEvent(new runtime.window.CustomEvent('yt-navigate-start'));
  runtime.window.history.pushState({},'', '/watch?v=next');
  runtime.window.dispatchEvent(new runtime.window.CustomEvent('yt-navigate-finish'));

  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  assert.ok(overlay);
  assert.equal(overlay._tmVolumeVideo,fixture.video);
  runtime.close();
});

test('YouTube: navigation completion immediately rebinds a replaced video',async()=>{
  const config=platforms[0];
  const {runtime,fixture}=await loadPlatform(config,current=>{
    current.window.localStorage.setItem(config.modeKey,'replace-native');
  });
  const firstOverlay=runtime.document.getElementById('tm-volume-slider-overlay');
  const secondVideo=runtime.document.createElement('video');
  secondVideo.className='html5-main-video';
  fixture.video.replaceWith(secondVideo);

  runtime.window.dispatchEvent(new runtime.window.CustomEvent('yt-navigate-start'));
  runtime.window.history.pushState({},'', '/watch?v=next');
  runtime.window.dispatchEvent(new runtime.window.CustomEvent('yt-navigate-finish'));

  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  assert.notEqual(overlay,firstOverlay);
  assert.equal(overlay._tmVolumeVideo,secondVideo);
  assert.equal(runtime.document.querySelectorAll('#tm-volume-slider-overlay').length,1);
  runtime.close();
});

test('YouTube: document-start bootstrap mounts the slider when the player arrives',async()=>{
  const config=platforms[0];
  const runtime=createRuntime(config.url,{runScripts:'outside-only'});
  runtime.window.localStorage.setItem(config.modeKey,'replace-native');
  const source=await readFile(new URL(`../../dist/${config.file}-volume-slider.user.js`,import.meta.url),'utf8');
  runtime.window.eval(source);
  assert.equal(runtime.document.getElementById('tm-volume-slider-overlay'),null);

  const fixture=config.fixture(runtime.document);
  fixture.player.hideControls=()=>fixture.player.classList.add('ytp-autohide');
  await waitForTimers(runtime,60);

  assert.ok(runtime.document.getElementById('tm-volume-slider-overlay'));
  assert.ok(runtime.document.getElementById('tm-volume-options-button'));
  assert.equal(runtime.window.getComputedStyle(fixture.player.querySelector('.ytp-volume-area')).display,'none');
  runtime.close();
});

test('YouTube: always-expanded slider starts expanded when inserted',async()=>{
  const config=platforms[0];
  const runtime=createRuntime(config.url,{runScripts:'outside-only'});
  config.fixture(runtime.document);
  runtime.window.localStorage.setItem(config.expandedKey,'true');

  const appendRecords=[];
  const originalAppendChild=runtime.window.Element.prototype.appendChild;
  runtime.window.Element.prototype.appendChild=function(child){
    if(child?.id==='tm-volume-slider-overlay'){
      appendRecords.push({className:child.className,width:child.style.width});
    }
    return originalAppendChild.call(this,child);
  };

  try{
    const source=await readFile(new URL(`../../dist/${config.file}-volume-slider.user.js`,import.meta.url),'utf8');
    runtime.window.eval(source);
    await waitForTimers(runtime);

    assert.ok(appendRecords.length>0);
    assert.match(appendRecords[0].className,/\btm-expanded\b/);
    assert.doesNotMatch(appendRecords[0].className,/\btm-collapsed\b/);
    assert.equal(appendRecords[0].width,'var(--tm-pill-expanded-width)');
    assert.ok(runtime.document.getElementById('tm-volume-slider-overlay').classList.contains('tm-expanded'));
  } finally {
    runtime.window.Element.prototype.appendChild=originalAppendChild;
    runtime.close();
  }
});

test('YouTube: options button mounts when native controls appear before video',async()=>{
  const config=platforms[0];
  const runtime=await startBuiltArtifact(config);
  assert.equal(runtime.document.getElementById('tm-volume-options-button'),null);

  runtime.document.body.innerHTML = '<div id="movie_player"><div class="ytp-left-controls"><div class="ytp-volume-area"></div></div><div class="ytp-right-controls"><button class="ytp-settings-button"></button></div></div>';
  await waitForTimers(runtime);

  assert.ok(runtime.document.getElementById('tm-volume-options-button'));
  assert.equal(runtime.document.getElementById('tm-volume-slider-overlay'),null);

  addYouTubeVideoToEarlyControls(runtime);
  await waitForTimers(runtime,60);

  assert.ok(runtime.document.getElementById('tm-volume-slider-overlay'));
  runtime.close();
});

test('YouTube: saved mute state restores and icon changes persist',async()=>{
  const config=platforms[0];
  const {runtime,fixture}=await loadPlatform(config,current=>{
    current.window.localStorage.setItem(config.volumeKey,'35');
    current.window.localStorage.setItem(config.muteKey,'true');
  });
  const label=runtime.document.getElementById('tm-volume-slider-value');
  const icon=runtime.document.querySelector('button.tm-volume-icon-cell');
  assert.equal(fixture.state.muted,true);
  assert.equal(label.textContent,'Muted');

  icon.click();
  assert.equal(fixture.state.muted,false);
  assert.equal(runtime.window.localStorage.getItem(config.muteKey),'false');

  icon.click();
  assert.equal(fixture.state.muted,true);
  assert.equal(runtime.window.localStorage.getItem(config.muteKey),'true');
  runtime.close();
});

test('YouTube: native mute volumechange persists mute state',async()=>{
  const config=platforms[0];
  const {runtime,fixture}=await loadPlatform(config,current=>{
    current.window.localStorage.setItem(config.volumeKey,'35');
  });
  fixture.player.mute();
  fixture.video.dispatchEvent(new runtime.window.Event('volumechange'));
  assert.equal(runtime.window.localStorage.getItem(config.muteKey),'true');

  fixture.player.unMute();
  fixture.video.dispatchEvent(new runtime.window.Event('volumechange'));
  assert.equal(runtime.window.localStorage.getItem(config.muteKey),'false');
  runtime.close();
});

test('YouTube: mouse mute interaction does not move focus to the icon',async()=>{
  const config=platforms[0];
  const {runtime}=await loadPlatform(config);
  const icon=runtime.document.querySelector('button.tm-volume-icon-cell');
  runtime.document.body.tabIndex=-1;
  runtime.document.body.focus();
  const mouseDown=new runtime.window.MouseEvent('mousedown',{bubbles:true,cancelable:true});
  icon.dispatchEvent(mouseDown);
  assert.equal(mouseDown.defaultPrevented,true);
  assert.equal(runtime.document.activeElement,runtime.document.body);

  icon.focus();
  assert.equal(runtime.document.activeElement,icon);
  runtime.close();
});

test('YouTube: unsupported routes leave preview videos and native controls untouched',async()=>{
  const config=platforms[0];
  const runtime=createRuntime('https://www.youtube.com/shorts/test',{runScripts:'outside-only'});
  const fixture=config.fixture(runtime.document);
  const nativeArea=fixture.player.querySelector('.ytp-volume-area');
  nativeArea.style.display='inline-flex';
  runtime.window.localStorage.setItem(config.modeKey,'replace-native');
  const source=await readFile(new URL('../../dist/youtube-volume-slider.user.js',import.meta.url),'utf8');
  runtime.window.eval(source); await waitForTimers(runtime,60);
  assert.equal(runtime.document.getElementById('tm-volume-slider-overlay'),null);
  assert.equal(runtime.document.getElementById('tm-volume-options-button'),null);
  assert.equal(nativeArea.style.display,'inline-flex');
  assert.equal(fixture.state.volume,50);
  runtime.close();
});

test('YouTube: one-percent adjustment preserves exact slider input',async()=>{
  const config=platforms[0];
  const {runtime,fixture}=await loadPlatform(config,current=>{
    current.window.localStorage.setItem(config.volumeKey,'52');
    current.window.localStorage.setItem(config.stepKey,'1');
  });
  const slider=runtime.document.getElementById('tm-volume-slider-range');
  slider.value='53';
  slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
  assert.equal(slider.value,'53');
  assert.equal(fixture.state.volume,53);
  runtime.close();
});

for (const config of platforms) test(`${config.name}: selected two-percent step applies to slider and wheel input`,async()=>{
  const {runtime,fixture}=await loadPlatform(config,current=>{
    current.window.localStorage.setItem(config.volumeKey,'53');
    current.window.localStorage.setItem(config.stepKey,'2');
  });
  const slider=runtime.document.getElementById('tm-volume-slider-range');
  const icon=runtime.document.querySelector('.tm-volume-icon-cell');
  const wheelUp=new runtime.window.Event('wheel',{bubbles:true,cancelable:true});
  Object.defineProperty(wheelUp,'deltaY',{value:-100});
  icon.dispatchEvent(wheelUp);
  assert.equal(slider.value,'54');
  assert.equal(fixture.state.volume,config.file==='youtube'?54:.54);

  slider.value='53';
  slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
  assert.equal(slider.value,'54');
  assert.equal(fixture.state.volume,config.file==='youtube'?54:.54);

  const wheelDown=new runtime.window.Event('wheel',{bubbles:true,cancelable:true});
  Object.defineProperty(wheelDown,'deltaY',{value:100});
  icon.dispatchEvent(wheelDown);
  assert.equal(wheelDown.defaultPrevented,true);
  assert.equal(slider.value,'52');
  assert.equal(fixture.state.volume,config.file==='youtube'?52:.52);
  runtime.close();
});

test('YouTube: arrow volume updates remain responsive immediately after slider input',async()=>{
  const config=platforms[0];
  const {runtime,fixture}=await loadPlatform(config,current=>{
    current.window.localStorage.setItem(config.volumeKey,'50');
    current.window.localStorage.setItem(config.stepKey,'10');
  });
  const slider=runtime.document.getElementById('tm-volume-slider-range');
  slider.value='60';
  slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
  assert.equal(fixture.state.volume,60);

  const arrowUp=new runtime.window.KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true});
  slider.dispatchEvent(arrowUp);

  assert.equal(arrowUp.defaultPrevented,true);
  assert.equal(fixture.state.volume,65);
  assert.equal(slider.value,'65');
  assert.equal(runtime.document.getElementById('tm-volume-slider-value').textContent,'65%');
  assert.equal(runtime.document.getElementById('tm-volume-slider-overlay').getAttribute('aria-label'),'Volume 65%');
  runtime.close();
});

test('Twitch: arrow keys use fixed five-percent steps while preserving mute and saved volume',async()=>{
  const config=platforms[1];
  const {runtime,fixture}=await loadPlatform(config,current=>{
    current.window.localStorage.setItem(config.volumeKey,'50');
    current.window.localStorage.setItem(config.muteKey,'true');
    current.window.localStorage.setItem(config.stepKey,'10');
  });
  const slider=runtime.document.getElementById('tm-volume-slider-range');
  const label=runtime.document.getElementById('tm-volume-slider-value');
  for(const [key,expected] of [['ArrowUp',55],['ArrowDown',50]]){
    const event=new runtime.window.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true});
    slider.dispatchEvent(event);
    assert.equal(event.defaultPrevented,true);
    assert.equal(Number(slider.value),expected);
    assert.equal(fixture.state.volume,expected/100);
    assert.equal(fixture.state.muted,true);
    assert.equal(label.textContent,'Muted');
    assert.equal(runtime.window.localStorage.getItem(config.muteKey),'true');
  }
  for(const key of ['ArrowLeft','ArrowRight']){
    const event=new runtime.window.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true});
    slider.dispatchEvent(event);
    assert.equal(event.defaultPrevented,true);
    assert.equal(slider.value,'50');
    assert.equal(fixture.state.volume,.5);
  }
  for(let step=0;step<10;step++){
    slider.dispatchEvent(new runtime.window.KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true}));
  }
  slider.dispatchEvent(new runtime.window.KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true}));
  assert.equal(slider.value,'100');
  await waitForTimers(runtime,180);
  assert.equal(runtime.window.localStorage.getItem(config.volumeKey),'100');
  runtime.close();
});

test('Twitch: startup correction displays the restored volume immediately',async t=>{
  const source=await readFile(new URL('../../dist/twitch-volume-slider.user.js',import.meta.url),'utf8');
  const runtime=createRuntime(platforms[1].url,{runScripts:'outside-only'});
  t.after(()=>runtime.close());
  const fixture=twitchFixture(runtime.document);
  runtime.window.localStorage.setItem(platforms[1].volumeKey,'40');
  runtime.window.eval(source);

  fixture.player._tmPlayerApi.setVolume(.15);
  fixture.video.dispatchEvent(new runtime.window.Event('volumechange'));

  assert.equal(fixture.state.volume,.4);
  assert.equal(runtime.document.getElementById('tm-volume-slider-range').value,'40');
  assert.equal(runtime.document.getElementById('tm-volume-slider-value').textContent,'40%');
});

test('Twitch: replace-native mode restores unmarked player volume resets',async()=>{
  const config=platforms[1];
  let now=10_000;
  const {runtime,fixture}=await loadPlatform(config,current=>{
    current.window.Date.now=()=>now;
    current.window.localStorage.setItem(config.volumeKey,'40');
    current.window.localStorage.setItem(config.modeKey,'replace-native');
  });
  now=20_000;

  fixture.player._tmPlayerApi.setVolume(.15);
  fixture.video.dispatchEvent(new runtime.window.Event('volumechange'));

  assert.equal(fixture.state.volume,.4);
  assert.equal(runtime.document.getElementById('tm-volume-slider-range').value,'40');
  await waitForTimers(runtime,180);
  assert.equal(runtime.window.localStorage.getItem(config.volumeKey),'40');
  runtime.close();
});

test('Twitch: native-visible mode still persists external player volume changes',async()=>{
  const config=platforms[1];
  let now=10_000;
  const {runtime,fixture}=await loadPlatform(config,current=>{
    current.window.Date.now=()=>now;
    current.window.localStorage.setItem(config.volumeKey,'40');
    current.window.localStorage.setItem(config.modeKey,'on');
  });
  now=20_000;

  fixture.player._tmPlayerApi.setVolume(.15);
  fixture.video.dispatchEvent(new runtime.window.Event('volumechange'));

  assert.equal(runtime.document.getElementById('tm-volume-slider-range').value,'15');
  await waitForTimers(runtime,180);
  assert.equal(runtime.window.localStorage.getItem(config.volumeKey),'15');
  runtime.close();
});

test('Twitch: player-level arrows require the player to be the last pressed area',async()=>{
  const config=platforms[1];
  const {runtime,fixture}=await loadPlatform(config,current=>{
    current.window.localStorage.setItem(config.volumeKey,'50');
    current.window.localStorage.setItem(config.stepKey,'5');
  });
  const slider=runtime.document.getElementById('tm-volume-slider-range');
  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  const controls=runtime.document.querySelector('[data-a-target="player-controls"]');
  let keyboardHoldCallback=null;
  const originalSetTimeout=runtime.window.setTimeout;
  runtime.window.setTimeout=(callback,delay,...args)=>{
    if(delay===3000){
      keyboardHoldCallback=callback;
      return 3000;
    }
    return originalSetTimeout(callback,delay,...args);
  };
  assert.equal(overlay.classList.contains('tm-collapsed'),true);
  const unfocusedArrow=new runtime.window.KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true});
  runtime.document.body.dispatchEvent(unfocusedArrow);
  assert.equal(unfocusedArrow.defaultPrevented,false);
  assert.equal(slider.value,'50');

  fixture.player.dispatchEvent(new runtime.window.MouseEvent('pointerdown',{bubbles:true}));
  runtime.document.body.dispatchEvent(new runtime.window.KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true}));
  assert.equal(slider.value,'55');
  assert.equal(fixture.state.volume,.55);
  assert.equal(overlay.classList.contains('tm-collapsed'),true);
  assert.equal(controls.style.opacity,'1');
  assert.ok(keyboardHoldCallback);
  runtime.document.body.dispatchEvent(new runtime.window.KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));
  assert.equal(slider.value,'50');
  assert.equal(fixture.state.volume,.5);
  assert.equal(overlay.classList.contains('tm-collapsed'),true);
  assert.equal(controls.style.opacity,'1');

  const outside=runtime.document.createElement('div');
  runtime.document.body.appendChild(outside);
  outside.dispatchEvent(new runtime.window.MouseEvent('pointerdown',{bubbles:true}));
  const outsideArrow=new runtime.window.KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true});
  runtime.document.body.dispatchEvent(outsideArrow);
  assert.equal(outsideArrow.defaultPrevented,false);
  assert.equal(slider.value,'50');
  keyboardHoldCallback();
  assert.equal(controls.style.opacity,'');
  runtime.window.setTimeout=originalSetTimeout;
  runtime.close();
});

test('Twitch: in-controls slider keeps 40px visuals on a native-height footprint',async()=>{
  const config=platforms[1];
  const {runtime}=await loadPlatform(config);
  const style=runtime.document.getElementById('tm-volume-slider-style').textContent;
  assert.match(style,/#tm-volume-slider-overlay\.tm-in-controls\s*{[^}]*height:\s*32px\s*!important;[^}]*min-height:\s*32px\s*!important;[^}]*overflow:\s*clip\s*!important;[^}]*overflow-clip-margin:\s*4px;[^}]*translateY\(0\)/s);
  assert.match(style,/#tm-volume-slider-overlay\.tm-in-controls \.tm-volume-panel-bg\s*{[^}]*top:\s*-4px;[^}]*height:\s*40px/s);
  assert.match(style,/#tm-volume-slider-overlay\.tm-in-controls \.tm-volume-icon-cell\s*{[^}]*top:\s*-4px/s);
  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  const icon=overlay.querySelector('.tm-volume-icon-cell');
  const indicator=overlay.querySelector('.tm-volume-indicator');
  assert.equal(overlay.style.width,'40px');
  assert.equal(icon.style.width,'');
  assert.equal(indicator.querySelector('svg').getAttribute('width'),'40');
  const slider=runtime.document.getElementById('tm-volume-slider-range');
  slider.focus();
  assert.equal(runtime.document.activeElement,slider);
  runtime.close();
});

test('Twitch: volume API remains usable when optional mute methods are missing',async()=>{
  const config=platforms[1];
  const runtime=createRuntime(config.url,{runScripts:'outside-only'});
  const fixture=config.fixture(runtime.document);
  let calls=0;
  fixture.player._tmPlayerApi={getVolume:()=>.5,setVolume:value=>{calls++; assert.equal(value,.6);},isMuted:()=>true};
  fixture.player.__reactFiber$test={return:{memoizedProps:{mediaPlayerInstance:fixture.player._tmPlayerApi},return:null}};
  const source=await readFile(new URL('../../dist/twitch-volume-slider.user.js',import.meta.url),'utf8');
  runtime.window.eval(source); await waitForTimers(runtime);
  const slider=runtime.document.getElementById('tm-volume-slider-range');
  slider.value='60'; slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
  assert.equal(calls,1);
  runtime.close();
});

test('YouTube: incomplete player API retains volume controls and native mute fallback',async()=>{
  const errors=[];
  const {runtime,fixture}=await loadPlatform(platforms[0],(current,playerFixture)=>{
    current.window.addEventListener('error',event=>{errors.push(event.error); event.preventDefault();});
    for(const method of ['isMuted','mute','unMute']) delete playerFixture.player[method];
    playerFixture.video.muted=true;
  });
  try {
    assert.deepEqual(errors,[]);
    const slider=runtime.document.getElementById('tm-volume-slider-range');
    assert.ok(slider);
    slider.value='60';
    slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
    assert.equal(fixture.state.volume,60);
    assert.equal(fixture.video.muted,false);
    const muteButton=runtime.document.querySelector('.tm-volume-icon-cell');
    muteButton.click();
    assert.equal(fixture.video.muted,true);
    muteButton.click();
    assert.equal(fixture.video.muted,false);
    assert.deepEqual(errors,[]);
  } finally {
    runtime.close();
  }
});

test('YouTube: throwing player API restores and changes volume through native video',async()=>{
  const errors=[];
  const {runtime,fixture}=await loadPlatform(platforms[0],(current,playerFixture)=>{
    current.window.addEventListener('error',event=>{errors.push(event.error); event.preventDefault();});
    for(const method of ['getVolume','setVolume','isMuted','mute','unMute']) {
      playerFixture.player[method]=()=>{throw new Error('player API is unavailable during replacement');};
    }
    current.window.localStorage.setItem(platforms[0].volumeKey,'35');
    current.window.localStorage.setItem(platforms[0].muteKey,'true');
  });
  try {
    assert.deepEqual(errors,[]);
    assert.equal(fixture.video.volume,.35);
    assert.equal(fixture.video.muted,true);
    const slider=runtime.document.getElementById('tm-volume-slider-range');
    assert.ok(slider);
    assert.equal(slider.value,'35');
    slider.value='60';
    slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
    assert.equal(fixture.video.volume,.6);
    assert.equal(fixture.video.muted,false);
    runtime.document.querySelector('.tm-volume-icon-cell').click();
    assert.equal(fixture.video.muted,true);
    assert.deepEqual(errors,[]);
  } finally {
    runtime.close();
  }
});

for(const setter of ['missing','throwing']) test(`YouTube: ${setter} volume setter keeps native fallback as the readback source`,async()=>{
  const errors=[];
  let healthySetter;
  const {runtime,fixture}=await loadPlatform(platforms[0],(current,playerFixture)=>{
    current.window.addEventListener('error',event=>{errors.push(event.error); event.preventDefault();});
    playerFixture.video.volume=.5;
    healthySetter=playerFixture.player.setVolume;
    if(setter==='missing') delete playerFixture.player.setVolume;
    else playerFixture.player.setVolume=()=>{throw new Error('volume setter is unavailable');};
  });
  try {
    const slider=runtime.document.getElementById('tm-volume-slider-range');
    slider.value='60';
    slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
    const now=runtime.window.Date.now();
    runtime.window.Date.now=()=>now+6000;
    fixture.video.dispatchEvent(new runtime.window.Event('volumechange'));
    assert.equal(fixture.video.volume,.6);
    assert.equal(slider.value,'60');
    assert.equal(runtime.document.getElementById('tm-volume-slider-value').textContent,'60%');
    assert.deepEqual(errors,[]);

    fixture.player.setVolume=healthySetter;
    slider.value='70';
    slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
    assert.equal(fixture.state.volume,70,'a later adjustment retries a recovered player API');
    runtime.window.Date.now=()=>now+12000;
    fixture.video.dispatchEvent(new runtime.window.Event('volumechange'));
    assert.equal(slider.value,'70','successful API writes restore API readback');
    assert.deepEqual(errors,[]);
  } finally {
    runtime.close();
  }
});

for(const method of ['mute','unMute']) for(const failure of ['missing','throwing']) {
  test(`YouTube: ${failure} ${method} keeps native mute state until an API write succeeds`,async()=>{
    const errors=[];
    const initiallyMuted=method==='unMute';
    let healthyMethod;
    const {runtime,fixture}=await loadPlatform(platforms[0],(current,playerFixture)=>{
      current.window.addEventListener('error',event=>{errors.push(event.error); event.preventDefault();});
      playerFixture.video.muted=initiallyMuted;
      if(initiallyMuted) playerFixture.player.mute();
      healthyMethod=playerFixture.player[method];
      if(failure==='missing') delete playerFixture.player[method];
      else playerFixture.player[method]=()=>{throw new Error(`${method} is unavailable`);};
    });
    try {
      const muteButton=runtime.document.querySelector('.tm-volume-icon-cell');
      muteButton.click();
      assert.equal(fixture.video.muted,!initiallyMuted);
      assert.equal(muteButton.getAttribute('aria-label'),initiallyMuted?'Mute':'Unmute');
      assert.equal(runtime.window.localStorage.getItem(platforms[0].muteKey),String(!initiallyMuted));

      fixture.player[method]=healthyMethod;
      muteButton.click();
      assert.equal(fixture.state.muted,initiallyMuted,'the opposite API action recovers after a native toggle');
      muteButton.click();
      assert.equal(fixture.state.muted,!initiallyMuted,'a recovered API method is retried on the same player');
      assert.equal(muteButton.getAttribute('aria-label'),initiallyMuted?'Mute':'Unmute');
      assert.deepEqual(errors,[]);
    } finally {
      runtime.close();
    }
  });
}

test('Twitch: options button mounts when native controls appear before video',async()=>{
  const config=platforms[1];
  const runtime=await startBuiltArtifact(config);
  assert.equal(runtime.document.getElementById('tm-volume-options-button'),null);

  runtime.document.body.innerHTML = '<div class="video-player" data-a-target="player-overlay-click-handler"><div data-a-target="player-controls"><div class="player-controls__left-control-group"><div data-a-target="player-volume-slider"></div></div><div class="player-controls__right-control-group"><button data-a-target="player-settings-button" aria-label="Settings"></button></div></div></div>';
  await waitForTimers(runtime);

  assert.ok(runtime.document.getElementById('tm-volume-options-button'));
  assert.equal(runtime.document.getElementById('tm-volume-slider-overlay'),null);

  addTwitchVideoToEarlyControls(runtime);
  await waitForTimers(runtime,60);

  assert.ok(runtime.document.getElementById('tm-volume-slider-overlay'));
  runtime.close();
});

test('Twitch: compact preview remains native and attaches after expanding to a main player',async()=>{
  const config=platforms[1];
  const runtime=await startBuiltArtifact({...config,url:'https://www.twitch.tv/directory'});
  runtime.window.localStorage.setItem(config.volumeKey,'40');
  runtime.window.localStorage.setItem(config.modeKey,'replace-native');
  runtime.window.localStorage.setItem(config.locationKey,'video');

  const preview=runtime.document.createElement('div');
  preview.className='video-player';
  preview.setAttribute('data-a-target','video-player');
  preview.innerHTML='<div class="video-player__container"><div class="video-ref" data-a-target="video-ref"><video aria-label="Twitch video player"></video><section id="channel-player" aria-label="Player Controls"><div data-a-target="player-controls" class="player-controls"><div class="player-controls__left-control-group"><div class="native-volume-group"><button data-a-target="player-mute-unmute-button"></button><div data-a-target="player-volume-slider"></div></div></div><div class="player-controls__right-control-group"><button data-a-target="player-settings-button" aria-label="Settings"></button></div></div></section></div></div>';
  runtime.document.body.appendChild(preview);
  const previewContainer=preview.querySelector('.video-player__container');
  let playerWidth=533;
  preview.getBoundingClientRect=()=>({left:100,top:100,right:100+playerWidth,bottom:400,width:playerWidth,height:300});
  previewContainer.getBoundingClientRect=()=>({left:100,top:100,right:100+playerWidth,bottom:400,width:playerWidth,height:300});
  const video=preview.querySelector('video');
  Object.defineProperty(video,'clientWidth',{value:533,configurable:true});
  Object.defineProperty(video,'clientHeight',{value:300,configurable:true});
  let volume=.5, muted=false;
  preview._tmPlayerApi={getVolume:()=>volume,setVolume:v=>{volume=v;},isMuted:()=>muted,setMuted:v=>{muted=v;}};
  preview.__reactFiber$test={return:{memoizedProps:{mediaPlayerInstance:preview._tmPlayerApi},return:null}};

  await waitForTimers(runtime,60);

  const nativeVolumeGroup=preview.querySelector('.native-volume-group');
  assert.equal(runtime.document.getElementById('tm-volume-slider-overlay'),null);
  assert.equal(runtime.document.getElementById('tm-volume-options-button'),null);
  assert.equal(nativeVolumeGroup.style.display,'');
  assert.equal(volume,.5);

  playerWidth=900;
  runtime.window.dispatchEvent(new runtime.window.Event('resize'));
  await waitForTimers(runtime,60);

  assert.ok(runtime.document.getElementById('tm-volume-slider-overlay'));
  assert.ok(runtime.document.getElementById('tm-volume-options-button'));
  assert.equal(nativeVolumeGroup.style.display,'none');
  assert.equal(volume,.4);
  runtime.close();
});

for (const path of ['/test', '/videos/12345', '/test/clip/example']) {
  test(`Twitch: a narrow watch player keeps custom controls on ${path}`, async () => {
    const config = {...platforms[1], url: `https://www.twitch.tv${path}`};
    const {runtime, fixture} = await loadPlatform(config, (current, {player}) => {
      current.window.localStorage.setItem(config.modeKey, 'replace-native');
      player.getBoundingClientRect = () => ({left:0, top:0, right:533, bottom:300, width:533, height:300});
    });
    try {
      assert.ok(runtime.document.getElementById('tm-volume-slider-overlay'));
      assert.ok(runtime.document.getElementById('tm-volume-options-button'));
      runtime.window.dispatchEvent(new runtime.window.Event('resize'));
      fixture.player.appendChild(runtime.document.createElement('span'));
      await waitForTimers(runtime, 60);
      assert.ok(runtime.document.getElementById('tm-volume-slider-overlay'));
      assert.ok(runtime.document.getElementById('tm-volume-options-button'));
    } finally {
      runtime.close();
    }
  });
}

test('Twitch: volume mouse interactions do not keep keyboard focus',async()=>{
  const config=platforms[1];
  const {runtime}=await loadPlatform(config,current=>{
    current.window.localStorage.setItem(config.volumeKey,'50');
  });
  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  const icon=overlay.querySelector('button.tm-volume-icon-cell');
  const slider=runtime.document.getElementById('tm-volume-slider-range');
  // JSDOM 31 matches :focus-visible on every focused element regardless of input modality;
  // model pointer-acquired focus for this mouse-interaction test.
  for(const element of [icon,slider]){
    const originalMatches=element.matches.bind(element);
    element.matches=(selector)=>selector===':focus-visible'?false:originalMatches(selector);
  }

  icon.focus();
  assert.equal(runtime.document.activeElement,icon);
  const mouseDown=new runtime.window.MouseEvent('mousedown',{bubbles:true,cancelable:true});
  icon.dispatchEvent(mouseDown);
  assert.equal(mouseDown.defaultPrevented,true);
  icon.dispatchEvent(new runtime.window.MouseEvent('click',{bubbles:true,cancelable:true}));
  await waitForTimers(runtime);
  assert.notEqual(runtime.document.activeElement,icon);

  icon.focus();
  assert.equal(runtime.document.activeElement,icon);
  runtime.window.dispatchEvent(new runtime.window.MouseEvent('pointermove',{bubbles:true,cancelable:true}));
  overlay.dispatchEvent(new runtime.window.MouseEvent('mouseenter',{bubbles:true,cancelable:true}));
  await waitForTimers(runtime);
  assert.notEqual(runtime.document.activeElement,icon);

  slider.focus();
  assert.equal(runtime.document.activeElement,slider);
  slider.dispatchEvent(new runtime.window.MouseEvent('pointerdown',{bubbles:true,cancelable:true,clientX:10,clientY:10}));
  slider.value='60';
  slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
  slider.dispatchEvent(new runtime.window.MouseEvent('pointerup',{bubbles:true,cancelable:true,clientX:10,clientY:10}));
  await waitForTimers(runtime);
  assert.notEqual(runtime.document.activeElement,slider);
  runtime.close();
});

test('Twitch: compact controls layout protects narrow main-player control bars',async()=>{
  const config=platforms[1];
  const {runtime}=await loadPlatform(config,current=>{
    const controls=current.document.querySelector('[data-a-target="player-controls"]');
    controls.getBoundingClientRect=()=>({left:0,top:0,right:600,bottom:40,width:600,height:40});
  });
  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  const style=runtime.document.getElementById('tm-volume-slider-style');
  assert.ok(overlay.classList.contains('tm-volume-compact-layout'));
  assert.match(style.textContent,/#tm-volume-slider-overlay\.tm-volume-compact-layout\s*{[\s\S]*--tm-pill-min-width:\s*208px/);
  assert.match(style.textContent,/#tm-volume-slider-overlay\.tm-volume-compact-layout\s*{[\s\S]*--tm-pill-zoom-adaptive-width:\s*min\(252px,\s*calc\(64vw - 14px\)\)/);
  assert.match(style.textContent,/@media \(max-width:\s*320px\)[\s\S]*#tm-volume-slider-overlay\.tm-volume-compact-layout\s*{[\s\S]*--tm-pill-min-width:\s*176px/);
  assert.match(style.textContent,/#tm-volume-slider-overlay\.tm-volume-compact-layout \.tm-volume-slider-row\s*{[\s\S]*--tm-thumb-size:\s*18px/);
  runtime.close();
});

test('Twitch: active player video switch rebinds the custom slider',async()=>{
  const config=platforms[1];
  const {runtime,fixture}=await loadPlatform(config,current=>{
    current.window.localStorage.setItem(config.volumeKey,'40');
  });
  const firstOverlay=runtime.document.getElementById('tm-volume-slider-overlay');
  const controls=runtime.document.querySelector('[data-a-target="player-controls"]');
  const secondVideo=runtime.document.createElement('video');
  let secondVolume=.8, secondMuted=false;
  const secondPlayer=runtime.document.createElement('div');
  secondPlayer.className='video-player';
  secondPlayer.dataset.aTarget='player-overlay-click-handler';
  secondPlayer._tmPlayerApi={getVolume:()=>secondVolume,setVolume:v=>{secondVolume=v;},isMuted:()=>secondMuted,setMuted:v=>{secondMuted=v;}};
  secondPlayer.__reactFiber$test={return:{memoizedProps:{mediaPlayerInstance:secondPlayer._tmPlayerApi},return:null}};
  Object.defineProperties(fixture.video,{clientWidth:{value:160},clientHeight:{value:90}});
  Object.defineProperties(secondVideo,{clientWidth:{value:640},clientHeight:{value:360}});
  secondPlayer.appendChild(secondVideo);
  secondPlayer.appendChild(controls);
  runtime.document.body.appendChild(secondPlayer);
  await waitForTimers(runtime,80);

  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  const slider=runtime.document.getElementById('tm-volume-slider-range');
  assert.notEqual(overlay,firstOverlay);
  assert.equal(overlay._tmVolumeVideo,secondVideo);
  const firstVolumeBeforeInput=fixture.state.volume;
  slider.value='25';
  slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
  assert.equal(secondVolume,.25);
  assert.equal(fixture.state.volume,firstVolumeBeforeInput);
  runtime.close();
});

for (const normalize of [false, true]) test(`Twitch: rapid replacements converge without later mutations (normalization ${normalize})`, async t => {
  const {runtime, fixture}=await loadPlatform(platforms[1], (current, fixture) => {
    current.window.localStorage.setItem('tm-twitch-volume','40');
    if (normalize) {
      mockAudioCapture(current.window, fixture.video);
      current.window.localStorage.setItem('tm-twitch-volume-slider-normalization','true');
    }
  });
  t.after(()=>runtime.close());
  let current=fixture.video;
  for (let index=0;index<2;index++) {
    const next=runtime.document.createElement('video');
    if (normalize) mockAudioCapture(runtime.window,next);
    current.replaceWith(next); current=next;
    await waitForTimers(runtime,100);
  }
  await waitForTimers(runtime,1150);
  assert.equal(runtime.document.getElementById('tm-volume-slider-overlay')._tmVolumeVideo,current);
  assert.equal(runtime.document.querySelectorAll('#tm-volume-slider-overlay').length,1);
});

test('Twitch: unrelated chat changes do not read settings or schedule slider layout', async t => {
  const {runtime}=await loadPlatform(platforms[1], current=>{
    current.window.localStorage.setItem('tm-twitch-volume-slider-mode','replace-native');
  });
  t.after(()=>runtime.close());
  const chat=runtime.document.createElement('div'); runtime.document.body.append(chat);
  await waitForTimers(runtime,60);
  let reads=0,frames=0;
  const storagePrototype=runtime.window.Storage.prototype, get=storagePrototype.getItem;
  const frame=runtime.window.requestAnimationFrame.bind(runtime.window);
  storagePrototype.getItem=function(...args){reads++;return get.apply(this,args);};
  runtime.window.requestAnimationFrame=(...args)=>{frames++;return frame(...args);};
  for(let index=0;index<12;index++) {
    const message=runtime.document.createElement('span');message.textContent=String(index);chat.append(message);
    await waitForTimers(runtime,5);
  }
  assert.equal(reads,0);
  assert.equal(frames,0);
});

for (const normalize of [false,true]) test(`Twitch: failed setter keeps native read ownership and recovers (normalization ${normalize})`, async t=>{
  const {runtime,fixture}=await loadPlatform(platforms[1], (current, fixture)=>{
    current.window.localStorage.setItem('tm-twitch-volume','50');
    if(normalize){mockAudioCapture(current.window,fixture.video);current.window.localStorage.setItem('tm-twitch-volume-slider-normalization','true');}
  });
  t.after(()=>runtime.close());
  await waitForTimers(runtime,100);
  const api=fixture.player._tmPlayerApi, setter=api.setVolume;
  api.setVolume=()=>{throw new Error('temporary API failure');};
  let slider=runtime.document.getElementById('tm-volume-slider-range');
  slider.value='60';slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
  if(normalize){
    runtime.document.getElementById('tm-volume-options-button').click();
    runtime.document.getElementById('tm-volume-options-normalization').click();
  }
  await waitForTimers(runtime,150);
  assert.equal(fixture.video.volume,.6);
  assert.equal(slider.value,'60');
  assert.equal(runtime.document.getElementById('tm-volume-slider-value').textContent,'60%');
  api.setVolume=value=>{setter(value);fixture.video.dispatchEvent(new runtime.window.Event('volumechange'));};
  slider.value='70';slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
  fixture.video.dispatchEvent(new runtime.window.Event('volumechange'));
  assert.equal(fixture.state.volume,.7);
  assert.equal(slider.value,'70');
});

test('Twitch: failed mute setter reads native state until a successful API write', async t=>{
  const {runtime,fixture}=await loadPlatform(platforms[1]);t.after(()=>runtime.close());
  const api=fixture.player._tmPlayerApi, setter=api.setMuted;
  api.setMuted=()=>{throw new Error('temporary mute failure');};
  const icon=runtime.document.querySelector('.tm-volume-icon-cell');icon.click();
  fixture.video.dispatchEvent(new runtime.window.Event('volumechange'));
  assert.equal(fixture.video.muted,true);
  assert.equal(runtime.document.getElementById('tm-volume-slider-value').textContent,'Muted');
  api.setMuted=setter;icon.click();
  assert.equal(fixture.video.muted,false);
  assert.equal(fixture.state.muted,false);
});

test('YouTube: Options wakes native idle updates before changing hidden controls',async()=>{
  const {runtime,fixture}=await loadPlatform(platforms[0]);
  let resumes=0;
  let wakes=0;
  fixture.player.wakeUpControls=()=>{ wakes++; };
  fixture.player.showControls=()=>{
    if (fixture.player.classList.contains('ytp-autohide') || fixture.player.classList.contains('ytp-hide-controls')) resumes++;
    fixture.player.classList.remove('ytp-autohide','ytp-hide-controls');
  };
  fixture.player.classList.add('ytp-autohide');
  runtime.document.getElementById('tm-volume-options-button').click();
  assert.equal(resumes,1,'native visibility and time updates resume when Options opens');
  assert.equal(wakes,1,'native idle state wakes with the menu');
  fixture.player.classList.add('ytp-hide-controls');
  await waitForTimers(runtime,20);
  assert.equal(resumes,2,'a later native autohide goes through the same player API');
  assert.equal(wakes,2,'later native idle transitions wake progress updates too');
  assert.ok(fixture.player.classList.contains('tm-volume-options-controls-hold'));
  runtime.close();
});

test('YouTube: closing a scrolled options menu outside the player hides controls without forcing autohide',async()=>{
  const config=platforms[0];
  const {runtime,fixture}=await loadPlatform(config);
  let hideCalls=0;
  fixture.player.hideControls=()=>{
    hideCalls+=1;
    fixture.player.classList.add('ytp-autohide');
  };
  const bottom=runtime.document.createElement('div');
  bottom.className='ytp-chrome-bottom';
  fixture.player.appendChild(bottom);
  const btn=runtime.document.getElementById('tm-volume-options-button');
  btn.dispatchEvent(new runtime.window.MouseEvent('click',{bubbles:true,cancelable:true}));
  assert.ok(fixture.player.classList.contains('tm-volume-options-controls-hold'));

  const popup=runtime.document.getElementById('tm-volume-options-popup');
  const body=popup.querySelector('.tm-volume-options-body');
  body.scrollTop=200;
  runtime.document.body.dispatchEvent(new runtime.window.MouseEvent('click',{bubbles:true,cancelable:true}));

  assert.ok(popup.hasAttribute('hidden'));
  assert.equal(fixture.player.classList.contains('tm-volume-options-controls-hold'),false);
  assert.equal(fixture.player.classList.contains('ytp-autohide'),false);
  assert.equal(hideCalls,0);
  assert.equal(fixture.player.classList.contains('tm-volume-options-close-hide-controls'),true);
  assert.equal(runtime.window.getComputedStyle(bottom).pointerEvents,'none');
  assert.equal(runtime.window.getComputedStyle(bottom).opacity,'0');

  fixture.player.dispatchEvent(new runtime.window.MouseEvent('pointermove',{bubbles:true,cancelable:true}));
  assert.equal(fixture.player.classList.contains('tm-volume-options-close-hide-controls'),false);
  assert.equal(runtime.window.getComputedStyle(bottom).pointerEvents,'auto');
  runtime.close();
});

for(const config of platforms){
  test(`${config.name}: initial volume indicator matches saved volume before the first visible sync`,async()=>{
    const {runtime}=await loadPlatform(config,current=>{
      current.window.localStorage.setItem(config.volumeKey,'35');
    });
    const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
    const slider=runtime.document.getElementById('tm-volume-slider-range');
    const label=runtime.document.getElementById('tm-volume-slider-value');
    const arc=overlay.querySelector('.tm-volume-arc');
    assert.equal(slider.value,'35');
    assert.equal(label.textContent,'35%');
    assert.equal(arc.style.strokeDasharray,'35 100');
    assert.equal(arc.getAttribute('stroke-dasharray'),'35 100');
    assert.equal(arc.style.visibility,'visible');
    assert.notEqual(runtime.window.getComputedStyle(arc).transitionProperty,'stroke-dasharray');
    runtime.close();
  });

  test(`${config.name}: full artifact restores volume without unmuting and slider input unmutes`,async()=>{
    const {runtime,fixture}=await loadPlatform(config,(current,currentFixture)=>{
      current.window.localStorage.setItem(config.volumeKey,'35');
      if(config.file==='youtube')currentFixture.player.mute();else currentFixture.player._tmPlayerApi.setMuted(true);
    });
    assert.equal(fixture.state.muted,true);
    const slider=runtime.document.getElementById('tm-volume-slider-range');
    const label=runtime.document.getElementById('tm-volume-slider-value');
    assert.equal(label.textContent,'Muted');
    assert.ok(slider); slider.value='60'; slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
    assert.equal(fixture.state.muted,false); assert.equal(fixture.state.volume,config.file==='youtube'?60:.6);
    runtime.close();
  });

  test(`${config.name}: unrelated pointerup does not apply the saved slider value`,async()=>{
    const {runtime,fixture}=await loadPlatform(config,(current,currentFixture)=>{
      current.window.localStorage.setItem(config.volumeKey,'50');
      if(config.file==='youtube')currentFixture.player.mute();else currentFixture.player._tmPlayerApi.setMuted(true);
    });
    const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
    assert.equal(fixture.state.muted,true);
    assert.ok(overlay.classList.contains('tm-collapsed'));
    runtime.window.dispatchEvent(new runtime.window.Event('pointerup'));
    assert.equal(fixture.state.muted,true);
    assert.ok(overlay.classList.contains('tm-collapsed'));
    runtime.close();
  });

  test(`${config.name}: full artifact exposes semantic controls and reattaches after detachment`,async()=>{
    const {runtime}=await loadPlatform(config);
    const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
    const mute=overlay.querySelector('button.tm-volume-icon-cell');
    assert.equal(overlay.hasAttribute('tabindex'),false); assert.equal(mute.getAttribute('aria-label'),'Mute');
    assert.equal(overlay.hasAttribute('title'),false); assert.equal(mute.hasAttribute('title'),false);
    overlay.remove(); await new Promise(resolve=>runtime.window.setTimeout(resolve,50));
    assert.equal(runtime.document.querySelectorAll('#tm-volume-slider-overlay').length,1);
    runtime.close();
  });

  test(`${config.name}: mode off keeps options available without an overlay`,async()=>{
    const {runtime}=await loadPlatform(config,current=>current.window.localStorage.setItem(config.modeKey,'off'));
    assert.equal(runtime.document.getElementById('tm-volume-slider-overlay'),null);
    assert.ok(runtime.document.getElementById('tm-volume-options-button'));
    runtime.close();
  });

  test(`${config.name}: on-video slider uses centered expansion`,async()=>{
    const {runtime}=await loadPlatform(config,current=>{
      current.window.localStorage.setItem(config.locationKey,'video');
    });
    const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
    assert.ok(overlay.classList.contains('tm-on-video'));
    assert.equal(overlay.style.left,'50%');
    assert.equal(overlay.style.transform,'translateX(-50%) scale(var(--tm-overlay-scale, 1))');
    assert.equal(overlay.style.transformOrigin,'center bottom');

    runtime.window.dispatchEvent(new runtime.window.MouseEvent('pointermove',{bubbles:true}));
    overlay.dispatchEvent(new runtime.window.MouseEvent('mouseenter'));
    assert.ok(overlay.classList.contains('tm-expanded'));
    assert.equal(overlay.style.width,'var(--tm-pill-expanded-width)');
    assert.equal(overlay.style.transform,'translateX(-50%) scale(var(--tm-overlay-scale, 1))');
    runtime.close();
  });

  test(`${config.name}: volume percentage label matches native YouTube control text sizing`,async()=>{
    const {runtime}=await loadPlatform(config);
    const label=runtime.document.getElementById('tm-volume-slider-value');
    const style=runtime.window.getComputedStyle(label);
    assert.equal(style.fontSize,'14px');
    assert.equal(style.fontWeight,'500');
    assert.equal(style.lineHeight,'40px');
    assert.match(style.fontFamily,/YouTube Noto/);
    runtime.close();
  });

  test(`${config.name}: volume number moves into the arc and shortens the pill`,async()=>{
    const {runtime}=await loadPlatform(config);
    const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
    const row=runtime.document.querySelector('.tm-volume-top-row');
    const label=runtime.document.getElementById('tm-volume-slider-value');
    const percent=runtime.document.querySelector('.tm-volume-percent');
    const arc=runtime.document.querySelector('.tm-volume-arc');
    const arcTrack=runtime.document.querySelector('.tm-volume-arc-track');
    const rowStyle=runtime.window.getComputedStyle(row);
    const labelStyle=runtime.window.getComputedStyle(label);
    assert.equal(overlay.dataset.tmAppearance,'new');
    const overlayStyle=runtime.window.getComputedStyle(overlay);
    const style=runtime.document.getElementById('tm-volume-slider-style');
    assert.equal(overlayStyle.getPropertyValue('--tm-pill-min-width').trim(),'228px');
    assert.equal(overlayStyle.getPropertyValue('--tm-pill-zoom-adaptive-width').trim(),'calc(34vw - 92px)');
    assert.equal(overlayStyle.getPropertyValue('--tm-pill-max-width').trim(),'368px');
    // JSDOM 31 resolves nested custom properties in getComputedStyle; omit comma whitespace when comparing.
    assert.equal(overlayStyle.getPropertyValue('--tm-pill-expanded-width').trim().replace(/,\s*/g,','),'clamp(228px,calc(34vw - 92px),368px)');
    assert.match(style.textContent,/Browser zoom reduces the CSS viewport width/);
    assert.match(style.textContent,/@media \(max-width:\s*320px\)\s*{[^}]*--tm-pill-min-width:\s*176px/s);
    assert.match(style.textContent,/@media \(max-width:\s*320px\)[\s\S]*--tm-pill-zoom-adaptive-width:\s*min\(216px,\s*calc\(64vw - 14px\)\)/);
    assert.match(style.textContent,/@media \(max-width:\s*320px\)[\s\S]*\.tm-volume-slider-row\s*{[\s\S]*--tm-thumb-size:\s*18px/);
    assert.equal(runtime.window.getComputedStyle(overlay).getPropertyValue('--tm-slider-row-offset').trim(),'62px');
    assert.equal(rowStyle.width,'50px');
    assert.equal(labelStyle.width,'1px');
    assert.equal(labelStyle.height,'1px');
    assert.equal(labelStyle.overflow,'hidden');
    assert.equal(percent.textContent,'50');
    assert.equal(percent.getAttribute('text-anchor'),'middle');
    assert.equal(percent.getAttribute('x'),'20');
    assert.equal(percent.getAttribute('y'),'20');
    assert.equal(percent.getAttribute('dominant-baseline'),'central');
    assert.equal(percent.getAttribute('alignment-baseline'),'central');
    assert.equal(arc.getAttribute('r'),'14.5');
    assert.equal(arc.getAttribute('stroke-width'),'3');
    assert.notEqual(runtime.window.getComputedStyle(arc).vectorEffect,'non-scaling-stroke');
    assert.equal(arcTrack.hasAttribute('stroke-dasharray'),false);
    assert.equal(arcTrack.getAttribute('r'),'14.5');
    assert.equal(arcTrack.getAttribute('stroke-width'),'3');
    assert.notEqual(runtime.window.getComputedStyle(arcTrack).vectorEffect,'non-scaling-stroke');
    assert.equal(percent.getAttribute('font-family'),'"Segoe UI", system-ui, sans-serif');
    assert.equal(percent.getAttribute('font-size'),'16');
    assert.equal(percent.getAttribute('font-weight'),'600');
    assert.equal(runtime.window.getComputedStyle(percent).fontSize,'16px');
    assert.equal(runtime.window.getComputedStyle(percent).fontWeight,'600');
    assert.doesNotMatch(runtime.window.getComputedStyle(percent).fontFamily,/YouTube Noto/);
    assert.equal(runtime.window.getComputedStyle(percent).fontVariantNumeric,'normal');
    runtime.close();
  });

  test(`${config.name}: classic appearance restores speaker icon and side percent`,async()=>{
    const {runtime}=await loadPlatform(config,current=>{
      current.window.localStorage.setItem(config.appearanceKey,'classic');
    });
    const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
    const row=runtime.document.querySelector('.tm-volume-top-row');
    const label=runtime.document.getElementById('tm-volume-slider-value');
    const indicator=runtime.document.querySelector('.tm-volume-indicator');
    const highIcon=runtime.document.querySelector('.tm-volume-speaker-high');
    const percent=runtime.document.querySelector('.tm-volume-percent');
    const arc=runtime.document.querySelector('.tm-volume-arc');
    const arcTrack=runtime.document.querySelector('.tm-volume-arc-track');
    const rowStyle=runtime.window.getComputedStyle(row);
    const labelStyle=runtime.window.getComputedStyle(label);
    assert.equal(overlay.dataset.tmAppearance,'classic');
    const overlayStyle=runtime.window.getComputedStyle(overlay);
    assert.equal(overlayStyle.getPropertyValue('--tm-pill-min-width').trim(),'274px');
    assert.equal(overlayStyle.getPropertyValue('--tm-pill-zoom-adaptive-width').trim(),'calc(34vw - 46px)');
    assert.equal(overlayStyle.getPropertyValue('--tm-pill-max-width').trim(),'414px');
    assert.equal(overlayStyle.getPropertyValue('--tm-pill-expanded-width').trim().replace(/,\s*/g,','),'clamp(274px,calc(34vw - 46px),414px)');
    assert.match(runtime.document.getElementById('tm-volume-slider-style').textContent,/@media \(max-width:\s*320px\)[\s\S]*tm-volume-appearance-classic[\s\S]*--tm-pill-min-width:\s*196px/);
    assert.match(runtime.document.getElementById('tm-volume-slider-style').textContent,/@media \(max-width:\s*320px\)[\s\S]*tm-volume-appearance-classic[\s\S]*--tm-pill-zoom-adaptive-width:\s*min\(262px,\s*calc\(64vw \+ 6px\)\)/);
    assert.equal(runtime.window.getComputedStyle(overlay).getPropertyValue('--tm-slider-row-offset').trim(),'108px');
    assert.equal(indicator.dataset.volumeIcon,'high');
    assert.ok(highIcon);
    assert.equal(rowStyle.width,'96px');
    assert.equal(labelStyle.left,'36px');
    assert.equal(labelStyle.width,'58px');
    assert.equal(labelStyle.overflow,'visible');
    assert.equal(labelStyle.clipPath,'none');
    assert.equal(label.textContent,'50%');
    assert.equal(percent.textContent,'50');
    assert.equal(arc.getAttribute('r'),'13');
    assert.equal(arc.getAttribute('stroke-width'),'4');
    assert.equal(arcTrack.getAttribute('r'),'13');
    assert.equal(arcTrack.getAttribute('stroke-width'),'4');
    assert.equal(arcTrack.getAttribute('stroke-dasharray'),'100 100');
    runtime.close();
  });

  test(`${config.name}: max volume number keeps natural glyph proportions`,async()=>{
    const {runtime}=await loadPlatform(config,current=>{
      current.window.localStorage.setItem(config.volumeKey,'100');
    });
    const percent=runtime.document.querySelector('.tm-volume-percent');
    assert.equal(percent.textContent,'100');
    assert.equal(percent.hasAttribute('textLength'),false);
    assert.equal(percent.hasAttribute('lengthAdjust'),false);
    assert.equal(percent.hasAttribute('data-compact'),true);
    assert.equal(percent.getAttribute('x'),'20');
    assert.equal(percent.getAttribute('y'),'20');
    assert.equal(runtime.window.getComputedStyle(percent).fontSize,'15px');
    runtime.close();
  });

  test(`${config.name}: volume numbers center visible glyphs in both axes and reuse measurements`,async()=>{
    const measurements=[];
    const {runtime}=await loadPlatform(config,current=>{
      current.window.localStorage.setItem(config.volumeKey,'14');
      current.window.CanvasRenderingContext2D=function(){};
      current.window.HTMLCanvasElement.prototype.getContext=()=>({
        measureText(text){
          measurements.push(text);
          return text==='14'
            ? {actualBoundingBoxLeft:1,actualBoundingBoxRight:13,actualBoundingBoxAscent:12,actualBoundingBoxDescent:0}
            : {actualBoundingBoxLeft:0,actualBoundingBoxRight:16,actualBoundingBoxAscent:11,actualBoundingBoxDescent:1};
        }
      });
    });
    const percent=runtime.document.querySelector('.tm-volume-percent');
    const slider=runtime.document.getElementById('tm-volume-slider-range');
    assert.equal(percent.textContent,'14');
    assert.equal(percent.getAttribute('x'),'14');
    assert.equal(percent.getAttribute('y'),'26');
    assert.equal(percent.getAttribute('text-anchor'),'start');
    assert.equal(percent.hasAttribute('transform'),false);

    slider.value='50';
    slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
    assert.equal(percent.textContent,'50');
    assert.equal(percent.getAttribute('x'),'12');
    assert.equal(percent.getAttribute('y'),'25');
    assert.equal(percent.hasAttribute('transform'),false);
    slider.value='14';
    slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
    assert.equal(percent.getAttribute('x'),'14');
    assert.equal(percent.getAttribute('y'),'26');
    assert.equal(measurements.filter(text=>text==='14').length,1);
    runtime.close();
  });

  test(`${config.name}: zero volume hides the active arc seam`,async()=>{
    const {runtime}=await loadPlatform(config,current=>{
      current.window.localStorage.setItem(config.volumeKey,'0');
    });
    const percent=runtime.document.querySelector('.tm-volume-percent');
    const arc=runtime.document.querySelector('.tm-volume-arc');
    assert.equal(percent.textContent,'0');
    assert.equal(percent.getAttribute('x'),'20');
    assert.equal(percent.getAttribute('y'),'20');
    assert.equal(arc.style.visibility,'hidden');
    assert.equal(arc.style.strokeDasharray,'0 100');
    runtime.close();
  });

  test(`${config.name}: collapsed slider clips hidden controls`,async()=>{
    const {runtime}=await loadPlatform(config);
    const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
    const sliderRow=runtime.document.querySelector('.tm-volume-slider-row');
    const overlayStyle=runtime.window.getComputedStyle(overlay);
    assert.ok(overlay.classList.contains('tm-collapsed'));
    assert.equal(overlayStyle.width,'40px');
    assert.equal(overlayStyle.paddingRight,'0px');
    // Twitch's native control footprint clips overflow without creating a scroll container.
    assert.equal(overlayStyle.overflow,config.file==='twitch'?'clip':'hidden');
    const sliderRowStyle=runtime.window.getComputedStyle(sliderRow);
    assert.equal(sliderRowStyle.opacity,'0');
    assert.equal(sliderRowStyle.pointerEvents,'none');
    assert.equal(sliderRowStyle.visibility,'hidden');
    runtime.close();
  });

  test(`${config.name}: slider row keeps full-width geometry while the pill animates`,async()=>{
    const {runtime}=await loadPlatform(config,current=>{
      current.window.localStorage.setItem(config.stepKey,'5');
    });
    const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
    const sliderRow=runtime.document.querySelector('.tm-volume-slider-row');
    const ticks=runtime.document.querySelector('.tm-slider-ticks');
    const tickMarks=runtime.document.querySelectorAll('.tm-slider-tick');
    const style=runtime.document.getElementById('tm-volume-slider-style');
    const sliderRowStyle=runtime.window.getComputedStyle(sliderRow);
    const ticksStyle=runtime.window.getComputedStyle(ticks);
    const overlayStyle=runtime.window.getComputedStyle(overlay);
    assert.equal(overlayStyle.getPropertyValue('--tm-pill-expanded-width').trim().replace(/,\s*/g,','),'clamp(228px,calc(34vw - 92px),368px)');
    assert.equal(sliderRow.style.width,'');
    assert.equal(sliderRow.style.flex,'');
    assert.equal(ticksStyle.opacity,'1');
    assert.match(sliderRowStyle.transition,/visibility 0s linear 0\.22s/);
    assert.equal(runtime.document.querySelector('.tm-slider-ticks-svg'),null);
    assert.equal(tickMarks.length,19);
    assert.equal(tickMarks[0].tagName.toLowerCase(),'span');
    assert.equal(tickMarks[0].dataset.tmTickPct,'5');
    assert.equal(tickMarks[18].dataset.tmTickPct,'95');
    assert.equal(tickMarks[1].classList.contains('tm-slider-tick-major'),true);
    assert.equal(tickMarks[0].classList.contains('tm-slider-tick-major'),false);
    assert.match(style.textContent,/\.tm-slider-tick\s*{[^}]*position:\s*absolute/s);
    assert.match(style.textContent,/\.tm-slider-tick\s*{[^}]*width:\s*var\(--tm-slider-tick-width,\s*1px\)/s);
    assert.match(style.textContent,/\.tm-slider-tick\s*{[^}]*top:\s*25%;[^}]*bottom:\s*25%;[^}]*background:\s*rgba\(255,255,255,0\.18\)/s);
    assert.match(style.textContent,/\.tm-slider-tick-major\s*{[^}]*top:\s*0;[^}]*bottom:\s*0;[^}]*background:\s*rgba\(255,255,255,0\.46\)/s);
    assert.doesNotMatch(style.textContent,/\.tm-slider-tick\s*{[^}]*vector-effect:\s*non-scaling-stroke/s);
    Object.defineProperty(runtime.window,'devicePixelRatio',{value:4/3,configurable:true});
    ticks.getBoundingClientRect=()=>({left:0,top:0,right:242.34375,bottom:8.25,width:242.34375,height:8.25});
    ticks._tmSliderTicksSync?.();
    assert.equal(ticks.style.visibility,'');
    assert.equal(ticks.style.getPropertyValue('--tm-slider-tick-width'),'0.75px');
    assert.equal(tickMarks[5].style.left,'72px');
    assert.equal(tickMarks[6].style.left,'84.75px');
    overlay.classList.add('tm-on-video');
    overlay.style.setProperty('--tm-overlay-scale','2');
    Object.defineProperty(runtime.window,'devicePixelRatio',{value:1,configurable:true});
    ticks.getBoundingClientRect=()=>({left:.25,top:0,right:200.25,bottom:8,width:200,height:8});
    ticks._tmSliderTicksSync?.();
    await waitForTimers(runtime,20);
    assert.equal(ticks.style.getPropertyValue('--tm-slider-tick-width'),'0.5px');
    assert.equal(tickMarks[9].style.left,'49.875px');
    assert.equal(tickMarks[18].style.left,'94.875px');
    assert.match(style.textContent,/\.tm-volume-slider-row\s*{[^}]*flex:\s*0 0 calc\(var\(--tm-pill-expanded-width\) - /s);
    assert.match(style.textContent,/\.tm-volume-slider-row\s*{[^}]*width:\s*calc\(var\(--tm-pill-expanded-width\) - /s);
    assert.doesNotMatch(style.textContent,/repeating-linear-gradient/);
    assert.doesNotMatch(style.textContent,/\.tm-expanded\s+\.tm-slider-ticks/);
    runtime.close();
  });

  test(`${config.name}: muted volume indicator uses M inside the arc`,async()=>{
    const {runtime}=await loadPlatform(config,(current,currentFixture)=>{
      current.window.localStorage.setItem(config.volumeKey,'35');
      if(config.file==='youtube')currentFixture.player.mute();else currentFixture.player._tmPlayerApi.setMuted(true);
    });
    const percent=runtime.document.querySelector('.tm-volume-percent');
    const indicator=runtime.document.querySelector('.tm-volume-indicator');
    const arc=runtime.document.querySelector('.tm-volume-arc');
    const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
    const label=runtime.document.getElementById('tm-volume-slider-value');
    assert.equal(percent.textContent,'M');
    assert.equal(percent.getAttribute('x'),'20');
    assert.equal(percent.getAttribute('y'),'20');
    assert.equal(label.textContent,'Muted');
    assert.equal(arc.style.visibility,'visible');
    assert.equal(arc.style.strokeDasharray,'35 100');
    assert.equal(indicator.classList.contains('muted'),true);
    assert.equal(runtime.window.getComputedStyle(indicator).opacity,'0.78');
    assert.equal(overlay.getAttribute('aria-label'),'Muted, volume 35%');
    runtime.close();
  });

  test(`${config.name}: scrolling the arc changes volume in five point steps`,async()=>{
    const {runtime,fixture}=await loadPlatform(config,current=>{
      current.window.localStorage.setItem(config.volumeKey,'50');
      current.window.localStorage.setItem(config.stepKey,'5');
    });
    const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
    const icon=overlay.querySelector('button.tm-volume-icon-cell');
    const slider=runtime.document.getElementById('tm-volume-slider-range');
    const percent=runtime.document.querySelector('.tm-volume-percent');
    const wheelUp=new runtime.window.Event('wheel',{bubbles:true,cancelable:true});
    Object.defineProperty(wheelUp,'deltaY',{value:-100});
    icon.dispatchEvent(wheelUp);
    assert.equal(wheelUp.defaultPrevented,true);
    assert.equal(slider.value,'55');
    assert.equal(percent.textContent,'55');
    assert.equal(fixture.state.volume,config.file==='youtube'?55:.55);

    const wheelDown=new runtime.window.Event('wheel',{bubbles:true,cancelable:true});
    Object.defineProperty(wheelDown,'deltaY',{value:100});
    icon.dispatchEvent(wheelDown);
    assert.equal(wheelDown.defaultPrevented,true);
    assert.equal(slider.value,'50');
    assert.equal(percent.textContent,'50');
    assert.equal(fixture.state.volume,config.file==='youtube'?50:.5);
    runtime.close();
  });

  test(`${config.name}: scrolling up from muted arc unmutes at five percent`,async()=>{
    const {runtime,fixture}=await loadPlatform(config,(current,currentFixture)=>{
      current.window.localStorage.setItem(config.volumeKey,'0');
      current.window.localStorage.setItem(config.stepKey,'5');
      if(config.file==='youtube')currentFixture.player.mute();else currentFixture.player._tmPlayerApi.setMuted(true);
    });
    const icon=runtime.document.querySelector('button.tm-volume-icon-cell');
    const slider=runtime.document.getElementById('tm-volume-slider-range');
    const percent=runtime.document.querySelector('.tm-volume-percent');
    const wheelUp=new runtime.window.Event('wheel',{bubbles:true,cancelable:true});
    Object.defineProperty(wheelUp,'deltaY',{value:-100});
    icon.dispatchEvent(wheelUp);
    assert.equal(slider.value,'5');
    assert.equal(percent.textContent,'5');
    assert.equal(fixture.state.muted,false);
    assert.equal(fixture.state.volume,config.file==='youtube'?5:.05);
    runtime.close();
  });
}

test('YouTube: mounting beneath a stationary pointer does not expand the slider',async()=>{
  const {runtime}=await loadPlatform(platforms[0]);
  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  overlay.dispatchEvent(new runtime.window.MouseEvent('mouseenter'));
  assert.ok(overlay.classList.contains('tm-collapsed'));
  runtime.window.dispatchEvent(new runtime.window.MouseEvent('pointermove'));
  overlay.dispatchEvent(new runtime.window.MouseEvent('mouseenter'));
  assert.ok(overlay.classList.contains('tm-expanded'));
  runtime.close();
});

test('YouTube: clicking the video surface dismisses options without reaching playback',async()=>{
  const {runtime,fixture}=await loadPlatform(platforms[0]);
  runtime.document.getElementById('tm-volume-options-button').click();
  const popup=runtime.document.getElementById('tm-volume-options-popup');
  assert.equal(popup.hasAttribute('hidden'),false);

  let playbackClicks=0;
  fixture.player.addEventListener('click',()=>playbackClicks++);
  fixture.video.dispatchEvent(new runtime.window.MouseEvent('click',{bubbles:true,cancelable:true}));

  assert.equal(popup.hasAttribute('hidden'),true);
  assert.equal(playbackClicks,0);
  runtime.close();
});

test('YouTube: clicking the video surface collapses a held slider and reaches playback',async()=>{
  const {runtime,fixture}=await loadPlatform(platforms[0]);
  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  const slider=runtime.document.getElementById('tm-volume-slider-range');

  slider.value='65';
  slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
  assert.ok(overlay.classList.contains('tm-expanded'));
  assert.equal(overlay.dataset.tmKeepExpanded,'true');

  let playbackClicks=0;
  fixture.player.addEventListener('click',()=>playbackClicks++);
  fixture.video.dispatchEvent(new runtime.window.MouseEvent('click',{bubbles:true,cancelable:true}));

  assert.ok(overlay.classList.contains('tm-collapsed'));
  assert.equal(overlay.dataset.tmKeepExpanded,'false');
  assert.equal(playbackClicks,1);
  runtime.close();
});

test('Twitch: hiding controls clears interaction expansion until the next slider hover',async()=>{
  const {runtime}=await loadPlatform(platforms[1]);
  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  const slider=runtime.document.getElementById('tm-volume-slider-range');
  const controls=runtime.document.querySelector('[data-a-target="player-controls"]');

  overlay.dispatchEvent(new runtime.window.MouseEvent('mouseenter'));
  slider.value='65';
  slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
  assert.ok(overlay.classList.contains('tm-expanded'));

  controls.setAttribute('data-a-visible','false');
  await new Promise(resolve=>runtime.window.setTimeout(resolve,0));
  assert.ok(overlay.classList.contains('tm-collapsed'));
  assert.equal(overlay.dataset.tmKeepExpanded,'false');

  controls.setAttribute('data-a-visible','true');
  await new Promise(resolve=>runtime.window.setTimeout(resolve,0));
  assert.ok(overlay.classList.contains('tm-collapsed'));
  runtime.close();
});

test('Twitch: on-video slider expands on deliberate hover while controls are hidden',async()=>{
  const {runtime}=await loadPlatform(platforms[1],current=>{
    current.window.localStorage.setItem('tm-twitch-volume-slider-location','video');
  });
  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  const controls=runtime.document.querySelector('[data-a-target="player-controls"]');

  assert.ok(overlay.classList.contains('tm-collapsed'));
  assert.equal(overlay.parentElement.className,'video-player');

  controls.setAttribute('data-a-visible','false');
  await new Promise(resolve=>runtime.window.setTimeout(resolve,0));
  assert.ok(overlay.classList.contains('tm-collapsed'));

  runtime.window.dispatchEvent(new runtime.window.MouseEvent('pointermove',{bubbles:true}));
  overlay.dispatchEvent(new runtime.window.MouseEvent('mouseenter'));
  assert.ok(overlay.classList.contains('tm-expanded'));

  controls.setAttribute('aria-hidden','true');
  await new Promise(resolve=>runtime.window.setTimeout(resolve,0));
  assert.ok(overlay.classList.contains('tm-expanded'));
  runtime.close();
});

test('Twitch: video click after slider interaction keeps native controls open',async()=>{
  const {runtime,fixture}=await loadPlatform(platforms[1]);
  const overlay=runtime.document.getElementById('tm-volume-slider-overlay');
  const slider=runtime.document.getElementById('tm-volume-slider-range');
  const controls=runtime.document.querySelector('[data-a-target="player-controls"]');

  slider.value='65';
  slider.dispatchEvent(new runtime.window.Event('input',{bubbles:true}));
  assert.ok(overlay.classList.contains('tm-expanded'));
  assert.equal(overlay.dataset.tmKeepExpanded,'true');

  let pointerDownReachedVideo=false;
  let playbackClicks=0;
  fixture.video.addEventListener('pointerdown',()=>{
    pointerDownReachedVideo=true;
    controls.setAttribute('data-a-visible','false');
    controls.setAttribute('aria-hidden','true');
  });
  fixture.video.addEventListener('click',()=>playbackClicks++);
  fixture.video.dispatchEvent(new runtime.window.MouseEvent('pointerdown',{bubbles:true,cancelable:true}));
  await new Promise(resolve=>runtime.window.setTimeout(resolve,0));
  assert.equal(pointerDownReachedVideo,true);
  assert.equal(controls.getAttribute('data-a-visible'),'true');
  assert.equal(controls.getAttribute('aria-hidden'),'false');

  fixture.video.dispatchEvent(new runtime.window.MouseEvent('click',{bubbles:true,cancelable:true}));
  await new Promise(resolve=>runtime.window.setTimeout(resolve,0));

  assert.ok(overlay.classList.contains('tm-collapsed'));
  assert.equal(overlay.dataset.tmKeepExpanded,'false');
  assert.equal(playbackClicks,1);
  assert.equal(controls.getAttribute('data-a-visible'),'true');
  assert.equal(controls.getAttribute('aria-hidden'),'false');

  runtime.document.body.dispatchEvent(new runtime.window.MouseEvent('click',{bubbles:true,cancelable:true}));
  assert.equal(controls.getAttribute('data-a-visible'),'false');
  assert.equal(controls.getAttribute('aria-hidden'),'true');
  runtime.close();
});

test('YouTube: /live/ URLs mount the volume slider and options button', async t => {
  const runtime = createRuntime('https://www.youtube.com/live/liveStreamId', { runScripts: 'outside-only' });
  t.after(() => runtime.close());
  youtubeFixture(runtime.document);
  const source = await readFile(new URL('../../dist/youtube-volume-slider.user.js', import.meta.url), 'utf8');
  runtime.window.eval(source);
  await waitForTimers(runtime);
  assert.ok(runtime.document.getElementById('tm-volume-slider-overlay'));
  assert.ok(runtime.document.getElementById('tm-volume-options-button'));
});

test('YouTube: focused slider ArrowLeft/ArrowRight respect configured adjustment step above 1%', async t => {
  const { runtime, fixture } = await loadPlatform(platforms[0], current => {
    current.window.localStorage.setItem(platforms[0].volumeKey, '50');
    current.window.localStorage.setItem(platforms[0].stepKey, '10');
  });
  t.after(() => runtime.close());
  const slider = runtime.document.getElementById('tm-volume-slider-range');
  const right = new runtime.window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true });
  slider.dispatchEvent(right);
  assert.equal(right.defaultPrevented, true);
  assert.equal(slider.value, '60');
  assert.equal(fixture.state.volume, 60);
  const left = new runtime.window.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true });
  slider.dispatchEvent(left);
  assert.equal(left.defaultPrevented, true);
  assert.equal(slider.value, '50');
  assert.equal(fixture.state.volume, 50);
});

for (const config of platforms) test(`${config.name}: wheel scrolling works across the expanded slider track and repeats on M are ignored`, async t => {
  const { runtime, fixture } = await loadPlatform(config, current => {
    current.window.localStorage.setItem(config.volumeKey, '50');
    current.window.localStorage.setItem(config.muteKey, 'false');
    current.window.localStorage.setItem(config.stepKey, '5');
  });
  t.after(() => runtime.close());
  const slider = runtime.document.getElementById('tm-volume-slider-range');
  const wheelUp = new runtime.window.Event('wheel', { bubbles: true, cancelable: true });
  Object.defineProperty(wheelUp, 'deltaY', { value: -100 });
  slider.dispatchEvent(wheelUp);
  assert.equal(wheelUp.defaultPrevented, true);
  assert.equal(slider.value, '55');
  assert.equal(fixture.state.volume, config.file === 'youtube' ? 55 : .55);

  const initialMuted = fixture.state.muted;
  let nativeRepeatHits = 0;
  runtime.document.addEventListener('keydown', event => {
    if (event.key.toLowerCase() === 'm' && event.repeat && !event.target?.closest?.('input')) {
      nativeRepeatHits += 1;
      fixture.state.muted = !fixture.state.muted;
    }
  });
  const repeatedM = new runtime.window.KeyboardEvent('keydown', { key: 'm', repeat: true, bubbles: true, cancelable: true });
  runtime.document.body.dispatchEvent(repeatedM);
  assert.equal(repeatedM.defaultPrevented, true, `${config.name}: held M key repeat is cancelled before native site handlers`);
  assert.equal(nativeRepeatHits, 0, `${config.name}: held M key repeat does not reach native site mute listener`);
  assert.equal(fixture.state.muted, initialMuted, `${config.name}: held M key repeat does not strobe mute`);

  const textInput = runtime.document.createElement('input');
  runtime.document.body.appendChild(textInput);
  const inputRepeatM = new runtime.window.KeyboardEvent('keydown', { key: 'm', repeat: true, bubbles: true, cancelable: true });
  textInput.dispatchEvent(inputRepeatM);
  assert.equal(inputRepeatM.defaultPrevented, false, `${config.name}: held M key repeat still works in text inputs`);
});

for (const config of platforms) test(`${config.name}: storage events sync settings across tabs and legacy keys are cleaned up`, async t => {
  const legacyOverlayKey = config.file === 'youtube' ? 'tm-yt-overlay-enabled' : 'tm-twitch-overlay-enabled';
  const legacyPlacementKey = config.modeKey.replace('-mode', '-replace-placement');
  const { runtime } = await loadPlatform(config, current => {
    current.window.localStorage.setItem(legacyOverlayKey, 'false');
    current.window.localStorage.setItem(legacyPlacementKey, 'native');
  });
  t.after(() => runtime.close());
  assert.equal(runtime.window.localStorage.getItem(legacyOverlayKey), null);
  assert.equal(runtime.window.localStorage.getItem(legacyPlacementKey), null);

  runtime.window.localStorage.setItem(config.appearanceKey, 'classic');
  runtime.window.dispatchEvent(new runtime.window.StorageEvent('storage', {
    key: config.appearanceKey,
    newValue: 'classic',
    storageArea: runtime.window.localStorage
  }));
  assert.equal(runtime.document.getElementById('tm-volume-slider-overlay').dataset.tmAppearance, 'classic');

  runtime.window.localStorage.setItem(config.stepKey, '10');
  runtime.window.dispatchEvent(new runtime.window.StorageEvent('storage', {
    key: config.stepKey,
    newValue: '10',
    storageArea: runtime.window.localStorage
  }));
  assert.equal(runtime.document.getElementById('tm-volume-slider-range').dataset.tmVolumeStep, '10');
});

test('YouTube: arrows inside a native player menu reach the menu instead of changing volume', async () => {
  const {runtime,fixture}=await loadPlatform(platforms[0],(current,{player})=>{
    player.insertAdjacentHTML('beforeend','<div class="ytp-popup ytp-settings-menu"><div role="menu"><div id="menu-item" role="menuitem" tabindex="0">Quality</div></div></div>');
    player.tabIndex=0;
  });
  const press=(target)=>{
    target.focus();
    const event=new runtime.window.KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true});
    target.dispatchEvent(event);
    return event;
  };
  const item=runtime.document.getElementById('menu-item');
  let received=0;
  item.addEventListener('keydown',()=>{received++;});
  const before=fixture.state.volume;
  assert.equal(press(item).defaultPrevented,false);
  assert.equal(received,1);
  assert.equal(fixture.state.volume,before);
  assert.equal(press(fixture.player).defaultPrevented,true);
  assert.equal(fixture.state.volume,before-5);
});
