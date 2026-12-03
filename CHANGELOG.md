# Changelog

All notable changes to the maintained userscripts are documented here. Historical release artifacts from `1.0` onward are published on GitHub Releases and preserved in Git tags.

## 3.1 - 2026-12-03

### Added

- **Both:** Settings synchronize across open tabs on the same site via browser storage events.
- **Both:** Holding `Shift` while scrolling or dragging the volume slider temporarily uses `1%` fine precision regardless of the selected adjustment step.
- **YouTube:** Live stream watch URLs (`/live/...`) are supported alongside `/watch`.
- **Twitch:** The `M` mute key relays through focused official Twitch extension overlays alongside `Space` and volume arrows.

### Changed

- **Both:** Wheel volume scrolling applies across the entire expanded volume pill rather than only the circular icon.
- **Both:** The volume pill expand/collapse animation glides inner controls in after opening, fades them out ahead of the closing edge without clipping or padding jumps, and honors `prefers-reduced-motion`.
- **Both:** **Volume Slider Options** and keyboard volume feedback match each platform's native typography with a subtle frosted glass backdrop, and Options toggle switches transition smoothly between on and off states (respecting `prefers-reduced-motion`).
- **Both:** The **Auto-normalize volume** status card expands and collapses smoothly in a single motion at its full height instead of jumping in two steps as live audio details load or playback pauses (respecting `prefers-reduced-motion`).
- **Both:** The normalization waveform tooltip displays live output and selected levels while active, and the Options Audio status dot distinguishes active, idle, warning, and error states.
- **Both:** Dragging **On-video size** previews the expanded volume pill live.
- **Both:** Performance improvements reduce CPU and DOM work across playback, idle tabs, and UI interactions:
  - Audio normalization moves sample validation out of the per-sample loop, maintains an incremental sorted loudness window instead of sorting every frame, caches its AudioWorklet module per `AudioContext`, pauses background checks on settled paused tabs, and skips UI refreshes when visible output levels have not changed.
  - Slider dragging avoids synchronous `getComputedStyle` reads via CSS `var()` math, tick layout updates skip unchanged passes, tooltip scroll/resize listeners are passive, resize updates coalesce into `requestAnimationFrame`, and Twitch filters chat and custom-UI mutations in a single pass.
- **YouTube:** The expanded pill applies a subtle frosted backdrop blur when YouTube's modern player layout is active.
- **Twitch:** **Volume Slider Options** uses a 20 px icon matching native Twitch player controls and self-contained wrapper layout styling.

### Fixed

- **Both:** Pressing `Escape` while the **Mode** dropdown is open dismisses only the dropdown instead of closing **Volume Slider Options**.
- **Both:** Held `M` key repeats no longer rapidly toggle mute, and shortcut filters consistently skip `contenteditable`, `role="textbox"`, and IME composition targets.
- **Both:** Volume and mute choices fall back to in-memory session storage when browser storage is blocked, and obsolete legacy preference keys are removed on startup.
- **Both:** Track fill alignment stays accurate immediately during **Bar thickness** and compact-layout updates without forced style reads.
- **Both:** Analysis AudioWorklet module registration is cached per `AudioContext` across video navigations and enable/disable cycles.
- **YouTube:** `ArrowLeft` and `ArrowRight` on the focused volume slider step cleanly at 2%, 5%, and 10% adjustment-step settings.
- **Twitch:** Pending debounced volume writes flush on player disposal so quick channel changes do not drop recent adjustments.

## 3.0.1 - 2026-10-30

### Fixed

- **Both:** Resuming a paused video with Auto-normalize volume enabled no longer produces a robotic burst or a short pop.
- **Both:** The normalization icon stays visible while playback and captured audio resume, instead of briefly disappearing.

## 3.0 - 2026-10-28

### Added

- **Both:** **Auto-normalize volume** keeps sources closer in loudness, protects against loud spikes before playback, and preserves the chosen slider value and mute state.
  - The option starts disabled, saves separately for each site, and shows its current status under General → Audio in Volume Slider Options.
  - Audio settings show adjusted output separately from the selected level. Stream restarts preserve the selection and mute choice, including after blocked Twitch ads. Player volume arrows adjust the selection in five-point steps. Native volume controls still work.
  - Normalization keeps speech steady between words, remembers the usual listening level through quiet passages and silent gaps, and recovers smoothly after brief peaks and sustained loud passages.
  - Normalization reduces background work during playback and suspends audio processing while paused.
  - Audio stays quiet until protection is ready on page loads, video changes, and stream restarts, including while Twitch finishes loading audio. Source changes fade smoothly.
  - Temporary audio access failures retry automatically.
  - A waveform icon shows normalization is on, including during pause and mute, and hides if analysis is blocked or unavailable.
  - Turning the option or slider mode off restores the chosen volume; inaccessible audio falls back to ordinary playback.
  - Normalization takes priority over Twitch's 7TV compressor when enabled, with clear feedback when switching requires a reload.

