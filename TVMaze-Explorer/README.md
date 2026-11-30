# Screen Atlas — TVMaze Explorer

## Purpose

Screen Atlas is a responsive browser app for exploring TV shows using TVMaze. It supports show search and discovery, genre filtering, show details, cast and episode lists, and a broadcast schedule. It also includes a local taste profile, recommendations, a general-knowledge quiz before timed watch sessions, and a viewing-statistics dashboard.

## Data collection

The app requests public JSON data from the TVMaze API at `https://api.tvmaze.com`. No API key is required. Requests are made from the browser with `fetch()`.

| App feature | Endpoint |
| --- | --- |
| Browse catalogue pages | `/shows?page={page}` |
| Search shows | `/search/shows?q={query}` |
| Show details, episodes and cast | `/shows/{id}?embed[]=episodes&embed[]=cast` |
| Broadcast schedule | `/schedule?country={code}&date={yyyy-mm-dd}` |

Show images are loaded from the image URLs supplied by TVMaze. The app caches API responses in memory for the current page session.

## Data persistence

The app stores the user's taste profile, quiz results, and timed watch-session history in the browser's `localStorage`. Statistics are calculated from this locally saved activity. These personal details are not sent to TVMaze. API response caching is in memory and is cleared when the page session ends.

## User interaction

Search or browse the catalogue, filter by genre, sort results, and select a show to inspect its synopsis, episodes, and cast. The schedule can be queried by date and country. Filling out the taste profile enables recommendations from the catalogue pages currently loaded. Before starting a watch session, answer the three general-knowledge questions; then use the in-app timer to record time. The statistics dashboard summarizes timed minutes, genres, cast, quiz results, and the optional age range in the profile.

## Setup

This is a static HTML, CSS, and JavaScript project. It has no package installation, API key, or build step. An internet connection is required.

1. Open this folder in VS Code.
2. Start a local web server with the Live Server extension, or from this folder run:

   ```powershell
   py -m http.server 8000
   ```

3. Open the local URL shown by Live Server, or go to `http://localhost:8000`.

Serving the files locally is recommended over opening `index.html` directly, since browsers may restrict API requests from a `file:` URL.

## Learning

The project practices asynchronous REST API requests, URL parameters and encoding, reading nested JSON, client-side filtering, and local browser storage. A key implementation challenge is handling failed requests and incomplete show data. The app addresses this with a shared request path, response checks, in-memory caching, and loading, empty, and error states.

## Limitations and assistance

- TVMaze provides catalogue information, not video playback. The app's timer records only an in-app timed session and cannot detect viewing in another service.
- Recommendations use only the catalogue pages currently loaded. The age-range statistic is optional profile information, not a content rating for shows.
- The app requires an internet connection to fetch current catalogue data.
- **AI assistance:** Copilot in VS Code was used to help create and revise the implementation and documentation.
- **External references/data:** the [TVMaze API documentation](https://www.tvmaze.com/api) and TVMaze-provided show, episode, cast, and image data. No third-party code snippets are included.

This is an educational, non-commercial API exercise.

The original project code is licensed under the repository's [MIT License](../LICENSE). TVMaze data and images remain subject to TVMaze's terms.
