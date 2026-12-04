/* Odkrywka: Feed.
 *
 * Przewijany strumień 30-sekundowych fragmentów, który uczy się gustu
 * z zachowania (jak feedy krótkich wideo), ale na ogólnych cechach utworu,
 * a nie na „podobnym artyście”:
 *
 *   s:<klimat>   np. shoegaze, jazz rap, polski rap (skąd przyszedł utwór)
 *   f:<rodzina>  szersza grupa klimatów, np. rock, elektronika, polska scena
 *   pop:<próg>   popularność: hity / znane / nisza / podziemie
 *   era:<dekada> rok wydania
 *   tempo:<…>    BPM, jeśli Deezer go zna
 *   en:<…>       energia (z poziomu głośności nagrania)
 *   a:<id>       konkretny artysta
 *
 * Sygnały: przewinięcie w <3 s (−), słuchanie do końca (+), polubienie (++),
 * „nie to” (−−), otwarcie w Spotify (+), „kop od tego artysty” (+).
 * Każdy sygnał przesuwa wagi cech utworu. Wynik kandydata to suma wag jego
 * cech, plus bonus za nowego artystę i kara za powtórki. Część feedu
 * (suwak „Przygoda”) to celowe eksperymenty spoza profilu.
 *
 * Kandydaci pochodzą z kilku źródeł: playlist użytkowników Deezera
 * wyszukanych po klimacie (wybór klimatu: waga + premia za niepewność, UCB),
 * z okolic polubionych artystów i z eksperymentów.
 */
'use strict';

const FAMILIES = {
  pop: 'pop', rock: 'rock', heavy: 'cięższe granie', folk: 'folk i akustyka', soul: 'jazz, soul i funk',
  hiphop: 'hip-hop', elektro: 'elektronika', chill: 'spokojne klimaty', world: 'muzyka świata',
  klasyka: 'klasyka i filmowa', pl: 'polska scena',
};

const STYLES = [
  ['indie pop', 'pop'], ['dream pop', 'pop chill'], ['synthpop', 'pop elektro'], ['hyperpop', 'pop elektro'],
  ['k-pop', 'pop world'], ['city pop', 'pop world chill'],
  ['indie rock', 'rock'], ['shoegaze', 'rock chill'], ['post-punk', 'rock'], ['garage rock', 'rock'],
  ['psychedelic rock', 'rock'], ['math rock', 'rock'], ['post-rock', 'rock chill'], ['stoner rock', 'rock heavy'],
  ['punk', 'rock heavy'], ['emo', 'rock'], ['metal', 'heavy'], ['doom metal', 'heavy'], ['krautrock', 'rock elektro'],
  ['indie folk', 'folk'], ['singer-songwriter', 'folk'], ['americana', 'folk'], ['blues', 'soul folk'],
  ['jazz', 'soul'], ['nu jazz', 'soul elektro'], ['jazz rap', 'soul hiphop'], ['neo soul', 'soul'],
  ['funk', 'soul'], ['disco', 'soul pop'], ['alternative r&b', 'soul hiphop'],
  ['boom bap', 'hiphop'], ['trap', 'hiphop'], ['uk drill', 'hiphop'], ['lo-fi hip hop', 'hiphop chill'],
  ['house', 'elektro'], ['deep house', 'elektro chill'], ['techno', 'elektro'], ['drum and bass', 'elektro'],
  ['uk garage', 'elektro'], ['synthwave', 'elektro'], ['idm', 'elektro'], ['trip hop', 'elektro chill'],
  ['ambient', 'chill elektro'], ['downtempo', 'chill elektro'],
  ['afrobeat', 'world soul'], ['afrobeats', 'world pop'], ['bossa nova', 'world chill'], ['reggae', 'world'],
  ['cumbia', 'world'], ['chanson', 'world'],
  ['modern classical', 'klasyka chill'], ['soundtrack', 'klasyka'],
  ['polski rap', 'pl hiphop'], ['polskie indie', 'pl pop', 'indie polska', ['indie']], ['polska alternatywa', 'pl rock'],
  ['polski rock', 'pl rock', 'polski rock', ['polski rock', 'polska rock', 'polskiego rocka', 'polish rock']],
  ['polska elektronika', 'pl elektro'], ['polski jazz', 'pl soul'],
].map(([n, f, q, must]) => ({ n, f: f.split(' '), q: q || n, must: must || [n] }));
const STYLE = Object.fromEntries(STYLES.map((s) => [s.n, s]));