### Changed

- **Both:** Volume numbers use clearer type, more consistent centering, and a natural-width “100”.
- **Both:** Control tooltips match the site's styling and behavior, and the Options button is labeled **Volume Slider Options**.
- **Both:** Volume arrows show a compact on-video percentage and matching speaker icon with normalization on or off. The M shortcut shows matching Muted/Unmuted icons and labels even when the player is not focused, without changing the selected volume or duplicating native YouTube feedback.
- **Both:** Volume Slider Options groups listening and behavior settings in **General**, with visual controls in **Appearance**, clearer toggles, and compact audio feedback. The options icon animates with the menu state. The borderless Mode dropdown stays above both tabs, keeps choices readable across browser themes, and points its arrow up while open and down when closed.
- **Both:** Replace native always uses the original volume position; the redundant Placement choices are removed.

### Fixed

- **Both:** Normalization fades smoothly through audio restarts and navigation in Firefox, and the waveform indicator has a readable screen-reader description.
- **Both:** The volume pill collapses reliably after interaction, stays expanded while dragging or its controls have keyboard focus, and preserves the remaining grace period after each wheel adjustment.
- **Both:** Firefox normalization keeps playing reliably, and wheel changes keep the volume label and colored track in sync.
- **Both:** Slider drags finish once, without reacting to unrelated page releases.
- **Both:** Volume Slider Options keeps its normal height on scrolled pages and stays attached above the player controls.
- **YouTube:** Volume and mute controls keep working when the player API is temporarily unavailable.
- **YouTube:** The time display and scrubber keep updating with Volume Slider Options open, even when the pointer leaves the video.
- **YouTube:** Volume Slider Options stays visible when YouTube retains a hidden progress bar before the active controls. The popup anchors to a rendered progress bar in the current player, falling back to its own button when none is available.
- **Twitch:** Space and volume arrows work through extension overlays once per keypress, without scrolling the page or taking input from extension controls.
- **Twitch:** Volume changes made during startup take priority over the saved-level restore.
- **Twitch:** Volume controls follow rapid player replacements, keep the displayed volume and mute state accurate while the player API recovers, and avoid unnecessary updates from chat activity.
- **Twitch:** Narrow channel, video, and clip players keep the custom slider and Options button when zooming or resizing. Compact preview detection applies only on browsing pages, preventing native volume controls from appearing beside or replacing the custom slider.

### Known limitations

- **Both:** Normalization requires supported browser audio capture and an accessible stream. Approximate loudness leveling cannot eliminate every short peak or perceived difference.

## 2.8.3 - 2026-09-11

### Fixed

- **Both:** Accumulated small trackpad scroll movements before adjusting volume, while preserving discrete mouse-wheel steps.
- **Both:** Preserved browser zoom gestures over the circular volume control.
- **Both:** Kept option changes and resets effective for the current page session when browser storage is unavailable.

## 2.8.2 - 2026-09-05

### Changed

- **Both:** Reduced redundant slider layout updates and options-menu settings reads.

## 2.8.1 - 2026-08-12

### Fixed

- **YouTube:** Kept Volume Slider Options open when it is selected while YouTube's native settings menu is open.

## 2.8 - 2026-08-10

### Added

- **Both:** Added persistent 1%, 2%, 5%, and 10% adjustment-step choices for slider dragging and scrolling, with tick marks that adapt to the selected precision.

### Changed

- **Both:** Made the taller 10% marks direct press targets for the 1% and 2% settings while preserving fine-step dragging.
- **Both:** Standardized Arrow Up and Arrow Down at fixed 5% changes regardless of the selected drag-and-scroll step.
- **Both:** Migrated the previous Snap to 5% preference automatically: enabled settings become 5%, while free-drag settings become 1%.
- **Both:** Kept options-menu button text centered and behavior labels aligned across browser zoom levels.

## 2.7.2 - 2026-08-03

### Fixed

