'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const S = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }
};
const body = document.body, v = $('#video'), stage = $('#stage'), player = $('#player'), hud = $('#hud'), side = $('#side');
let countries = [], cache = {}, search = null, cur = null, list = [], tab = 'all', hls = null, src = 0, wake = null;
let favs = S.get('favs', []), recent = S.get('recent', []), bri = S.get('bri', 1), vol = S.get('vol', 1);
let ut, ht, g = null, lastTap = 0;

const json = async p => { const r = await fetch(p); if (!r.ok) throw Error(p); return r.json() };
const country = async cc => cache[cc] ??= (await json(`data/${cc}.json`)).map(c => ({ ...c, cc }));
const ref = c => ({ cc: c.cc, id: c.id, n: c.n, l: c.l || '' });
const isFav = r => favs.some(f => f.id === r.id);
const href = r => `#/w/${r.cc}/${encodeURIComponent(r.id)}`;
const msg = t => $('#msg').textContent = t;
const row = r => `<div class="row${cur?.id === r.id ? ' on' : ''}"><a href="${href(r)}">${r.l ? `<img loading="lazy" src="${esc(r.l)}" alt="" data-n="${esc(r.n[0])}" onerror="this.outerHTML='<i>'+this.dataset.n+'</i>'">` : `<i>${esc(r.n[0])}</i>`}<span>${esc(r.n)}</span></a><button class="star${isFav(r) ? ' on' : ''}" data-fav="${r.cc}|${esc(r.id)}" aria-label="Favorite">★</button></div>`;

/* ---------- theme ---------- */
const root = document.documentElement;
root.dataset.theme = S.get('theme', matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
$('#theme').onclick = () => { root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'; S.set('theme', root.dataset.theme) };

/* ---------- pages ---------- */
async function home(q = '') {
  let h = '';
  if (q.length > 1) {
    search ??= await json('data/search.json');
    const m = search.filter(x => x[0].toLowerCase().includes(q)).slice(0, 60).map(x => ({ n: x[0], cc: x[1], id: x[2], l: '' }));
    if (m.length) h += `<h2>Channels</h2><div class="grid">${m.map(row).join('')}</div>`;
  }
  const cs = countries.filter(c => c.name.toLowerCase().includes(q));
  if (!q && recent.length) h += `<h2>Continue watching</h2><div class="grid">${recent.map(row).join('')}</div>`;
  h += `<h2>Countries</h2><div class="grid">${cs.map(c => `<a class="co" href="#/c/${c.code}"><span>${c.flag}</span>${esc(c.name)}<em>${c.count}</em></a>`).join('')}</div>`;
  $('#view').innerHTML = h;
}
async function page(k, a) {
  const V = $('#view');
  if (k === 'c') {
    const co = countries.find(c => c.code === a);
    if (!co) { V.innerHTML = '<p class="empty">Country not found.</p>'; return }
    V.innerHTML = `<h1>${co.flag} ${esc(co.name)}</h1><div class="grid" id="grid">${(await country(a)).map(row).join('')}</div>`;
  } else if (k === 'fav') {
    V.innerHTML = `<h1>★ Favorites</h1>` + (favs.length ? `<div class="grid">${favs.map(row).join('')}</div>` : '<p class="empty">Tap ★ next to a channel to save it here.</p>');
  } else home();
}
async function route() {
  const [, k, a, b] = location.hash.split('/');
  $('#q').value = '';
  body.classList.toggle('watch', k === 'w');
  body.classList.toggle('mini', k !== 'w' && !!cur);
  if (k === 'w') {
    const id = decodeURIComponent(b || '');
    let ch; try { ch = (await country(a)).find(c => c.id === id) } catch {}
    if (!ch) { body.classList.remove('watch'); $('#view').innerHTML = '<p class="empty">Channel not found. <a href="#/"><u>Back home</u></a></p>'; return }
    if (tab === 'fav' && !favs.some(f => f.id === id)) tab = 'all';
    if (cur?.id !== id) tune(ch);
    list = tab === 'fav' ? favs : cache[a];
    renderSide();
  } else page(k, a);
}

/* ---------- YouTube-style channel list ---------- */
function renderSide(f = $('#sq').value.toLowerCase()) {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $('#list').innerHTML = list.filter(r => r.n.toLowerCase().includes(f)).map(row).join('') || '<p class="empty">Nothing here yet.</p>';
  $('#list .on')?.scrollIntoView({ block: 'nearest' });
}
const step = d => {
  if (!list.length) return;
  const i = (list.findIndex(r => r.id === cur?.id) + d + list.length) % list.length;
  location.hash = href(list[i]);
};

/* ---------- playback ---------- */
function tune(ch) {
  cur = ch; src = 0;
  recent = [ref(ch), ...recent.filter(r => r.id !== ch.id)].slice(0, 12); S.set('recent', recent);
  $('#title').textContent = ch.n; document.title = `${ch.n} — OpenTV`;
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: ch.n, artist: 'OpenTV', artwork: ch.l ? [{ src: ch.l }] : [] });
  play(); ui(true);
}
function play() {
  hls?.destroy(); hls = null; msg('Loading…');
  const u = cur.s[src].u;
  if (window.Hls && Hls.isSupported()) {
    hls = new Hls({ lowLatencyMode: true });
    hls.loadSource(u); hls.attachMedia(v);
    hls.on(Hls.Events.ERROR, (_, d) => {
      if (!d.fatal) return;
      if (d.type === Hls.ErrorTypes.NETWORK_ERROR && !hls._retried) { hls._retried = 1; hls.startLoad() } else fallback();
    });
  } else v.src = u;           // native HLS (Safari / iOS)
  v.play().catch(() => {});
}
function fallback() {
  if (src + 1 < cur.s.length) { src++; play() }
  else msg('This stream is offline or blocked. Swipe left or right to try another channel.');
}
v.addEventListener('error', fallback);
v.addEventListener('waiting', () => msg('Buffering…'));
v.addEventListener('playing', () => {
  msg(''); $('#pp').textContent = '⏸';
  navigator.wakeLock?.request('screen').then(l => wake = l).catch(() => {});   // keep screen on
});
v.addEventListener('pause', () => { $('#pp').textContent = '▶'; wake?.release(); wake = null; ui(true) });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !v.paused) navigator.wakeLock?.request('screen').then(l => wake = l).catch(() => {}) });
if ('mediaSession' in navigator) {
  const m = navigator.mediaSession;
  m.setActionHandler('previoustrack', () => step(-1)); m.setActionHandler('nexttrack', () => step(1));
  m.setActionHandler('play', () => v.play()); m.setActionHandler('pause', () => v.pause());
}