const FW = { a: 1, s: 0.6, f: 0.3, pop: 0.4, era: 0.35, tempo: 0.3, en: 0.3 }; // jak mocno sygnał rusza daną cechę
const LR = 0.5;
const POP = { hit: 'hity', znane: 'znane', nisza: 'nisza', podziemie: 'podziemie' };
const TEMPO = { wolne: 'wolne tempo', srednie: 'średnie tempo', szybkie: 'szybkie tempo' };
const ENERGY = { spokojne: 'spokojne', srednie: 'umiarkowana energia', mocne: 'energetyczne' };
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';

const fs = store.feed;

const popBucket = (rank) => (rank > 700000 ? 'hit' : rank > 450000 ? 'znane' : rank > 200000 ? 'nisza' : 'podziemie');
const tempoBucket = (bpm) => (bpm < 95 ? 'wolne' : bpm < 125 ? 'srednie' : 'szybkie');
const energyBucket = (gain) => (gain < -10 ? 'mocne' : gain > -6.5 ? 'spokojne' : 'srednie');
const eraLabel = (d) => (Number(d) < 2000 ? `lata ${String(d).slice(2)}.` : `${d}–${String(Number(d) + 9).slice(2)}`);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const randn = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function featLabel(k) {
  const i = k.indexOf(':');
  const t = k.slice(0, i);
  const v = k.slice(i + 1);
  switch (t) {
    case 's': return v;
    case 'f': return FAMILIES[v] || v;
    case 'pop': return POP[v] || v;
    case 'era': return eraLabel(v);
    case 'tempo': return TEMPO[v] || v;
    case 'en': return ENERGY[v] || v;
    case 'a': return fs.names[v] || 'artysta';
    default: return k;
  }
}

/* ------------------------------------------------------------------ */
/* Model gustu                                                         */
/* ------------------------------------------------------------------ */

function featuresOf(c) {
  const out = new Set();
  for (const s of c.tags) {
    out.add('s:' + s);
    for (const f of STYLE[s]?.f || []) out.add('f:' + f);
  }
  out.add('a:' + c.track.artist.id);
  out.add('pop:' + popBucket(c.track.rank || 0));
  const x = c.extra;
  if (x) {
    if (x.decade) out.add('era:' + x.decade);
    if (x.bpm > 0) out.add('tempo:' + tempoBucket(x.bpm));
    if (typeof x.gain === 'number' && x.gain !== 0) out.add('en:' + energyBucket(x.gain));
  }
  return [...out];
}

function learn(c, reward) {
  for (const f of featuresOf(c)) {
    const t = f.slice(0, f.indexOf(':'));
    fs.w[f] = clamp((fs.w[f] || 0) + LR * reward * (FW[t] || 0.3), -6, 6);
    fs.n[f] = (fs.n[f] || 0) + 1;
  }
  fs.names[c.track.artist.id] = c.track.artist.name;
  fs.events++;
  // Powolne zapominanie: gust dnia dzisiejszego waży więcej niż sprzed tygodnia.
  if (fs.events % 25 === 0) {
    for (const k of Object.keys(fs.w)) {
      fs.w[k] *= 0.97;
      if (Math.abs(fs.w[k]) < 0.05 && !k.startsWith('s:')) { delete fs.w[k]; delete fs.n[k]; }
    }
  }
  save();
  if ($('#profileDrawer').classList.contains('open')) renderProfile();
}

