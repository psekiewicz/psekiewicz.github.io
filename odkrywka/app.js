/* Odkrywka: prototyp odkrywania muzyki.
 *
 * Skąd dane: publiczne API Deezera (podobni artyści, top utwory, 30-sekundowe
 * podglądy). Deezer nie wysyła nagłówków CORS, więc korzystamy z JSONP.
 * Spotify służy tylko do zapisania polubionych utworów jako playlisty
 * (OAuth PKCE, bez serwera), bo jego API nie udostępnia już rekomendacji
 * ani podobnych artystów nowym aplikacjom.
 */
'use strict';

const $ = (s) => document.querySelector(s);
const STORE_KEY = 'odkrywka:v1';
const MAX_SEEDS = 5;

const DEPTHS = [
  { max: null, label: 'Wszędzie', hint: 'Bez ograniczeń: też znani wykonawcy, tylko tacy, których jeszcze nie słyszałeś tutaj.' },
  { max: 1000000, label: '< 1 mln fanów', hint: 'Omija gwiazdy, zostawia średnią półkę.' },
  { max: 100000, label: '< 100 tys.', hint: 'Dobry środek: artyści znani w swojej niszy.' },
  { max: 10000, label: '< 10 tys.', hint: 'Głęboko: małe zespoły i debiuty. Start może chwilę potrwać.' },
  { max: 1000, label: '< 1 tys.', hint: 'Piwnica. Sporo szumu, ale tu leżą prawdziwe znaleziska.' },
];

/* ------------------------------------------------------------------ */
/* Stan zapisywany w przeglądarce                                      */
/* ------------------------------------------------------------------ */

const store = loadStore();
const seenArtists = new Set(store.seenArtists);
const seenTracks = new Set(store.seenTracks);
const banned = new Set(store.banned);

function loadStore() {
  const def = {
    settings: { maxFans: 100000, autoplay: true, skipExplicit: false, clientId: '' },
    seeds: [], liked: [], seenArtists: [], seenTracks: [], banned: [],
    feed: {
      w: {}, n: {}, names: {}, explore: 0.25, started: false, heard: 0, events: 0,
      recent: [], usedPlaylists: [], likedArtists: [], artistTags: {},
    },
  };
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    if (!s) return def;
    return { ...def, ...s, settings: { ...def.settings, ...s.settings }, feed: { ...def.feed, ...s.feed } };
  } catch { return def; }
}

function save() {
  store.seenArtists = [...seenArtists].slice(-20000);
  store.seenTracks = [...seenTracks].slice(-20000);
  store.banned = [...banned];
  try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch { /* pełny storage */ }
}

/* ------------------------------------------------------------------ */
/* Deezer przez JSONP                                                  */
/* ------------------------------------------------------------------ */

let jsonpSeq = 0;
const dzCache = new Map();

function dz(path, params = {}, { cache = true } = {}) {
  const key = path + '?' + new URLSearchParams(params);
  if (cache && dzCache.has(key)) return dzCache.get(key);
  const p = new Promise((resolve, reject) => {
    const cb = '__odk' + (++jsonpSeq);
    const s = document.createElement('script');
    const timer = setTimeout(() => { cleanup(); reject(new Error('Deezer nie odpowiada')); }, 12000);
    function cleanup() { clearTimeout(timer); delete window[cb]; s.remove(); }
    window[cb] = (data) => {
      cleanup();
      if (data && data.error) reject(new Error(data.error.message || 'Błąd Deezera'));
      else resolve(data);
    };
    s.onerror = () => { cleanup(); reject(new Error('Brak połączenia z Deezerem')); };
    s.src = `https://api.deezer.com${path}?${new URLSearchParams({ ...params, output: 'jsonp', callback: cb })}`;
    document.head.appendChild(s);
  });
  if (cache) {
    dzCache.set(key, p);
    p.catch(() => dzCache.delete(key));
  }
  return p;
}

/* ------------------------------------------------------------------ */
/* Silnik odkrywania: graf podobnych artystów z wagami                 */
/* ------------------------------------------------------------------ */