/* ---------- volume / brightness ---------- */
function hudShow(t) { hud.textContent = t; hud.classList.add('on'); clearTimeout(ht); ht = setTimeout(() => hud.classList.remove('on'), 900) }
function setVol(x) { vol = Math.min(1, Math.max(0, x)); v.volume = vol; v.muted = vol === 0; S.set('vol', vol); $('#mute').textContent = v.muted ? '🔇' : '🔊'; hudShow(`${vol ? '🔊' : '🔇'} ${Math.round(vol * 100)}%`) }
function setBri(x) { bri = Math.min(1.5, Math.max(.3, x)); v.style.filter = `brightness(${bri})`; S.set('bri', bri); hudShow(`☀ ${Math.round(bri * 100)}%`) }
v.volume = vol; v.style.filter = `brightness(${bri})`;

/* ---------- controls ---------- */
const pp = () => v.paused ? v.play() : v.pause();
function ui(show) {
  player.classList.toggle('show', show ?? !player.classList.contains('show'));
  clearTimeout(ut);
  if (player.classList.contains('show') && !v.paused) ut = setTimeout(() => player.classList.remove('show'), 3000);
}
async function toggleFS() {
  if (stage.classList.contains('fs')) {
    stage.classList.remove('fs'); side.classList.remove('open');
    try { if (document.fullscreenElement) await document.exitFullscreen(); screen.orientation?.unlock?.() } catch {}
    return;
  }
  stage.classList.add('fs');     // also works as "fake" fullscreen on iPhone
  try { await stage.requestFullscreen?.(); await screen.orientation?.lock?.('landscape') } catch {}
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) { stage.classList.remove('fs'); side.classList.remove('open') } });
$('#pp').onclick = pp; $('#prev').onclick = () => step(-1); $('#nxt').onclick = () => step(1);
$('#mute').onclick = () => { v.muted = !v.muted; $('#mute').textContent = v.muted ? '🔇' : '🔊' };
$('#fs').onclick = toggleFS;
$('#pip').onclick = () => (document.pictureInPictureElement ? document.exitPictureInPicture() : v.requestPictureInPicture?.())?.catch?.(() => {});
$('#lst').onclick = () => stage.classList.contains('fs') ? side.classList.toggle('open') : side.scrollIntoView({ behavior: 'smooth' });
$('#min').onclick = () => stage.classList.contains('fs') ? toggleFS() : (location.hash = `#/c/${cur.cc}`);
$('#cl').onclick = e => { e.stopPropagation(); v.pause(); hls?.destroy(); hls = null; v.removeAttribute('src'); cur = null; body.classList.remove('mini') };
player.addEventListener('click', e => {
  if (e.target.closest('button')) return;
  if (body.classList.contains('mini')) location.hash = href(cur);
  else if (!matchMedia('(pointer:coarse)').matches) pp();
});
player.addEventListener('dblclick', e => { if (!e.target.closest('button') && !matchMedia('(pointer:coarse)').matches) toggleFS() });
player.addEventListener('mousemove', () => ui(true));
player.addEventListener('wheel', e => { e.preventDefault(); setVol(vol + (e.deltaY < 0 ? .05 : -.05)) }, { passive: false });

