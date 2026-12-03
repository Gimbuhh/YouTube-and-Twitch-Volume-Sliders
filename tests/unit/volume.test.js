import test from 'node:test';
import assert from 'node:assert/strict';
import { createMutePersistence, createVolumePersistence } from '../../src/shared/volume.js';

test('volume persistence owns custom-step snapping, debounce cancellation, and saved parsing', () => {
  const values=new Map([['volume','35']]); let pending=null; let cleared=0;
  const window={setTimeout:fn=>{pending=fn;return 1;},clearTimeout:()=>{cleared++;pending=null;}};
  const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  let step=5;
  const persistence=createVolumePersistence({window,storage,storageKey:'volume',debounceMs:150,getVolumeStep:()=>step});
  assert.equal(persistence.getSavedVolume(),35);
  for (const [raw, expected] of [['125px', 100], ['-8', 0], ['nope', null]]) {
    values.set('volume', raw);
    assert.equal(persistence.getSavedVolume(), expected);
  }
  values.delete('volume');
  assert.equal(persistence.getSavedVolume(), null);
  const slider={value:'47'}; assert.equal(persistence.readSteppedSliderValue(slider),45); assert.equal(slider.value,'45');
  step=2; slider.value='47'; assert.equal(persistence.readSteppedSliderValue(slider),48); assert.equal(slider.value,'48');
  persistence.scheduleSaveVolume(60); persistence.scheduleSaveVolume(65); assert.equal(cleared,1); pending();
  assert.equal(values.get('volume'),'65');
  persistence.scheduleSaveVolume(70); persistence.flushScheduledSaveVolume();
  assert.equal(values.get('volume'),'70'); assert.equal(pending,null);
  persistence.saveVolume(75); persistence.flushScheduledSaveVolume();
  assert.equal(values.get('volume'),'75','a consumed save cannot be flushed again');
  persistence.scheduleSaveVolume(80); persistence.cancelScheduledSaveVolume(); persistence.flushScheduledSaveVolume();
  assert.equal(values.get('volume'),'75','explicit cancellation discards the pending save');
});

test('volume and mute persistence fall back to session memory when storage is blocked', () => {
  const window = { setTimeout: fn => { fn(); return 1; }, clearTimeout: () => {} };
  const brokenStorage = {
    getItem() { throw new Error('denied'); },
    setItem() { throw new Error('denied'); }
  };
  const vol = createVolumePersistence({ window, storage: brokenStorage, storageKey: 'v', debounceMs: 10, getVolumeStep: () => 1 });
  assert.equal(vol.getSavedVolume(), null);
  vol.saveVolume(42);
  assert.equal(vol.getSavedVolume(), 42);

  const mute = createMutePersistence({ storage: null, storageKey: 'm' });
  assert.equal(mute.readSavedMute(), null);
  mute.saveMute(true);
  assert.equal(mute.readSavedMute(), true);
  mute.saveMute(false);
  assert.equal(mute.readSavedMute(), false);
});
