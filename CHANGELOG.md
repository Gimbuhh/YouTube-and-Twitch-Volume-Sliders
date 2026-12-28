# Changelog

## v3.2 - 2026-12-28

### Audio normalization

- **Faster recovery** - Auto-normalize volume brings quiet speech back sooner after a loud passage, even when some words are louder than others. A brief spike after silence no longer leaves the next few seconds unusually quiet.
- **Steadier feedback** - The audio panel keeps its text visible without fading. During rapid volume changes, Output and Selected update together.
- **Less background work** - The player skips unnecessary updates while settings are closed and sends fewer audio measurements during silent startup.

### Volume Slider Options

- **Compact players** - Settings fit inside smaller players and adjust as the player resizes. In short players, Mode scrolls with the settings so more controls fit below the tabs.
- **Keyboard and screen reader support** - The options button announces a dialog. Tab and Escape keep working when you move to another control or the player hides or removes the dialog.

### Fixes

- **YouTube startup** - The slider loads even when the userscript starts before YouTube creates the page.
- **YouTube menu navigation** - Up and Down move through YouTube's own player menus again instead of changing the volume.

## v3.1.1 - 2026-12-11

### Fixes

- **Automatic updates** — Updates now come from checked GitHub releases instead of the development branch.

## v3.1 - 2026-12-03

A polish and performance update with cross-tab settings sync, `1%` fine control, YouTube `/live` support, refreshed styling, and lower CPU usage.

### Highlights

- **Cross-tab sync** — Settings changes now sync automatically across all open tabs on the same site.
- **`1%` fine control** — Hold `Shift` while scrolling or dragging the volume slider to adjust by `1%`, regardless of your configured adjustment step.
- **YouTube `/live` support** — Live streams opened via `/live/...` links now show the custom volume slider and **Volume Slider Options**.
- **Lighter and smoother** — Lower CPU and battery usage during audio normalization, idle paused tabs, slider drags, and busy Twitch chats.

### Controls & Shortcuts

- **Full-pill scrolling** — Mouse wheel and trackpad scrolling work across the entire expanded volume pill, not just over the speaker icon.
- **Smoother pill animation** — Controls glide in smoothly when opening and fade out cleanly when closing without clipping or layout jumps.
- **Mute in extension overlays** *(Twitch)* — The `M` mute shortcut works while an official Twitch extension overlay has focus, alongside `Space` and volume arrows, without interfering with extension buttons or text fields.

### Options Menu & Visuals