function scoreOf(c) {
  let s = 0;
  for (const f of featuresOf(c)) s += fs.w[f] || 0;
  const aid = c.track.artist.id;
  if (fs.recent.includes(aid)) s -= 4;           // różnorodność
  if (!(('a:' + aid) in fs.w)) s += 0.4;          // premia za nowego artystę
  return s + randn() * 0.5;                       // odrobina losowości
}

function whyOf(c) {
  if (c.src === 'explore') return [{ t: `eksperyment: ${c.tags[0]}`, cls: 'exp' }];
  const out = featuresOf(c)
    .map((f) => [f, fs.w[f] || 0])
    .filter(([f, w]) => w > 0.4 && !f.startsWith('a:'))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([f]) => ({ t: featLabel(f) }));
  if (c.src === 'artist') out.unshift({ t: `obok: ${c.fromName}` });
  if (!out.length) out.push({ t: c.tags[0] || 'nowość' });
  if ((fs.w['a:' + c.track.artist.id] || 0) > 1) out.push({ t: 'lubisz tego artystę' });
  return out.slice(0, 4);
}

/* ------------------------------------------------------------------ */
/* Kandydaci                                                           */
/* ------------------------------------------------------------------ */

const pool = new Map();
const shownIds = new Set();

function trackOk(t) {
  return t && t.readable !== false && t.preview && t.artist &&
    !seenTracks.has(t.id) && !shownIds.has(t.id) && !banned.has(t.artist.id) &&
    !(store.settings.skipExplicit && t.explicit_lyrics) &&
    (fs.w['a:' + t.artist.id] || 0) > -2.5;
}

function pickStyle(explore) {
  const ok = STYLES.filter((x) => (fs.w['s:' + x.n] || 0) > -1.5);
  if (explore) {
    // Klimaty, których jeszcze nie sprawdziliśmy, i które nie są już ulubione.
    const cands = ok.filter((x) => (fs.w['s:' + x.n] || 0) < 1);
    return weightedPick(cands.length ? cands : ok, (x) => 1 / Math.pow(1 + (fs.n['s:' + x.n] || 0), 1.5));
  }
  const total = STYLES.reduce((s, x) => s + (fs.n['s:' + x.n] || 0), 0);
  let best = null;
  let bestScore = -Infinity;
  for (const x of ok) {
    const fam = x.f.reduce((s, f) => s + (fs.w['f:' + f] || 0), 0) / x.f.length;
    const ucb = 0.7 * Math.sqrt(Math.log(total + 2) / ((fs.n['s:' + x.n] || 0) + 1));
    const sc = (fs.w['s:' + x.n] || 0) + 0.4 * fam + ucb + randn() * 0.5;
    if (sc > bestScore) { bestScore = sc; best = x; }
  }
  return best;
}

const norm = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/[-_]/g, ' ');

async function fromStyle(style, explore) {
  const r = await dz('/search/playlist', { q: style.q, limit: 25 });
  const big = (r.data || []).filter((p) => p.nb_tracks >= 15);
  // Wyszukiwarka Deezera jest luźna: wolimy playlisty, które mają klimat w tytule.
  const named = big.filter((p) => style.must.some((m) => norm(p.title).includes(norm(m))));
  const all = named.length >= 2 ? named : big;
  let pls = all.filter((p) => !fs.usedPlaylists.includes(p.id));
  if (!pls.length) pls = all;
  if (!pls.length) return [];
  const pl = pls[Math.floor(Math.random() * Math.min(pls.length, 12))];
  fs.usedPlaylists = [...fs.usedPlaylists, pl.id].slice(-400);
  const index = Math.floor(Math.random() * Math.max(0, pl.nb_tracks - 40));
  const t = await dz(`/playlist/${pl.id}/tracks`, { limit: 40, index }, { cache: false });
  // Tylko kilka utworów z jednej playlisty, żeby jedno źródło nie zdominowało feedu.
  return shuffle(t.data || []).slice(0, 8).map((track) => ({ track, tags: [style.n], src: explore ? 'explore' : 'style' }));
}

