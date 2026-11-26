const API_ROOT = "https://api.tvmaze.com";
const PAGE_SIZE = 12;
const PROFILE_KEY = "screenAtlasProfile";
const ACTIVITY_KEY = "screenAtlasActivity";
const SESSION_KEY = "screenAtlasActiveSession";

let storageWarning = "";

function readSaved(key, fallback) {
  try {
    const saved = window.localStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch (error) {
    storageWarning = `Browser storage could not be read: ${error.message}`;
    return fallback;
  }
}

function persist(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    showToast(`Your changes could not be saved in this browser: ${error.message}`, true);
    return false;
  }
}

const savedProfile = readSaved(PROFILE_KEY, {}) || {};
const savedActivity = readSaved(ACTIVITY_KEY, {}) || {};
const savedSession = readSaved(SESSION_KEY, null);

const state = {
  shows: [],
  page: 0,
  visibleCount: PAGE_SIZE,
  selectedGenre: "all",
  searchResults: null,
  selectedShow: null,
  detailTab: "overview",
  scheduleKey: "",
  detailRequest: 0,
  catalogRequest: 0,
  searchRequest: 0,
  scheduleRequest: 0,
  profile: {
    name: typeof savedProfile.name === "string" ? savedProfile.name : "",
    genres: Array.isArray(savedProfile.genres) ? savedProfile.genres : [],
    language: typeof savedProfile.language === "string" ? savedProfile.language : "any",
    runtime: typeof savedProfile.runtime === "string" ? savedProfile.runtime : "any",
    ageRange: typeof savedProfile.ageRange === "string" ? savedProfile.ageRange : ""
  },
  sessions: Array.isArray(savedActivity.sessions) ? savedActivity.sessions : [],
  quizzes: Array.isArray(savedActivity.quizzes) ? savedActivity.quizzes : [],
  watchSession: savedSession && typeof savedSession === "object" ? savedSession : null,
  quizShow: null,
  quizQuestions: []
};

const responseCache = new Map();
let watchTimerHandle = null;
const elements = {
  breadcrumb: document.querySelector("#breadcrumb-current"),
  discoverView: document.querySelector("#discover-view"),
  scheduleView: document.querySelector("#schedule-view"),
  showView: document.querySelector("#show-view"),
  recommendationsView: document.querySelector("#recommendations-view"),
  profileView: document.querySelector("#profile-view"),
  statsView: document.querySelector("#stats-view"),
  showGrid: document.querySelector("#show-grid"),
  genreFilters: document.querySelector("#genre-filters"),
  resultsLabel: document.querySelector("#results-label"),
  loadedCount: document.querySelector("#loaded-count"),
  genreCount: document.querySelector("#genre-count"),
  topRated: document.querySelector("#top-rated"),
  sortSelect: document.querySelector("#sort-select"),
  showMoreButton: document.querySelector("#show-more-button"),
  loadPageButton: document.querySelector("#load-page-button"),
  detailContent: document.querySelector("#detail-content"),
  scheduleDate: document.querySelector("#schedule-date"),
  scheduleCountry: document.querySelector("#schedule-country"),
  scheduleSummary: document.querySelector("#schedule-summary"),
  scheduleList: document.querySelector("#schedule-list"),
  toast: document.querySelector("#toast"),
  recommendationName: document.querySelector("#recommendation-name"),
  recommendationNote: document.querySelector("#recommendation-note"),
  recommendationGrid: document.querySelector("#recommendation-grid"),
  profileForm: document.querySelector("#profile-form"),
  profileGenres: document.querySelector("#profile-genre-choices"),
  profileName: document.querySelector("#profile-name"),
  profileLanguage: document.querySelector("#profile-language"),
  profileRuntime: document.querySelector("#profile-runtime"),
  profileAgeRange: document.querySelector("#profile-age-range"),
  personalStatsGrid: document.querySelector("#personal-stats-grid"),
  genreStats: document.querySelector("#genre-stats"),
  actorStats: document.querySelector("#actor-stats"),
  quizStatSummary: document.querySelector("#quiz-stat-summary"),
  quizHistory: document.querySelector("#quiz-history"),
  watchHistory: document.querySelector("#watch-history"),
  statsGreeting: document.querySelector("#stats-greeting"),
  quizDialog: document.querySelector("#quiz-dialog"),
  quizForm: document.querySelector("#quiz-form"),
  quizShowName: document.querySelector("#quiz-show-name"),
  quizQuestions: document.querySelector("#quiz-questions"),
  quizError: document.querySelector("#quiz-error"),
  watchWidget: document.querySelector("#watch-widget"),
  watchShowName: document.querySelector("#watch-show-name"),
  watchElapsed: document.querySelector("#watch-elapsed"),
  pauseWatchButton: document.querySelector("#pause-watch-button"),
  watchPauseLabel: document.querySelector("#watch-pause-label")
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function plainText(markup) {
  if (!markup) return "";
  const parsed = new DOMParser().parseFromString(String(markup), "text/html");
  return (parsed.body.textContent || "").replace(/\s+/g, " ").trim();
}

function safeUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

async function request(path) {
  const url = `${API_ROOT}${path}`;
  if (responseCache.has(url)) return responseCache.get(url);

  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`TVMaze responded with ${response.status} ${response.statusText}.`);
  }

  const data = await response.json();
  responseCache.set(url, data);
  return data;
}

function showToast(message, isError = false) {
  elements.toast.textContent = message;
  elements.toast.classList.toggle("error", isError);
  elements.toast.classList.add("visible");
  window.clearTimeout(showToast.timeoutId);
  showToast.timeoutId = window.setTimeout(() => elements.toast.classList.remove("visible"), 3800);
}

