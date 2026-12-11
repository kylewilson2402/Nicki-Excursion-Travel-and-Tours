import { PLACES, REGIONS, TOWNS } from './data.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const WA = '18764552402';
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (id) => PLACES.findIndex((p) => p.id === id) + 1;

/* ---------------- loader ---------------- */
const loader = $('#loader');
function ready() {
  loader.classList.add('is-done');
  document.body.classList.add('is-ready');
  setTimeout(() => loader.remove(), 1200);
}
if (reduce || sessionStorageGet('seen')) setTimeout(ready, 150);
else setTimeout(ready, 2300);
sessionStorageSet('seen', '1');
function sessionStorageGet(k) { try { return sessionStorage.getItem(k); } catch { return null; } }
function sessionStorageSet(k, v) { try { sessionStorage.setItem(k, v); } catch { /* private mode */ } }

/* ---------------- header + nav ---------------- */
const header = $('#header');
let lastY = 0;
addEventListener('scroll', () => {
  const y = scrollY;
  header.classList.toggle('is-scrolled', y > 40);
  header.classList.toggle('is-hidden', y > 500 && y > lastY && !$('#nav').classList.contains('is-open'));
  $('#wa-float').classList.toggle('is-in', y > innerHeight * 0.8);
  lastY = y;
}, { passive: true });
const toggle = $('.menu-toggle'), nav = $('#nav');
toggle.addEventListener('click', () => {
  const open = toggle.getAttribute('aria-expanded') !== 'true';
  toggle.setAttribute('aria-expanded', open); nav.classList.toggle('is-open', open);
  document.body.classList.toggle('is-locked', open);
});
$$('#nav a').forEach((a) => a.addEventListener('click', () => { toggle.setAttribute('aria-expanded', 'false'); nav.classList.remove('is-open'); document.body.classList.remove('is-locked'); }));

/* ---------------- marquee ---------------- */
const names = PLACES.map((p) => `<span>${esc(p.name)}</span>`).join('');
$('#marquee').innerHTML = names + names;

/* ---------------- reveal + parallax ---------------- */
const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { threshold: 0.15 });
function observeReveals(root = document) {
  $$('.reveal', root).forEach((el, i) => { if (!el.style.getPropertyValue('--d')) el.style.setProperty('--d', `${(i % 4) * 0.08}s`); io.observe(el); });
}
observeReveals();
const parallax = $$('[data-speed]');
const sun = $('.hero__sun');
if (!reduce) {
  let ticking = false;
  addEventListener('scroll', () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      parallax.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > innerHeight + 200) return;
        el.style.setProperty('--py', `${(r.top + r.height / 2 - innerHeight / 2) * parseFloat(el.dataset.speed)}px`);
      });
      if (sun) sun.style.setProperty('--sy', `${scrollY * 0.25}px`);
      ticking = false;
    });
  }, { passive: true });
}


/* ---------------- tour videos (tap to watch with sound) ---------------- */
const VIDEOS = [
  { full: 'jetcar', preview: 'hero-jetcar', tag: 'Beach day', title: 'The jet car rolls into the sea' },
  { full: 'raft-crew', preview: 'hero-raft', tag: 'River time', title: 'Life vests on, rafts waiting' },
  { full: 'catamaran', preview: 'hero-catamaran', tag: 'Set sail', title: 'Catamaran on the north coast' },
  { full: 'boardwalk', preview: 'boardwalk', tag: 'Sea views', title: 'Boardwalk out to the water' },
  { full: 'raft-river', preview: 'hero-raft2', tag: 'The crew', title: 'Down to the bamboo rafts' },
  { full: 'coconut-1', preview: 'coconut', tag: 'Fresh coconut', title: 'Coconut stop on the road' },
  { full: 'coconut-2', preview: 'coconut-2', tag: 'Machete magic', title: 'The coconut man at work' },
  { full: 'golf-day', preview: 'golf-day', tag: 'Tee time', title: 'A golf day by the sea' },
  { full: 'golf-carts', preview: 'golf-carts', tag: 'Cart crew', title: 'Rolling out to the course' },
];
const playIcon = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
$('#reel-row').innerHTML = VIDEOS.map((v, i) => `<button type="button" class="reel" data-play="${i}" aria-label="Play video with sound: ${esc(v.title)}">
  <video data-src="assets/video/${v.preview}.mp4" poster="assets/video/${v.preview}.jpg" muted loop playsinline preload="none" aria-hidden="true"></video>
  <span class="sound-chip" aria-hidden="true">🔊 Tap for sound</span><span class="reel__play" aria-hidden="true">${playIcon}</span>
  <figcaption><span>${esc(v.tag)}</span>${esc(v.title)}</figcaption></button>`).join('');