async function fromArtist(a) {
  const r = await dz(`/artist/${a.id}/related`, { limit: 20 });
  const rel = shuffle([...(r.data || [])]).slice(0, 3);
  const tops = await Promise.allSettled(rel.map((x) => dz(`/artist/${x.id}/top`, { limit: 5 })));
  const out = [];
  for (const res of tops) {
    if (res.status !== 'fulfilled') continue;
    const list = (res.value.data || []).filter((t) => t.preview);
    if (list.length) out.push({ track: list[Math.floor(Math.random() * list.length)], tags: [...(fs.artistTags[a.id] || [])], src: 'artist', fromName: a.name });
  }
  return out;
}

async function generateBatch() {
  const first = pickStyle(false);
  let second = pickStyle(false);
  for (let i = 0; i < 5 && second === first; i++) second = pickStyle(false);
  const jobs = [fromStyle(first, false), fromStyle(second, false)];
  if (Math.random() < fs.explore * 2) jobs.push(fromStyle(pickStyle(true), true));
  const liked = fs.likedArtists.slice(-30);
  if (liked.length && Math.random() < 0.6) jobs.push(fromArtist(liked[Math.floor(Math.random() * liked.length)]));
  const results = await Promise.allSettled(jobs);
  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    for (const c of r.value) {
      if (!trackOk(c.track)) continue;
      const ex = pool.get(c.track.id);
      if (ex) { ex.tags = [...new Set([...ex.tags, ...c.tags])]; continue; }
      pool.set(c.track.id, c);
    }
  }
  while (pool.size > 400) pool.delete(pool.keys().next().value);
  save();
}

function selectNext(k) {
  const arr = [...pool.values()].filter((c) => trackOk(c.track));
  for (const c of arr) c.score = scoreOf(c);
  const picks = [];
  const usedArtists = new Set([...fs.recent.slice(-12), ...items.slice(-12).map((x) => x.c.track.artist.id)]);
  const perStyle = {};
  for (let i = 0; i < k; i++) {
    const cands = arr.filter((c) => !picks.includes(c) && !usedArtists.has(c.track.artist.id) && (perStyle[c.tags[0]] || 0) < 2);
    const exp = cands.filter((c) => c.src === 'explore');
    const main = cands.filter((c) => c.src !== 'explore');
    const from = Math.random() < fs.explore && exp.length ? exp : main.length ? main : exp;
    if (!from.length) break;
    const best = from.reduce((a, b) => (b.score > a.score ? b : a));
    picks.push(best);
    usedArtists.add(best.track.artist.id);
    perStyle[best.tags[0]] = (perStyle[best.tags[0]] || 0) + 1;
    pool.delete(best.track.id);
  }
  return picks;
}

/* ------------------------------------------------------------------ */
/* Strumień                                                            */
/* ------------------------------------------------------------------ */

const feedEl = $('#feed');
const items = [];
let active = -1;
let loadingMore = null;
let pendingGo = null; // przewinięcie do utworu, który jeszcze się wczytuje
const player = new Audio();
player.preload = 'auto';
let preloader = null;

function unlockAudio() {
  // iOS pozwala grać elementowi audio dopiero po geście: odblokowujemy go od razu przy kliknięciu.
  if (player.src && !player.src.startsWith('data:')) return;
  player.src = SILENT_WAV;
  player.play().catch(() => {});
}

function ensureMore() {
  if (loadingMore) return loadingMore;
  if (items.length - active > 8) return Promise.resolve();
  loadingMore = (async () => {
    for (let tries = 0; tries < 6 && items.length - active <= 10; tries++) {
      if ([...pool.values()].filter((c) => trackOk(c.track)).length < 20) await generateBatch();
      const picks = selectNext(4);
      picks.forEach(appendItem);
      if (!picks.length && tries >= 2) break;
    }
    if (!items.length) $('#feedLoaderText').textContent = 'Nie udało się nic znaleźć. Sprawdź połączenie i odśwież stronę.';
  })().catch((e) => toast(e.message)).finally(() => { loadingMore = null; });
  return loadingMore;
}

