import { chromium, firefox } from 'playwright-core';

// Each launch uses an isolated temporary profile. Missing prerequisites are errors.
export function launchChrome(args = []) {
  const executablePath = process.env.VOLUME_SLIDER_CHROME || process.env.CHROME_PATH;
  return chromium.launch({ headless: true, ...(executablePath ? { executablePath } : { channel: 'chrome' }), args });
}

export async function launchFirefox() {
  const executablePath = process.env.VOLUME_SLIDER_FIREFOX || process.env.FIREFOX_PATH;
  try {
    return await firefox.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
      firefoxUserPrefs: { 'media.autoplay.default': 0 }
    });
  } catch (error) {
    if (process.platform === 'darwin' && /Could not find profile folder/i.test(String(error?.message || ''))) {
      throw new Error(
        `Playwright Firefox could not initialize a profile on macOS. Run "npm run browsers:install" to install the matching Playwright Firefox build, or grant your terminal app Privacy & Security access if macOS is blocking Firefox startup.\n${error.message}`,
        { cause: error }
      );
    }
    throw error;
  }
}