- **Refreshed menu and popups** — **Volume Slider Options** and keyboard volume popups match each site's native font with a subtle frosted glass backdrop.
- **Smoother toggles and status card** — Toggle switches glide smoothly between on and off (respecting your system's reduced-motion setting), and the **Auto-normalize volume** status card opens and closes in a single smooth motion at full height without jumping twice as live details load or playback pauses.
- **Live previews and status** — Dragging **On-video size** previews the expanded volume pill live, the **Audio** status dot uses distinct colors for active, waiting, warning, and unavailable states, and hovering the normalization waveform badge shows live adjusted output alongside your selected volume.
- **Native visual polish** — The expanded pill uses a subtle frosted backdrop blur on YouTube's modern player layout, and the **Volume Slider Options** icon matches Twitch's native control sizing and spacing.

### Performance

- **Auto-normalize volume** — Processes audio more efficiently during playback, pauses background work on idle paused tabs, skips redundant display updates when loudness is steady, and reuses its audio analyzer across video switches.
- **Slider and page responsiveness** — Smoother slider dragging and window resizing, lighter tooltip hovering, and faster filtering of unrelated Twitch chat updates on busy streams.

### Fixes

- **Held `M` key and typing guard** — Holding `M` toggles mute once instead of rapidly flickering, and keyboard shortcuts stay disabled while typing in rich text editors, comments, chat, or non-Latin input methods.
- **Dropdown `Escape` key** — Pressing `Escape` while the **Mode** menu is open closes only the dropdown instead of all of **Volume Slider Options**.
- **Fill bar alignment** — The slider's colored fill bar stays aligned immediately when changing **Bar thickness** or entering Twitch's compact layout.
- **Blocked storage and cleanup** — Volume and mute choices stay active for the current tab when browser storage is blocked, and unused older settings are cleaned up automatically.
- **Keyboard slider stepping** *(YouTube)* — Pressing `ArrowLeft` or `ArrowRight` while the volume slider is focused moves cleanly by `2%`, `5%`, or `10%` instead of snapping back.
- **Fast channel switches** *(Twitch)* — Switching channels right after adjusting volume no longer loses your latest adjustment.

## v3.0.1 - 2026-10-30

### Fixes

- **Smooth audio resume** — Resuming a paused video with **Auto-normalize volume** enabled no longer causes a brief robotic burst or short audio pop.
- **Normalization badge visibility** — The normalization waveform stays visible through pause and resume, including brief waits for the audio stream, while still hiding on confirmed audio failures.

## v3.0 - 2026-10-28

A major release introducing opt-in **Auto-normalize volume**, tabbed **Volume Slider Options**, improved keyboard feedback, and broad YouTube and Twitch stability fixes.

### Highlights

- **Auto-normalize volume** — Keeps loudness steadier between videos and streams, catches sudden spikes before playback, and recovers smoothly afterward while preserving your chosen slider level and mute state.
  - Starts off by default; turn it on separately per site under **Volume Slider Options → General → Audio**, where a live status shows whether normalization is active, waiting, or unavailable.
  - Gives quiet audio a bounded boost, keeps speech steadier between words, remembers your listening level through quiet passages, and shows adjusted output separately from your selected volume.
  - Holds audio quiet until protection is ready on page loads, video switches, and stream restarts (including after blocked Twitch ads), fades smoothly between sources, and pauses processing while paused.
  - Runs entirely on your device using only the playing media — no microphone access and no audio sent anywhere — and falls back to ordinary playback if a stream cannot be analyzed.
  - Displays a waveform indicator while active (staying visible during pause and mute, and hiding if unavailable), and takes priority over Twitch's 7TV compressor with clear reload guidance when switching.
- **Tabbed Volume Slider Options** — Organizes listening and behavior settings under **General** and visual controls under **Appearance**, with an animated options button and a borderless **Mode** dropdown accessible from either tab.
- **Unified keyboard feedback** — Volume arrow keys show your selected percentage with a matching speaker icon whether normalization is on or off, and pressing `M` shows **Muted** or **Unmuted** even when the player is not focused without duplicating YouTube's native popup.

### Controls & Visuals

- **Cleaner volume numbers** — Numbers inside the circular volume ring use clearer typography, more consistent centering, and a natural-width `100`.
- **Native tooltips and labeling** — Control tooltips match each site's styling and behavior, and the settings button is labeled **Volume Slider Options**.
- **Simplified Replace native mode** — **Replace native** always uses the site's original volume position automatically without redundant placement choices.

### Fixes

- **Firefox normalization stability** — Audio transitions fade smoothly through restarts and navigation in Firefox without audio cutouts, and the waveform badge includes a screen-reader description.
- **Reliable pill collapse and wheel sync** — The volume pill stays open while dragging or focused via keyboard, collapses reliably afterward without getting stuck, and keeps the label and colored track in sync after wheel changes.
- **Clean slider drags** — Slider drags finish once without reacting to unrelated clicks or releases elsewhere on the page.
- **Menu height and anchoring** — **Volume Slider Options** keeps its normal height on scrolled pages, opens above the player controls, and remains visible on YouTube pages that retain a hidden progress bar.
- **Player recovery and scrubber updates** *(YouTube)* — Volume and mute controls stay usable while the player is temporarily unavailable, and the time display and scrubber keep updating while **Volume Slider Options** is open even when the pointer leaves the video.
- **Extension overlay shortcuts** *(Twitch)* — `Space` and volume arrow keys work through official extension overlays once per keypress without scrolling the page or hijacking extension controls.
- **Startup volume priority** *(Twitch)* — Volume adjustments made right after page load keep your new level instead of being overwritten by the saved-volume restore.
- **Player replacements and busy chat** *(Twitch)* — Controls stay connected with accurate volume and mute readouts across rapid player replacements, and chat activity no longer triggers repeated slider refreshes.
- **Zoom and narrow player layout** *(Twitch)* — Narrow channel, video, and clip players keep your custom slider and Options button when zooming or resizing, limiting native-control fallback to compact browsing previews.

### Known Limitations

- **Browser and stream support** — Normalization depends on browser audio capture and stream access; a player click may be needed after reload, and protected or restricted streams may fall back to normal playback.
- **Approximate loudness matching** — Normalization introduces a slight audio delay, cannot eliminate every brief peak, and very quiet sources may still sound quieter than loud ones.

## v2.8.3 - 2026-09-11

### Fixes

- **Smooth trackpad scrolling** — Small trackpad scroll movements accumulate before changing volume instead of rapidly jumping, while standard mouse-wheel steps still use your configured adjustment step.
- **Browser zoom pass-through** — Zoom gestures such as `Ctrl`+wheel over the circular volume control pass through to browser zoom without changing volume.
- **Blocked storage resilience** — **Volume Slider Options** and resets remain usable for the current page session even when browser storage is blocked, including after toggling the slider off and back on.

## v2.8.2 - 2026-09-05

### Performance

- **Lighter slider and menu updates** — Expanding or collapsing the volume slider and refreshing **Volume Slider Options** do less repeated layout and settings work while keeping existing behavior unchanged.

## v2.8.1 - 2026-08-12

### Fixes

- **Switching from YouTube's settings menu** — Opening **Volume Slider Options** while YouTube's native settings menu is open closes YouTube's menu and keeps the slider options panel open so switching works cleanly in both directions.

## v2.8 - 2026-08-10

Adds customizable drag-and-scroll adjustment steps, quick 10% click targets for fine modes, and consistent 5% keyboard stepping.

### Highlights

- **Custom adjustment steps** — Choose `1%`, `2%`, `5%`, or `10%` steps in **Volume Slider Options** for slider dragging and scrolling, with tick marks that adapt to your chosen precision.
- **Direct 10% press targets** — When using `1%` or `2%` steps, pressing on or near a taller 10% mark jumps directly to that value while dragging stays precise to your chosen step.
- **Consistent 5% arrow keys** — `ArrowUp` and `ArrowDown` adjust volume by a fixed `5%` on both sites regardless of your drag-and-scroll step.

### Settings & Visuals

- **Automatic preference migration** — Existing **Snap to 5%** preferences migrate automatically: enabled becomes `5%`, and free-drag becomes `1%`.
- **Zoom-stable menu alignment** — Button text and behavior labels inside the options menu stay centered and aligned across browser zoom levels.

## v2.7.2 - 2026-08-03

### Fixes

- **Zoom-accurate volume arc** — The circular volume arc stays accurately aligned with its percentage at browser zoom levels above and below 100%.

## v2.7.1 - 2026-07-16

### Controls & Behavior

- **Unified YouTube and Twitch controls** — Both sites share the same slider pointer, click-snap, wheel, and cleanup behavior so controls feel consistent across platforms.
- **Independent control visibility holds** *(Twitch)* — The options menu, post-close grace period, and keyboard volume adjustments track player visibility separately so one expiring hold cannot hide controls another interaction still needs.
- **Compact preview players** — Compact preview players keep Twitch's native volume controls so the expanding custom slider does not crowd out Clip, settings, or other preview buttons.

### Fixes

- **No startup icon flash** — Opening a new video mounts the custom volume control directly without flashing YouTube's default icon or leaving a brief blank gap.
- **Blocked-ad volume reset protection** *(Twitch)* — In **Replace native** mode, unexpected player resets restore your saved volume instead of saving the reset, preventing streams from getting stuck at 15% after blocked ads.
- **Startup mute preservation** *(Twitch)* — Startup volume correction keeps your saved mute state active.

## v2.7 - 2026-07-11

Adds Twitch keyboard volume shortcuts, shows your saved volume arc while muted, and fixes a wide set of YouTube and Twitch edge cases.

### Highlights

- **Keyboard volume shortcuts** *(Twitch)* — When the video player was last clicked, `ArrowUp` and `ArrowDown` adjust volume in 5% steps without expanding the slider, preserve mute while updating the saved level, and keep controls visible for three seconds. Clicking outside the player returns arrow keys to normal scrolling.
- **Saved-volume arc while muted** — The muted indicator keeps its gray `M` while still showing your saved volume ring so you can see what level will return on unmute.

### Performance

- **Lighter page observation** — Background page monitoring does less redundant work while keeping player-replacement detection and reattachment reliable.

### Fixes

- **Exact 1% keyboard steps** *(YouTube)* — Keyboard volume adjustments preserve 1% steps when **Snap to 5%** is off instead of rounding to 5%.
- **Immediate arrow response after drag** *(YouTube)* — Pressing `ArrowUp` or `ArrowDown` right after dragging the slider updates the icon and bar immediately.
- **No stray focus ring after mouse click** *(YouTube)* — Clicking the mute icon and then using arrow keys no longer leaves a keyboard focus outline around the icon, while keyboard navigation keeps its normal focus indicator.
- **Startup volume preservation** *(YouTube)* — A volume chosen while a video is loading stays saved instead of snapping back to a stale startup value.
- **Player replacement tracking** — Controls follow the active primary video after YouTube replaces the player during navigation.
- **Watch-page scoping** *(YouTube)* — Custom controls and volume restoration apply only on supported watch pages, leaving home previews, search results, and Shorts untouched.
- **Native visibility preservation** — Toggling **Replace native** preserves visibility styles already managed by YouTube or other extensions.
- **Stale restore cancellation** *(Twitch)* — Delayed startup restoration cancels when the player or overlay is replaced so older videos are not modified after navigation.
- **Native mute persistence** — Mute and unmute changes made through Twitch's native controls save properly after startup protection ends.
- **Partial player API resilience** — Volume control keeps working when Twitch exposes only part of its player API or an optional mute call fails.
- **Control bar alignment** *(Twitch)* — Enabling the custom slider no longer nudges the player control row upward.

## v2.6.9 - 2026-07-02

### Fixes

- **500% browser zoom layout** — The expanded volume pill, track, and thumb scale down further at 500% zoom so the slider stays visible inside YouTube and Twitch control bars.
- **Narrow Twitch preview bars** — Narrow preview and offline Twitch control bars use a medium compact layout that leaves room for surrounding buttons without shrinking the slider at normal zoom.
- **Discovery preview switching** *(Twitch)* — Rebinds the slider when discovery previews switch videos so volume changes control the active preview instead of the first one.

## v2.6.8 - 2026-07-01

### Fixes

- **Enlarged on-video tick alignment** — The 5% slider tick marks stay crisp and aligned when the on-video slider is scaled up, without overflowing the pill or shifting after page load.
- **Twitch offline preview players** — Mounts the custom slider and Options button cleanly in offline preview players using a shorter expanded bar without freezing the preview video.

## v2.6.7 - 2026-06-29

### Fixes

- **Instant Twitch mute and volume restore** — Applies saved mute and volume as soon as the Twitch video player appears (before native controls finish loading) so streams no longer play audible audio briefly before muting.
- **Startup mute guard** — Re-applies your saved mute state if Twitch resets the video element during initialization, matching YouTube's early startup behavior.

## v2.6.6 - 2026-06-29

### Fixes

- **Consistent tick thickness across zoom** — The 5% slider tick marks use pixel-snapped alignment so browser zoom no longer makes individual ticks appear thicker than others.

## v2.6.5 - 2026-06-29

### Fixes

- **Separate YouTube mute persistence** — Saves YouTube mute state independently from volume so refreshing after muting keeps the player muted.
- **Twitch keyboard shortcut focus** — Clicking Twitch's custom volume controls no longer traps keyboard focus, allowing shortcuts like `Space` and `F` to keep reaching the video.

## v2.6.4 - 2026-06-28

### Visuals & Fixes

- **Matched bar length in New icon style** — The New icon style matches the Classic style's volume bar length, using the saved label space to keep the pill more compact instead of stretching the bar.
- **Crisper 5% tick marks** — The 5% tick marks render as a single clean layer so tick thickness stays more uniform across browser zoom levels; Classic style geometry is unchanged.

## v2.6.3 - 2026-06-28

### Visuals & Fixes

- **Stable New-style volume numbers** — The in-arc volume number is slightly larger and stays consistent in weight instead of jumping during page load.
- **Smoother 1440p volume ring** — The New icon style's circular arc uses pixel-aligned 3px geometry for smoother edges on high-DPI and 1440p displays (Classic style unchanged).
- **Earlier Options button mount** — The Options button appears as soon as native player controls load instead of waiting for the full slider, reducing startup delay.
- **Even 5% tick spacing** — Tick marks render as evenly spaced 1px marks from 5% through 95% without edge rendering artifacts.

## v2.6.2 - 2026-06-28

### Fixes

- **No YouTube startup icon flash** — Hides YouTube's native volume button immediately in **Replace native** mode and mounts the custom slider earlier so there is no brief native-icon flash or blank gap during load.
- **No low-volume ring flash** — Syncs the volume arc before inserting the slider so a brief red ring flash no longer appears at startup (also applied to Twitch).
- **Responsive YouTube hover after menu close** — Closing **Slider Options** by clicking outside the player hides the controls cleanly without locking YouTube into a sticky hidden state.

## v2.6.1 - 2026-06-28

### Options & Visuals

- **Icon style option** — Choose between the **New** volume-number arc (default) and the **Classic** speaker icon with side percentage label.

### Fixes

- **Immediate 5% step markers** — Tick marks stay visible as part of the slider bar throughout expansion instead of fading in after the pill finishes opening.
- **Smoother collapse timing** — Slider visuals remain visible until the pill finishes shrinking instead of disappearing early.

## v2.6 - 2026-06-27

### Controls & Visuals

- **Scroll-wheel volume control** — Scroll on the circular volume control to raise or lower volume in 5% steps.
- **Number-in-circle design** — The circular mute button displays the current volume number (or `M` while muted) with native-size typography, cleaner ring edges, and balanced centering from `0` to `100`.
- **More compact expanded pill** — With the number now inside the circle, the expanded slider sits closer to the icon with a shorter, cleaner profile.

## v2.5.3 - 2026-06-26

### Visuals & Controls

- **Native YouTube label typography** — Matches the custom volume label to YouTube's native control text size, line height, font, weight, and shadow, with tighter balanced spacing across short values, `100%`, and `Muted`.
- **Cleaner hover behavior** — Removes redundant browser hover tooltips from the slider controls while keeping accessible screen-reader labels.
- **Responsive native settings clicks** — Clicking native player settings while the volume options popup is open works immediately without requiring an extra click.

## v2.5.2 - 2026-06-26

### Options & Visuals

- **75% default Bar thickness** — Raises the default **Bar thickness** from `50%` to `75%` and scales the slider grabber proportionally so thin and thick settings stay visually balanced.
- **Live Bar thickness preview** — Dragging **Bar thickness** temporarily expands the slider when **Always expanded** is off, then restores its collapsed state on release.
- **Live on-video opacity previews** — Dragging **Idle** opacity previews the collapsed on-video slider, and dragging **Active** opacity previews the expanded slider.

## v2.5.1 - 2026-06-26

### Options & Visuals

- **Bar thickness setting** — A **Bar thickness** slider adjusts bar height from `25%` to `125%` (`100%` matches the v2.5 bar; default `50%`) with a slimmer default look that keeps the full click and drag area.

### Fixes

- **Post-slider clicks on Twitch** — Clicking the video right after interacting with Twitch's on-video slider keeps native controls open long enough for the click to behave normally.

## v2.5 - 2026-06-25

### Options & Visuals

- **On-video size control** — Scale the floating on-video volume slider from `100%` to `200%` on both YouTube and Twitch, scaling the icon, label, track, thumb, background, and hit targets together.
- **Scoped to Show on video** — The size control appears only when **Show on video** is active and returns the slider to normal size when placed in the controls bar.
- **Stable expand/collapse width** — Keeps the expanded slider track and grabber at a fixed width during open/close animations so internals do not shift mid-transition.

## v2.4.7 - 2026-06-25

### Visuals

- **Rounded pill slider track** — Refines the expanded slider bar into a smooth rounded pill with thumb-aligned fill so low and high values read clearly near the track ends.
- **Blink-free expansion** — Removes the delayed fade-in on the slider and percentage label so the control reveals cleanly as the pill opens.

## v2.4.6 - 2026-06-24

### Updates

- **Automatic update metadata** — Userscript metadata includes update links pointing at the public `main` distribution files so userscript managers can check for new versions automatically.

### Fixes

- **Hover expansion on hidden Twitch controls** — Deliberately hovering Twitch's on-video slider expands it reliably even while Twitch keeps native player controls hidden, while preserving YouTube's stationary-pointer guard.

## v2.4.5 - 2026-06-21

### Fixes

- **Video play/pause collapses slider** — Clicking the video surface to play or pause collapses YouTube's temporarily held-open volume slider without blocking playback, matching native volume control behavior.

## v2.4.4 - 2026-06-21

### Fixes

- **Dismiss YouTube options without toggling playback** — Clicking the video surface while the custom YouTube options menu is open closes the menu without pausing or playing the video, matching YouTube's native settings menu.
- **Collapse Twitch slider when controls hide** — Clears temporary post-interaction expansion on Twitch when player controls hide and **Always expanded** is off.

## v2.4.3 - 2026-06-20

### Fixes

- **Ignore unrelated page clicks** — Clicking elsewhere on the page (such as play or pause) is no longer treated as a volume-slider interaction, keeping the overlay collapsed and mute state untouched unless the drag started on the slider.

## v2.4.2 - 2026-06-20

### Accessibility

- **Options menu keyboard navigation** — Focuses the selected **Mode** option when opening settings, keeps Tab focus contained even when on-video opacity controls are hidden, and supports arrow, `Home`, and `End` navigation across radio options.

## v2.4.1 - 2026-06-20

### Fixes

- **Stationary pointer guard on load** — The YouTube volume slider no longer expands on its own when it first appears beneath a stationary mouse cursor during page load.

## v2.4 - 2026-06-19

### Accessibility & Fixes

- **Preserved mute on restore** — Restoring saved volume on page load no longer unmutes a muted player; direct slider changes still unmute as expected.
- **Keyboard accessibility** — Replaces the click-only mute control with a native keyboard-accessible button and adds proper focus management to the options dialog.
- **Clean navigation teardown** — Cleans up detached overlay elements and listeners automatically when switching videos or channels.

### Under the Hood

- **Shared modular architecture** — Splits YouTube and Twitch scripts into shared modules with deterministic standalone builds and automated verification.

## Historical Releases

Exact release dates were not retained for versions `v1.0` through `v2.3.2`. Repository evidence establishes only that these builds had been archived by 2026-03-29. Their release notes are linked below without invented dates:

| Version | Available scripts | Release notes |
| --- | --- | --- |
| v2.3.2 | YouTube, Twitch | [v2.3.2](release-notes/2.3.2.md) |
| v2.3.1 | YouTube, Twitch | [v2.3.1](release-notes/2.3.1.md) |
| v2.3 | YouTube, Twitch | [v2.3](release-notes/2.3.md) |
| v2.2.3 | YouTube, Twitch | [v2.2.3](release-notes/2.2.3.md) |
| v2.2.2 | YouTube, Twitch | [v2.2.2](release-notes/2.2.2.md) |
| v2.2.1 | YouTube, Twitch | [v2.2.1](release-notes/2.2.1.md) |
| v2.2 | YouTube, Twitch | [v2.2](release-notes/2.2.md) |
| v2.1 | YouTube, Twitch | [v2.1](release-notes/2.1.md) |
| v2.0 | YouTube, Twitch | [v2.0](release-notes/2.0.md) |
| v1.5.1 | YouTube, Twitch | [v1.5.1](release-notes/1.5.1.md) |
| v1.5 | YouTube, Twitch | [v1.5](release-notes/1.5.md) |
| v1.4.2 | Twitch | [v1.4.2](release-notes/1.4.2.md) |
| v1.4.1 | YouTube, Twitch | [v1.4.1](release-notes/1.4.1.md) |
| v1.4 | YouTube, Twitch | [v1.4](release-notes/1.4.md) |
| v1.3.2 | YouTube, Twitch | [v1.3.2](release-notes/1.3.2.md) |
| v1.3.1 | YouTube, Twitch | [v1.3.1](release-notes/1.3.1.md) |
| v1.3 | YouTube, Twitch | [v1.3](release-notes/1.3.md) |
| v1.2.2 | YouTube | [v1.2.2](release-notes/1.2.2.md) |
| v1.2.1 | YouTube, Twitch | [v1.2.1](release-notes/1.2.1.md) |
| v1.2 | YouTube, Twitch | [v1.2](release-notes/1.2.md) |
| v1.1.5 | YouTube | [v1.1.5](release-notes/1.1.5.md) |
| v1.1 | YouTube, Twitch | [v1.1](release-notes/1.1.md) |
| v1.0 | YouTube, Twitch | [v1.0](release-notes/1.0.md) |