- **Both:** Kept the circular volume arc aligned with its percentage at browser zoom levels other than 100%.

## 2.7.1 - 2026-07-16

### Fixed

- **YouTube:** Prevented the native volume icon from flashing during navigation and mounted the custom control as soon as the incoming player was ready, avoiding a blank control gap.
- **Twitch:** Reapplied the saved volume instead of persisting unexpected player resets while native replacement is active, preventing blocked-ad transitions from sticking at 15%.
- **Twitch:** Preserved saved mute while correcting Twitch's volume during player startup.

### Changed

- **Both:** Consolidated matching pointer, click-snap, wheel, overlay-markup, and cleanup behavior into shared interaction modules to keep the two userscripts consistent.
- **Twitch:** Coordinated options, post-close, and keyboard controls-visibility holds so overlapping interactions no longer release each other's controls state.
- **Twitch:** Left compact preview players on Twitch's native controls so the expanding custom slider no longer crowds out other preview actions.

## 2.7 - 2026-07-11

### Added

- **Twitch:** Added player-focused 5% Up/Down volume adjustments that preserve mute, save the underlying volume for unmuting, and keep player controls visible for three seconds after input.

### Fixed

- **Both:** Kept the saved-volume arc visible while muted while retaining the gray `M` indicator.
- **YouTube:** Preserved exact one-percent keyboard volume steps when snap-to-five is disabled.
- **YouTube:** Kept volume visuals responsive to Up/Down input immediately after dragging the custom slider.
- **YouTube:** Prevented mouse clicks on the mute icon from leaving a keyboard-focus outline on the next arrow-key input.
- **YouTube:** Prevented stale startup volume events from overriding volume selected while a video is loading.
- **YouTube:** Rebound custom controls to the current primary video after player replacement.
- **YouTube:** Restricted volume restoration and custom controls to supported watch pages.
- **YouTube:** Preserved existing native-control visibility values when toggling native replacement.
- **Twitch:** Cancelled delayed volume restoration when its owning player or overlay is replaced.
- **Twitch:** Persisted native mute and unmute changes after startup protection ends.
- **Twitch:** Supported volume control through partial player APIs and failing optional mute methods.
- **Twitch:** Prevented the custom slider from shifting the player controls vertically.

### Changed

- **Both:** Reduced redundant page-observer work while retaining player replacement and overlay reattachment.

## 2.6.9 - 2026-07-02

### Fixed

- Made the expanded volume slider shrink further at 500% browser zoom so it is less likely to be cut off in YouTube and Twitch controls.
- Scaled the slider thumb and track down in the same 500% zoom layout so the control no longer feels oversized inside the shortened pill.
- Reused a medium compact layout on narrow Twitch preview/offline control bars so the expanded slider leaves room for the remaining player buttons without becoming too short at normal page zoom.
- Rebound the Twitch slider when discovery previews switch videos, so volume changes apply to the newly active preview instead of the first preview video.
- Documented the zoom-adaptive slider width in the userscript styles and covered both New and Classic slider appearances with integration tests.

## 2.6.8 - 2026-07-01

### Fixed

- Kept the 5% slider tick marks sharp and aligned when the on-video slider is enlarged, so scaled YouTube and Twitch sliders no longer render ticks beyond the pill or shift after page load.
- Mounted Twitch's custom slider and Slider Options button in offline preview players without freezing the preview video, and uses a shorter expanded slider in those smaller players.

## 2.6.7 - 2026-06-29

### Fixed

- Restored Twitch's saved mute and volume as soon as the video player appears, before the native controls finish mounting, so streams no longer play briefly before the saved mute state applies.
- Added a short startup guard that re-applies saved mute to Twitch's native video element if Twitch resets it while the player initializes.
- Started the Twitch userscript at document-start to match the early bootstrap behavior already used on YouTube.

## 2.6.6 - 2026-06-29

### Fixed

- Rebuilt the 5% slider tick marks as device-pixel-snapped HTML marks so browser zoom no longer makes random ticks look thicker.

## 2.6.5 - 2026-06-29

### Fixed

- Persisted YouTube mute state separately from volume so refreshing after pressing the mute icon keeps the player muted.
- Prevented Twitch's custom volume controls from keeping keyboard focus after mouse interaction, so player shortcuts like Space and F can continue reaching the video.

## 2.6.4 - 2026-06-28

### Fixed