const player = $('#player'), pv = $('video', player);
let pIndex = 0, resumeList = [], pLastFocus = null;
function loadVideo(i) {
  pIndex = (i + VIDEOS.length) % VIDEOS.length;
  const v = VIDEOS[pIndex];
  pv.poster = `assets/video/full/${v.full}.jpg`;
  pv.src = `assets/video/full/${v.full}.mp4`;
  $('.player__tag', player).textContent = v.tag;
  $('.player__title', player).textContent = v.title;
  $('.player__count', player).textContent = `${pIndex + 1} / ${VIDEOS.length}`;
  pv.muted = false; pv.volume = 1;
  pv.play().catch(() => {});
}
function openPlayer(i) {
  resumeList = $$('video').filter((x) => x !== pv && !x.paused);
  resumeList.forEach((x) => x.pause());
  pLastFocus = document.activeElement;
  player.classList.add('is-open'); document.body.classList.add('is-locked');
  loadVideo(i);
  setTimeout(() => $('.player__close', player).focus(), 30);
}
function closePlayer() {
  pv.pause(); pv.removeAttribute('src'); pv.load();
  player.classList.remove('is-open'); document.body.classList.remove('is-locked');
  if (!reduce) resumeList.forEach((x) => x.play().catch(() => {}));
  pLastFocus?.focus?.();
}
document.addEventListener('click', (e) => { const t = e.target.closest('[data-play]'); if (t) openPlayer(+t.dataset.play); });
document.addEventListener('keydown', (e) => {
  const t = e.target.closest?.('.hero__reel[data-play]');
  if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openPlayer(+t.dataset.play); }
  if (!player.classList.contains('is-open')) return;
  if (e.key === 'Escape') closePlayer();
  if (e.key === 'ArrowRight') loadVideo(pIndex + 1);
  if (e.key === 'ArrowLeft') loadVideo(pIndex - 1);
  if (e.key === 'Tab') { const f = $$('button, video', player); if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); } }
});
$('.player__close', player).addEventListener('click', closePlayer);
$('.player__nav--prev', player).addEventListener('click', () => loadVideo(pIndex - 1));
$('.player__nav--next', player).addEventListener('click', () => loadVideo(pIndex + 1));
player.addEventListener('click', (e) => { if (e.target === player) closePlayer(); });
pv.addEventListener('ended', () => loadVideo(pIndex + 1));
let px0 = null;
player.addEventListener('touchstart', (e) => { px0 = e.touches[0].clientX; }, { passive: true });
player.addEventListener('touchend', (e) => { if (px0 === null) return; const dx = e.changedTouches[0].clientX - px0; if (Math.abs(dx) > 60) loadVideo(pIndex + (dx < 0 ? 1 : -1)); px0 = null; });

/* ---------------- lazy videos (play only when visible) ---------------- */
const mobile = matchMedia('(max-width: 760px)');
const vio = new IntersectionObserver((entries) => entries.forEach((e) => {
  const v = e.target;
  if (e.isIntersecting) {
    if (v.dataset.src && !v.src) v.src = v.dataset.src;
    if (!reduce) v.play().catch(() => {});
  } else v.pause();
}), { rootMargin: '150px' });
$$('video').forEach((v) => {
  if (v.closest('#player')) return;
  if (v.closest('.hero__reels') && mobile.matches) { v.removeAttribute('autoplay'); v.dataset.src = v.getAttribute('src'); v.removeAttribute('src'); v.load(); return; }
  if (v.closest('.hero__mobile') && !mobile.matches) return;
  if (reduce) v.removeAttribute('autoplay');
  vio.observe(v);
});

