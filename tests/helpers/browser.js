import { chromium, firefox } from 'playwright-core';

function chromeLaunchOptions(args = []) {
  const executablePath = process.env.VOLUME_SLIDER_CHROME || process.env.CHROME_PATH;
  return { headless: true, ...(executablePath ? { executablePath } : { channel: 'chrome' }), args };
}

function firefoxLaunchOptions() {
  const executablePath = process.env.VOLUME_SLIDER_FIREFOX || process.env.FIREFOX_PATH;
  return {
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    firefoxUserPrefs: { 'media.autoplay.default': 0 }
  };
}

function wrapFirefoxLaunchError(error) {
  if (process.platform === 'darwin' && /Could not find profile folder/i.test(String(error?.message || ''))) {
    return new Error(
      `Playwright Firefox could not initialize a profile on macOS. Run "npm run browsers:install" to install the matching Playwright Firefox build, or grant your terminal app Privacy & Security access if macOS is blocking Firefox startup.\n${error.message}`,
      { cause: error }
    );
  }
  return error;
}

export function launchChromeServer(args = []) {
  return chromium.launchServer(chromeLaunchOptions(args));
}

export async function launchFirefoxServer() {
  try {
    return await firefox.launchServer(firefoxLaunchOptions());
  } catch (error) {
    throw wrapFirefoxLaunchError(error);
  }
}

// Each launch uses an isolated temporary profile; when a shared browser server
// is provided by scripts/browser-checks.mjs, connect() still isolates every
// test in its own browser context. Missing prerequisites are errors.
export function launchChrome(args = []) {
  const wsEndpoint = process.env.VOLUME_SLIDER_CHROME_WS;
  if (wsEndpoint) return chromium.connect(wsEndpoint);
  return chromium.launch(chromeLaunchOptions(args));
}

export async function launchFirefox() {
  const wsEndpoint = process.env.VOLUME_SLIDER_FIREFOX_WS;
  if (wsEndpoint) return firefox.connect(wsEndpoint);
  try {
    return await firefox.launch(firefoxLaunchOptions());
  } catch (error) {
    throw wrapFirefoxLaunchError(error);
  }
}
