# Momentum Clone

A calm Chrome new-tab extension with a live clock, Pomodoro and meditation timers, ambient music, a saved to-do list, live headlines, and a nature photo you can replace with your own image.

## Install in Chrome

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and select this `momentum-clone` folder
4. Open a new tab (Ctrl+T). If Chrome asks whether to keep the changed new tab page, choose **Keep it**.

After changing the code or manifest, click the reload icon on the extension card in `chrome://extensions`, then open a new tab.

## Features

- **Daily headlines:** Loads the top German headlines from Google News RSS and caches them locally for 15 minutes. An internet connection is needed to refresh them.
- **To-do list:** Add, complete, and remove tasks; the list is stored locally in Chrome.
- **Meditation:** Choose a 5-, 10-, 15-, or 20-minute timer and play a gentle ambient melody generated in the browser. No music files or external audio service are used.
- **Mindful quote:** An original short reflection changes each local calendar day, including if the tab stays open overnight.
- **Nature background:** A bundled Unsplash nature photograph appears by default, even offline. Drop a JPG, PNG, or WEBP image to personalize it; the background is stored locally.
- Existing clock, greeting, and Pomodoro timer features remain available.

## Files

| File | What it does |
| --- | --- |
| `manifest.json` | Tells Chrome this extension replaces the New Tab page |
| `newtab.html` | Page structure |
| `styles.css` | Layout and look |
| `script.js` | New-tab features and local persistence |
| `images/nature-background.jpg` | Bundled nature photograph |
| `icons/` | Extension icons |

The bundled photo is by [Joel Vodell on Unsplash](https://unsplash.com/photos/2-person-on-boat-at-lake-during-daytime-TApAkERW5pQ) under the [Unsplash License](https://unsplash.com/license). The extension requests access to `news.google.com` only to read the RSS headlines. Tasks, name, and background stay in local browser storage.

## Known limitations

- Each tab has its own timer. Closing the tab stops the timer.
- If the timer's tab stays in the background for a long time, Chrome may delay the end alert by up to about a minute.
- Headlines require an internet connection and can occasionally be unavailable; the last successful feed is kept locally.