function appendItem(c) {
  shownIds.add(c.track.id);
  c.why = whyOf(c);
  c.cover = c.track.album?.cover_xl || c.track.album?.cover_big || c.track.artist?.picture_xl || '';
  new Image().src = c.cover;
  const el = document.createElement('section');
  el.className = 'fitem';
  el.innerHTML = `
    <div class="fcard">
      <div class="cover-wrap fcover">
        <img class="cover" src="${esc(c.cover)}" alt="">
        <div class="fstate" aria-hidden="true">▶</div>
        <div class="heart-pop" aria-hidden="true">♥</div>
        <div class="progress"><div class="progress-bar"></div></div>
      </div>
      <div class="meta">
        <h2>${esc(c.track.title)}</h2>
        <p class="artist">${esc(c.track.artist.name)}</p>
        <p class="why">${c.why.map((w) => `<span class="${w.cls || ''}">${esc(w.t)}</span>`).join('')}</p>
      </div>
    </div>
    <div class="rail">
      <button data-a="like" title="Lubię (→ / L, albo dwuklik na okładce)"><span>♥</span><small>Lubię</small></button>
      <button data-a="hide" title="Mniej takich (X)"><span>⊘</span><small>Nie to</small></button>
      <button data-a="dig" title="Kop od tego artysty"><span>⤓</span><small>Kop</small></button>
      <a data-a="spotify" href="${spotifySearchUrl(c.track.artist.name, c.track.title_short || c.track.title)}" target="_blank" rel="noopener" title="Otwórz w Spotify"><span>↗</span><small>Spotify</small></a>
    </div>`;
  const it = { c, el, index: items.length, maxT: 0, played: false, judged: false, liked: false, ended: false };
  el.dataset.index = it.index;
  feedEl.insertBefore(el, $('#feedLoader'));
  items.push(it);
  if (items.length === 1) { feedEl.classList.add('has-items'); feedEl.scrollTop = 0; }
  if (pendingGo === it.index) { pendingGo = null; go(it.index); }
  observer.observe(el);
  enrich(c);
}

async function enrich(c) {
  try {
    const t = await dz(`/track/${c.track.id}`);
    const y = parseInt((t.release_date || t.album?.release_date || '').slice(0, 4), 10);
    c.extra = { decade: y > 1900 ? Math.floor(y / 10) * 10 : null, bpm: t.bpm || 0, gain: t.gain };
  } catch { /* bez dodatkowych cech */ }
}

const observer = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) setActive(Number(e.target.dataset.index));
}, { root: feedEl, threshold: 0.6 });

function setActive(i) {
  if (i === active || !items[i]) return;
  if (items[active]) leave(items[active]);
  active = i;
  const it = items[i];
  const { c } = it;
  if (!seenTracks.has(c.track.id)) {
    seenTracks.add(c.track.id);
    fs.heard++;
    fs.recent = [...fs.recent, c.track.artist.id].slice(-40);
  }
  it.since = Date.now();
  $('#ambient').style.backgroundImage = `url("${c.cover}")`;
  $('#ambient').classList.add('on');
  playItem(it);
  const next = items[i + 1];
  if (next) { preloader = new Audio(); preloader.preload = 'auto'; preloader.src = next.c.track.preview; }
  ensureMore();
  save();
}

function playItem(it) {
  player.pause();
  player.src = it.c.track.preview;
  player.currentTime = 0;
  it.el.querySelector('.progress-bar').style.width = '0';
  if (!$('#feedView').hidden) player.play().catch(() => markPaused(it, true));
}