const engine = {
  pool: new Map(),     // id artysty -> węzeł
  reserved: new Set(), // artyści już w kolejce
  stats: { shown: 0, liked: 0 },

  reset(seeds) {
    this.pool.clear();
    this.reserved.clear();
    this.stats = { shown: 0, liked: 0 };
    for (const s of seeds) this.add({ id: s.id, name: s.name, picture_medium: s.picture, nb_fan: s.fans }, null, 10);
  },

  add(a, parent, score) {
    if (banned.has(a.id)) return null;
    const ex = this.pool.get(a.id);
    if (ex) {
      // Ten sam artysta osiągnięty inną drogą: prawdopodobnie trafniejszy.
      ex.score += score * 0.4;
      ex.links++;
      return ex;
    }
    const node = {
      id: a.id,
      name: a.name,
      picture: a.picture_medium || a.picture || '',
      fans: a.nb_fan,
      score,
      depth: parent ? parent.depth + 1 : 0,
      via: parent ? [...parent.via, parent.name] : [],
      parentId: parent ? parent.id : null,
      children: [],
      expanded: null,
      links: 1,
    };
    this.pool.set(a.id, node);
    return node;
  },

  expand(node) {
    if (!node.expanded) {
      node.expanded = dz(`/artist/${node.id}/related`, { limit: 30 }).then((r) => {
        for (const a of r.data || []) {
          const child = this.add(a, node, node.score * 0.75);
          if (child && child !== node) node.children.push(child.id);
        }
      }).catch(() => { /* artysta bez podobnych */ });
    }
    return node.expanded;
  },

  isEligible(n) {
    const max = store.settings.maxFans;
    return n.depth > 0 && !seenArtists.has(n.id) && !this.reserved.has(n.id) && !banned.has(n.id) &&
      (max == null || n.fans == null || n.fans <= max);
  },

  // Najpierw rozwijamy węzły ważne, a przy filtrze niszowości
  // także mniej popularne: ich sąsiedzi zwykle też są mniej znani.
  frontierPriority(n) {
    const max = store.settings.maxFans;
    const niche = max == null || n.fans == null || n.fans <= max ? 1 : Math.pow(max / n.fans, 0.35);
    return n.score * niche;
  },

  async next(onProgress) {
    for (let round = 0; round < 16; round++) {
      let eligible = [...this.pool.values()].filter((n) => this.isEligible(n));
      if (eligible.length < 4) {
        const frontier = [...this.pool.values()]
          .filter((n) => !n.expanded && !banned.has(n.id))
          .sort((a, b) => this.frontierPriority(b) - this.frontierPriority(a))
          .slice(0, 3);
        if (frontier.length) {
          onProgress?.(`Przeszukuję okolice: ${frontier.map((n) => n.name).join(', ')}…`);
          await Promise.all(frontier.map((n) => this.expand(n)));
          eligible = [...this.pool.values()].filter((n) => this.isEligible(n));
        }
        if (!eligible.length) {
          if (!frontier.length) return null;
          continue;
        }
      }
      eligible.sort((a, b) => b.score - a.score);
      const node = weightedPick(eligible.slice(0, 6), (n) => Math.max(n.score, 0.01));
      this.reserved.add(node.id);
      const track = await pickTrack(node).catch(() => null);
      if (track) return { node, track };
      this.reserved.delete(node.id);
      seenArtists.add(node.id); // brak grywalnych utworów
    }
    return null;
  },

  like(node) {
    node.score += 6;
    let p = this.pool.get(node.parentId);
    for (let boost = 1.5; p && boost > 0.2; boost /= 2, p = this.pool.get(p.parentId)) p.score += boost;
    this.expand(node).then(() => node.children.forEach((id) => { const c = this.pool.get(id); if (c) c.score += 3; }));
  },

  skip(node) {
    node.score *= 0.5;
    const parent = this.pool.get(node.parentId);
    if (parent) {
      parent.score *= 0.92;
      parent.children.forEach((id) => { const c = this.pool.get(id); if (c && c !== node) c.score *= 0.9; });
    }
  },

  deeper(node) {
    for (const n of this.pool.values()) n.score *= 0.35;
    node.score = 25;
    return this.expand(node).then(() => node.children.forEach((id) => { const c = this.pool.get(id); if (c) c.score += 12; }));
  },

  ban(node) {
    banned.add(node.id);
    node.score = 0;
    node.children.forEach((id) => { const c = this.pool.get(id); if (c) c.score *= 0.2; });
  },
};