function setView(viewName) {
  const views = {
    discover: elements.discoverView,
    schedule: elements.scheduleView,
    show: elements.showView,
    recommendations: elements.recommendationsView,
    profile: elements.profileView,
    stats: elements.statsView
  };
  Object.entries(views).forEach(([name, view]) => {
    view.hidden = name !== viewName;
  });
  elements.breadcrumb.textContent = viewName === "show" ? "SHOW DETAILS" : viewName.toUpperCase();

  document.querySelectorAll(".nav-link").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === (viewName === "show" ? "discover" : viewName));
  });
}

function ratingOf(show) {
  const value = Number(show?.rating?.average);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function posterMarkup(image, name, className = "") {
  const source = safeUrl(typeof image === "string" ? image : image?.medium || image?.original);
  if (source) {
    return `<img class="${className}" src="${escapeHtml(source)}" alt="${escapeHtml(name)} poster" loading="lazy">`;
  }
  const initial = escapeHtml((name || "?").trim().charAt(0).toUpperCase());
  return `<span class="poster-fallback ${className}" aria-label="No poster available">${initial}</span>`;
}

function genresFor(show) {
  return Array.isArray(show.genres) ? show.genres : [];
}

function currentShows() {
  const source = state.searchResults || state.shows;
  const filtered = source.filter((show) => {
    return state.selectedGenre === "all" || genresFor(show).includes(state.selectedGenre);
  });

  switch (elements.sortSelect.value) {
    case "name":
      return filtered.sort((a, b) => a.name.localeCompare(b.name));
    case "recent":
      return filtered.sort((a, b) => (b.premiered || "").localeCompare(a.premiered || ""));
    default:
      return filtered.sort((a, b) => (ratingOf(b) || -1) - (ratingOf(a) || -1));
  }
}

function renderGenres() {
  const genres = [...new Set(state.shows.flatMap(genresFor))].sort((a, b) => a.localeCompare(b));
  elements.genreFilters.innerHTML = [
    `<button class="genre-chip ${state.selectedGenre === "all" ? "selected" : ""}" type="button" data-genre="all">Everything</button>`,
    ...genres.map((genre) => `<button class="genre-chip ${state.selectedGenre === genre ? "selected" : ""}" type="button" data-genre="${escapeHtml(genre)}">${escapeHtml(genre)}</button>`)
  ].join("");
  elements.genreCount.textContent = String(genres.length);
}

function renderCard(show, reason = "") {
  const rating = ratingOf(show);
  const year = show.premiered ? show.premiered.slice(0, 4) : "Year unknown";
  const genre = genresFor(show)[0] || show.type || show.language || "Series";
  return `
    <button class="show-card" type="button" data-show-id="${Number(show.id)}" aria-label="View ${escapeHtml(show.name)} details">
      <span class="poster-wrap">
        ${posterMarkup(show.image, show.name)}
        ${rating ? `<span class="rating-badge"><span>★</span>${rating.toFixed(1)}</span>` : ""}
      </span>
      <span class="card-info">
        <strong>${escapeHtml(show.name)}</strong>
        <span class="card-meta"><span>${escapeHtml(genre)}</span><span>${escapeHtml(year)}</span></span>
        ${reason ? `<span class="card-reason">${escapeHtml(reason)}</span>` : ""}
      </span>
    </button>`;
}

function renderCatalog() {
  const shows = currentShows();
  const visible = shows.slice(0, state.visibleCount);
  const modeName = state.searchResults ? "search results" : "shows";

  elements.showGrid.innerHTML = visible.length
    ? visible.map((show) => renderCard(show)).join("")
    : `<div class="empty-state"><strong>No shows found just yet.</strong><span>Try another title or choose a different genre.</span></div>`;
  elements.resultsLabel.textContent = `${shows.length.toLocaleString()} ${modeName}`;
  elements.showMoreButton.hidden = shows.length <= state.visibleCount;
  elements.loadPageButton.hidden = Boolean(state.searchResults);
  elements.loadPageButton.disabled = false;
  elements.loadedCount.textContent = state.shows.length.toLocaleString();
  renderGenres();
}

function renderLoadError(message, retryButton = false) {
  elements.showMoreButton.hidden = true;
  elements.loadPageButton.hidden = true;
  elements.showGrid.innerHTML = `
    <div class="error-state">
      <strong>We couldn't reach the TVMaze catalogue.</strong>
      <p>${escapeHtml(message)}<br>Check your connection, then try again.</p>
      ${retryButton ? `<button type="button" data-action="retry-catalog">Try again</button>` : ""}
    </div>`;
  elements.resultsLabel.textContent = "Connection issue";
}

async function loadCatalog() {
  const requestId = ++state.catalogRequest;
  state.searchRequest += 1;
  elements.showGrid.innerHTML = `<div class="loading-card"><span class="loading-pulse"></span><span>Fetching stories from TVMaze…</span></div>`;
  elements.resultsLabel.textContent = "Connecting to TVMaze…";
  elements.loadPageButton.hidden = true;

  try {
    state.page = 0;
    const shows = await request("/shows?page=0");
    if (requestId !== state.catalogRequest) return;
    state.shows = shows;
    state.searchResults = null;
    state.selectedGenre = "all";
    state.visibleCount = PAGE_SIZE;
    const topRated = [...state.shows].filter((show) => ratingOf(show)).sort((a, b) => ratingOf(b) - ratingOf(a))[0];
    elements.topRated.textContent = topRated ? `${ratingOf(topRated).toFixed(1)} · ${topRated.name}` : "Discover";
    const featuredImage = safeUrl(topRated?.image?.original || topRated?.image?.medium);
    if (featuredImage) {
      document.querySelector(".poster-front").style.backgroundImage = `linear-gradient(160deg, rgba(19,20,30,.05), rgba(20,22,32,.44)), url("${featuredImage.replace(/["\\]/g, "")}")`;
      document.querySelector(".poster-front").classList.add("has-image");
      document.querySelector(".poster-caption").textContent = topRated.name;
    }
    renderCatalog();
    renderProfileForm();
    renderRecommendations();
  } catch (error) {
    if (requestId !== state.catalogRequest) return;
    renderLoadError(error.message, true);
  }
}

async function loadNextPage() {
  elements.loadPageButton.disabled = true;
  elements.loadPageButton.textContent = "Loading another page…";
  const nextPage = state.page + 1;
  try {
    const pageShows = await request(`/shows?page=${nextPage}`);
    const existing = new Set(state.shows.map((show) => show.id));
    state.shows.push(...pageShows.filter((show) => !existing.has(show.id)));
    state.page = nextPage;
    state.visibleCount += PAGE_SIZE;
    renderCatalog();
    renderProfileForm();
    renderRecommendations();
  } catch (error) {
    showToast(`Could not load the next page. ${error.message}`, true);
  } finally {
    elements.loadPageButton.disabled = false;
    elements.loadPageButton.innerHTML = "Load the next TVMaze page <span>→</span>";
    elements.loadPageButton.hidden = Boolean(state.searchResults);
  }
}

async function searchShows(query) {
  const requestId = ++state.searchRequest;
  state.catalogRequest += 1;
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    state.searchResults = null;
    state.selectedGenre = "all";
    state.visibleCount = PAGE_SIZE;
    renderCatalog();
    return;
  }

  setView("discover");
  state.searchResults = [];
  elements.showGrid.innerHTML = `<div class="loading-card"><span class="loading-pulse"></span><span>Searching TVMaze for “${escapeHtml(cleanQuery)}”…</span></div>`;
  elements.resultsLabel.textContent = "Searching…";
  elements.showMoreButton.hidden = true;

  try {
    const matches = await request(`/search/shows?q=${encodeURIComponent(cleanQuery)}`);
    if (requestId !== state.searchRequest) return;
    state.searchResults = matches.map((result) => result.show);
    state.selectedGenre = "all";
    state.visibleCount = PAGE_SIZE;
    elements.sortSelect.value = "rating";
    renderCatalog();
    if (state.searchResults.length === 0) {
      elements.resultsLabel.textContent = `No matches for “${cleanQuery}”`;
    }
  } catch (error) {
    if (requestId !== state.searchRequest) return;
    state.searchResults = null;
    renderLoadError(error.message);
  }
}

