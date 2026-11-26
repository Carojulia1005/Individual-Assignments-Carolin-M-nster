# Screen Atlas — TVMaze Explorer

A small, responsive web app for exploring TVMaze's live TV catalogue. Search for a show, browse by genre, sort by rating or premiere date, then open a title to explore its synopsis, episodes and cast. The schedule view looks up episodes by date and country.

Screen Atlas also has a personal taste profile, profile-based recommendations, a three-question general-knowledge quiz before each watch session, and a statistics dashboard for timed sessions and quiz results.

## Run it

This is a static project with no build step, API key or package installation.

1. Open this folder in VS Code.
2. Start the page with the **Live Server** extension, or serve this folder with `py -m http.server 8000`.
3. Open the local address shown by Live Server, or `http://localhost:8000` in your browser.

Serving the page locally (instead of opening the HTML file directly) gives the browser a normal web origin for API requests. An internet connection is required.

## What it demonstrates

- `fetch()` requests to a public REST API and handling HTTP/network errors.
- URL query parameters, URL encoding and path parameters.
- JSON responses, nested objects, arrays and embedded resources.
- In-memory response caching, client-side sorting and genre filtering.
- Loading, empty and error states in a user interface.
- Local browser storage for preferences, quiz results and watch-session history.

## Profile, quiz and watch statistics

- Recommendations match the profile's selected genres, language and preferred episode length against the currently loaded catalogue pages.
- The watch-session timer is unlocked only after all three general-knowledge questions are answered. Answers are reviewed in the session panel; the score does not have to be perfect.
- Start, pause/resume and finish the in-app timer to log a session. The dashboard summarizes timed minutes, genres, cast members from watched shows, quiz accuracy, and the optional age range saved in the profile.
- TVMaze is a show-data API, not a streaming service. The timer cannot detect playback in another app, and TVMaze does not provide content age ratings. The age-range statistic is your optional profile detail, not a rating of the shows.
- Profile and activity data stay in this browser's local storage; they are not sent to TVMaze.

## TVMaze endpoints used

| App feature | Endpoint |
| --- | --- |
| Browse catalogue pages | `/shows?page={page}` |
| Search shows | `/search/shows?q={query}` |
| Show details, episodes and cast | `/shows/{id}?embed[]=episodes&embed[]=cast` |
| Daily broadcast schedule | `/schedule?country={code}&date={yyyy-mm-dd}` |

The base URL is `https://api.tvmaze.com`. More endpoints and API details are documented at [TVMaze API](https://www.tvmaze.com/api).

## Attribution

Show, episode and cast data and the associated images are supplied by [TVMaze](https://www.tvmaze.com/). This project is an educational, non-commercial API exercise.