async function pickTrack(node) {
  const r = await dz(`/artist/${node.id}/top`, { limit: 15 });
  let tracks = (r.data || []).filter((t) =>
    t.readable !== false && t.preview && !seenTracks.has(t.id) &&
    !(store.settings.skipExplicit && t.explicit_lyrics));
  const own = tracks.filter((t) => t.artist && t.artist.id === node.id);
  if (own.length) tracks = own;
  if (!tracks.length) return null;
  // Nie zawsze największy hit: losujemy z czołówki, z lekką preferencją góry listy.
  const k = Math.min(tracks.length, 7);
  return tracks[Math.floor(Math.pow(Math.random(), 1.5) * k)];
}

function weightedPick(items, weight) {
  const total = items.reduce((s, x) => s + weight(x), 0);
  let r = Math.random() * total;
  for (const x of items) { r -= weight(x); if (r <= 0) return x; }
  return items[items.length - 1];
}

/* ------------------------------------------------------------------ */
/* Kolejka kart                                                        */
/* ------------------------------------------------------------------ */

const queue = [];
let filling = null;
let current = null;
let generation = 0; // rośnie przy zmianie kierunku, żeby odrzucić stare karty
let busy = false;

function fillQueue() {
  if (filling) return filling;
  filling = (async () => {
    while (queue.length < 2) {
      const gen = generation;
      const c = await engine.next((msg) => { if (!current) $('#loadingText').textContent = msg; });
      if (!c) break;
      if (gen !== generation) { engine.reserved.delete(c.node.id); continue; }
      prepareCard(c);
      queue.push(c);
    }
  })().catch((e) => toast(e.message)).finally(() => { filling = null; });
  return filling;
}

function prepareCard(c) {
  c.cover = c.track.album?.cover_xl || c.track.album?.cover_big || c.node.picture;
  new Image().src = c.cover;
  c.audio = new Audio();
  c.audio.preload = 'auto';
  c.audio.src = c.track.preview;
}

function clearQueue() {
  generation++;
  for (const c of queue.splice(0)) {
    engine.reserved.delete(c.node.id);
    c.audio.src = '';
  }
}

async function showNext() {
  stopCurrent();
  current = null;
  setControls(false);
  if (!queue.length) {
    showState('loading');
    await fillQueue();
    if (!queue.length && filling) await filling;
  }
  if (!queue.length) { showState('empty'); return; }
  current = queue.shift();
  engine.reserved.delete(current.node.id);
  seenArtists.add(current.node.id);
  seenTracks.add(current.track.id);
  engine.stats.shown++;
  save();
  renderCard(current);
  fillQueue();
}

/* ------------------------------------------------------------------ */
/* Widok karty                                                         */
/* ------------------------------------------------------------------ */

const fmtFans = new Intl.NumberFormat('pl-PL', { notation: 'compact', maximumFractionDigits: 1 });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const spotifySearchUrl = (artist, title) => `https://open.spotify.com/search/${encodeURIComponent(`${artist} ${title}`)}`;

function showState(which) {
  $('#loading').hidden = which !== 'loading';
  $('#card').hidden = which !== 'card';
  $('#empty').hidden = which !== 'empty';
  $('#controls').hidden = which === 'empty';
  if (which === 'loading') $('#loadingText').textContent = 'Szukam czegoś nowego…';
  if (which !== 'card') $('#ambient').classList.remove('on');
}

function renderCard(c) {
  const { track, node } = c;
  const card = $('#card');
  card.className = 'card';
  card.style.transform = '';
  void card.offsetWidth;
  card.classList.add('enter');

  $('#cover').src = c.cover;
  $('#trackTitle').textContent = track.title;
  $('#artistName').textContent = track.artist?.name || node.name;
  $('#fans').textContent = node.fans != null ? `${fmtFans.format(node.fans)} fanów` : '';
  $('#albumName').textContent = track.album?.title ? `z albumu „${track.album.title}”` : '';

  const via = node.via.length > 3 ? [node.via[0], '…', ...node.via.slice(-2)] : node.via;
  $('#trail').innerHTML = via.length
    ? `Droga: ${via.map(esc).join(' → ')} → <b>${esc(node.name)}</b>${node.links > 1 ? ` · ${node.links} ścieżki prowadzą tutaj` : ''}`
    : '';

  $('#spotifyLink').href = spotifySearchUrl(track.artist?.name || node.name, track.title_short || track.title);
  $('#deezerLink').href = track.link;

  $('#ambient').style.backgroundImage = `url("${c.cover}")`;
  $('#ambient').classList.add('on');
  showState('card');
  setControls(true);

  const a = c.audio;
  a.ontimeupdate = () => { $('#progressBar').style.width = `${(a.currentTime / (a.duration || 30)) * 100}%`; };
  a.onplay = () => { $('#playBtn').textContent = '❚❚'; };
  a.onpause = a.onended = () => { $('#playBtn').textContent = '▶'; };
  $('#progressBar').style.width = '0';
  $('#playBtn').textContent = '▶';
  if (store.settings.autoplay) { stopLikedPreview(); a.play().catch(() => {}); }
  updateStats();
}