function formatDate(value) {
  if (!value) return "Not announced";
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

function showMeta(show) {
  const parts = [];
  if (show.status) parts.push(show.status);
  if (show.premiered) parts.push(show.premiered.slice(0, 4));
  if (show.averageRuntime || show.runtime) parts.push(`${show.averageRuntime || show.runtime} min`);
  return parts;
}

function renderDetail(show) {
  state.selectedShow = show;
  const embed = show._embedded || {};
  const episodes = Array.isArray(embed.episodes) ? embed.episodes : [];
  const cast = Array.isArray(embed.cast) ? embed.cast : [];
  const rating = ratingOf(show);
  const backdrop = safeUrl(show.image?.original || show.image?.medium);
  const bannerStyle = backdrop ? ` style="background-image: linear-gradient(90deg, rgba(15,16,22,.95) 0%, rgba(15,16,22,.72) 48%, rgba(15,16,22,.12) 100%), linear-gradient(0deg, rgba(15,16,22,.72), transparent 60%), url('${escapeHtml(backdrop)}')"` : "";
  const network = show.network?.name || show.webChannel?.name || "Independent";
  const meta = showMeta(show);
  const activeTab = state.detailTab;

  elements.detailContent.innerHTML = `
    <div class="detail-banner"${bannerStyle}>
      <div class="detail-heading">
        <div class="eyebrow"><span class="eyebrow-line"></span> ${escapeHtml(show.type || "TV SHOW")} · TVMAZE #${Number(show.id)}</div>
        <h1>${escapeHtml(show.name)}</h1>
        <div class="detail-tags">
          ${meta.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}
          ${rating ? `<span>★ ${rating.toFixed(1)} / 10</span>` : ""}
          <span>${escapeHtml(network)}</span>
        </div>
        ${genresFor(show).length ? `<div class="detail-genres">${genresFor(show).map(escapeHtml).join("　·　")}</div>` : ""}
      </div>
    </div>
    <div class="detail-tabs" role="tablist" aria-label="Show information">
      <button class="detail-tab ${activeTab === "overview" ? "active" : ""}" type="button" role="tab" aria-selected="${activeTab === "overview"}" data-detail-tab="overview">Overview</button>
      <button class="detail-tab ${activeTab === "episodes" ? "active" : ""}" type="button" role="tab" aria-selected="${activeTab === "episodes"}" data-detail-tab="episodes">Episodes <span>(${episodes.length})</span></button>
      <button class="detail-tab ${activeTab === "cast" ? "active" : ""}" type="button" role="tab" aria-selected="${activeTab === "cast"}" data-detail-tab="cast">Cast <span>(${cast.length})</span></button>
    </div>
    <div class="detail-panel" role="tabpanel">${renderDetailPanel(show, activeTab, episodes, cast)}</div>`;
}

function renderDetailPanel(show, tab, episodes, cast) {
  if (tab === "episodes") return renderEpisodes(episodes);
  if (tab === "cast") return renderCast(cast);

  const officialSite = safeUrl(show.officialSite);
  const showUrl = safeUrl(show.url);
  const schedule = show.schedule?.days?.length
    ? `${show.schedule.days.join(", ")}${show.schedule.time ? ` · ${show.schedule.time}` : ""}`
    : "Not currently scheduled";
  const description = plainText(show.summary) || "TVMaze has not added a synopsis for this show yet.";
  const network = show.network?.name || show.webChannel?.name || "Independent / not listed";
  const language = show.language || "Not specified";
  const premiere = show.premiered ? formatDate(show.premiered) : "Not announced";
  const runtime = show.averageRuntime || show.runtime;
  const showReady = Boolean(show._embedded);
  const activeSessionLabel = !showReady
    ? "Loading show details…"
    : state.watchSession
      ? "A watch session is already running"
      : "Take 3 quick quiz questions to unlock the timer";

  return `
    <div class="detail-overview-grid">
      <div>
        <h2>The story so far</h2>
        <p class="synopsis">${escapeHtml(description)}</p>
        ${officialSite ? `<a class="external-link" href="${escapeHtml(officialSite)}" target="_blank" rel="noopener noreferrer">Visit the official site ↗</a>` : ""}
        ${showUrl ? `<a class="external-link" href="${escapeHtml(showUrl)}" target="_blank" rel="noopener noreferrer">Open this page on TVMaze ↗</a>` : ""}
        <div class="detail-watch-callout">
          <div><strong>Make it a mindful watch.</strong><span>${escapeHtml(activeSessionLabel)}</span></div>
          <button class="button button-accent" type="button" data-action="start-watch" ${state.watchSession || !showReady ? "disabled" : ""}>Start watch session <span>→</span></button>
        </div>
      </div>
      <div class="detail-facts">
        <div class="fact-row"><span>Network</span><strong>${escapeHtml(network)}</strong></div>
        <div class="fact-row"><span>Language</span><strong>${escapeHtml(language)}</strong></div>
        <div class="fact-row"><span>First aired</span><strong>${escapeHtml(premiere)}</strong></div>
        <div class="fact-row"><span>Episode length</span><strong>${runtime ? `${Number(runtime)} min` : "Not listed"}</strong></div>
        <div class="fact-row"><span>Schedule</span><strong>${escapeHtml(schedule)}</strong></div>
        <div class="fact-row"><span>TVMaze score</span><strong>${ratingOf(show) ? `${ratingOf(show).toFixed(1)} / 10` : "Not rated"}</strong></div>
      </div>
    </div>`;
}

function renderEpisodes(episodes) {
  if (episodes.length === 0) return `<div class="empty-inline">There are no episode details listed for this show yet.</div>`;
  const seasons = [...new Set(episodes.map((episode) => episode.season).filter(Number.isFinite))].sort((a, b) => a - b);
  const selectedSeason = seasons.includes(Number(renderEpisodes.selectedSeason)) ? Number(renderEpisodes.selectedSeason) : seasons[0];
  renderEpisodes.selectedSeason = selectedSeason;
  const filtered = episodes
    .filter((episode) => episode.season === selectedSeason)
    .sort((a, b) => (a.number || 0) - (b.number || 0));

  return `
    <div class="episode-toolbar">
      <p>${episodes.length.toLocaleString()} episodes across ${seasons.length} seasons</p>
      <label class="sr-only" for="episode-season">Choose a season</label>
      <select class="episode-season-select" id="episode-season">
        ${seasons.map((season) => `<option value="${season}" ${season === selectedSeason ? "selected" : ""}>Season ${season}</option>`).join("")}
      </select>
    </div>
    <div class="episode-list">
      ${filtered.map((episode) => `
        <article class="episode-row">
          <span class="episode-number">${episode.number ? `E${String(episode.number).padStart(2, "0")}` : "—"}</span>
          <div class="episode-info">
            <strong>${escapeHtml(episode.name || "Untitled episode")}</strong>
            <p>${escapeHtml(plainText(episode.summary) || "No episode synopsis is available.")}</p>
          </div>
          <span class="episode-meta">${escapeHtml(formatDate(episode.airdate))}${ratingOf(episode) ? ` · ★ ${ratingOf(episode).toFixed(1)}` : ""}</span>
        </article>`).join("")}
    </div>`;
}

function renderCast(cast) {
  if (cast.length === 0) return `<div class="empty-inline">TVMaze has not listed cast members for this show yet.</div>`;
  return `
    <h2>Faces behind the story</h2>
    <div class="cast-grid">
      ${cast.slice(0, 36).map(({ person, character }) => {
        const name = person?.name || "Unknown person";
        const role = character?.name || "Cast";
        const image = safeUrl(person?.image?.medium || person?.image?.original);
        const avatar = image
          ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(name)}" loading="lazy">`
          : escapeHtml(name.trim().charAt(0).toUpperCase() || "?");
        return `<div class="cast-card"><span class="cast-avatar">${avatar}</span><span class="cast-copy"><strong>${escapeHtml(name)}</strong><span>${escapeHtml(role)}</span></span></div>`;
      }).join("")}
    </div>`;
}

const KNOWLEDGE_QUESTIONS = [
  { question: "Which planet is known as the Red Planet?", answers: ["Mars", "Venus", "Jupiter", "Mercury"], correct: 0 },
  { question: "What is the largest ocean on Earth?", answers: ["Atlantic Ocean", "Indian Ocean", "Pacific Ocean", "Arctic Ocean"], correct: 2 },
  { question: "Who wrote the play Romeo and Juliet?", answers: ["Jane Austen", "William Shakespeare", "Charles Dickens", "Mary Shelley"], correct: 1 },
  { question: "What is the chemical symbol for gold?", answers: ["Ag", "Gd", "Go", "Au"], correct: 3 },
  { question: "Which continent contains the Sahara Desert?", answers: ["Africa", "Asia", "South America", "Australia"], correct: 0 },
  { question: "How many sides does a hexagon have?", answers: ["Five", "Six", "Seven", "Eight"], correct: 1 },
  { question: "What is the capital city of Japan?", answers: ["Kyoto", "Osaka", "Tokyo", "Hiroshima"], correct: 2 },
  { question: "Which gas do plants absorb from the atmosphere?", answers: ["Oxygen", "Nitrogen", "Hydrogen", "Carbon dioxide"], correct: 3 },
  { question: "Who painted the Mona Lisa?", answers: ["Claude Monet", "Leonardo da Vinci", "Vincent van Gogh", "Pablo Picasso"], correct: 1 },
  { question: "What is the smallest prime number?", answers: ["0", "1", "2", "3"], correct: 2 },
  { question: "Which instrument measures temperature?", answers: ["Barometer", "Thermometer", "Altimeter", "Compass"], correct: 1 },
  { question: "What is the hardest naturally occurring mineral?", answers: ["Quartz", "Topaz", "Diamond", "Sapphire"], correct: 2 },
  { question: "Which country is home to the ancient city of Petra?", answers: ["Egypt", "Jordan", "Greece", "Turkey"], correct: 1 },
  { question: "What is the main language spoken in Brazil?", answers: ["Spanish", "French", "Portuguese", "Italian"], correct: 2 },
  { question: "Which part of the cell contains most of its genetic material?", answers: ["Nucleus", "Membrane", "Ribosome", "Cytoplasm"], correct: 0 }
];

function saveActivity() {
  return persist(ACTIVITY_KEY, { sessions: state.sessions.slice(0, 500), quizzes: state.quizzes.slice(0, 1000) });
}

function profileGenresMarkup() {
  const genres = [...new Set(state.shows.flatMap(genresFor))].sort((a, b) => a.localeCompare(b));
  if (genres.length === 0) return `<span class="muted-copy">TVMaze genres will appear here when the catalogue loads.</span>`;
  return genres.map((genre) => `
    <label class="profile-genre-chip">
      <input type="checkbox" name="profile-genre" value="${escapeHtml(genre)}" ${state.profile.genres.includes(genre) ? "checked" : ""}>
      <span>${escapeHtml(genre)}</span>
    </label>`).join("");
}

function renderProfileForm() {
  elements.profileName.value = state.profile.name;
  elements.profileLanguage.value = state.profile.language;
  elements.profileRuntime.value = state.profile.runtime;
  elements.profileAgeRange.value = state.profile.ageRange;
  elements.profileGenres.innerHTML = profileGenresMarkup();
}

function matchesRuntime(show, preference) {
  if (preference === "any") return true;
  const runtime = Number(show.averageRuntime || show.runtime);
  if (!Number.isFinite(runtime) || runtime <= 0) return false;
  if (preference === "short") return runtime <= 30;
  if (preference === "medium") return runtime > 30 && runtime <= 60;
  return runtime > 60;
}

function renderRecommendations() {
  const { name, genres, language, runtime } = state.profile;
  elements.recommendationName.textContent = name ? `${name}.` : "you.";
  if (state.shows.length === 0) {
    elements.recommendationNote.textContent = "The catalogue is still loading. Your personalized picks will appear soon.";
    elements.recommendationGrid.innerHTML = `<div class="empty-inline">Waiting for TVMaze show data…</div>`;
    return;
  }

  const preferredGenres = genres.length > 0;
  const matches = state.shows.filter((show) => {
    const genreMatch = !preferredGenres || genresFor(show).some((genre) => genres.includes(genre));
    const languageMatch = language === "any" || show.language === language;
    return genreMatch && languageMatch && matchesRuntime(show, runtime);
  });
  const usedFallback = matches.length === 0;
  const picks = (usedFallback ? state.shows : matches)
    .map((show) => {
      const sharedGenres = genresFor(show).filter((genre) => genres.includes(genre));
      const score = sharedGenres.length * 4
        + (language !== "any" && show.language === language ? 2 : 0)
        + (runtime !== "any" && matchesRuntime(show, runtime) ? 1 : 0)
        + (ratingOf(show) || 0) / 10;
      const reasons = [];
      if (sharedGenres.length) reasons.push(sharedGenres.slice(0, 2).join(" + "));
      if (language !== "any" && show.language === language) reasons.push(language);
      if (runtime !== "any" && matchesRuntime(show, runtime)) reasons.push("your episode length");
      return { show, score, reason: reasons.join(" · ") || (ratingOf(show) ? `Rated ${ratingOf(show).toFixed(1)} on TVMaze` : "A new world to explore") };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);

  elements.recommendationNote.textContent = usedFallback
    ? "No exact matches in the current catalogue page, so here are a few highly rated alternatives. Try another preference to refine your picks."
    : `${matches.length} ${matches.length === 1 ? "show fits" : "shows fit"} your profile from the loaded TVMaze catalogue.`;
  elements.recommendationGrid.innerHTML = picks.map(({ show, reason }) => renderCard(show, reason)).join("");
}

function renderBarList(container, entries, unit) {
  if (entries.length === 0) {
    container.innerHTML = `<div class="empty-inline">Log a watch session to start building this chart.</div>`;
    return;
  }
  const max = Math.max(...entries.map(([, value]) => value));
  container.innerHTML = entries.slice(0, 6).map(([label, value]) => {
    const width = Math.max(3, Math.round((value / max) * 100));
    const formattedValue = Number.isInteger(value) ? value : value.toFixed(1);
    return `
      <div class="bar-item">
        <div class="bar-label"><span>${escapeHtml(label)}</span><strong>${formattedValue} ${unit}</strong></div>
        <div class="bar-track"><span style="width:${width}%"></span></div>
      </div>`;
  }).join("");
}

function renderStatistics() {
  const totalMinutes = state.sessions.reduce((sum, session) => sum + (Number(session.minutes) || 0), 0);
  const uniqueShows = new Set(state.sessions.map((session) => session.showId)).size;
  const genreMinutes = new Map();
  const actorSessions = new Map();

  state.sessions.forEach((session) => {
    const genres = Array.isArray(session.genres) && session.genres.length ? session.genres : ["Uncategorised"];
    const minutesPerGenre = (Number(session.minutes) || 0) / genres.length;
    genres.forEach((genre) => genreMinutes.set(genre, (genreMinutes.get(genre) || 0) + minutesPerGenre));
    (Array.isArray(session.actors) ? session.actors : []).forEach((actor) => {
      actorSessions.set(actor, (actorSessions.get(actor) || 0) + 1);
    });
  });

  const correct = state.quizzes.reduce((sum, quiz) => sum + (Number(quiz.correct) || 0), 0);
  const answered = state.quizzes.reduce((sum, quiz) => sum + (Number(quiz.total) || 0), 0);
  const accuracy = answered ? Math.round((correct / answered) * 100) : 0;
  const topGenre = [...genreMinutes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "—";
  const topActor = [...actorSessions.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "—";
  const ageRange = state.profile.ageRange || "Not shared";

  elements.statsGreeting.textContent = state.profile.name
    ? `A little look at your Screen Atlas, ${state.profile.name}.`
    : "Every session adds a little more to your Screen Atlas.";
  elements.personalStatsGrid.innerHTML = [
    ["TIME TRACKED", `${totalMinutes.toLocaleString()} min`, "Recorded by your in-app timer"],
    ["WATCH SESSIONS", state.sessions.length.toLocaleString(), `${uniqueShows.toLocaleString()} different shows`],
    ["TOP GENRE", topGenre, "Minutes shared across a show's genres"],
    ["TOP CAST MEMBER", topActor, "Based on casts of logged shows"],
    ["QUIZ ACCURACY", `${accuracy}%`, `${correct} correct of ${answered} answered`],
    ["YOUR AGE RANGE", ageRange, "Optional profile detail"]
  ].map(([label, value, note]) => `
    <article class="personal-stat-card">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <small>${escapeHtml(note)}</small>
    </article>`).join("");

  renderBarList(elements.genreStats, [...genreMinutes.entries()].sort((a, b) => b[1] - a[1]), "min");
  renderBarList(elements.actorStats, [...actorSessions.entries()].sort((a, b) => b[1] - a[1]), "sessions");
  elements.quizStatSummary.innerHTML = `
    <div><strong>${answered.toLocaleString()}</strong><span>QUESTIONS ANSWERED</span></div>
    <div><strong>${correct.toLocaleString()}</strong><span>ANSWERS CORRECT</span></div>
    <div><strong>${accuracy}%</strong><span>OVERALL ACCURACY</span></div>`;

  elements.quizHistory.innerHTML = state.quizzes.length
    ? state.quizzes.slice(0, 6).map((quiz) => `
      <div class="history-row">
        <span class="history-date">${escapeHtml(formatDate((quiz.date || "").slice(0, 10)))}</span>
        <strong>${escapeHtml(quiz.showName || "Knowledge check")}</strong>
        <span class="history-score">${Number(quiz.correct) || 0} / ${Number(quiz.total) || 0} correct</span>
      </div>`).join("")
    : `<div class="empty-inline">Your quiz results will show up here after your first watch gate.</div>`;

  elements.watchHistory.innerHTML = state.sessions.length
    ? state.sessions.slice(0, 8).map((session) => `
      <div class="history-row">
        <span class="history-date">${escapeHtml(formatDate((session.date || "").slice(0, 10)))}</span>
        <strong>${escapeHtml(session.showName || "Unknown show")}</strong>
        <span class="history-genres">${escapeHtml((session.genres || []).slice(0, 2).join(" · ") || "No genres listed")}</span>
        <span class="history-score">${Number(session.minutes) || 0} min</span>
      </div>`).join("")
    : `<div class="empty-inline">No sessions saved yet. Pick a show, answer the quiz and start your timer.</div>`;
}

function openKnowledgeQuiz(show) {
  if (state.watchSession) {
    showToast("Finish your current watch session before starting another.", true);
    return;
  }
  state.quizShow = show;
  state.quizQuestions = [...KNOWLEDGE_QUESTIONS]
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);
  elements.quizShowName.textContent = show.name;
  elements.quizError.textContent = "";
  elements.quizQuestions.innerHTML = state.quizQuestions.map((item, index) => `
    <fieldset class="quiz-question">
      <legend><span>0${index + 1}</span>${escapeHtml(item.question)}</legend>
      <div class="quiz-options">
        ${item.answers.map((answer, answerIndex) => `
          <label class="quiz-option">
            <input type="radio" name="question-${index}" value="${answerIndex}">
            <span>${escapeHtml(answer)}</span>
          </label>`).join("")}
      </div>
    </fieldset>`).join("");
  elements.quizDialog.showModal();
}

function formatElapsed(milliseconds) {
  const totalSeconds = Math.floor(milliseconds / 1000);
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${hours}:${minutes}:${seconds}`;
}

