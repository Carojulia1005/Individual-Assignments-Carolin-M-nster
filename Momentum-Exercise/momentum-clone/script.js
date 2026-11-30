'use strict';

// =====================================================================
// Storage helper: chrome.storage.local inside the extension,
// localStorage as a fallback (e.g. when opening newtab.html directly).
// =====================================================================
const hasChromeStorage =
  typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;

const storage = {
  async get(key) {
    if (hasChromeStorage) {
      const result = await chrome.storage.local.get(key);
      return result[key];
    }
    const raw = localStorage.getItem(key);
    return raw === null ? undefined : JSON.parse(raw);
  },
  async set(key, value) {
    if (hasChromeStorage) return chrome.storage.local.set({ [key]: value });
    localStorage.setItem(key, JSON.stringify(value));
  },
  async remove(key) {
    if (hasChromeStorage) return chrome.storage.local.remove(key);
    localStorage.removeItem(key);
  },
};

const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');

let toastTimer;
function showToast(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3500);
}

// =====================================================================
// Feature 4: Live headlines
// =====================================================================
const NEWS_FEED_URL = 'https://news.google.com/rss?hl=de&gl=DE&ceid=DE:de';
const NEWS_CACHE_KEY = 'newsCache';
const NEWS_REFRESH_MS = 15 * 60 * 1000;

function safeNewsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function newsUpdatedAt(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function renderNews(items, fetchedAt, statusMessage) {
  const list = $('news-list');
  list.replaceChildren();

  for (const item of items) {
    const url = safeNewsUrl(item.link);
    if (!url || !item.title) continue;

    const row = document.createElement('li');
    const link = document.createElement('a');
    link.className = 'news-link';
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = item.title;

    const source = document.createElement('span');
    source.className = 'news-source';
    source.textContent = item.source || 'Google News';

    row.append(link, source);
    list.append(row);
  }

  const updated = newsUpdatedAt(fetchedAt);
  $('news-status').textContent = statusMessage
    || (updated ? `Updated at ${updated}` : 'Top headlines · Germany');
  if (!list.children.length && !statusMessage) {
    $('news-status').textContent = 'No headlines are available right now.';
  }
}

async function loadNews(forceRefresh = false) {
  const refreshButton = $('news-refresh');
  let cached = null;
  try {
    cached = await storage.get(NEWS_CACHE_KEY);
  } catch {
    $('news-status').textContent = 'Saved headlines could not be loaded.';
  }

  const hasCachedItems = cached && Array.isArray(cached.items);
  if (hasCachedItems) {
    renderNews(cached.items, cached.fetchedAt);
    const age = Date.now() - new Date(cached.fetchedAt).getTime();
    if (!forceRefresh && age >= 0 && age < NEWS_REFRESH_MS) return;
  }

  refreshButton.disabled = true;
  $('news-status').textContent = hasCachedItems
    ? 'Checking for new headlines…'
    : 'Loading headlines…';

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(NEWS_FEED_URL, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`News feed returned ${response.status}.`);

    const xml = new DOMParser().parseFromString(await response.text(), 'application/xml');
    if (xml.querySelector('parsererror')) throw new Error('News feed was not valid RSS.');

    const items = Array.from(xml.querySelectorAll('item'))
      .slice(0, 5)
      .map((item) => ({
        title: item.querySelector('title')?.textContent?.trim() || '',
        link: item.querySelector('link')?.textContent?.trim() || '',
        source: item.querySelector('source')?.textContent?.trim() || 'Google News',
      }))
      .filter((item) => item.title && safeNewsUrl(item.link));
    if (!items.length) throw new Error('News feed did not contain readable headlines.');

    const fetchedAt = new Date().toISOString();
    await storage.set(NEWS_CACHE_KEY, { items, fetchedAt });
    renderNews(items, fetchedAt);
  } catch {
    if (hasCachedItems) {
      renderNews(
        cached.items,
        cached.fetchedAt,
        `Showing saved headlines · Could not refresh just now.`,
      );
    } else {
      $('news-status').textContent = 'Headlines are unavailable. Try refreshing later.';
    }
  } finally {
    clearTimeout(timeoutId);
    refreshButton.disabled = false;
  }
}

$('news-refresh').addEventListener('click', () => loadNews(true));

// =====================================================================
// Feature 1: Clock + personalized greeting
// =====================================================================
let userName = '';

function greetingFor(hour) {
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 18) return 'Good afternoon';
  if (hour >= 18 && hour < 22) return 'Good evening';
  return 'Good night';
}

function updateClock() {
  const now = new Date();
  $('clock').textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  $('greeting-text').textContent = greetingFor(now.getHours());
}

