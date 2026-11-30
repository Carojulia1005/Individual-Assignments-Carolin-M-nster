# Momentum Clone – PM Doc (V2)

2026-09-30 · Project notes

## Overview

We are building a Chrome extension that replaces the New Tab page with a calm, personal dashboard, inspired by [Momentum](https://momentumdash.com). Every new tab shows a clock with a personal greeting, a nature photograph, a Pomodoro timer, live headlines, a meditation timer, and a to-do list.

- **Product:** Chrome extension (Manifest V3) that overrides the New Tab page
- **Goal:** help the user stay focused and intentional every time they open a new tab
- **Target user:** students and knowledge workers who open many tabs a day and get distracted easily
- **Working name:** Momentum Clone (open question: final name)

## Scope and tech approach

The clock, background, and Pomodoro timer are local-first. V2 adds a live news feed and personal planning/wellbeing tools.

| # | Feature | Included | Main skill it exercises |
| --- | --- | --- | --- |
| 1 | Clock + personalized greeting | Yes | Time logic, saving a name |
| 2 | Background image (drag & drop) | Yes | File handling, visuals |
| 3 | Pomodoro timer | Yes | Interactivity, timers |
| 4 | News headlines | Yes | RSS parsing, safe external links, cached data |
| 5 | Meditation timer + ambient music | Yes | Timer state, Web Audio synthesis |
| 6 | To-do list | Yes | CRUD interactions, local persistence |
| 7 | Daily mindful quote | Yes | Date-based content rotation, accessible presentation |

**Tech approach**

- `manifest.json` (Manifest V3) with `chrome_url_overrides.newtab` pointing to `newtab.html`
- Plain HTML, CSS and JavaScript, no frameworks or build step
- Data saved locally in the browser (`chrome.storage.local`, or `localStorage` as a fallback)
- Loaded in Chrome via chrome://extensions > Developer mode > Load unpacked

**Planned file structure**

```
momentum-clone/
  manifest.json
  newtab.html
  styles.css
  script.js
  images/nature-background.jpg
  icons/icon16.png, icon48.png, icon128.png
```

## Feature 1: Clock + personalized greeting

A large clock sits in the centre of the page, with a greeting under it that changes with the time of day and uses the user's name.

**User story:** As a user, I want to see the time and a personal greeting so that each new tab feels welcoming.

**Acceptance criteria**

- [ ] The current time is shown large and centred in 24h format (HH:MM), e.g. 14:05
- [ ] The clock updates automatically every minute without reloading the page
- [ ] The greeting depends on the time: 05:00-11:59 "Good morning", 12:00-17:59 "Good afternoon", 18:00-21:59 "Good evening", 22:00-04:59 "Good night"
- [ ] On first use, the page asks "What's your name?" in an input field
- [ ] After entering a name and pressing Enter, the greeting reads e.g. "Good afternoon, your name."
- [ ] The name is saved and still shown after closing and reopening Chrome
- [ ] Clicking the name lets the user edit it

## Feature 2: Nature background (drag & drop)

The page shows a full-screen nature photograph, and the user can replace it by dragging their own photo onto the page.

**User story:** As a user, I want to use my own photo as the background so that the page feels personal.

**Acceptance criteria**

- [ ] On first use, a bundled nature photograph fills the whole screen (no stretching, no white edges)
- [ ] When a user drags an image file over the page, a visible hint appears (e.g. "Drop your image here")
- [ ] Dropping a JPG, PNG or WEBP image sets it as the new background immediately
- [ ] Dropping a non-image file (e.g. a PDF) shows a short error message and keeps the current background
- [ ] The chosen image is saved and still shown after closing and reopening Chrome
- [ ] A "Reset background" button restores the default image
- [ ] Text on top (clock, greeting, and timers) stays readable on light and dark photos (e.g. a subtle dark overlay or text shadow)

## Feature 3: Pomodoro timer

A small timer widget lets the user run a 25-minute focus session followed by a 5-minute break.

**User story:** As a user, I want a simple focus timer on my new tab so that I can work in focused blocks without a separate app.

**Acceptance criteria**

- [ ] A timer widget shows 25:00 in "Focus" mode by default
- [ ] A Start button starts the countdown, which updates every second (MM:SS)
- [ ] While running, the button changes to Pause; Pause stops the countdown and keeps the remaining time
- [ ] A Reset button sets the timer back to the start of the current mode
- [ ] When a focus session reaches 00:00, a sound or alert plays and the timer switches to "Break" mode at 05:00
- [ ] When the break reaches 00:00, a sound or alert plays and the timer switches back to "Focus" at 25:00
- [ ] The browser tab title shows the remaining time while the timer runs (e.g. "18:42 - Focus")

## V2: News, meditation, to-do list and mindful quote

**News headlines**

- [ ] A compact panel shows up to five current German headlines from Google News RSS
- [ ] Each headline links to its source in a new tab
- [ ] The user can refresh headlines manually; successful results are cached locally for 15 minutes
- [ ] Offline or invalid feed responses show a clear message and preserve the last saved headlines
- [ ] Only `news.google.com` is granted as a host permission; no account or API key is required

**Meditation timer and music**

- [ ] A separate meditation timer supports 5, 10, 15, and 20 minute sessions
- [ ] Start, pause, and reset controls work independently of the Pomodoro timer
- [ ] The timer gives a gentle completion chime
- [ ] A toggle plays and stops a soft ambient melody synthesized with the Web Audio API
- [ ] Audio starts only after a user gesture and uses no remote audio asset

**To-do list**

- [ ] Tasks can be added, completed, and deleted
- [ ] Empty/whitespace-only tasks are not saved and the list is capped at 30 items
- [ ] Task text is rendered as text, not HTML
- [ ] Tasks persist locally across tabs and browser restarts

**Mindful quote**

- [ ] An original short reflection appears below the clock and greeting
- [ ] The quote changes according to the user's local calendar date, including when a tab remains open overnight
- [ ] Quotes are bundled locally and require no network request

## General acceptance criteria and definition of done

V2 is done when every box in this doc is ticked in a real Chrome browser.

**General acceptance criteria**

- [ ] The extension loads via "Load unpacked" without errors on chrome://extensions
- [ ] Opening a new tab (Ctrl+T) opens the extension page instead of Chrome's default page
- [ ] The page loads in under 1 second and shows no errors in the browser console
- [ ] All saved data (name, background, tasks, cached headlines) survives closing and reopening Chrome
- [ ] The layout works in a full-size window and a half-screen window

**Layout**

| Position | Element |
| --- | --- |
| Full screen | Background image |
| Centre | Clock and greeting |
| Top left | News headlines |
| Top right | To-do list |
| Bottom right | Pomodoro timer widget |
| Bottom left | Meditation timer/music and reset background button |

**Ideas for later versions**

- White noise or soundscapes
- Quote of the day
- Weather (needs an external API)
- Settings panel (12h/24h clock, custom timer lengths)