function stopCurrent() {
  if (current?.audio) { current.audio.pause(); current.audio.ontimeupdate = null; }
}

function togglePlay() {
  if (!current) return;
  const a = current.audio;
  if (a.paused) { stopLikedPreview(); a.play().catch(() => toast('Nie udało się odtworzyć podglądu')); }
  else a.pause();
}

function setControls(on) {
  busy = !on;
  for (const b of document.querySelectorAll('#controls .ctl')) b.disabled = !on;
}

function updateStats() {
  const s = engine.stats;
  $('#sessionStats').textContent = `w tej sesji: ${s.shown} przesłuchanych · ${s.liked} polubionych · ${engine.pool.size} artystów na mapie`;
}

/* ------------------------------------------------------------------ */
/* Decyzje                                                             */
/* ------------------------------------------------------------------ */

function animateOut(cls) {
  const card = $('#card');
  card.style.transform = '';
  card.classList.remove('enter');
  card.classList.add(cls);
  return new Promise((r) => setTimeout(r, 220));
}

async function decide(kind) {
  if (busy || !current) return;
  setControls(false);
  const { node } = current;

  if (kind === 'like') {
    addLiked(current);
    engine.like(node);
    engine.stats.liked++;
    await animateOut('out-right');
  } else if (kind === 'skip') {
    engine.skip(node);
    await animateOut('out-left');
  } else if (kind === 'ban') {
    engine.ban(node);
    toast(`Omijam: ${node.name}`);
    await animateOut('out-left');
  } else if (kind === 'deeper') {
    toast(`Idę w stronę: ${node.name}`);
    stopCurrent();
    clearQueue();
    await Promise.all([animateOut('out-down'), engine.deeper(node)]);
  }
  save();
  showNext();
}

/* ------------------------------------------------------------------ */
/* Polubione                                                           */
/* ------------------------------------------------------------------ */

function addLiked(c) {
  const { track, node } = c;
  if (store.liked.some((l) => l.id === track.id)) return;
  const entry = {
    id: track.id,
    title: track.title,
    artist: track.artist?.name || node.name,
    artistId: node.id,
    artistPicture: node.picture,
    artistFans: node.fans,
    album: track.album?.title || '',
    cover: track.album?.cover_medium || c.cover,
    link: track.link,
    isrc: null,
    via: [...node.via],
    at: Date.now(),
  };
  store.liked.unshift(entry);
  save();
  renderLiked();
  // ISRC pozwala później dokładnie znaleźć ten sam nagranie w Spotify.
  dz(`/track/${track.id}`).then((t) => { entry.isrc = t.isrc || null; save(); }).catch(() => {});
}

let likedAudio = null;
let likedPlayingId = null;

function stopLikedPreview() {
  if (likedAudio) likedAudio.pause();
  likedPlayingId = null;
  document.querySelectorAll('.liked-list li.playing').forEach((li) => li.classList.remove('playing'));
}

async function playLiked(id) {
  if (likedPlayingId === id) { stopLikedPreview(); renderLiked(); return; }
  stopLikedPreview();
  if (current) current.audio.pause();
  window.pauseFeed?.();
  try {
    // Linki do podglądów wygasają, więc pobieramy świeży.
    const t = await dz(`/track/${id}`, {}, { cache: false });
    if (!t.preview) throw new Error();
    likedAudio = likedAudio || new Audio();
    likedAudio.src = t.preview;
    likedAudio.onended = () => { stopLikedPreview(); renderLiked(); };
    await likedAudio.play();
    likedPlayingId = id;
  } catch { toast('Brak podglądu dla tego utworu'); }
  renderLiked();
}