// Feature 7: A locally curated quote that changes with the user's calendar day.
const MINDFUL_QUOTES = [
  'Let this moment be enough.',
  'Take one gentle breath; you are already here.',
  'Progress can be quiet and still be real.',
  'Make room for what this moment is teaching you.',
  'Slow down. The day is still yours.',
  'Rest is part of the rhythm, not a detour.',
  'You do not need to carry the whole day at once.',
  'Begin again, with kindness.',
  'Notice what is steady beneath the noise.',
  'Small acts of care change the shape of a day.',
  'Be where your feet are.',
  'Allow your next step to be a small one.',
  'Give yourself the patience you offer others.',
  'Peace can begin with a single pause.',
];
let mindfulQuoteDate = '';

function renderMindfulQuote(now = new Date()) {
  const dateKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  if (dateKey === mindfulQuoteDate) return;
  mindfulQuoteDate = dateKey;

  const dayNumber = Math.floor(Date.UTC(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ) / 86400000);
  $('mindful-quote-text').textContent = MINDFUL_QUOTES[dayNumber % MINDFUL_QUOTES.length];
}

function renderName() {
  const hasName = Boolean(userName);
  $('name').textContent = userName;
  $('greeting').hidden = !hasName;
  $('name-form').hidden = hasName;
}

function startNameEdit() {
  const input = $('name-input');
  input.value = userName;
  $('greeting').hidden = true;
  $('name-form').hidden = false;
  input.focus();
  input.select();
}

$('name').addEventListener('click', startNameEdit);

$('name-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const value = $('name-input').value.trim();
  if (!value) return;
  userName = value;
  await storage.set('name', userName);
  renderName();
});

$('name-input').addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && userName) renderName();
});
$('name-input').addEventListener('blur', () => {
  if (userName) renderName(); // leaving the field cancels an edit
});

// =====================================================================
// Feature 2: Background image (drag & drop)
// =====================================================================
const DEFAULT_BACKGROUND = 'images/nature-background.jpg';
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_SIZE = 2560; // px, longest side, keeps storage small

function applyBackground(src) {
  const bg = $('background');
  const img = new Image();
  img.onload = () => {
    bg.style.backgroundImage = `url("${src}")`;
    bg.classList.add('ready');
  };
  img.src = src;
}

// Shrinks big photos and converts them to JPEG so they fit in storage.
function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_IMAGE_SIZE / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#1d2733'; // behind transparent PNGs
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read image'));
    };
    img.src = url;
  });
}

let dragDepth = 0;
const isFileDrag = (event) =>
  event.dataTransfer && Array.from(event.dataTransfer.types).includes('Files');

document.addEventListener('dragenter', (event) => {
  if (!isFileDrag(event)) return;
  event.preventDefault();
  dragDepth++;
  $('drop-hint').hidden = false;
});

document.addEventListener('dragover', (event) => {
  if (!isFileDrag(event)) return;
  event.preventDefault(); // allow dropping (and stop Chrome opening the file)
  event.dataTransfer.dropEffect = 'copy';
});

document.addEventListener('dragleave', (event) => {
  if (!isFileDrag(event)) return;
  dragDepth--;
  if (dragDepth <= 0) {
    dragDepth = 0;
    $('drop-hint').hidden = true;
  }
});

document.addEventListener('drop', async (event) => {
  if (!isFileDrag(event)) return;
  event.preventDefault();
  dragDepth = 0;
  $('drop-hint').hidden = true;

  const file = event.dataTransfer.files[0];
  if (!file) return;
  if (!ALLOWED_TYPES.includes(file.type)) {
    showToast('Please drop a JPG, PNG or WEBP image.');
    return;
  }

  try {
    const dataUrl = await resizeImage(file);
    applyBackground(dataUrl);
    await storage.set('background', dataUrl);
    showToast('Background updated');
  } catch (error) {
    showToast("Sorry, that image couldn't be used.");
  }
});

$('reset-bg').addEventListener('click', async () => {
  applyBackground(DEFAULT_BACKGROUND);
  await storage.remove('background');
  showToast('Background reset');
});

// =====================================================================
// Feature 6: Personal to-do list
// =====================================================================
const MAX_TODOS = 30;
let todoItems = [];

