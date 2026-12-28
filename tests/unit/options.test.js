import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { bindOptionsPopupKeyboard, getOptionsPopupFocusable } from '../../src/shared/options.js';

test('focusable options exclude hidden ancestors and roving radio stops',()=>{
  const dom=new JSDOM('<div id="popup"><button id="first">First</button><div style="display:none"><button id="hidden">Hidden</button></div><div role="radiogroup"><button id="selected" role="radio" tabindex="0">Selected</button><button id="other" role="radio" tabindex="-1">Other</button></div></div>');
  const popup=dom.window.document.getElementById('popup');
  assert.deepEqual(getOptionsPopupFocusable(popup).map(element=>element.id),['first','selected']);
  dom.window.close();
});

test('Escape keeps the options dialog open while a native select picker is open',()=>{
  const dom=new JSDOM('<div id="popup"><select id="mode"><option>On</option></select></div>');
  const { document }=dom.window;
  const popup=document.getElementById('popup');
  const select=document.getElementById('mode');
  let closed=0;
  let open=true;
  const origQuerySelector=popup.querySelector.bind(popup);
  popup.querySelector=selector=>selector==='select:open'?(open?select:null):origQuerySelector(selector);
  const cleanup=bindOptionsPopupKeyboard({document,popup,closePopup:()=>{closed++;}});

  const firstEscape=new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true});
  select.dispatchEvent(firstEscape);
  assert.equal(closed,0);
  assert.equal(firstEscape.defaultPrevented,false);

  open=false;
  const secondEscape=new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true});
  select.dispatchEvent(secondEscape);
  assert.equal(closed,1);
  assert.equal(secondEscape.defaultPrevented,true);

  cleanup();
  dom.window.close();
});

test('unfocused page keys belong to the open options dialog but other controls keep theirs',()=>{
  const dom=new JSDOM('<button id="outside">Outside</button><div id="popup"><button id="first">First</button><button id="last">Last</button></div>');
  const { document, KeyboardEvent }=dom.window;
  const popup=document.getElementById('popup');
  let closed=0;
  const cleanup=bindOptionsPopupKeyboard({document,popup,closePopup:()=>{closed++;}});
  const press=(target,key,init={})=>{
    const event=new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...init});
    target.dispatchEvent(event);
    return event;
  };

  const outside=document.getElementById('outside');
  outside.focus();
  assert.equal(press(outside,'Escape').defaultPrevented,false);
  assert.equal(closed,0);

  outside.blur();
  assert.equal(document.activeElement,document.body);
  press(document.body,'Tab');
  assert.equal(document.activeElement.id,'first');
  document.activeElement.blur();
  press(document.body,'Tab',{shiftKey:true});
  assert.equal(document.activeElement.id,'last');
  document.activeElement.blur();
  assert.equal(press(document.body,'Escape').defaultPrevented,true);
  assert.equal(closed,1);

  cleanup();
  dom.window.close();
});

test('removed or hidden dialogs release page keys without restoring focus', t => {
  const dom = new JSDOM('<div id="host"><div id="popup"><button>Setting</button></div></div>');
  t.after(() => dom.window.close());
  const { document, KeyboardEvent } = dom.window;
  const popup = document.getElementById('popup');
  const host = popup.parentElement;
  for (const state of ['removed', 'hidden', 'parent hidden']) {
    host.append(popup);
    popup.hidden = state === 'hidden';
    host.style.display = state === 'parent hidden' ? 'none' : '';
    if (state === 'removed') popup.remove();
    for (const key of ['Escape', 'Tab']) {
      const closed = [];
      const cleanup = bindOptionsPopupKeyboard({ document, popup, closePopup: restore => closed.push(restore) });
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      document.body.dispatchEvent(event);
      cleanup();
      assert.equal(event.defaultPrevented, false);
      assert.deepEqual(closed, [false]);
      assert.equal(document.activeElement, document.body);
    }
  }
});