function elapsedWatchMilliseconds() {
  if (!state.watchSession) return 0;
  const elapsed = Number(state.watchSession.elapsedMs) || 0;
  return elapsed + (typeof state.watchSession.startedAt === "number" ? Date.now() - state.watchSession.startedAt : 0);
}

function updateWatchWidget() {
  if (!state.watchSession) return;
  elements.watchElapsed.textContent = formatElapsed(elapsedWatchMilliseconds());
}

function renderWatchWidget() {
  if (!state.watchSession) {
    elements.watchWidget.hidden = true;
    if (watchTimerHandle) window.clearInterval(watchTimerHandle);
    watchTimerHandle = null;
    return;
  }

  elements.watchWidget.hidden = false;
  elements.watchShowName.textContent = state.watchSession.showName || "Watch session";
  const paused = typeof state.watchSession.startedAt !== "number";
  elements.pauseWatchButton.textContent = paused ? "▶" : "Ⅱ";
  elements.pauseWatchButton.setAttribute("aria-label", paused ? "Resume watch timer" : "Pause watch timer");
  elements.watchPauseLabel.textContent = paused ? "Resume" : "Pause";
  const review = state.watchSession.quizReview || [];
  const reviewSummary = elements.watchWidget.querySelector("#watch-review-summary");
  const reviewList = elements.watchWidget.querySelector("#watch-review-list");
  reviewSummary.textContent = `Quiz takeaways · ${state.watchSession.quizCorrect || 0}/3 correct`;
  reviewList.innerHTML = review.map((item) => `
    <li>${item.wasCorrect ? "✓" : "↗"} ${escapeHtml(item.question)} <strong>${escapeHtml(item.answer)}</strong></li>`).join("");
  elements.watchWidget.querySelector("#watch-review").hidden = review.length === 0;
  updateWatchWidget();
  if (!watchTimerHandle) watchTimerHandle = window.setInterval(updateWatchWidget, 1000);
}