/* ---------------- trip state ---------------- */
const trip = new Set();
function loadTrip() { try { JSON.parse(localStorage.getItem('nicki-trip') || '[]').forEach((id) => PLACES.some((p) => p.id === id) && trip.add(id)); } catch { /* storage blocked */ } }
function saveTrip() { try { localStorage.setItem('nicki-trip', JSON.stringify([...trip])); localStorage.setItem('nicki-custom', JSON.stringify(custom)); } catch { /* storage blocked */ } }
/* custom stops typed in by the guest (any place in Jamaica) */
let custom = [];
try { custom = JSON.parse(localStorage.getItem('nicki-custom') || '[]').filter((x) => typeof x === 'string').slice(0, 12); } catch { /* storage blocked */ }
loadTrip();
function toggleTrip(id, force) {
  const on = force ?? !trip.has(id);
  on ? trip.add(id) : trip.delete(id);
  saveTrip(); renderTrip();
  $$(`[data-add="${id}"]`).forEach((b) => { b.setAttribute('aria-pressed', on); b.lastChild.textContent = on ? ' On my trip' : ' Add to my trip'; });
  toast(on ? `${PLACES.find((p) => p.id === id).name} added to your trip` : 'Removed from your trip');
}
function addBtn(id, cls = 'btn btn--gold') {
  const on = trip.has(id);
  return `<button type="button" class="${cls} add-trip" data-add="${id}" aria-pressed="${on}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg> ${on ? 'On my trip' : 'Add to my trip'}</button>`;
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-add]'); if (b) toggleTrip(b.dataset.add); });

let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('is-in'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('is-in'), 2200); }

/* ---------------- tour cards ---------------- */
const grid = $('#tour-grid');
grid.innerHTML = PLACES.map((p, i) => {
  const r = REGIONS[p.region], ph = p.photos[0];
  return `<article class="tour reveal" data-region="${p.region}" style="--c:${r.color}">
    <div class="tour__media"><img src="${ph.src}" alt="${esc(p.name)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.closest('.tour__media').classList.add('is-missing')"><span class="tour__num">${i + 1}</span></div>
    <div class="tour__body">
      <span class="tour__region">${esc(r.name)}</span>
      <h3><a class="tour__open" href="#place-${p.id}" data-open="${p.id}">${esc(p.name)}</a></h3>
      <p>${esc(p.blurb)}</p>
      <div class="tour__row">${addBtn(p.id, 'btn btn--gold')}</div>
    </div>
  </article>`;
}).join('');
observeReveals(grid);
const filters = $('#tour-filters');
filters.innerHTML = `<button class="chip" type="button" aria-pressed="true" data-f="all">All 15</button>` +
  Object.entries(REGIONS).map(([k, r]) => `<button class="chip" type="button" aria-pressed="false" data-f="${k}" style="--c:${r.color}"><i></i>${esc(r.name)}</button>`).join('');
filters.addEventListener('click', (e) => {
  const b = e.target.closest('[data-f]'); if (!b) return;
  $$('[data-f]', filters).forEach((x) => x.setAttribute('aria-pressed', x === b));
  $$('.tour', grid).forEach((t) => { t.hidden = b.dataset.f !== 'all' && t.dataset.region !== b.dataset.f; });
});