- Matched the New icon style's volume bar length to the Classic style, using the saved label space to shorten the pill instead of extending the bar.
- Rebuilt the 5% tick marks as a single crisp SVG layer so tick thickness stays more even when browser page zoom changes.

### Notes

- Classic style bar geometry remains unchanged.

## 2.6.3 - 2026-06-28

### Fixed

- Stabilized and slightly enlarged the New icon style's in-arc volume number so it no longer repaints from a fallback thickness to the page font thickness during load.
- Retuned the New icon style's volume arc to use pixel-aligned 3px ring geometry, improving its smoothness on 1440p displays.
- Mounted the options button as soon as native player controls appear, before the full custom slider is ready, reducing startup delay next to the native control buttons.
- Rebuilt the slider's 5% tick marks as evenly positioned 1px marks from 5% through 95%, avoiding uneven spacing and edge rendering artifacts.

### Notes

- The Classic icon style is unchanged.

## 2.6.2 - 2026-06-28

### Fixed

- Hid YouTube's native volume button immediately when replace-native mode is active, avoiding the brief native-icon flash during page load.
- Mounted the custom YouTube slider earlier during page load so replace-native mode does not leave a visible gap before the custom control appears.
- Synced the volume arc before the custom slider is inserted and removed the arc fill transition, avoiding the brief low-volume red ring flash.
- Closing the YouTube Slider Options menu outside the player now visually hides the controls without forcing YouTube's sticky hidden-controls state, so hover reveal remains responsive.

### Notes

- Twitch received the shared arc rendering cleanup only; its timing and controls behavior are unchanged.

## 2.6.1 - 2026-06-28

### Added

- Added an Icon style option for choosing between the 2.6 volume number arc and the classic 2.5.3 speaker icon with side percentage text.

### Fixed

- Kept the 5% step markers visible as part of the slider bar throughout expansion instead of fading them in after the pill finishes opening.
- Smoothed collapse timing so the slider visuals do not disappear before the pill has finished shrinking.

### Notes

- New remains the default icon style, so existing 2.6 behavior is preserved unless users choose Classic.

## 2.6 - 2026-06-27

### Added

- Scroll on the circular volume control to raise or lower volume in 5-point steps.

### Changed

- The circular mute control now shows the current volume number instead of a speaker icon, with `M` shown while muted.
- The expanded slider is more compact and sits closer to the circle, returning to the shorter 2.5.3-style length now that the number lives inside the control.
- The number-in-circle design is polished for native-size text, cleaner ring edges, and better centering from 0 to 100.

## 2.5.3 - 2026-06-26

- Matched the custom volume label to YouTube's native control text size, line height, font stack, weight, and text shadow.
- Reduced empty spacing around the custom volume label while keeping short values, long values, and the muted state visually balanced.
- Kept the muted state readable as "Muted".
- Removed redundant hover tooltips from the custom volume slider controls while preserving accessible labels.
- Kept native player settings clicks responsive while the volume options popup is open.

## 2.5.2 - 2026-06-26

- Changed the default Bar thickness setting from 50% to 75%.
- Scaled the volume slider grabber with the selected Bar thickness so it stays visually balanced at thinner and thicker settings.
- Expanded the volume slider while the Bar thickness setting is being dragged when Always expanded is off, then restored the normal collapsed state on release.
- Added on-video opacity previews while dragging: Idle shows the collapsed slider and Active shows the expanded slider.

## 2.5.1 - 2026-06-26

- Fixed Twitch's on-video slider so clicking the video after a slider interaction keeps Twitch's native controls open long enough for the click to behave normally.
- Made the visible slider bar thinner while keeping the larger click and drag target.
- Added a Bar thickness preference from 25% to 125%, where 100% matches the version 2.5 bar thickness and the default is 50%.

## 2.5 - 2026-06-25

- Added an on-video size control for YouTube and Twitch, allowing the floating slider to scale from 100% to 200%.
- Kept the size control scoped to Show on video mode, returning the overlay to normal size in the controls area.
- Kept the expanded slider internals at a stable width during reveal/collapse so the track and grabber do not re-layout with the pill animation.

## 2.4.7 - 2026-06-25

- Refined the expanded volume slider into a smooth rounded pill track with thumb-aligned fill at low and high values.
- Removed the slider and percentage fade-in during expansion so the control reveals cleanly without blinking.

## 2.4.6 - 2026-06-24

