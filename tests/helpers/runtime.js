import { after } from 'node:test';
import { JSDOM } from 'jsdom';

const openRuntimes = new Set();

export function closeOpenRuntimes() {
  for (const runtime of [...openRuntimes]) {
    runtime.close();
  }
}

// Run after all tests and their t.after() hooks finish so async test teardowns
// (which may await JSDOM timers) complete before any leaked runtimes are closed.
after(closeOpenRuntimes);

export function createRuntime(url = 'https://www.youtube.com/watch?v=test', options = {}) {
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url, pretendToBeVisual: true, ...options });
  const liveObservers = new Set();
  const NativeObserver = dom.window.MutationObserver;
  dom.window.MutationObserver = class extends NativeObserver {
    observe(target, observeOptions) { super.observe(target, observeOptions); liveObservers.add(this); }
    disconnect() { liveObservers.delete(this); super.disconnect(); }
  };
  let closed = false;
  const runtime = {
    dom,
    window: dom.window,
    document: dom.window.document,
    liveObservers,
    close: () => {
      if (closed) return;
      closed = true;
      openRuntimes.delete(runtime);
      for (const observer of [...liveObservers]) observer.disconnect();
      dom.window.close();
    }
  };
  openRuntimes.add(runtime);
  return runtime;
}