/* ---------------- place drawer ---------------- */
const drawer = $('#drawer'), body = $('#drawer-body');
let lastFocus = null, slide = 0;
function credit(ph) {
  if (ph.own) return '';
  return `Photo: ${esc(ph.credit.artist)} · <a href="${ph.credit.page}" target="_blank" rel="noopener">${esc(ph.credit.license)}</a> via Wikimedia Commons`;
}
function openPlace(id, { fromMap = false } = {}) {
  const p = PLACES.find((x) => x.id === id); if (!p) return;
  const r = REGIONS[p.region];
  slide = 0;
  body.innerHTML = `
    <div class="gallery" id="gallery">
      <div class="gallery__track">${p.photos.map((ph, i) => `<figure class="gallery__slide">${ph.own ? '<span class="own-tag">Nicki\'s tour photo</span>' : ''}<img src="${ph.src}" alt="${esc(ph.caption || p.name)}" ${i > 1 ? 'loading="lazy"' : ''} referrerpolicy="no-referrer"><figcaption>${ph.caption ? esc(ph.caption) + (ph.own ? '' : ' · ') : ''}${credit(ph)}</figcaption></figure>`).join('')}</div>
      ${p.photos.length > 1 ? `<button class="gallery__nav gallery__nav--prev" type="button" aria-label="Previous photo">‹</button><button class="gallery__nav gallery__nav--next" type="button" aria-label="Next photo">›</button>` : ''}
    </div>
    ${p.photos.length > 1 ? `<div class="gallery__thumbs" role="tablist" aria-label="Photos">${p.photos.map((ph, i) => `<button type="button" aria-label="Photo ${i + 1}" aria-current="${i === 0}"><img src="${ph.thumb}" alt="" loading="lazy" referrerpolicy="no-referrer"></button>`).join('')}</div>` : ''}
    <div class="place" style="--c:${r.color}">
      <span class="place__region" style="color:#0b0b0b">Stop ${num(p.id)} · ${esc(r.name)}</span>
      <h2 id="place-title">${esc(p.name)}</h2>
      <p class="place__tag">${esc(p.tag)}</p>
      <ul class="place__tags">${p.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      ${p.about.map((a) => `<p>${esc(a)}</p>`).join('')}
      <div class="place__note"><h3><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M4 19.5V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2Zm0 0A2 2 0 0 0 6 21h13"/></svg>Nicki's history note</h3><p>${esc(p.note)}</p></div>
      <h3 style="font-family:var(--display);font-size:1rem;margin:1.6rem 0 .4rem">Good to know</h3>
      <ul class="place__tips">${p.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      <div class="place__actions">${addBtn(p.id)}<a class="btn btn--wa" href="${waLink([p.id])}" target="_blank" rel="noopener">Ask Nicki about this</a>${fromMap ? '' : `<button class="btn btn--ghost" type="button" data-showmap="${p.id}">See it on the 3D map</button>`}</div>
      <p class="place__credits">Photos marked "Nicki's tour photo" are from Nicki's own tours. Other photos are from Wikimedia Commons under the licenses shown; tap a credit to see the original. Facts are a friendly overview; Nicki will confirm opening times and prices.</p>
    </div>`;
  const track = $('.gallery__track', body), thumbs = $$('.gallery__thumbs button', body);
  const go = (n) => { slide = (n + p.photos.length) % p.photos.length; track.style.transform = `translateX(${-slide * 100}%)`; thumbs.forEach((t, i) => t.setAttribute('aria-current', i === slide)); thumbs[slide]?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); };
  $('.gallery__nav--prev', body)?.addEventListener('click', () => go(slide - 1));
  $('.gallery__nav--next', body)?.addEventListener('click', () => go(slide + 1));
  thumbs.forEach((t, i) => t.addEventListener('click', () => go(i)));
  // swipe
  let x0 = null; const gal = $('#gallery', body);
  gal.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  gal.addEventListener('touchend', (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) go(slide + (dx < 0 ? 1 : -1)); x0 = null; });
  $$('img', track).forEach((img) => img.addEventListener('error', () => { img.closest('.gallery__slide').remove(); }));
  lastFocus = document.activeElement;
  drawer.classList.add('is-open'); drawer.setAttribute('aria-hidden', 'false'); document.body.classList.add('is-locked');
  $('.drawer__panel').scrollTop = 0;
  setTimeout(() => $('.drawer__close').focus(), 50);
  history.replaceState(null, '', `#place-${p.id}`);
}
function closeDrawer() {
  drawer.classList.remove('is-open'); drawer.setAttribute('aria-hidden', 'true'); document.body.classList.remove('is-locked');
  history.replaceState(null, '', location.pathname);
  lastFocus?.focus?.();
}
drawer.addEventListener('click', (e) => {
  if (e.target.closest('[data-close]')) closeDrawer();
  const s = e.target.closest('[data-showmap]');
  if (s) { closeDrawer(); $('#island').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); setTimeout(() => island?.select(s.dataset.showmap, { open: false }), 700); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if ($('#lightbox').classList.contains('is-open')) closeLightbox(); else if (drawer.classList.contains('is-open')) closeDrawer(); }
  if (drawer.classList.contains('is-open') && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) $(`.gallery__nav--${e.key === 'ArrowRight' ? 'next' : 'prev'}`, body)?.click();
  if (e.key === 'Tab' && drawer.classList.contains('is-open')) { // keep focus inside the dialog
    const f = $$('button, a[href], [tabindex]:not([tabindex="-1"])', $('.drawer__panel')); if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
  }
});
document.addEventListener('click', (e) => { const a = e.target.closest('[data-open]'); if (a) { e.preventDefault(); openPlace(a.dataset.open); } });
if (location.hash.startsWith('#place-')) setTimeout(() => openPlace(location.hash.slice(7)), 600);

/* ---------------- 3D island ---------------- */
let island = null;
const chips = $('#region-chips');
chips.innerHTML = `<button class="chip" type="button" aria-pressed="true" data-r="all">Whole island</button>` +
  Object.entries(REGIONS).map(([k, r]) => `<button class="chip" type="button" aria-pressed="false" data-r="${k}" style="--c:${r.color}"><i></i>${esc(r.short)}</button>`).join('');