function renderTodos() {
  const list = $('todo-list');
  list.replaceChildren();
  $('todo-empty').hidden = todoItems.length > 0;

  const remaining = todoItems.filter((item) => !item.done).length;
  $('todo-count').textContent = remaining === 1
    ? '· 1 left'
    : `· ${remaining} left`;

  for (const item of todoItems) {
    const row = document.createElement('li');
    row.className = 'todo-item';
    row.classList.toggle('is-done', item.done);

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = item.done;
    checkbox.dataset.todoToggle = item.id;
    checkbox.setAttribute('aria-label', `Mark ${item.text} as complete`);

    const label = document.createElement('span');
    label.className = 'todo-text';
    label.textContent = item.text;

    const removeButton = document.createElement('button');
    removeButton.className = 'todo-remove';
    removeButton.type = 'button';
    removeButton.dataset.todoDelete = item.id;
    removeButton.setAttribute('aria-label', `Delete ${item.text}`);
    removeButton.title = 'Delete task';
    removeButton.textContent = '×';

    row.append(checkbox, label, removeButton);
    list.append(row);
  }
}

$('todo-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const input = $('todo-input');
  const text = input.value.trim();
  if (!text) {
    input.value = '';
    return;
  }
  if (todoItems.length >= MAX_TODOS) {
    showToast(`Keep your list to ${MAX_TODOS} tasks or fewer.`);
    return;
  }

  todoItems.push({
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    text,
    done: false,
  });
  await storage.set('todos', todoItems);
  input.value = '';
  renderTodos();
});

$('todo-list').addEventListener('change', async (event) => {
  const checkbox = event.target;
  if (!(checkbox instanceof HTMLInputElement) || !checkbox.dataset.todoToggle) return;
  const item = todoItems.find((todo) => todo.id === checkbox.dataset.todoToggle);
  if (!item) return;
  item.done = checkbox.checked;
  await storage.set('todos', todoItems);
  renderTodos();
});

$('todo-list').addEventListener('click', async (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest('button[data-todo-delete]');
  if (!button) return;
  todoItems = todoItems.filter((item) => item.id !== button.dataset.todoDelete);
  await storage.set('todos', todoItems);
  renderTodos();
});

// =====================================================================
// Feature 3: Pomodoro timer
// =====================================================================
const MODES = {
  focus: { label: 'Focus', minutes: 25, next: 'break' },
  break: { label: 'Break', minutes: 5, next: 'focus' },
};

let mode = 'focus';
let remainingMs = MODES.focus.minutes * 60 * 1000;
let endTime = null; // timestamp when the running session ends
let timerId = null;
let audioCtx = null;

// =====================================================================
// Feature 5: Meditation timer and generated ambient music
// =====================================================================
const MEDITATION_NOTES = [220, 261.63, 329.63, 392, 329.63, 261.63];
let meditationDuration = Number($('meditation-duration').value);
let meditationRemainingMs = meditationDuration * 60 * 1000;
let meditationEndTime = null;
let meditationTimerId = null;
let meditationMusicId = null;
let meditationMusicNodes = [];
let meditationNoteIndex = 0;

function ensureAudioContext() {
  if (!audioCtx) {
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) {
      showToast('Audio is not supported in this browser.');
      return null;
    }
    audioCtx = new AudioContextConstructor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => showToast('Audio could not be started.'));
  }
  return audioCtx;
}

function renderMeditationTimer() {
  const running = meditationEndTime !== null;
  $('meditation-display').textContent = formatMs(meditationRemainingMs);
  $('meditation-start').textContent = running ? 'Pause' : 'Start';
  $('meditation-duration').disabled = running;
}

function stopMeditationInterval() {
  clearInterval(meditationTimerId);
  meditationTimerId = null;
  meditationEndTime = null;
}

function tickMeditationTimer() {
  meditationRemainingMs = Math.max(0, meditationEndTime - Date.now());
  if (meditationRemainingMs === 0) {
    stopMeditationInterval();
    renderMeditationTimer();
    playChime();
    showToast('Meditation complete. Take a gentle breath.');
    return;
  }
  renderMeditationTimer();
}

function startMeditationTimer() {
  ensureAudioContext();
  meditationEndTime = Date.now() + meditationRemainingMs;
  meditationTimerId = setInterval(tickMeditationTimer, 250);
  renderMeditationTimer();
}

function pauseMeditationTimer() {
  meditationRemainingMs = Math.max(0, meditationEndTime - Date.now());
  stopMeditationInterval();
  renderMeditationTimer();
}

function resetMeditationTimer() {
  stopMeditationInterval();
  meditationRemainingMs = meditationDuration * 60 * 1000;
  renderMeditationTimer();
}

function scheduleMeditationNote() {
  if (!audioCtx || meditationMusicId === null) return;
  const now = audioCtx.currentTime;
  const oscillator = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.value = MEDITATION_NOTES[meditationNoteIndex];
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.035, now + 0.6);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.9);
  oscillator.connect(gain).connect(audioCtx.destination);
  oscillator.start(now);
  oscillator.stop(now + 3);
  meditationNoteIndex = (meditationNoteIndex + 1) % MEDITATION_NOTES.length;
}

