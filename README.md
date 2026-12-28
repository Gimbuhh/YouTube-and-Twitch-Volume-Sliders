# YouTube and Twitch Volume Sliders

Compact, accessible volume controls for YouTube and Twitch, distributed as standalone userscripts for Tampermonkey and Violentmonkey.

Both scripts replace or complement the sites' native controls with a small indicator that expands into a full slider when needed. They share the same tested core while keeping site-specific behavior isolated.

## Preview

<details open>
<summary>YouTube theme</summary>

<table>
  <tr>
    <td align="center" valign="middle" width="58%">
      <strong>New</strong><br>
      <img src="docs/images/demo-youtube-volume-slider-expanded.png" alt="New expanded YouTube volume slider with 30 inside the circle, the static normalization icon, and a red slider track" width="420"><br><br>
      <strong>Classic</strong><br>
      <img src="docs/images/demo-youtube-volume-slider-classic.png" alt="Classic YouTube volume slider with a speaker, 30 percent label, normalization icon, and red slider track" width="420">
    </td>
    <td align="center" valign="middle" width="42%">
      <img src="docs/images/demo-youtube-settings-menu.png" alt="Current YouTube Volume Slider Options menu, including the Audio section with normalization enabled" width="240"><br>
      <img src="docs/images/demo-youtube-options-controls.svg" alt="YouTube player controls showing the Volume Slider Options button next to the settings gear" width="240">
    </td>
  </tr>
</table>
</details>

<details>
<summary>Twitch theme</summary>

<table>
  <tr>
    <td align="center" valign="middle" width="58%">
      <strong>New</strong><br>
      <img src="docs/images/demo-twitch-volume-slider-expanded.png" alt="New expanded Twitch volume slider with 30 inside the circle, the static normalization icon, and a purple slider track" width="420"><br><br>
      <strong>Classic</strong><br>
      <img src="docs/images/demo-twitch-volume-slider-classic.png" alt="Classic Twitch volume slider with a speaker, 30 percent label, normalization icon, and purple slider track" width="420">
    </td>
    <td align="center" valign="middle" width="42%">
      <img src="docs/images/demo-twitch-settings-menu.png" alt="Current Twitch Volume Slider Options menu, including the Audio section with normalization enabled" width="240"><br>
      <img src="docs/images/demo-twitch-options-controls.svg" alt="Twitch player controls showing the Volume Slider Options button next to the settings button" width="240">
    </td>
  </tr>
</table>
</details>

The control and settings screenshots come from the built userscripts in local player fixtures, with normalization enabled. The feature is off by default. See [testing](docs/testing.md) to regenerate them.

## Install

### Requirements

- A modern browser
- A current userscript manager, such as [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/)

### GitHub Releases