- Fixed Twitch's on-video slider so deliberate hover expands it even while Twitch keeps the native player controls hidden.
- Tracked overlay hover state explicitly to make interaction checks more reliable during player layout updates.
- Preserved YouTube's stationary-pointer guard while sharing the stronger hover-focus behavior.
- Added userscript auto-update metadata pointing at the public `main` branch distribution files.

## 2.4.5 - 2026-06-21

- Made a video-surface play/pause click collapse YouTube's temporarily held-open volume slider, matching the native volume control without blocking playback.

## 2.4.4 - 2026-06-21

- Made the custom YouTube settings menu dismiss video-surface clicks without also toggling playback, matching YouTube's native settings behavior.
- Collapsed Twitch's volume slider when player controls hide, clearing temporary interaction expansion when Always expanded is disabled.

## 2.4.3 - 2026-06-20

- Prevented unrelated pointer releases from being treated as volume-slider interactions.
- Preserved mute state and the collapsed overlay when clicks begin outside the slider.

## 2.4.2 - 2026-06-20

- Kept keyboard focus inside the options dialog when conditional opacity controls are hidden.
- Added selected-option focus, one Tab stop per radio group, and arrow/Home/End navigation for options radios.
- Made release packaging transactional, synchronized package and userscript versions, and added rollback coverage.
- Added public contribution and security-reporting guidance.

## 2.4.1 - 2026-06-20

- Prevented the YouTube volume slider from expanding when it first appears beneath a stationary pointer during page load.

## 2.4 - 2026-06-19

- Split complete YouTube and Twitch implementations into thin entries, platform modules, and production-used shared settings, volume, options, overlay, lifecycle, and style modules.
- Added deterministic builds and an offline syntax, metadata, unit, DOM, and artifact verification harness.
- Added source-size, named-function, and standalone artifact-startup gates to prevent truncated releases.
- Preserved mute state during saved-volume restoration.
- Made overlay lifecycle cleanup ownership-safe across detached SPA subtrees.
- Replaced click-only mute markup with an accessible native button.
- Added complete options-dialog focus entry, containment, dismissal, and restoration behavior.

## Historical Releases

Exact release dates were not retained for versions `1.0` through `2.3.2`. Repository evidence establishes only that these builds had been archived by 2026-03-29. Their original patch notes are preserved without invented dates:

| Version | Available scripts | Original notes |
| --- | --- | --- |
| 2.3.2 | YouTube, Twitch | [2.3.2](release-notes/2.3.2.md) |
| 2.3.1 | YouTube, Twitch | [2.3.1](release-notes/2.3.1.md) |
| 2.3 | YouTube, Twitch | [2.3](release-notes/2.3.md) |
| 2.2.3 | YouTube, Twitch | [2.2.3](release-notes/2.2.3.md) |
| 2.2.2 | YouTube, Twitch | [2.2.2](release-notes/2.2.2.md) |
| 2.2.1 | YouTube, Twitch | [2.2.1](release-notes/2.2.1.md) |
| 2.2 | YouTube, Twitch | [2.2](release-notes/2.2.md) |
| 2.1 | YouTube, Twitch | [2.1](release-notes/2.1.md) |
| 2.0 | YouTube, Twitch | [2.0](release-notes/2.0.md) |
| 1.5.1 | YouTube, Twitch | [1.5.1](release-notes/1.5.1.md) |
| 1.5 | YouTube, Twitch | [1.5](release-notes/1.5.md) |
| 1.4.2 | Twitch | [1.4.2](release-notes/1.4.2.md) |
| 1.4.1 | YouTube, Twitch | [1.4.1](release-notes/1.4.1.md) |
| 1.4 | YouTube, Twitch | [1.4](release-notes/1.4.md) |
| 1.3.2 | YouTube, Twitch | [1.3.2](release-notes/1.3.2.md) |
| 1.3.1 | YouTube, Twitch | [1.3.1](release-notes/1.3.1.md) |
| 1.3 | YouTube, Twitch | [1.3](release-notes/1.3.md) |
| 1.2.2 | YouTube | [1.2.2](release-notes/1.2.2.md) |
| 1.2.1 | YouTube, Twitch | [1.2.1](release-notes/1.2.1.md) |
| 1.2 | YouTube, Twitch | [1.2](release-notes/1.2.md) |
| 1.1.5 | YouTube | [1.1.5](release-notes/1.1.5.md) |
| 1.1 | YouTube, Twitch | [1.1](release-notes/1.1.md) |
| 1.0 | YouTube, Twitch | [1.0](release-notes/1.0.md) |