chips.addEventListener('click', (e) => {
  const b = e.target.closest('[data-r]'); if (!b) return;
  $$('[data-r]', chips).forEach((x) => x.setAttribute('aria-pressed', x === b));
  island?.showRegion(b.dataset.r);
});
$('#sunset-toggle').addEventListener('click', (e) => { const b = e.currentTarget, on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); island?.setSunset?.(on); });
$$('[data-zoom]').forEach((b) => b.addEventListener('click', () => island?.zoom(parseFloat(b.dataset.zoom))));
if (matchMedia('(pointer: coarse)').matches) $('#island-hint').textContent = 'Two fingers to move the island · tap a pin';

function webglOK() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } }
const islandIO = new IntersectionObserver(async ([e]) => {
  if (!e.isIntersecting) return;
  islandIO.disconnect();
  const opts = { stage: $('#island-stage'), canvas: $('#island-canvas'), pinLayer: $('#island-pins'), places: PLACES, towns: TOWNS, regions: REGIONS, compass: $('.compass'), onSelect: (p) => setTimeout(() => openPlace(p.id, { fromMap: true }), reduce ? 0 : 900) };
  try {
    const mod = await import('./map3d.js');
    if (webglOK()) { island = await mod.createIsland(opts); island.setTrip([...trip]); renderTrip(); }
    else { const meta = await fetch('assets/map/meta.json').then((r) => r.json()); $('#island-canvas').remove(); island = mod.createFlatIsland({ ...opts, meta }); }
  } catch (err) {
    console.error(err);
    const msg = location.protocol === 'file:' ? 'The 3D island runs on the live website.<br>Open the site online to fly around Jamaica.' : 'The 3D island couldn\'t load on this device.<br>Browse every stop in the tours below.';
    $('#island-stage').insertAdjacentHTML('beforeend', `<div class="island__fallback"><p>${msg}</p></div>`);
  }
}, { rootMargin: '400px' });
islandIO.observe($('#island-stage'));

/* ---------------- guest wall ---------------- */
const wall = [
  ['welcome-family-1', 'Welcome to Jamaica: airport pickup with a sign'], ['nicki-golf-group', 'Nicki with a golf crew'], ['raft-birthday', 'Birthday on the bamboo raft'],
  ['jet-car', 'The jet car, Ocho Rios coast'], ['horses-sea', 'Horseback ride into the sea'], ['group-ladies-1', 'Girls trip, Nicki style'],
  ['falls-couple', 'Waterfall date'], ['ricks-cafe', 'Rick\'s Café, Negril'], ['zipline', 'Ziplining through the canopy'],
  ['nine-miles', 'Nine Mile, Bob Marley\'s home'], ['raft-couple-2', 'Flags flying on the raft'], ['atv-1', 'ATV trail day'],
  ['bob-mural-nicki', 'Nichola and guests at the Bob Marley mural'], ['welcome-family-2', 'Another happy landing'], ['scotchies', 'Jerk stop at Scotchies'],
  ['horses-1', 'Riding in the hills'], ['bolt-mural-2', 'With the Usain Bolt mural'], ['falls-swing', 'Rope swing at the falls'],
  ['rocklands', 'Rocklands Bird Sanctuary'], ['dinner-couple', 'Dinner by the water'], ['negril-sign', 'Negril!'], ['nicki-guests', 'Nichola and the crew'],
];
$('#masonry').innerHTML = wall.map(([f, c], i) => `<button type="button" data-lb="${i}" class="reveal"><img src="assets/photos/${f}-sm.webp" alt="${esc(c)}" loading="lazy"><span>${esc(c)}</span></button>`).join('');
observeReveals($('#masonry'));
const lb = $('#lightbox'); let lbi = 0;
function showLb(i) { lbi = (i + wall.length) % wall.length; $('img', lb).src = `assets/photos/${wall[lbi][0]}.webp`; $('img', lb).alt = wall[lbi][1]; $('p', lb).textContent = wall[lbi][1]; }
function closeLightbox() { lb.classList.remove('is-open'); document.body.classList.remove('is-locked'); }
$('#masonry').addEventListener('click', (e) => { const b = e.target.closest('[data-lb]'); if (!b) return; showLb(+b.dataset.lb); lb.classList.add('is-open'); document.body.classList.add('is-locked'); $('.lb-close', lb).focus(); });
$('.lb-close', lb).addEventListener('click', closeLightbox);
$('.lb-prev', lb).addEventListener('click', () => showLb(lbi - 1));
$('.lb-next', lb).addEventListener('click', () => showLb(lbi + 1));
lb.addEventListener('click', (e) => { if (e.target === lb) closeLightbox(); });