Download: [GitHub Releases](https://github.com/Gimbuhh/YouTube-and-Twitch-Volume-Sliders/releases)

Install the latest release: [YouTube userscript](https://github.com/Gimbuhh/YouTube-and-Twitch-Volume-Sliders/releases/latest/download/youtube-volume-slider.user.js) or [Twitch userscript](https://github.com/Gimbuhh/YouTube-and-Twitch-Volume-Sliders/releases/latest/download/twitch-volume-slider.user.js). Approve the install prompt in your userscript manager, then reload the video page.

### Tampermonkey Setup

1. Install [Tampermonkey](https://www.tampermonkey.net/) for your browser.
2. In Chrome, open `chrome://extensions`, select **Details** on Tampermonkey, and enable **Allow user scripts** if it appears.
3. Open the `.user.js` asset from the latest release and select **Install** when Tampermonkey prompts you.

## Features

- Compact control that expands to a full range slider
- Optional native-control replacement and persistent volume settings
- Opt-in loudness normalization for supported browsers and streams
- Configurable 1%, 2%, 5%, or 10% adjustment steps for dragging and scrolling across the volume pill (hold `Shift` for 1% fine control)
- Adaptive slider marks with easy-to-press 10% targets at fine adjustment steps
- Consistent 5% Arrow Up and Arrow Down volume changes
- On-video volume percentages and Muted/Unmuted feedback for the M shortcut
- Adjustable on-video slider size for larger remote-control displays
- Mute-safe restoration across reloads, YouTube `/live/` URLs, single-page navigation, and open tabs
- Keyboard and screen-reader accessible mute and options controls
- Site-specific YouTube and Twitch adapters backed by shared UI and lifecycle code

## Settings

Open **Volume Slider Options** beside the player’s native settings button. Choose On, Off, or Replace native under **Mode**. In short players, **Mode** scrolls with the settings below the tabs. Replace native always uses the site's original volume position. Its arrow points up while choices are open and down when closed. **General** contains audio normalization, adjustment step, and behavior. **Appearance** contains icon style and bar thickness, plus size and opacity when **General → Show on video** is enabled.

When Options opens, press Tab to reach the first control or Shift+Tab to reach the last. With a tab focused, Left and Right switch tabs. Home and End select the first and last tab. Escape closes Options and returns focus to the options button.

If you move focus to another control or the player hides or removes the dialog, Options releases Tab and Escape. In YouTube’s player menus, Up and Down navigate the menu without changing the volume.

<table>
  <tr>
    <td align="center"><strong>YouTube · Appearance</strong><br><img src="docs/images/demo-youtube-appearance-settings.png" alt="YouTube Appearance tab with icon style, bar thickness, and the on-video settings hint" width="288"></td>
    <td align="center"><strong>Twitch · Appearance</strong><br><img src="docs/images/demo-twitch-appearance-settings.png" alt="Twitch Appearance tab with icon style, bar thickness, and the on-video settings hint" width="288"></td>
  </tr>
</table>

## Volume adjustment

The **Adjustment step** option controls slider dragging and scrolling on the volume pill. The selected value is saved separately for YouTube and Twitch.

Small trackpad movements accumulate before changing volume; normal mouse-wheel input keeps one selected step per event. Browser zoom gestures pass through the circular control without adjusting volume.

| Adjustment step | Slider marks |
| --- | --- |
| 1% | Taller marks every 10%; dragging remains precise to 1% |
| 2% | Marks every 2%, with taller marks every 10% |
| 5% | Marks every 5%, with taller marks every 10% |
| 10% | Taller marks every 10% |

With the 1% or 2% setting, pressing on or close to a taller mark selects that 10% value directly. Moving the grabber still uses the selected fine step. Arrow Up and Arrow Down remain fixed at 5% whenever the custom volume control handles them, independent of the adjustment-step setting.

The Twitch script also runs a small keyboard relay in Twitch's official extension frames (`*.ext-twitch.tv`). This keeps Space, M mute, and volume arrows working when an extension overlay has focus. Text fields, buttons, and keys handled by the extension keep their normal behavior; audio analysis runs only in the player page.

## Loudness normalization

**Auto-normalize volume** keeps videos and streams closer in loudness and reduces loud spikes. Quiet audio recovers sooner after a loud passage or a brief spike following silence. Your slider stays at the volume you choose.

Enable it in **Volume Slider Options → General → Audio → Auto-normalize volume**. It starts off and saves separately for YouTube and Twitch.

- **Status:** A waveform icon shows it’s on and reports live output on hover. In Audio settings, **Selected** shows your slider setting and **Output** shows the adjusted level. Both update together without fading.
- **Limits:** It adds a small audio delay and won’t make every source equally loud. If unavailable, ordinary playback continues at your chosen volume.
- **Privacy:** Audio stays on your device, with no microphone access, recording, or uploads.

<table>
  <tr>
    <td align="center"><strong>YouTube</strong><br><img src="docs/images/demo-youtube-normalization-settings.png" alt="YouTube Audio settings showing Auto-normalize volume enabled, Active, and output 17 percent for a 30 percent setting" width="288"></td>
    <td align="center"><strong>Twitch</strong><br><img src="docs/images/demo-twitch-normalization-settings.png" alt="Twitch Audio settings showing Auto-normalize volume enabled, Active, and output 17 percent for a 30 percent setting" width="288"></td>
  </tr>
</table>

See the [normalization guide](docs/normalization.md) for compatibility and troubleshooting.

## Development

npm is the repository's only supported package manager.

```sh
npm ci
npm run browsers:install
npm run check
npm run release -- 3.1
```

Edit canonical code under `src/`; never edit `dist/` manually. `dist/` is deterministically generated from `src/`, and historical releases are published on GitHub Releases and preserved in Git tags. See [architecture](docs/architecture.md), [testing](docs/testing.md), [releasing](docs/releasing.md), and [contributing](CONTRIBUTING.md).

Full verification requires Google Chrome, the isolated Firefox test build, and FFmpeg. `npm test` and `npm run check` include both browsers by default; use `npm run check:core` for a quick browser-independent development check.

The userscripts and this repository are made and maintained with AI.

`node_modules/` is machine-local and intentionally excluded. Recreate it with `npm ci` and the frozen lockfile instead of copying it between Windows and macOS; npm installs native packages for the current machine.

## Releases

Every release contains the standalone `.user.js` files available for that version and matching release notes. The maintained history is recorded in the [changelog](CHANGELOG.md), and the evidence-based [version history](docs/version-history.md) covers original pre-project builds published on GitHub Releases.

Pull requests and pushes run the core and Chrome checks on Windows and the Firefox suite on Linux. Pushing a version tag such as `v3.1` reruns both browser suites and publishes both verified scripts as GitHub Release assets. See [releasing](docs/releasing.md) for the maintainer workflow.

## Contributing

Bug reports and focused pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before changing source or generated artifacts. Please report security concerns according to [SECURITY.md](SECURITY.md).

## Privacy

The userscripts make no network requests or telemetry calls. Settings remain in each site's `localStorage`.

If browser storage is unavailable, option changes and resets remain effective for the current page session but cannot be retained after reloading.

## Troubleshooting

Reload the video page after installation, confirm the userscript is enabled for the matching domain, and check that its mode is not set to Off. If site markup changes, run `npm run check` and report the affected site, browser, userscript manager, and page type.