/* ---------- touch gestures ----------
   left half ↕  = brightness     right half ↕ = volume
   swipe ←/→    = next/prev      tap = controls    double-tap = fullscreen */
player.addEventListener('touchstart', e => {
  if (body.classList.contains('mini') || e.target.closest('button')) return;
  const t = e.touches[0], r = player.getBoundingClientRect();
  g = { x: t.clientX, y: t.clientY, t: Date.now(), left: t.clientX - r.left < r.width / 2, m: null, b: bri, v: vol, h: r.height };
}, { passive: true });
player.addEventListener('touchmove', e => {
  if (!g) return;
  const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
  if (!g.m && Math.max(Math.abs(dx), Math.abs(dy)) > 14) g.m = Math.abs(dy) > Math.abs(dx) ? 'v' : 'h';
  if (g.m === 'v') { const d = -dy / (g.h * .75); g.left ? setBri(g.b + d) : setVol(g.v + d) }
}, { passive: true });
player.addEventListener('touchend', e => {
  if (!g) return;
  const dx = e.changedTouches[0].clientX - g.x;
  if (g.m === 'h' && Math.abs(dx) > 70) step(dx < 0 ? 1 : -1);
  else if (!g.m && Date.now() - g.t < 300) {
    const n = Date.now();
    if (n - lastTap < 300) { lastTap = 0; toggleFS(); ui(true) } else { lastTap = n; ui() }
  }
  g = null; e.preventDefault();
}, { passive: false });
player.addEventListener('touchcancel', () => g = null);

/* ---------- keyboard ---------- */
addEventListener('keydown', e => {
  if (!cur || /INPUT|TEXTAREA/.test(e.target.tagName) || e.ctrlKey || e.metaKey) return;
  const k = e.key.toLowerCase();
  const map = { ' ': pp, k: pp, m: () => $('#mute').click(), f: toggleFS, n: () => step(1), p: () => step(-1), pagedown: () => step(1), pageup: () => step(-1), arrowup: () => setVol(vol + .05), arrowdown: () => setVol(vol - .05), c: () => $('#lst').click() };
  if (map[k]) { e.preventDefault(); map[k]() }
});

/* ---------- search, tabs, favorites ---------- */
$('#q').addEventListener('input', async e => {
  const q = e.target.value.trim().toLowerCase(), [, k, a] = location.hash.split('/');
  if (k === 'w') return;
  if (k === 'c') $('#grid').innerHTML = (await country(a)).filter(c => c.n.toLowerCase().includes(q)).map(row).join('');
  else if (!k) home(q);
});
$('#sq').addEventListener('input', e => renderSide(e.target.value.toLowerCase()));
document.addEventListener('click', e => {
  const t = e.target.closest('[data-tab]');
  if (t) { tab = t.dataset.tab; list = tab === 'fav' ? favs : cache[cur.cc]; renderSide(); return }
  const f = e.target.closest('[data-fav]');
  if (!f) return;
  const [cc, id] = f.dataset.fav.split('|'), had = favs.find(x => x.id === id);
  if (had) favs = favs.filter(x => x !== had);
  else favs.unshift(ref(cache[cc]?.find(c => c.id === id) || recent.find(x => x.id === id) || { cc, id, n: id }));
  S.set('favs', favs);
  document.querySelectorAll(`[data-fav="${f.dataset.fav}"]`).forEach(b => b.classList.toggle('on', !had));
  if (tab === 'fav' && body.classList.contains('watch')) { list = favs; renderSide() }
  if (location.hash.startsWith('#/fav')) route();
});

/* ---------- boot ---------- */
(async () => {
  try { countries = await json('data/countries.json') }
  catch { $('#view').innerHTML = '<p class="empty">Channel data not found. Run <code>node scripts/build-data.mjs</code> first.</p>'; return }
  addEventListener('hashchange', route);
  route();
})();
