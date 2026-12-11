// ==UserScript==
// @name         YouTube Volume Slider
// @namespace    https://github.com/Gimbuhh/YouTube-and-Twitch-Volume-Sliders
// @version      3.1.1
// @description  Compact YouTube volume controls with optional automatic volume normalization.
// @author       Gimbuhh (Made using AI)
// @icon         https://www.youtube.com/favicon.ico
// @match        https://www.youtube.com/*
// @updateURL    https://github.com/Gimbuhh/YouTube-and-Twitch-Volume-Sliders/releases/latest/download/youtube-volume-slider.user.js
// @downloadURL  https://github.com/Gimbuhh/YouTube-and-Twitch-Volume-Sliders/releases/latest/download/youtube-volume-slider.user.js
// @run-at       document-start
// @grant        none
// ==/UserScript==

import { startYouTubeVolumeSlider } from '../platforms/youtube.js';

startYouTubeVolumeSlider();