function startMeditationMusic() {
  const context = ensureAudioContext();
  if (!context || meditationMusicId !== null) return;

  for (const [frequency, volume] of [[110, 0.008], [164.81, 0.004]]) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(volume, context.currentTime + 2.5);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    meditationMusicNodes.push({ oscillator, gain });
  }

  meditationMusicId = window.setInterval(scheduleMeditationNote, 3200);
  scheduleMeditationNote();
  $('meditation-music').textContent = 'Ⅱ  Stop ambient music';
  $('music-status').textContent = 'Ambient meditation music is playing.';
}

function stopMeditationMusic() {
  window.clearInterval(meditationMusicId);
  meditationMusicId = null;
  if (audioCtx) {
    const now = audioCtx.currentTime;
    for (const { oscillator, gain } of meditationMusicNodes) {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.0001, now, 0.5);
      oscillator.stop(now + 2);
    }
  }
  meditationMusicNodes = [];
  $('meditation-music').textContent = '♫ Play ambient music';
  $('music-status').textContent = 'Ambient meditation music is paused.';
}

$('meditation-duration').addEventListener('change', () => {
  meditationDuration = Number($('meditation-duration').value);
  meditationRemainingMs = meditationDuration * 60 * 1000;
  renderMeditationTimer();
});

$('meditation-start').addEventListener('click', () => {
  if (meditationEndTime !== null) pauseMeditationTimer();
  else startMeditationTimer();
});
$('meditation-reset').addEventListener('click', resetMeditationTimer);
$('meditation-music').addEventListener('click', () => {
  if (meditationMusicId !== null) stopMeditationMusic();
  else startMeditationMusic();
});

function formatMs(ms) {
  const totalSeconds = Math.ceil(ms / 1000);
  return `${pad(Math.floor(totalSeconds / 60))}:${pad(totalSeconds % 60)}`;
}

function renderTimer() {
  const running = endTime !== null;
  $('timer-display').textContent = formatMs(remainingMs);
  $('timer-mode').textContent = MODES[mode].label;
  $('timer').classList.toggle('is-break', mode === 'break');
  $('timer-start').textContent = running ? 'Pause' : 'Start';
  document.title = running ? `${formatMs(remainingMs)} - ${MODES[mode].label}` : 'New Tab';
}

function startTimer() {
  ensureAudioContext();
  endTime = Date.now() + remainingMs;
  timerId = setInterval(tickTimer, 250);
  renderTimer();
}

function stopInterval() {
  clearInterval(timerId);
  timerId = null;
  endTime = null;
}

function pauseTimer() {
  remainingMs = Math.max(0, endTime - Date.now());
  stopInterval();
  renderTimer();
}

function resetTimer() {
  stopInterval();
  remainingMs = MODES[mode].minutes * 60 * 1000;
  renderTimer();
}

function tickTimer() {
  remainingMs = Math.max(0, endTime - Date.now());
  if (remainingMs <= 0) {
    finishSession();
    return;
  }
  renderTimer();
}

function finishSession() {
  const finished = mode;
  stopInterval();
  playChime();
  mode = MODES[mode].next;
  remainingMs = MODES[mode].minutes * 60 * 1000;
  renderTimer();
  showToast(finished === 'focus'
    ? 'Focus session done! Time for a 5-minute break.'
    : 'Break is over. Ready to focus?');
}

// Three short rising beeps, generated in the browser (no audio file needed).
function playChime() {
  if (!audioCtx) return;
  const start = audioCtx.currentTime;
  [660, 880, 990].forEach((frequency, i) => {
    const t = start + i * 0.35;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.32);
  });
}

$('timer-start').addEventListener('click', () => {
  if (endTime !== null) pauseTimer();
  else startTimer();
});
$('timer-reset').addEventListener('click', resetTimer);

// =====================================================================
// Start-up
// =====================================================================
function tick() {
  updateClock();
  renderMindfulQuote();
}

async function init() {
  tick();
  setInterval(tick, 1000);
  renderTimer();
  renderMeditationTimer();
  void loadNews();

  const [savedName, savedBackground, savedTodos] = await Promise.all([
    storage.get('name'),
    storage.get('background'),
    storage.get('todos'),
  ]);
  userName = savedName || '';
  todoItems = Array.isArray(savedTodos)
    ? savedTodos
      .filter((item) => item && typeof item.id === 'string' && typeof item.text === 'string')
      .map((item) => ({ id: item.id, text: item.text, done: item.done === true }))
    : [];
  applyBackground(savedBackground || DEFAULT_BACKGROUND);
  renderName();
  renderTodos();
}

init();
