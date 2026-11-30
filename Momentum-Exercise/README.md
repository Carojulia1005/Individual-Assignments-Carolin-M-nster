# Momentum Exercise

## Purpose

Momentum Exercise is a Manifest V3 Chrome extension that replaces the New Tab page with a personal dashboard. The extension's HTML, CSS, JavaScript, images, and manifest are in [`momentum-clone/`](./momentum-clone/).

It includes a clock and greeting, a nature-photo background, a Pomodoro timer, live German headlines, a to-do list, a meditation timer with browser-generated ambient music, and an original mindful quote that changes each local calendar day.

## Data collection

- The headlines panel requests the Google News RSS feed at `https://news.google.com/rss?hl=de&gl=DE&ceid=DE:de`. It does not use a private API key.
- The default nature photo is a [photograph by Joel Vodell on Unsplash](https://unsplash.com/photos/2-person-on-boat-at-lake-during-daytime-TApAkERW5pQ), used under the [Unsplash License](https://unsplash.com/license). The user may replace it by dropping a local JPG, PNG, or WEBP image onto the page.
- Mindful quotes are bundled in the extension's JavaScript and selected using the local calendar date; no quote service is contacted.
- The extension does not send the user's name, to-do list, or custom background to a server.

## Data persistence

In the installed extension, the name, to-do list, custom background, and cached headlines are stored locally with `chrome.storage.local`. When `newtab.html` is opened directly for preview, the code falls back to browser `localStorage`. The headlines cache expires after 15 minutes.

The clock and quote do not need saved state. Timer state is held in the open tab, so timers are not shared across tabs and do not resume after closing a tab.

## User interaction

Open a new tab to see the clock, greeting, daily quote, and dashboard panels. Add, complete, or remove tasks in the to-do panel. Start or reset the Pomodoro and meditation timers independently; the meditation panel also toggles a gentle synthesized melody. Refresh the headline list when online. Drag an image onto the page to set a custom background, or choose **Reset background** to restore the bundled photo.

## Setup

Requirements: Google Chrome or another Chromium browser that supports Manifest V3. There is no package installation, API key, build step, or external audio dependency.

1. In Chrome, open `chrome://extensions`.
2. Enable **Developer mode**.
3. Select **Load unpacked** and choose the `momentum-clone` folder next to this README.
4. Open a new tab. If prompted to keep the extension's New Tab page, choose **Keep it**.

After changing extension files or permissions, click the extension's reload button on `chrome://extensions` and open a new tab. The manifest grants local storage permissions and access to `news.google.com` for the headlines feed. For a quick preview, open `momentum-clone/newtab.html`; direct-file previews may not be allowed to refresh the external news feed.

## Learning

The project practices structuring a Manifest V3 extension, handling browser storage, reading an RSS feed, and building interactive timers and controls with JavaScript. A key challenge is that browser security and extension permissions affect whether a remote feed can be fetched. The extension declares the required news host permission and keeps a local cache so saved headlines can still be displayed if refreshing fails. A separate local-storage fallback makes it possible to preview the page outside the extension.

## Limitations and assistance

- Headlines need an internet connection and Google News may reject or fail a request; the app can show previously cached headlines.
- Timers run per tab. Chrome may delay timer updates in a background tab, and closing the tab stops its timers.
- The page does not detect playback in another service or synchronize personal data across devices.
- **AI assistance:** Copilot in VS Code was used to help create and revise the extension and documentation.
- **External sources/assets:** Google News RSS provides headlines; the bundled photo is by [Joel Vodell on Unsplash](https://unsplash.com/photos/2-person-on-boat-at-lake-during-daytime-TApAkERW5pQ) under the [Unsplash License](https://unsplash.com/license). Ambient music is generated locally using the Web Audio API. No external audio files or third-party code snippets are required.

The original extension code is licensed under the repository's [MIT License](../LICENSE). The bundled photo and news content remain subject to their source terms.