function startWatchSession(show, quizReview) {
  const actors = (show._embedded?.cast || [])
    .map(({ person }) => person?.name)
    .filter((name) => typeof name === "string" && name.length > 0);
  state.watchSession = {
    showId: Number(show.id),
    showName: show.name,
    genres: genresFor(show),
    actors,
    quizReview,
    elapsedMs: 0,
    startedAt: Date.now()
  };
  const saved = persist(SESSION_KEY, state.watchSession);
  renderWatchWidget();
  return saved;
}

function toggleWatchPause() {
  if (!state.watchSession) return;
  if (typeof state.watchSession.startedAt === "number") {
    state.watchSession.elapsedMs = elapsedWatchMilliseconds();
    state.watchSession.startedAt = null;
  } else {
    state.watchSession.startedAt = Date.now();
  }
  persist(SESSION_KEY, state.watchSession);
  renderWatchWidget();
}

function finishWatchSession() {
  if (!state.watchSession) return;
  const elapsedMs = elapsedWatchMilliseconds();
  const minutes = Math.max(1, Math.round(elapsedMs / 60000));
  state.sessions.unshift({
    showId: state.watchSession.showId,
    showName: state.watchSession.showName,
    genres: state.watchSession.genres,
    actors: state.watchSession.actors,
    minutes,
    date: new Date().toISOString()
  });
  state.sessions = state.sessions.slice(0, 500);
  const activitySaved = saveActivity();
  state.watchSession = null;
  const sessionCleared = persist(SESSION_KEY, null);
  renderWatchWidget();
  renderStatistics();
  showToast(activitySaved && sessionCleared
    ? `${minutes} ${minutes === 1 ? "minute" : "minutes"} saved for ${state.sessions[0].showName}.`
    : "The session ended, but browser storage could not save everything.",
  !(activitySaved && sessionCleared));
}