function markPaused(it, paused) {
  it.el.classList.toggle('paused', paused);
}

player.addEventListener('timeupdate', () => {
  const it = items[active];
  if (!it || player.src.startsWith('data:')) return;
  it.maxT = Math.max(it.maxT, player.currentTime);
  it.el.querySelector('.progress-bar').style.width = `${(player.currentTime / (player.duration || 30)) * 100}%`;
});
player.addEventListener('play', () => { const it = items[active]; if (it && !player.src.startsWith('data:')) { it.played = true; markPaused(it, false); } });
player.addEventListener('pause', () => { const it = items[active]; if (it) markPaused(it, true); });
player.addEventListener('ended', () => {
  const it = items[active];
  if (!it || player.src.startsWith('data:')) return;
  it.ended = true;
  go(active + 1); // jak radio: po końcu fragmentu następny
});
player.addEventListener('error', () => {
  const it = items[active];
  if (!it || player.src.startsWith('data:') || !player.src) return;
  it.judged = true;
  setTimeout(() => { if (items[active] === it) go(active + 1); }, 400);
});

// Najważniejszy sygnał: jak długo słuchałeś, zanim przewinąłeś.
function leave(it) {
  if (it.judged || !it.played) return;
  it.judged = true;
  const t = it.maxT;
  let r = it.ended ? 0.8 : t < 3 ? -1 : t < 10 ? -0.3 : t < 22 ? 0.3 : 0.6;
  if (it.liked) r = Math.max(r, 0);
  learn(it.c, r);
}

let goTarget = null;

function go(i) {
  if (i < 0) return;
  if (!items[i]) { pendingGo = i; ensureMore(); return; }
  pendingGo = null;
  goTarget = i;
  items[i].el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  // Dopisanie nowych utworów w trakcie płynnego przewijania potrafi je przerwać: wtedy dociągamy.
  setTimeout(() => {
    if (goTarget === i && active !== i && items[i]) items[i].el.scrollIntoView({ block: 'start' });
    if (goTarget === i) goTarget = null;
  }, 700);
}
['wheel', 'touchstart'].forEach((ev) => feedEl.addEventListener(ev, () => { goTarget = null; pendingGo = null; }, { passive: true }));

function togglePlayFeed() {
  const it = items[active];
  if (!it) return;
  if (player.paused) { if (player.src !== it.c.track.preview) playItem(it); else player.play().catch(() => {}); }
  else player.pause();
}

function likeItem(it) {
  const { c } = it;
  const t = c.track;
  if (it.liked) {
    it.liked = false;
    store.liked = store.liked.filter((l) => l.id !== t.id);
    save();
    renderLiked();
    learn(c, -1.5);
  } else {
    it.liked = true;
    learn(c, 2);
    addLiked({
      track: t,
      cover: c.cover,
      node: { id: t.artist.id, name: t.artist.name, picture: t.artist.picture_medium, fans: undefined, via: [`feed · ${c.tags[0] || 'obok ' + (c.fromName || '')}`] },
    });
    if (!fs.likedArtists.some((a) => a.id === t.artist.id)) fs.likedArtists = [...fs.likedArtists, { id: t.artist.id, name: t.artist.name }].slice(-50);
    fs.artistTags[t.artist.id] = [...new Set([...(fs.artistTags[t.artist.id] || []), ...c.tags])].slice(0, 4);
    save();
    const pop = it.el.querySelector('.heart-pop');
    pop.classList.remove('go'); void pop.offsetWidth; pop.classList.add('go');
  }
  it.el.querySelector('[data-a="like"]').classList.toggle('on', it.liked);
}

function hideItem(it) {
  if (!it.judged) { it.judged = true; learn(it.c, -1.5); }
  const k = 'a:' + it.c.track.artist.id;
  fs.w[k] = clamp((fs.w[k] || 0) - 2, -6, 6);
  save();
  toast('OK, mniej takich');
  go(it.index + 1);
}