function renderLiked() {
  const list = $('#likedList');
  $('#likedCount').textContent = store.liked.length;
  $('#likedEmpty').hidden = store.liked.length > 0;
  $('#seedsFromLiked').hidden = store.liked.length === 0;
  list.innerHTML = store.liked.map((l) => `
    <li data-id="${l.id}" class="${l.id === likedPlayingId ? 'playing' : ''}">
      <img src="${esc(l.cover)}" alt="" loading="lazy">
      <div>
        <div class="t" title="${esc(l.title)}">${esc(l.title)}</div>
        <div class="a" title="${l.via.length ? 'Droga: ' + esc(l.via.join(' → ')) : ''}">${esc(l.artist)}</div>
      </div>
      <div class="acts">
        <button data-act="play" title="Podgląd">${l.id === likedPlayingId ? '❚❚' : '▶'}</button>
        <a href="${spotifySearchUrl(l.artist, l.title)}" target="_blank" rel="noopener" title="Szukaj w Spotify">↗</a>
        <button data-act="remove" title="Usuń">✕</button>
      </div>
    </li>`).join('');
}

$('#likedList').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const id = Number(btn.closest('li').dataset.id);
  if (btn.dataset.act === 'play') playLiked(id);
  if (btn.dataset.act === 'remove') {
    if (likedPlayingId === id) stopLikedPreview();
    store.liked = store.liked.filter((l) => l.id !== id);
    save();
    renderLiked();
  }
});

function likedAsText() {
  return [...store.liked].reverse().map((l) => `${l.artist} – ${l.title}`).join('\n');
}

$('#copyList').addEventListener('click', async () => {
  if (!store.liked.length) return toast('Lista jest pusta');
  try { await navigator.clipboard.writeText(likedAsText()); toast('Skopiowano. Możesz wkleić np. do TuneMyMusic lub Soundiiz.'); }
  catch { toast('Nie udało się skopiować'); }
});