function submitKnowledgeQuiz(event) {
  event.preventDefault();
  const formData = new FormData(elements.quizForm);
  const answers = state.quizQuestions.map((_, index) => formData.get(`question-${index}`));
  if (answers.some((answer) => answer === null)) {
    elements.quizError.textContent = "Please answer all three questions to start your session.";
    return;
  }

  const correct = state.quizQuestions.reduce((total, question, index) => {
    return total + (Number(answers[index]) === question.correct ? 1 : 0);
  }, 0);
  const show = state.quizShow;
  const quizReview = state.quizQuestions.map((question, index) => ({
    question: question.question,
    answer: question.answers[question.correct],
    wasCorrect: Number(answers[index]) === question.correct
  }));
  state.quizzes.unshift({
    showId: Number(show.id),
    showName: show.name,
    correct,
    total: state.quizQuestions.length,
    date: new Date().toISOString()
  });
  state.quizzes = state.quizzes.slice(0, 1000);
  const activitySaved = saveActivity();
  elements.quizDialog.close();
  const sessionSaved = startWatchSession(show, quizReview);
  state.watchSession.quizCorrect = correct;
  persist(SESSION_KEY, state.watchSession);
  renderWatchWidget();
  renderStatistics();
  showToast(activitySaved && sessionSaved
    ? `All 3 answered · ${correct} correct. Review the answers during your session.`
    : "Your session started, but browser storage could not save everything.", !(activitySaved && sessionSaved));
}