function digItem(it) {
  const a = it.c.track.artist;
  learn(it.c, 1);
  it.judged = true;
  store.seeds = [{ id: a.id, name: a.name, picture: a.picture_medium, fans: undefined }];
  save();
  renderSeeds();
  pauseFeed();
  startDiscovery();
  toast(`Kopię od: ${a.name}`);
}

feedEl.addEventListener('click', (e) => {
  const itEl = e.target.closest('.fitem');
  if (!itEl) return;
  const it = items[Number(itEl.dataset.index)];
  const act = e.target.closest('[data-a]')?.dataset.a;
  if (act === 'like') likeItem(it);
  else if (act === 'hide') hideItem(it);
  else if (act === 'dig') digItem(it);
  else if (act === 'spotify') { if (!it.opened) { it.opened = true; learn(it.c, 1.2); } }
  else if (e.target.closest('.fcover')) {
    if (it.index !== active) go(it.index);
    else togglePlayFeed();
  }
});

feedEl.addEventListener('dblclick', (e) => {
  const itEl = e.target.closest('.fitem');
  if (!itEl || !e.target.closest('.fcover')) return;
  const it = items[Number(itEl.dataset.index)];
  if (!it.liked) likeItem(it);
  if (player.paused) togglePlayFeed();
});

document.addEventListener('keydown', (e) => {
  if ($('#feedView').hidden) return;
  if (e.target.closest('input, textarea') || document.querySelector('.drawer.open')) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const it = items[active];
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === 'ArrowDown' || k === 'j') go(active + 1);
  else if (k === 'ArrowUp' || k === 'k') go(active - 1);
  else if ((k === 'ArrowRight' || k === 'l') && it) likeItem(it);
  else if ((k === 'x' || k === 'ArrowLeft') && it) hideItem(it);
  else if (k === ' ') togglePlayFeed();
  else return;
  e.preventDefault();
});

function pauseFeed() { player.pause(); }
window.pauseFeed = pauseFeed;

window.onViewChange = (id) => {
  if (id !== 'feedView') { pauseFeed(); return; }
  const it = items[active];
  if (it) {
    $('#ambient').style.backgroundImage = `url("${it.c.cover}")`;
    $('#ambient').classList.add('on');
    if (player.src === it.c.track.preview) player.play().catch(() => {}); else playItem(it);
  }
};

function openFeed() {
  leaveDig();
  unlockAudio();
  if (fs.started) {
    showView('feedView');
    if (!items.length) ensureMore();
  } else {
    showView('feedIntroView');
  }
}

$('#feedStart').addEventListener('click', () => {
  unlockAudio();
  fs.started = true;
  save();
  showView('feedView');
  ensureMore();
});

document.querySelectorAll('.tabs [data-tab]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.tab === 'feed') openFeed();
  else { pauseFeed(); $('#ambient').classList.remove('on'); if (!current) showView('setupView'); else showView('discoverView'); }
}));
$('#brand').addEventListener('click', openFeed);

/* ------------------------------------------------------------------ */
/* Klimaty i panel „Twój gust”                                         */
/* ------------------------------------------------------------------ */

function styleState(n) {
  const w = fs.w['s:' + n] || 0;
  return w >= 1 ? 'liked' : w <= -1.5 ? 'muted' : '';
}

function renderStyleGrid(el) {
  el.innerHTML = STYLES.map((s) => `<button data-s="${esc(s.n)}" data-state="${styleState(s.n)}">${esc(s.n)}</button>`).join('');
}

function setStyle(n, state) {
  const k = 's:' + n;
  if (state === 'liked') fs.w[k] = Math.max(fs.w[k] || 0, 2);
  else if (state === 'muted') fs.w[k] = -3;
  else delete fs.w[k];
  save();
}