$('#downloadCsv').addEventListener('click', () => {
  if (!store.liked.length) return toast('Lista jest pusta');
  const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const rows = [['artysta', 'tytul', 'album', 'isrc', 'deezer', 'droga_odkrycia', 'data']]
    .concat([...store.liked].reverse().map((l) => [l.artist, l.title, l.album, l.isrc, l.link, l.via.join(' > '), new Date(l.at).toISOString()]));
  const blob = new Blob(['﻿' + rows.map((r) => r.map(q).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `odkrywka-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

/* ------------------------------------------------------------------ */
/* Spotify: logowanie PKCE i zapis playlisty                           */
/* ------------------------------------------------------------------ */

const REDIRECT_URI = location.origin + location.pathname;
const SP_SCOPES = 'playlist-modify-private playlist-modify-public';

function b64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function spotifyLogin(clientId) {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  sessionStorage.setItem('odk:verifier', verifier);
  location.href = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({
    client_id: clientId, response_type: 'code', redirect_uri: REDIRECT_URI,
    code_challenge_method: 'S256', code_challenge: challenge, scope: SP_SCOPES,
  });
}

async function handleSpotifyRedirect() {
  const p = new URLSearchParams(location.search);
  if (!p.has('code') && !p.has('error')) return;
  history.replaceState(null, '', REDIRECT_URI);
  if (p.get('error')) { toast('Spotify: logowanie przerwane'); sessionStorage.removeItem('odk:pendingExport'); return; }
  try {
    const r = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: store.settings.clientId.trim(), grant_type: 'authorization_code', code: p.get('code'),
        redirect_uri: REDIRECT_URI, code_verifier: sessionStorage.getItem('odk:verifier') || '',
      }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error_description || data.error);
    sessionStorage.setItem('odk:token', JSON.stringify({ token: data.access_token, exp: Date.now() + (data.expires_in - 60) * 1000 }));
  } catch (e) {
    toast('Spotify: ' + e.message);
    sessionStorage.removeItem('odk:pendingExport');
    return;
  }
  if (sessionStorage.getItem('odk:pendingExport')) {
    sessionStorage.removeItem('odk:pendingExport');
    openDrawer('#likedDrawer');
    exportToSpotify();
  }
}

function spotifyToken() {
  try {
    const t = JSON.parse(sessionStorage.getItem('odk:token'));
    return t && t.exp > Date.now() ? t.token : null;
  } catch { return null; }
}

async function sp(path, opts = {}) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch('https://api.spotify.com/v1' + path, {
      ...opts,
      headers: { Authorization: 'Bearer ' + spotifyToken(), 'Content-Type': 'application/json' },
    });
    if (r.status === 429) { await new Promise((res) => setTimeout(res, (Number(r.headers.get('Retry-After')) || 2) * 1000)); continue; }
    const body = r.status === 204 ? null : await r.json().catch(() => null);
    if (!r.ok) throw Object.assign(new Error(body?.error?.message || `HTTP ${r.status}`), { status: r.status });
    return body;
  }
  throw new Error('Spotify ogranicza liczbę zapytań, spróbuj za chwilę');
}

let exporting = false;

async function exportToSpotify() {
  const status = (t) => { $('#exportStatus').innerHTML = t; };
  if (exporting) return;
  if (!store.liked.length) return status('Najpierw coś polub.');
  const clientId = store.settings.clientId.trim();
  if (!clientId) {
    openDrawer('#settingsDrawer');
    toast('Najpierw podłącz Spotify (Client ID)');
    return;
  }
  if (!spotifyToken()) {
    sessionStorage.setItem('odk:pendingExport', '1');
    status('Przekierowuję do Spotify…');
    return spotifyLogin(clientId);
  }

  exporting = true;
  $('#exportSpotify').disabled = true;
  try {
    const items = [...store.liked].reverse();
    const uris = [];
    const missing = [];
    const clean = (s) => s.replace(/["']/g, '').replace(/\s*[([].*?[)\]]\s*/g, ' ').trim();
    for (let i = 0; i < items.length; i++) {
      const l = items[i];
      status(`Szukam w Spotify: ${i + 1}/${items.length}…`);
      if (!l.isrc) { try { l.isrc = (await dz(`/track/${l.id}`)).isrc || null; } catch { /* trudno */ } }
      let hit = null;
      if (l.isrc) hit = (await sp(`/search?${new URLSearchParams({ q: `isrc:${l.isrc}`, type: 'track', limit: 1 })}`))?.tracks?.items?.[0];
      if (!hit) hit = (await sp(`/search?${new URLSearchParams({ q: `track:${clean(l.title)} artist:${clean(l.artist)}`, type: 'track', limit: 1 })}`))?.tracks?.items?.[0];
      if (hit) uris.push(hit.uri); else missing.push(`${l.artist} – ${l.title}`);
    }
    save();
    if (!uris.length) throw new Error('Nie znalazłem w Spotify żadnego z utworów');

    status('Tworzę playlistę…');
    const seeds = store.seeds.map((s) => s.name).join(', ');
    const meta = {
      name: `Odkrywka · ${new Date().toLocaleDateString('pl-PL')}`,
      description: `Znalezione w Odkrywce${seeds ? `, zaczynając od: ${seeds}` : ''}.`,
      public: false,
    };
    let pl;
    try {
      pl = await sp('/me/playlists', { method: 'POST', body: JSON.stringify(meta) });
    } catch {
      const me = await sp('/me');
      pl = await sp(`/users/${encodeURIComponent(me.id)}/playlists`, { method: 'POST', body: JSON.stringify(meta) });
    }
    for (let i = 0; i < uris.length; i += 100) {
      const body = JSON.stringify({ uris: uris.slice(i, i + 100) });
      try { await sp(`/playlists/${pl.id}/items`, { method: 'POST', body }); }
      catch { await sp(`/playlists/${pl.id}/tracks`, { method: 'POST', body }); }
    }
    status(`Gotowe: <a href="${esc(pl.external_urls?.spotify)}" target="_blank" rel="noopener">otwórz playlistę w Spotify ↗</a> (${uris.length} utworów)` +
      (missing.length ? `<br>Nie znaleziono w Spotify: ${missing.map(esc).join('; ')}` : ''));
  } catch (e) {
    if (e.status === 401) sessionStorage.removeItem('odk:token');
    status('Nie udało się: ' + esc(e.message) + (e.status === 403 ? '. Sprawdź, czy Twój e-mail jest dodany w User Management aplikacji Spotify.' : ''));
  } finally {
    exporting = false;
    $('#exportSpotify').disabled = false;
  }
}

$('#exportSpotify').addEventListener('click', exportToSpotify);

/* ------------------------------------------------------------------ */
/* Ekran startowy                                                      */
/* ------------------------------------------------------------------ */

let searchTimer = null;
let searchSeq = 0;
let activeResult = -1;
let lastResults = [];

$('#seedInput').addEventListener('input', (e) => {
  clearTimeout(searchTimer);
  const q = e.target.value.trim();
  if (q.length < 2) { $('#seedResults').innerHTML = ''; return; }
  searchTimer = setTimeout(async () => {
    const seq = ++searchSeq;
    try {
      const r = await dz('/search/artist', { q, limit: 6 });
      if (seq !== searchSeq) return;
      lastResults = r.data || [];
      activeResult = -1;
      renderResults();
    } catch (err) { toast(err.message); }
  }, 250);
});

$('#seedInput').addEventListener('keydown', (e) => {
  if (!lastResults.length) return;
  if (e.key === 'ArrowDown') { activeResult = Math.min(activeResult + 1, lastResults.length - 1); renderResults(); e.preventDefault(); }
  if (e.key === 'ArrowUp') { activeResult = Math.max(activeResult - 1, 0); renderResults(); e.preventDefault(); }
  if (e.key === 'Enter') { addSeed(lastResults[Math.max(activeResult, 0)]); e.preventDefault(); }
  if (e.key === 'Escape') { $('#seedResults').innerHTML = ''; }
});

function renderResults() {
  $('#seedResults').innerHTML = lastResults.map((a, i) => `
    <li role="option" data-i="${i}" class="${i === activeResult ? 'active' : ''}">
      <img src="${esc(a.picture_small)}" alt="">
      <div>${esc(a.name)}<small>${fmtFans.format(a.nb_fan || 0)} fanów</small></div>
    </li>`).join('');
}

$('#seedResults').addEventListener('click', (e) => {
  const li = e.target.closest('li[data-i]');
  if (li) addSeed(lastResults[Number(li.dataset.i)]);
});

function addSeed(a) {
  if (!a) return;
  if (store.seeds.length >= MAX_SEEDS) return toast(`Maksymalnie ${MAX_SEEDS} artystów na start`);
  if (!store.seeds.some((s) => s.id === a.id)) {
    store.seeds.push({ id: a.id, name: a.name, picture: a.picture_medium || a.picture_small || a.picture, fans: a.nb_fan });
    save();
  }
  $('#seedInput').value = '';
  $('#seedResults').innerHTML = '';
  lastResults = [];
  renderSeeds();
  $('#seedInput').focus();
}

function renderSeeds() {
  $('#seedChips').innerHTML = store.seeds.map((s) => `
    <span class="chip"><img src="${esc(s.picture)}" alt="">${esc(s.name)}<button data-id="${s.id}" aria-label="Usuń ${esc(s.name)}">✕</button></span>`).join('');
  $('#startBtn').disabled = store.seeds.length === 0;
}

$('#seedChips').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-id]');
  if (!b) return;
  store.seeds = store.seeds.filter((s) => s.id !== Number(b.dataset.id));
  save();
  renderSeeds();
});

$('#seedsFromLiked').addEventListener('click', () => {
  const seen = new Set(store.seeds.map((s) => s.id));
  for (const l of store.liked) {
    if (store.seeds.length >= MAX_SEEDS) break;
    if (seen.has(l.artistId)) continue;
    seen.add(l.artistId);
    store.seeds.push({ id: l.artistId, name: l.artist, picture: l.artistPicture || l.cover, fans: l.artistFans });
  }
  save();
  renderSeeds();
});

function renderDepth() {
  $('#depthOptions').innerHTML = DEPTHS.map((d, i) =>
    `<button data-i="${i}" aria-pressed="${d.max === store.settings.maxFans}">${d.label}</button>`).join('');
  $('#depthHint').textContent = (DEPTHS.find((d) => d.max === store.settings.maxFans) || DEPTHS[0]).hint;
}

$('#depthOptions').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-i]');
  if (!b) return;
  store.settings.maxFans = DEPTHS[Number(b.dataset.i)].max;
  save();
  renderDepth();
});

$('#startBtn').addEventListener('click', startDiscovery);
$('#backToSetup').addEventListener('click', goSetup);

const VIEWS = ['feedIntroView', 'feedView', 'setupView', 'discoverView'];

// Przełącza widok i zakładkę. feed.js podpina się przez window.onViewChange.
function showView(id) {
  for (const v of VIEWS) $('#' + v).hidden = v !== id;
  const tab = id.startsWith('feed') ? 'feed' : 'dig';
  document.querySelectorAll('.tabs [data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  document.body.classList.toggle('feed-mode', id === 'feedView');
  window.onViewChange?.(id);
}

function startDiscovery() {
  if (!store.seeds.length) return;
  clearQueue();
  engine.reset(store.seeds);
  showView('discoverView');
  showNext();
}

function leaveDig() {
  stopCurrent();
  clearQueue();
  current = null;
  $('#ambient').classList.remove('on');
}

function goSetup() {
  leaveDig();
  showView('setupView');
}

/* ------------------------------------------------------------------ */
/* Szuflady, ustawienia, toast                                         */
/* ------------------------------------------------------------------ */

function openDrawer(sel) {
  document.querySelectorAll('.drawer.open').forEach((d) => d.classList.remove('open'));
  $(sel).classList.add('open');
  $(sel).setAttribute('aria-hidden', 'false');
  $('#scrim').hidden = false;
  if (sel === '#settingsDrawer') renderHistoryInfo();
}

function closeDrawers() {
  document.querySelectorAll('.drawer').forEach((d) => { d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); });
  $('#scrim').hidden = true;
}

$('#openLiked').addEventListener('click', () => openDrawer('#likedDrawer'));
$('#openSettings').addEventListener('click', () => openDrawer('#settingsDrawer'));
$('#scrim').addEventListener('click', closeDrawers);
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeDrawers));

$('#autoplayToggle').checked = store.settings.autoplay;
$('#autoplayToggle').addEventListener('change', (e) => { store.settings.autoplay = e.target.checked; save(); });
$('#explicitToggle').checked = store.settings.skipExplicit;
$('#explicitToggle').addEventListener('change', (e) => { store.settings.skipExplicit = e.target.checked; save(); });
$('#clientIdInput').value = store.settings.clientId;
$('#clientIdInput').addEventListener('change', (e) => { store.settings.clientId = e.target.value.trim(); save(); });
$('#redirectUri').textContent = REDIRECT_URI;

function renderHistoryInfo() {
  $('#historyInfo').textContent = `Odkrywka pamięta ${seenArtists.size} usłyszanych artystów i ${banned.size} odrzuconych, żeby nie pokazywać ich ponownie.`;
}

$('#resetHistory').addEventListener('click', () => {
  if (!confirm('Wyczyścić historię widzianych i odrzuconych artystów? Polubione zostaną.')) return;
  seenArtists.clear(); seenTracks.clear(); banned.clear();
  save();
  renderHistoryInfo();
  toast('Historia wyczyszczona');
});

let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ------------------------------------------------------------------ */
/* Sterowanie: przyciski, klawiatura, gesty                            */
/* ------------------------------------------------------------------ */

$('#likeBtn').addEventListener('click', () => decide('like'));
$('#skipBtn').addEventListener('click', () => decide('skip'));
$('#deeperBtn').addEventListener('click', () => decide('deeper'));
$('#banBtn').addEventListener('click', () => decide('ban'));
$('#playBtn').addEventListener('click', togglePlay);

document.addEventListener('keydown', (e) => {
  if ($('#discoverView').hidden) return;
  if (e.target.closest('input, textarea') || document.querySelector('.drawer.open')) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const map = { ArrowRight: 'like', l: 'like', ArrowLeft: 'skip', j: 'skip', ArrowDown: 'deeper', d: 'deeper', b: 'ban' };
  if (e.key === ' ') { togglePlay(); e.preventDefault(); return; }
  const k = map[e.key] || map[e.key.toLowerCase()];
  if (k) { decide(k); e.preventDefault(); }
});

(function swipe() {
  const card = $('#card');
  let startX = 0, startY = 0, dx = 0, dragging = false;
  const labels = () => [card.querySelector('.swipe-label.like'), card.querySelector('.swipe-label.skip')];
  card.addEventListener('pointerdown', (e) => {
    if (busy || e.target.closest('button, a')) return;
    dragging = true; startX = e.clientX; startY = e.clientY; dx = 0;
    card.setPointerCapture(e.pointerId);
    card.style.transition = 'none';
  });
  card.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    dx = e.clientX - startX;
    const dy = e.clientY - startY;
    card.style.transform = `translate(${dx}px, ${dy * 0.2}px) rotate(${dx / 18}deg)`;
    const [like, skip] = labels();
    like.style.opacity = Math.max(0, Math.min(1, dx / 100));
    skip.style.opacity = Math.max(0, Math.min(1, -dx / 100));
  });
  const end = () => {
    if (!dragging) return;
    dragging = false;
    card.style.transition = '';
    labels().forEach((l) => { l.style.opacity = 0; });
    if (dx > 110) decide('like');
    else if (dx < -110) decide('skip');
    else card.style.transform = '';
  };
  card.addEventListener('pointerup', end);
  card.addEventListener('pointercancel', end);
})();

/* ------------------------------------------------------------------ */
/* Start                                                               */
/* ------------------------------------------------------------------ */

renderSeeds();
renderDepth();
renderLiked();
handleSpotifyRedirect();