async function openShow(showId) {
  const requestId = ++state.detailRequest;
  state.detailTab = "overview";
  renderDetail({ id: Number(showId), name: "Loading show details…", type: "TV SHOW" });
  setView("show");

  try {
    const show = await request(`/shows/${Number(showId)}?embed[]=episodes&embed[]=cast`);
    if (requestId !== state.detailRequest) return;
    renderDetail(show);
  } catch (error) {
    if (requestId !== state.detailRequest) return;
    elements.detailContent.innerHTML = `<div class="error-state"><strong>Show details could not be loaded.</strong><p>${escapeHtml(error.message)}</p><button type="button" data-action="retry-show" data-show-id="${Number(showId)}">Try again</button></div>`;
  }
}

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function renderSchedule(episodes) {
  if (!episodes.length) {
    elements.scheduleList.innerHTML = `<div class="empty-inline">No broadcast episodes were found for this date and country.</div>`;
    return;
  }
  const sorted = [...episodes].sort((a, b) => (a.airtime || "").localeCompare(b.airtime || ""));
  elements.scheduleList.innerHTML = sorted.map((episode) => {
    const show = episode.show || {};
    const image = show.image?.medium || episode.image;
    const network = show.network?.name || show.webChannel?.name || "TVMaze";
    const episodeNumber = [episode.season ? `S${String(episode.season).padStart(2, "0")}` : "", episode.number ? `E${String(episode.number).padStart(2, "0")}` : ""].filter(Boolean).join(" · ");
    const episodeTitle = episode.name || "Episode";
    return `
      <article class="schedule-card">
        <div class="schedule-poster">${posterMarkup(image, show.name || episodeTitle)}</div>
        <div class="schedule-main">
          <div class="schedule-time">${escapeHtml(episode.airtime || "Time TBA")}</div>
          <button class="schedule-name" type="button" data-show-id="${Number(show.id)}">${escapeHtml(show.name || "Unknown show")}</button>
          <div class="schedule-episode">${escapeHtml([episodeNumber, episodeTitle].filter(Boolean).join(" · "))}</div>
        </div>
        <div class="schedule-network">${escapeHtml(network)}</div>
      </article>`;
  }).join("");
}