// Reviews: add real guest quotes here as they come in, e.g.
// { quote: 'Nicki made our honeymoon!', name: 'Sam & Jo', from: 'Toronto' }
const REVIEWS = [];
$('#reviews').innerHTML = REVIEWS.map((r) => `<figure class="review reveal"><blockquote>“${esc(r.quote)}”</blockquote><cite>${esc(r.name)}${r.from ? `, ${esc(r.from)}` : ''}</cite></figure>`).join('') +
  `<div class="review review--cta reveal"><h3><span class="script">Toured with Nicki?</span>Tell the world.</h3><p>Send Nicki a few words about your day and a photo, and you might end up on this wall.</p><a class="btn btn--gold" href="https://wa.me/${WA}?text=${encodeURIComponent('Hi Nicki! Here is my review of our tour: ')}" target="_blank" rel="noopener">Send a review</a></div>`;
observeReveals($('#reviews'));

/* ---------------- booking ---------------- */
const sel = $('#add-stop');
Object.entries(REGIONS).forEach(([k, r]) => {
  const g = document.createElement('optgroup'); g.label = r.name;
  PLACES.filter((p) => p.region === k).forEach((p) => g.append(new Option(`${num(p.id)}. ${p.name}`, p.id)));
  sel.append(g);
});
sel.addEventListener('change', () => { if (sel.value) { toggleTrip(sel.value, true); sel.value = ''; } });
function renderTrip() {
  island?.setTrip?.([...trip]);
  const note = $('#route-note');
  if (note) { note.hidden = trip.size < 2; note.innerHTML = trip.size > 1 ? `<b>Your route:</b> ${[...trip].map((id) => esc(PLACES.find((p) => p.id === id).name)).join(' → ')}` : ''; }
  $('#trip-stops').innerHTML = [...trip].map((id) => { const p = PLACES.find((x) => x.id === id); return `<button type="button" data-remove="${id}" aria-label="Remove ${esc(p.name)}">${esc(p.name)} <span aria-hidden="true">×</span></button>`; }).join('') +
    custom.map((c, i) => `<button type="button" class="is-custom" data-remove-custom="${i}" aria-label="Remove ${esc(c)}">${esc(c)} <span aria-hidden="true">×</span></button>`).join('');
}
$('#trip-stops').addEventListener('click', (e) => {
  const b = e.target.closest('[data-remove]'); if (b) { toggleTrip(b.dataset.remove, false); return; }
  const c = e.target.closest('[data-remove-custom]'); if (c) { custom.splice(+c.dataset.removeCustom, 1); saveTrip(); renderTrip(); toast('Removed from your trip'); }
});
const cInput = $('#custom-stop');
function addCustom() {
  const v = cInput.value.replace(/\s+/g, ' ').trim();
  if (!v) { toast('Type a place first'); cInput.focus(); return; }
  const known = PLACES.find((p) => p.name.toLowerCase() === v.toLowerCase());
  if (known) { toggleTrip(known.id, true); }
  else if (custom.some((c) => c.toLowerCase() === v.toLowerCase())) { toast('Already on your trip'); }
  else if (custom.length >= 12) { toast('That is a lot of stops! Put the rest in your notes'); }
  else { custom.push(v); saveTrip(); renderTrip(); toast(`${v} added to your trip`); }
  cInput.value = ''; cInput.focus();
}
$('#custom-add').addEventListener('click', addCustom);
cInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } });
renderTrip();
let guests = 2;
$$('[data-step]').forEach((b) => b.addEventListener('click', () => { guests = Math.max(1, Math.min(40, guests + +b.dataset.step)); $('#guests-count').value = guests; $('#guests-count').textContent = guests; }));
const d = $('#date');
{ const t = new Date(); const today = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; [d, $('#arr-date'), $('#dep-date')].forEach((x) => { x.min = today; }); }
$('#arr-date').addEventListener('change', (e) => { if (!d.value) d.value = e.target.value; $('#dep-date').min = e.target.value; });
function waLink(ids, extra = {}) {
  const lines = ['Hi Nicki! I found you on your website and I would love to book a tour.'];
  if (ids.length || extra.custom?.length) lines.push('', 'Stops I am interested in:', ...ids.map((id) => `• ${PLACES.find((p) => p.id === id).name}`), ...(extra.custom || []).map((c) => `• ${c} (my own request)`));
  if (extra.date) lines.push('', `Date: ${extra.date}`);
  if (extra.guests) lines.push(`Guests: ${extra.guests}`);
  if (extra.pickup) lines.push(`Staying at: ${extra.pickup}`);
  if (extra.flights?.length) lines.push('', ...extra.flights);
  if (extra.notes) lines.push('', `Notes: ${extra.notes}`);
  if (extra.name) lines.push('', `Thanks! ${extra.name}`);
  return `https://wa.me/${WA}?text=${encodeURIComponent(lines.join('\n'))}`;
}
$('#trip-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const date = d.value ? new Date(d.value + 'T12:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : '';
  const hasFlight = ['arr', 'dep'].some((k) => $(`#${k}-airport`).value || $(`#${k}-flight`).value.trim());
  if (!trip.size && !custom.length && !hasFlight && !$('#notes').value.trim()) { toast('Add a stop or a flight, or tell Nicki what you need'); sel.focus(); return; }
  const fmtD = (v) => (v ? new Date(v + 'T12:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : '');
  const fmtT = (v) => { if (!v) return ''; const [h, m] = v.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
  const flights = [];
  [['arr', 'Arriving', 'lands', 'Please pick us up from the airport'], ['dep', 'Departing', 'takes off', 'Please drop us at the airport']].forEach(([k, title, verb, ask]) => {
    const ap = $(`#${k}-airport`).value, al = $(`#${k}-airline`).value.trim(), fl = $(`#${k}-flight`).value.trim().toUpperCase(), fd = fmtD($(`#${k}-date`).value), ft = fmtT($(`#${k}-time`).value);
    if (!(ap || al || fl || fd || ft)) return;
    flights.push(`✈ ${title}: ${[al, fl].filter(Boolean).join(' ') || 'flight'}${ap ? ` ${k === 'arr' ? 'into' : 'from'} ${ap}` : ''}${fd ? `, ${fd}` : ''}${ft ? `, ${verb} ${ft}` : ''}`);
    if ($(`#${k}-transfer`).checked) flights.push(`   ${ask}`);
  });
  const a = Object.assign(document.createElement('a'), { href: waLink([...trip], { date, guests, custom: [...custom], pickup: $('#pickup').value.trim(), notes: $('#notes').value.trim(), name: $('#name').value.trim(), flights }), target: '_blank', rel: 'noopener' });
  document.body.append(a); a.click(); a.remove();
});

/* ---------------- footer ---------------- */
$('#year').textContent = new Date().getFullYear();
$('#footer-regions').innerHTML = Object.entries(REGIONS).map(([k, r]) => `<li><a href="#tours" data-region-link="${k}">${esc(r.name)}</a></li>`).join('');
document.addEventListener('click', (e) => { const a = e.target.closest('[data-region-link]'); if (a) $(`[data-f="${a.dataset.regionLink}"]`)?.click(); });
$('#credits-link').addEventListener('click', (e) => { e.preventDefault(); showCredits(); });
function showCredits() {
  const rows = PLACES.flatMap((p) => p.photos.filter((ph) => !ph.own).map((ph) => `<li>${esc(p.name)}: ${esc(ph.credit.artist)}, <a href="${ph.credit.page}" target="_blank" rel="noopener">${esc(ph.credit.license)}</a></li>`));
  body.innerHTML = `<div class="place"><h2 id="place-title">Photo credits</h2><p>Tour and guest photos belong to Nicki's Excursion Travel &amp; Tours. Location photos come from Wikimedia Commons, used under the licenses below. Tap a license to see the original file.</p><ul style="font-size:.88rem;display:grid;gap:.3rem;padding-left:1.1rem">${rows.join('')}</ul><p style="font-size:.85rem">Map: coastline from Natural Earth (public domain); terrain modelled for illustration.</p></div>`;
  lastFocus = document.activeElement; drawer.classList.add('is-open'); drawer.setAttribute('aria-hidden', 'false'); document.body.classList.add('is-locked');
  setTimeout(() => $('.drawer__close').focus(), 50);
}