$('#introStyles').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-s]');
  if (!b) return;
  setStyle(b.dataset.s, styleState(b.dataset.s) === 'liked' ? '' : 'liked');
  b.dataset.state = styleState(b.dataset.s);
  $('#feedStart').textContent = STYLES.some((s) => styleState(s.n) === 'liked') ? 'Zaczynamy →' : 'Zaskocz mnie →';
});

$('#profileStyles').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-s]');
  if (!b) return;
  const st = styleState(b.dataset.s);
  setStyle(b.dataset.s, st === 'liked' ? 'muted' : st === 'muted' ? '' : 'liked');
  renderProfile();
});

const GROUPS = [
  ['Gatunki i klimaty', (k) => k.startsWith('s:') || k.startsWith('f:')],
  ['Popularność', (k) => k.startsWith('pop:')],
  ['Epoka', (k) => k.startsWith('era:')],
  ['Tempo', (k) => k.startsWith('tempo:')],
  ['Energia', (k) => k.startsWith('en:')],
  ['Artyści', (k) => k.startsWith('a:')],
];

function renderProfile() {
  $('#exploreRange').value = Math.round(fs.explore * 100);
  $('#exploreVal').textContent = `${Math.round(fs.explore * 100)}%`;
  $('#profileStats').textContent = `Przesłuchane w feedzie: ${fs.heard} · sygnałów: ${fs.events}`;
  const keys = Object.keys(fs.w).filter((k) => Math.abs(fs.w[k]) >= 0.2);
  const html = GROUPS.map(([title, test]) => {
    const g = keys.filter(test).sort((a, b) => fs.w[b] - fs.w[a]);
    const rows = [...g.filter((k) => fs.w[k] > 0).slice(0, 6), ...g.filter((k) => fs.w[k] < 0).slice(-3)];
    if (!rows.length) return '';
    return `<h3>${title}</h3>` + rows.map((k) => {
      const w = fs.w[k];
      const width = Math.min(Math.abs(w) / 4, 1) * 50;
      return `<div class="prow">
        <span class="plabel">${esc(featLabel(k))}</span>
        <span class="pbar"><i class="${w > 0 ? 'pos' : 'neg'}" style="left:${w > 0 ? 50 : 50 - width}%;width:${width}%"></i></span>
        <span class="pbtn"><button data-k="${esc(k)}" data-d="1.5" aria-label="Więcej">＋</button><button data-k="${esc(k)}" data-d="-1.5" aria-label="Mniej">−</button></span>
      </div>`;
    }).join('');
  }).join('');
  $('#profileGroups').innerHTML = html || '<p class="hint">Jeszcze nic o Tobie nie wiem. Posłuchaj kilku utworów w feedzie.</p>';
  renderStyleGrid($('#profileStyles'));
}

$('#profileGroups').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-k]');
  if (!b) return;
  fs.w[b.dataset.k] = clamp((fs.w[b.dataset.k] || 0) + Number(b.dataset.d), -6, 6);
  save();
  renderProfile();
});

$('#exploreRange').addEventListener('input', (e) => {
  fs.explore = Number(e.target.value) / 100;
  $('#exploreVal').textContent = `${e.target.value}%`;
  save();
});

$('#resetProfile').addEventListener('click', () => {
  if (!confirm('Wyzerować wszystko, czego feed się o Tobie nauczył?')) return;
  Object.assign(fs, { w: {}, n: {}, events: 0, heard: 0, likedArtists: [], artistTags: {}, recent: [], started: false });
  save();
  renderProfile();
  renderStyleGrid($('#introStyles'));
  toast('Gust wyzerowany');
});

$('#openProfile').addEventListener('click', () => { renderProfile(); openDrawer('#profileDrawer'); });

/* ------------------------------------------------------------------ */
/* Start                                                               */
/* ------------------------------------------------------------------ */

renderStyleGrid($('#introStyles'));
if (fs.started) {
  $('#feedStart').textContent = 'Wracam do feedu →';
  $('.setup .eyebrow').textContent = 'Twój feed pamięta, czego się nauczył';
}