async function loadSchedule(force = false) {
  const date = elements.scheduleDate.value;
  const country = elements.scheduleCountry.value;
  if (!date) {
    showToast("Choose a date before looking up the schedule.", true);
    return;
  }

  const key = `${country}:${date}`;
  if (!force && state.scheduleKey === key) return;
  state.scheduleKey = key;
  const requestId = ++state.scheduleRequest;
  elements.scheduleSummary.textContent = "Checking the broadcast schedule…";
  elements.scheduleList.innerHTML = `<div class="loading-card"><span class="loading-pulse"></span><span>Loading today's line-up…</span></div>`;

  try {
    const episodes = await request(`/schedule?country=${encodeURIComponent(country)}&date=${encodeURIComponent(date)}`);
    if (requestId !== state.scheduleRequest) return;
    const readableDate = new Intl.DateTimeFormat(undefined, { dateStyle: "full", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
    elements.scheduleSummary.textContent = `${episodes.length.toLocaleString()} episodes listed for ${readableDate} · ${country}`;
    renderSchedule(episodes);
  } catch (error) {
    if (requestId !== state.scheduleRequest) return;
    state.scheduleKey = "";
    elements.scheduleSummary.textContent = `The schedule could not be loaded. ${error.message}`;
    elements.scheduleList.innerHTML = "";
  }
}

document.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => {
    const view = button.dataset.view;
    setView(view);
    if (view === "discover") {
      state.searchRequest += 1;
      state.searchResults = null;
      state.selectedGenre = "all";
      state.visibleCount = PAGE_SIZE;
      renderCatalog();
    }
    if (view === "schedule") loadSchedule();
    if (view === "recommendations") renderRecommendations();
    if (view === "profile") renderProfileForm();
    if (view === "stats") renderStatistics();
  });
});

document.querySelector("#search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  searchShows(document.querySelector("#search-input").value);
});

document.querySelector("#explore-button").addEventListener("click", () => {
  document.querySelector("#collection-title").scrollIntoView({ behavior: "smooth", block: "start" });
});

document.querySelector("#schedule-form").addEventListener("submit", (event) => {
  event.preventDefault();
  loadSchedule(true);
});

document.querySelector("#back-button").addEventListener("click", () => {
  setView("discover");
});

elements.sortSelect.addEventListener("change", renderCatalog);
elements.showMoreButton.addEventListener("click", () => {
  state.visibleCount += PAGE_SIZE;
  renderCatalog();
});
elements.loadPageButton.addEventListener("click", loadNextPage);

elements.profileForm.addEventListener("submit", (event) => {
  event.preventDefault();
  state.profile = {
    name: elements.profileName.value.trim(),
    genres: [...elements.profileGenres.querySelectorAll('input[name="profile-genre"]:checked')].map((input) => input.value),
    language: elements.profileLanguage.value,
    runtime: elements.profileRuntime.value,
    ageRange: elements.profileAgeRange.value
  };
  const profileSaved = persist(PROFILE_KEY, state.profile);
  renderRecommendations();
  renderStatistics();
  if (profileSaved) showToast("Your taste profile is saved on this device.");
});

elements.quizForm.addEventListener("submit", submitKnowledgeQuiz);

document.body.addEventListener("click", (event) => {
  const genreButton = event.target.closest("[data-genre]");
  if (genreButton) {
    state.selectedGenre = genreButton.dataset.genre;
    state.visibleCount = PAGE_SIZE;
    renderCatalog();
    return;
  }

  const detailTab = event.target.closest("[data-detail-tab]");
  if (detailTab && state.selectedShow) {
    state.detailTab = detailTab.dataset.detailTab;
    renderDetail(state.selectedShow);
    return;
  }

  const showButton = event.target.closest("[data-show-id]");
  if (showButton) {
    openShow(showButton.dataset.showId);
    return;
  }

  const actionButton = event.target.closest("[data-action]");
  if (actionButton?.dataset.action === "retry-catalog") {
    loadCatalog();
  } else if (actionButton?.dataset.action === "retry-show") {
    openShow(actionButton.dataset.showId);
  } else if (actionButton?.dataset.action === "start-watch" && state.selectedShow) {
    openKnowledgeQuiz(state.selectedShow);
  } else if (actionButton?.dataset.action === "close-quiz") {
    elements.quizDialog.close();
  } else if (actionButton?.dataset.action === "pause-watch") {
    toggleWatchPause();
  } else if (actionButton?.dataset.action === "finish-watch") {
    finishWatchSession();
  }
});

document.body.addEventListener("change", (event) => {
  if (event.target.id === "episode-season" && state.selectedShow) {
    renderEpisodes.selectedSeason = Number(event.target.value);
    renderDetail(state.selectedShow);
  }
});

elements.scheduleDate.value = localDateString();
renderProfileForm();
renderRecommendations();
renderStatistics();
renderWatchWidget();
if (storageWarning) window.setTimeout(() => showToast(storageWarning, true), 0);
loadCatalog();
