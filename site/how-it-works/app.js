import { BLOCKS, NUM, PR, STORIES, WORDS } from './data.js';
import { busiest, touched, visible, blockOf } from './paths.js';
import { drawing } from './flat.js';
import { panZoom } from './panzoom.js';

const $ = s => document.querySelector(s), doc = document.documentElement;
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const plain = s => s.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]]+)\]\]/g, (_, k) => shown(k));
const shown = k => { const n = WORDS[k][0]; return /^(Arm|AQL|FQ|CoDel|ECN|DSCP|NAT|PPPoE|VLAN|PHY|SerDes|DMA|XDP|PCIe)/.test(n) ? n.replace(/ \(.*/, '') : n[0].toLowerCase() + n.slice(1).replace(/ \(.*/, ''); };
/* Text with words that explain themselves. A word is marked once per text. */
const rich = s => { const seen = new Set(); return esc(s).replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, k, t) => { const w = t || shown(k); if (seen.has(k)) return w; seen.add(k); return '<button type="button" class="term" data-w="' + k + '">' + w + '</button>'; }); };

const reduce = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width: 820px)'), darkQ = matchMedia('(prefers-color-scheme: dark)'), coarse = matchMedia('(pointer: coarse)');
const hasGL = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
const S = { view: 'stories', story: 0, track: 0, step: 0, playing: false, moving: !reduce.matches, speed: 1, mode: null, sel: null, p: 0 };
S.mode = hasGL && !(store.get('hiw-mode') === 'flat') && (!reduce.matches || store.get('hiw-mode') === '3d') ? '3d' : 'flat';
const story = () => STORIES[S.story], track = () => story().tracks[S.track], step = () => track().steps[S.step];
const LEVEL = { h: 'No core touches the frame.', a: 'An Arm core works on this.', n: 'NSS works on this.' };
const whoText = st => st.w || (busiest(st) === 'h' ? (st.p.every(p => p[1] === 'i') ? 'A message, not a frame.' : LEVEL.h) : LEVEL[busiest(st)]);

/* ---- theme ---- */
const dark = () => doc.dataset.theme ? doc.dataset.theme === 'dark' : darkQ.matches;
const forced = store.get('hiw-theme'); if (forced) doc.dataset.theme = forced;
function themed() { scene?.setTheme(dark()); map?.theme(); }
$('#theme').onclick = () => { doc.dataset.theme = dark() ? 'light' : 'dark'; store.set('hiw-theme', doc.dataset.theme); themed(); };
darkQ.addEventListener('change', themed);

/* ---- the stage ---- */
let scene = null, loading = null, map = null;
const stage = $('#stage'), gl = $('#gl'), flat = $('#flat'), labels = $('#labels'), lab = {};
for (const [id, b] of Object.entries(BLOCKS)) {
	const e = document.createElement('button'); e.type = 'button'; e.className = 'lb' + (b.l === 1 ? ' big' : ''); e.textContent = b.n; e.dataset.id = id; labels.append(e);
	lab[id] = { e, id, w: 0, h: 0, x: 0, y: 0, on: false, off: null };
}
const order = Object.values(lab);
labels.addEventListener('click', e => { const b = e.target.closest('.lb'); if (b) select(b.dataset.id); });

async function start3d() {
	if (scene) return scene;
	loading ??= import('./scene.js').then(m => { scene = m.createScene(gl, stage); scene.turns = turns; }).catch(e => { console.warn('3D is not available:', e.message); fallback('Your browser cannot show the 3D model. This is the same model as a flat drawing.'); });
	await loading; return scene;
}
function fallback(t) { S.mode = 'flat'; $('#note').hidden = false; $('#note').textContent = t; showMode(); }
gl.addEventListener('webglcontextlost', e => { e.preventDefault(); scene = null; loading = Promise.reject(new Error('lost')); loading.catch(() => {}); fallback('The 3D view has stopped. This is the same model as a flat drawing.'); });

function pads() { return narrow.matches ? { l: 6, r: 6, t: 40, b: 62 } : { l: 20, r: 66, t: 0, b: 110 }; }
function resize() { if (scene && S.mode === '3d' && stage.clientWidth) { scene.resize(stage.clientWidth, stage.clientHeight, pads()); if (scene.follow) scene.fit(true); } if (S.mode === 'flat') drawFlat(); for (const l of order) l.w = 0; keep.length = 0; wake(); }
new ResizeObserver(resize).observe(stage);

async function showMode() {
	const three = S.mode === '3d';
	gl.hidden = labels.hidden = !three; flat.hidden = three;
	$('#b-flat span').textContent = three ? 'Flat' : '3D'; $('#b-flat').setAttribute('aria-label', three ? 'Show the flat drawing' : 'Show the 3D model');
	$('#b-flat').hidden = !hasGL; $('#b-turn').hidden = !three; $('#b-follow').title = three ? 'Show all and follow the frame (R)' : 'Show all (R)'; $('#b-follow').setAttribute('aria-label', three ? 'Follow the frame' : 'Show all'); followed(); how();
	if (three) { if (!(await start3d()) || S.mode !== '3d') return; $('#note').hidden = true; scene.setTheme(dark()); scene.resize(stage.clientWidth, stage.clientHeight, pads()); scene.setTrack(story(), track()); scene.setStep(S.step, !S.moving); scene.fit(true); lightLabels(); }
	else { if (reduce.matches && hasGL && $('#note').hidden) { $('#note').hidden = false; $('#note').textContent = 'Your system asks for less movement, so this is the still drawing.'; } drawFlat(); }
	wake();
}
/* How to move and zoom, for the picture and the kind of pointer in use */
function how() {
	const e = $('#how'), three = S.mode === '3d'; if (!e) return;
	e.textContent = coarse.matches ? three ? 'One finger turns the model. Two fingers move and zoom it.' : 'One finger moves the drawing. Two fingers zoom it.'
		: !three ? 'Drag to move the drawing. The wheel zooms.' : turns ? 'Drag to turn the model. Drag with the right button to move it. The wheel zooms.' : 'Drag to move the model. Drag with the right button to turn it. The wheel zooms.';
	e.textContent += coarse.matches ? ' The first button shows all again.' : ' The key R shows all again.';
}
let turns = true;
const paper = panZoom(flat, { pads: () => { const up = $('#note').offsetHeight; return narrow.matches ? { l: 4, r: 4, t: 54 + up, b: 36 } : { l: 8, r: 62, t: 4 + up, b: 42 }; }, changed: () => followed() });
function drawFlat() { flat.classList.toggle('moving', S.moving); flat.innerHTML = drawing(story(), track(), S.step, { near: narrow.matches, sel: S.sel }); paper.draw(); }
flat.addEventListener('click', e => { const g = e.target.closest('[data-id]'); select(g ? g.dataset.id : null); });

function lightLabels() {
	const t = touched(step()), n = track();
	for (const l of order) { const ce = l.id === 'ce' && ['ce10', 'ce11'].find(k => t.has(k)), w = t.get(ce || l.id); l.pri = l.id === S.sel ? 0 : w ? 1 : BLOCKS[l.id].l + 1; const b = BLOCKS[l.id]; l.e.textContent = ce ? 'Copy engine ' + ce.toUpperCase() : b.nm?.[story().id] || b.n; l.e.className = 'lb' + (b.l === 1 ? ' big' : '') + (w ? ' ' + w : '') + (l.id === S.sel ? ' sel' : '') + ' off'; l.off = true; l.w = 0; }
	order.sort((a, b) => a.pri - b.pri || BLOCKS[a.id].l - BLOCKS[b.id].l);
	placed = false;
}
let placed = false; const taken = [], keep = [];
const NUDGE = [[0, 0], [0, 1], [0, -1], [0.55, 0], [-0.55, 0], [0.55, 1], [-0.55, 1], [0.55, -1], [-0.55, -1], [0, 2], [0, -2], [0.6, 2], [-0.6, 2], [0.6, -2], [-0.6, -2]];
function placeLabels() {
	if (order.some(l => !l.w)) for (const l of order) { l.w = l.e.offsetWidth; l.h = l.e.offsetHeight; }
	const W = stage.clientWidth, H = stage.clientHeight; let n = 0; const small = narrow.matches;
	if (!keep.length) { const o = stage.getBoundingClientRect(); for (const q of ['.stage-btn', '.stage-legend']) { const r = $(q).getBoundingClientRect(); keep.push({ x: r.left - o.left, y: r.top - o.top, r: r.right - o.left, b: r.bottom - o.top }); } }
	for (const k of keep) { const o = taken[n] ??= {}; o.x = k.x; o.y = k.y; o.r = k.r; o.b = k.b; n++; }
	for (const l of order) {
		scene.project(l.id, l);
		let x = l.x - l.w / 2, y = l.y - l.h / 2; let off = !l.on || l.x < 4 || l.y < 4 || l.x > W - 4 || l.y > H - 4 || (small && l.pri > 2);
		x = Math.max(3, Math.min(W - l.w - 3, x));
		if (!off) {	/* a lit block keeps its label: it moves a little when the place is taken */
			const x0 = x, y0 = y, tries = l.pri < 2 ? NUDGE.length : 1; off = true;
			for (let t = 0; t < tries && off; t++) {
				x = Math.max(3, Math.min(W - l.w - 3, x0 + NUDGE[t][0] * l.w)); y = y0 + NUDGE[t][1] * (l.h + 3); off = y < 2 || y + l.h > H - 2;
				for (let i = 0; i < n && !off; i++) { const o = taken[i]; off = x < o.r + 3 && x + l.w > o.x - 3 && y < o.b + 2 && y + l.h > o.y - 2; }
			}
		}
		if (!off) { const o = taken[n] ??= {}; o.x = x; o.y = y; o.r = x + l.w; o.b = y + l.h; n++; l.e.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; }
		if (off !== l.off) { l.off = off; l.e.classList.toggle('off', off); l.e.tabIndex = off ? -1 : 0; }
	}
	placed = true;
}

/* ---- one loop for all that moves ---- */
let raf = 0, last = 0;
function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }
function loop(t) {
	raf = 0; const real = (t - last) / 1000, dt = Math.min(0.05, real); last = t;
	if (S.view !== 'stories' || document.hidden) return;
	let again = false;
	if (S.playing) {
		S.p += dt * S.speed / seconds(step()); again = true;
		if (S.p >= 1) { if (S.step < track().steps.length - 1) go(S.step + 1, true); else { S.playing = false; S.p = 1; player(); } }
		dotNow?.style.setProperty('--p', Math.min(100, S.p * 100).toFixed(1) + '%');
	}
	if (S.mode === '3d' && scene) {
		const drew = scene.tick(dt * (S.moving ? S.speed : 1), S.moving && (!reduce.matches || S.playing), real);
		if (drew && (scene.viewChanged || !placed)) placeLabels();
		again ||= drew;
	}
	if (again) wake();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
const seconds = st => Math.max(6.5, plain(st.t).split(' ').length * 0.34 + 2);

/* ---- story, track, step ---- */
$('.stories').innerHTML = STORIES.map((s, i) => '<button type="button" data-i="' + i + '" title="' + esc(s.n) + '"><i>' + (i + 1) + '</i>' + esc(s.s) + '</button>').join('');
$('.stories').onclick = e => { const b = e.target.closest('button'); if (b) pick(+b.dataset.i, 0, 0); };
let dotNow = null;
function pick(s, t, i, keep) { S.story = s; S.track = t; S.step = i; S.p = 0; if (!keep) { S.moving = !reduce.matches; } S.sel = null; $('#block').hidden = true; paper.reset(); if (scene) scene.follow = true; followed(); if (scene && S.mode === '3d') { scene.setTrack(story(), track()); scene.select(null); } panel(); stepped(); }
function go(i, auto) { const n = track().steps.length; i = Math.max(0, Math.min(n - 1, i)); if (i === S.step && !auto) { S.p = 0; } S.step = i; S.p = 0; if (!auto) { S.playing = false; S.moving = !reduce.matches; } stepped(); }
function stepped() {
	if (scene && S.mode === '3d') { scene.setStep(S.step, reduce.matches && !S.playing); lightLabels(); } else if (S.mode === 'flat') drawFlat();
	text(); player(); hash(); wake();
	document.querySelectorAll('.stories button').forEach((b, i) => b.setAttribute('aria-pressed', i === S.story));
	for (const q of ['.stories', '.tracks']) { const r = $(q), b = r?.querySelector('[aria-pressed="true"]'); if (b && r.scrollWidth > r.clientWidth) r.scrollLeft = b.offsetLeft - r.offsetLeft - (r.clientWidth - b.offsetWidth) / 2; }
	$('[data-nss]').hidden = story().id !== 'nss'; $('[data-mark]').hidden = !step().m; keep.length = 0;
}
function toggle() { if (S.playing) { S.playing = S.moving = false; } else { if (S.step === track().steps.length - 1 && S.p >= 1) { S.step = 0; S.p = 0; stepped(); } S.playing = S.moving = true; } flat.classList.toggle('moving', S.moving); player(); wake(); }
function player() {
	const n = track().steps.length, b = $('#b-play'); b.classList.toggle('playing', S.playing); b.setAttribute('aria-label', S.playing ? 'Pause' : 'Play'); b.querySelector('span').textContent = S.playing ? 'Pause' : 'Play';
	$('#b-prev').disabled = !S.step; $('#b-next').disabled = S.step === n - 1;
	const d = $('#dots'); if (d.childElementCount !== n) d.innerHTML = track().steps.map((_, i) => '<li><button type="button" data-i="' + i + '"></button></li>').join('');
	[...d.children].forEach((li, i) => { li.className = i < S.step ? 'done' : i === S.step ? 'done now' : ''; const x = li.firstChild; x.setAttribute('aria-label', 'Step ' + (i + 1) + ': ' + track().steps[i].h); x.title = track().steps[i].h; x.toggleAttribute('aria-current', i === S.step); x.style.removeProperty('--p'); });
	dotNow = S.playing ? d.children[S.step]?.firstChild : null; if (dotNow) dotNow.style.setProperty('--p', S.p * 100 + '%');
}
$('#dots').onclick = e => { const b = e.target.closest('button'); if (b) go(+b.dataset.i); };
$('#b-prev').onclick = () => go(S.step - 1); $('#b-next').onclick = () => go(S.step + 1); $('#b-play').onclick = toggle;
const SPEEDS = [0.5, 1, 2]; const speed = () => { S.speed = SPEEDS[(SPEEDS.indexOf(S.speed) + 1) % 3]; $('#b-speed').textContent = S.speed + 'x'; $('#b-speed').setAttribute('aria-label', 'Speed ' + S.speed); wake(); };
$('#b-speed').onclick = speed;
/* The same buttons and keys move and zoom both pictures. */
const three = () => S.mode === '3d';
const zoom = f => { three() ? scene?.zoom(f) : paper.zoom(f); wake(); }, move = (x, y) => { three() ? scene?.move(x, y) : paper.move(x, y); wake(); };
$('#b-follow').onclick = () => { if (!three()) paper.reset(); else if (scene) scene.follow = true; followed(); wake(); };
$('#b-in').onclick = () => zoom(0.8); $('#b-out').onclick = () => zoom(1.25);
$('#b-turn').onclick = () => { turns = !turns; if (scene) scene.turns = turns; $('#b-turn').setAttribute('aria-pressed', !turns); gl.classList.toggle('mv', !turns); how(); };
$('#b-flat').onclick = flip;
function flip() { if (!hasGL) return; S.mode = S.mode === '3d' ? 'flat' : '3d'; store.set('hiw-mode', S.mode); $('#note').hidden = true; showMode(); }
function followed() { $('#b-follow').setAttribute('aria-pressed', S.mode === '3d' ? !!scene?.follow : !paper.free); }
stage.addEventListener('free', () => { followed(); wake(); });

/* a tap on the model */
let down = null; const pt = e => { const r = gl.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
gl.addEventListener('pointerdown', e => { down = [...pt(e), performance.now()]; wake(); });
gl.addEventListener('pointerup', e => { const p = pt(e); if (down && Math.hypot(p[0] - down[0], p[1] - down[1]) < 7 && performance.now() - down[2] < 600) select(scene?.pick(...p) ?? null); down = null; wake(); });
gl.addEventListener('pointermove', e => { if (e.buttons) wake(); }); gl.addEventListener('wheel', wake, { passive: true });
/* The names lie above the model: a drag or a wheel that starts on one is for the model. */
const held = new Map();
labels.addEventListener('pointerdown', e => { held.set(e.pointerId, [e.clientX, e.clientY]); });
labels.addEventListener('pointermove', e => { const a = held.get(e.pointerId); if (!a || !e.buttons || Math.hypot(e.clientX - a[0], e.clientY - a[1]) < 5) return; held.delete(e.pointerId); const { pointerId, pointerType, isPrimary, buttons, clientX, clientY, ctrlKey, metaKey, shiftKey } = e; gl.dispatchEvent(new PointerEvent('pointerdown', { pointerId, pointerType, isPrimary, buttons, clientX, clientY, pageX: e.pageX, pageY: e.pageY, ctrlKey, metaKey, shiftKey, button: { 2: 2, 4: 1 }[buttons] || 0 })); });
for (const t of ['pointerup', 'pointercancel']) labels.addEventListener(t, e => held.delete(e.pointerId));
labels.addEventListener('wheel', e => { e.preventDefault(); gl.dispatchEvent(new WheelEvent('wheel', e)); }, { passive: false });

/* ---- text beside the model ---- */
function panel() {
	const st = story();
	$('#panel').innerHTML = '<h2>' + esc(st.n) + '</h2><p class="intro">' + rich(st.t) + '</p><div class="chips tracks" role="group" aria-label="Path">' + st.tracks.map((t, i) => '<button type="button" data-t="' + i + '" aria-pressed="' + (i === S.track) + '">' + esc(t.n) + '</button>').join('') + '</div><div class="step" id="step" aria-live="polite"></div><ol class="steps">' + track().steps.map((x, i) => '<li><button type="button" data-i="' + i + '">' + esc(x.h) + '</button></li>').join('') + '</ol><button type="button" class="more" id="more"></button><p class="fine" id="how"></p><p class="fine">Tap a block to see what it does. The drawing shows how the parts are connected, not where they are on the chip. The driver is in this <a href="' + PR + '">pull request</a>.</p>';
	$('#panel').scrollTop = 0; how();
}
$('#panel').onclick = e => {
	const b = e.target.closest('button'); if (!b) return;
	if (b.dataset.t) pick(S.story, +b.dataset.t, 0); else if (b.dataset.i) go(+b.dataset.i); else if (b.id === 'more') { const n = next(); pick(...n, 0); if (narrow.matches) scrollTo({ top: 0 }); }
};
const next = () => S.track < story().tracks.length - 1 ? [S.story, S.track + 1] : [(S.story + 1) % STORIES.length, 0];
function text() {
	const st = step(), n = track().steps.length, el = $('#step'); if (!el) return;
	el.innerHTML = '<div class="n">Step ' + (S.step + 1) + ' of ' + n + '</div><h3>' + esc(st.h) + '</h3><p class="t">' + rich(st.t) + '</p><p class="who ' + busiest(st) + '"><i></i>' + esc(whoText(st)) + '</p>' + (st.cmd ? cmd(st.cmd) : '') + (st.card ? CARDS[st.card] : '');
	document.querySelectorAll('.steps button').forEach((b, i) => b.toggleAttribute('aria-current', i === S.step));
	const [a, t] = next(); $('#more').textContent = a === S.story ? 'Next path: ' + story().tracks[t].n : 'Next story: ' + STORIES[a].s;
}
const cmd = c => '<div class="cmd"><code>' + esc(c) + '</code><button type="button" data-copy="' + esc(c) + '">Copy</button></div>';
const bits = (a, on) => '<span class="' + (on ? 'on' : '') + '">' + [...a].map(b => '<b>' + b + '</b>').join('') + '</span>';
const bar = (own, v, max, t) => '<div class="bl">' + esc(t) + '</div><div class="bar ' + (own ? 'own' : '') + '"><i style="width:' + (v / max * 80).toFixed(1) + '%"></i>' + v + ' %</div>';
const CARDS = {
	ecn: '<div class="pic">One byte in the IP header of a marked frame<div class="bits"><div>' + bits('101110') + '<small>DSCP: stays</small></div><div>' + bits('11', 1) + '<small>ECN: was 10</small></div></div></div>',
	dscp: '<div class="pic"><dl><dt>Voice</dt><dd>calls, games</dd><dt>Video</dt><dd>video calls and streams that are marked so</dd><dt>Best effort</dt><dd>everything without a mark</dd><dt>Bulk</dt><dd>backups that are marked so</dd></dl></div>',
	'load-down': '<div class="pic">Load of all four cores, download' + bar(0, 25.2, 26, 'OpenWrt main, 910 Mbit/s') + bar(1, 7.8, 26, 'new driver, 928 Mbit/s') + bar(0, 4.2, 26, 'experiment, 948 Mbit/s') + '</div>',
	'load-up': '<div class="pic">Load of all four cores, upload' + bar(0, 23.5, 26, 'OpenWrt main, 932 Mbit/s') + bar(1, 5.9, 26, 'new driver, 940 Mbit/s') + bar(0, 4.7, 26, 'experiment, 948 Mbit/s') + '</div>',
};
document.addEventListener('click', async e => { const b = e.target.closest('[data-copy]'); if (!b) return; try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; } catch { b.textContent = 'Select it'; } setTimeout(() => { b.textContent = 'Copy'; }, 1500); });

/* ---- a block ---- */
const IN_MAP = { mac: 'Ports (MAC)', parser: 'Parser and VLAN input', acl: 'Rules (ACL)', fdb: 'Bridge', flow: 'Routing and NAT', queues: 'Queue manager', sched: 'Scheduler and shapers', rx: 'Receive rings', tx: 'Transmit rings', fill: 'Fill rings', loop: 'TXDESC 6', tcl: 'TCL: transmit entrance', reo: 'REO: receive reorder', wbm: 'WBM: buffer manager', ce: 'Copy engines (CE)', nss: 'NSS cores: registers', wifi: 'Built-in Wi-Fi (WCSS)', ppe: 'PPE: the switch', edma: 'EDMA: the DMA engine', ddr: 'Memory (DDR)', pcsl: 'SerDes (UNIPHY)', pcsw: 'SerDes (UNIPHY)', pcie: 'PCIe slot 0' };
const card = $('#block'); let back = null;
function select(id) {
	S.sel = id && visible(story(), track()).has(id) ? id : null; scene?.select(S.sel); if (S.mode === 'flat') drawFlat(); else lightLabels(); wake();
	if (!S.sel) { if (!card.hidden) { card.hidden = true; back?.isConnected && back.focus(); } return; }
	if (card.hidden) back = document.activeElement;
	const b = BLOCKS[id], st = story(), k = st.id, uses = track().steps.map((x, i) => [...touched(x).keys()].map(blockOf).includes(id) ? i : -1).filter(i => i >= 0), c = b.c && (b.c[k] ?? (k === 'ds' ? null : b.c['*']));
	card.innerHTML = '<button type="button" class="x" aria-label="Close">×</button><h3>' + esc(b.nm?.[k] || b.n) + '</h3><p>' + rich(b.t) + '</p><h4>In this story</h4>' + (b.s?.[k] ? '<p>' + rich(b.s[k]) + '</p>' : '') +
		(uses.length ? '<div class="go">' + uses.map(i => '<button type="button" data-i="' + i + '"' + (i === S.step ? ' aria-current="true"' : '') + '>' + (i + 1) + '. ' + esc(track().steps[i].h) + '</button>').join('') + '</div>' : b.s?.[k] ? '' : '<p class="muted">It has nothing to do on this path.</p>') +
		(c ? '<h4>See it on the router</h4>' + cmd(c) : '') + (IN_MAP[id] && k !== 'ds' ? '<h4>In the register map</h4><div class="go"><button type="button" data-map="' + esc(IN_MAP[id]) + '">' + esc(IN_MAP[id]) + '</button></div>' : '');
	card.hidden = false; card.scrollTop = 0; card.querySelector('.x').focus({ preventScroll: true });
}
card.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.className === 'x') select(null); else if (b.dataset.i) { const id = S.sel; go(+b.dataset.i); select(id); } else if (b.dataset.map) { location.hash = 'map/' + encodeURIComponent(b.dataset.map); } };

/* ---- explained words ---- */
const pop = $('#pop'); let popFor = null;
function explain(b) { if (popFor === b || !b) { pop.hidden = true; popFor = null; return; } const [n, t] = WORDS[b.dataset.w]; pop.innerHTML = '<b>' + esc(n) + '</b>' + esc(t); pop.hidden = false; popFor = b; const r = b.getClientRects()[0], w = pop.offsetWidth, h = pop.offsetHeight; pop.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px'; pop.style.top = (r.bottom + 8 + h > innerHeight - 8 ? Math.max(8, r.top - h - 8) : r.bottom + 8) + 'px'; b.setAttribute('aria-describedby', 'pop'); }
document.addEventListener('click', e => { const b = e.target.closest('.term'); if (b) explain(b); else if (popFor) explain(null); });
document.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const b = e.target.closest?.('.term'); if (b && popFor !== b) { popFor = null; explain(b); } else if (!b && popFor && !pop.contains(e.target)) explain(null); });
document.addEventListener('focusin', e => { if (e.target.matches?.('.term:focus-visible') && popFor !== e.target) { popFor = null; explain(e.target); } });
addEventListener('scroll', () => popFor && explain(null), true);

/* ---- keys ---- */
addEventListener('keydown', e => {
	if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
	if (e.key === 'Escape') { if (popFor) explain(null); else if (S.sel) select(null); return; }
	if (S.view !== 'stories') return;
	const k = e.key; let used = true;
	if (k === ' ' && !e.target.closest('button, a, summary')) toggle();
	else if (e.shiftKey && k.startsWith('Arrow')) move({ ArrowLeft: 60, ArrowRight: -60 }[k] || 0, { ArrowUp: 60, ArrowDown: -60 }[k] || 0);
	else if (k === 'ArrowRight') go(S.step + 1); else if (k === 'ArrowLeft') go(S.step - 1);
	else if (/^[1-5]$/.test(k)) pick(+k - 1, 0, 0);
	else if (k === 'p' || k === 'k') toggle(); else if (k === 's') speed(); else if (k === 'f') flip(); else if (k === 't') $('#theme').click();
	else if (k === 'r') $('#b-follow').click(); else if (k === '+' || k === '=') $('#b-in').click(); else if (k === '-') $('#b-out').click();
	else if (k === 'm' && three()) $('#b-turn').click();
	else if ('wad'.includes(k) && three() && scene) { scene.turn({ a: -0.12, d: 0.12 }[k] || 0, { w: 0.08 }[k] || 0); wake(); }
	else used = false;
	if (used) e.preventDefault();
});

/* ---- numbers ---- */
const show = v => Array.isArray(v) ? v.join(' to ') : String(v), hi = v => Array.isArray(v) ? v[1] : v, lo = v => Array.isArray(v) ? v[0] : v;
function bars(own, v, max, unit, tip, note) { return '<div class="bar ' + (own ? 'own' : '') + '" title="' + esc(tip) + '"><i style="width:' + (hi(v) / max * 58).toFixed(1) + '%">' + (hi(v) !== lo(v) ? '<u style="width:' + ((hi(v) - lo(v)) / hi(v) * 100).toFixed(1) + '%"></u>' : '') + '</i>' + (Array.isArray(v) ? v.join(' to ') : v.toLocaleString('en-US')) + unit + (note ? ' <span class="muted">' + esc(note) + '</span>' : '') + '</div>'; }
const keys = (a, b) => '<ul class="legend"><li><i class="key"></i>' + a + '</li><li><i class="key own"></i>' + b + '</li></ul>';
const table = (head, rows) => '<div class="scroll"><table class="num"><thead><tr>' + head.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' + rows.map(r => '<tr>' + r.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
function numbers() {
	const wifi = NUM.wifi, mb = x => x ? show(x[0]) + ' Mbit/s' : '', cpu = x => x ? show(x[1]) + ' %' : 'not possible';
	return '<h2>Numbers</h2><p>Measured on a Xiaomi AX3600. They are all in the <a href="' + PR + '">pull request</a>. CPU is the load of all four Arm cores together. Less is better.</p>' +
	'<div class="card chart"><h3>Wi-Fi to a wired computer, and back</h3><p>One TCP transfer between a PC on the Wi-Fi and a wired computer with 1 Gbit/s. The speed is nearly the same, the load is not.</p>' + keys('OpenWrt main', 'New driver') + '<div class="rows">' + wifi.map(r => '<div class="row"><span>' + r.n + '</span><div class="bars">' + (r.main ? bars(0, r.main[1], 26, ' %', 'OpenWrt main: ' + cpu(r.main) + ' load at ' + mb(r.main), mb(r.main)) : '<div class="bar"><i style="width:0"></i><span class="muted">not possible with OpenWrt main</span></div>') + bars(1, r.own[1], 26, ' %', 'New driver: ' + cpu(r.own) + ' load at ' + mb(r.own), mb(r.own)) + '</div></div>').join('') + '</div><details><summary>Table</summary>' + table(['', 'OpenWrt main', 'CPU', 'New driver', 'CPU'], wifi.map(r => [r.n, r.main ? mb(r.main) : '', cpu(r.main), mb(r.own), cpu(r.own)])) + '</details><p>Medians of 3 runs, for the first two rows of the new driver of 6 runs over two boots. The last row is the range of all runs. The QCA9887 has one antenna.</p></div>' +
	'<div class="card chart"><h3>Shaping with cake</h3><p>PPPoE at 250 Mbit/s down and 100 up. The ping beside the transfers is the same in both cases. Only the load differs.</p>' + keys('cake in software', 'cake in the switch') + '<div class="rows">' + NUM.cake.map(r => '<div class="row"><span>' + r.n + '<br><span class="muted">' + r.note + '</span></span><div class="bars">' + bars(0, r.sw, 26, ' %', 'cake in software: ' + r.sw + ' %') + bars(1, r.hw, 26, ' %', 'cake in the switch: ' + r.hw + ' %') + '</div></div>').join('') + '</div><details><summary>Table</summary>' + table(['', 'In software', 'In the switch', ''], NUM.cake.map(r => [r.n, r.sw + ' %', r.hw + ' %', r.note])) + '</details><p>Median of 3 runs. In these runs the switch set 540 to 1,253 congestion marks and dropped 0 to 41 packets in 20 seconds.</p></div>' +
	'<div class="card chart"><h3>Without hardware offload</h3><p>What a packet costs when the Arm cores do the routing. PPPoE on a VLAN, to a server on the internet. CPU cycles for one packet, less is better.</p>' + keys('OpenWrt main', 'New driver') + '<div class="rows">' + NUM.soft.map(r => '<div class="row"><span>' + r.n + '</span><div class="bars">' + bars(0, r.main[2], 38000, '', 'OpenWrt main: ' + r.main[2].toLocaleString('en-US') + ' cycles') + bars(1, r.own[2], 38000, '', 'New driver: ' + r.own[2].toLocaleString('en-US') + ' cycles') + '</div></div>').join('') + '</div><details><summary>Table</summary>' + table(['', 'OpenWrt main', 'CPU', 'Cycles', 'New driver', 'CPU', 'Cycles'], NUM.soft.map(r => [r.n, r.main[0] + ' Mbit/s', r.main[1] + ' %', r.main[2].toLocaleString('en-US'), r.own[0] + ' Mbit/s', r.own[1] + ' %', r.own[2].toLocaleString('en-US')])) + '</details><p>Median of 3 runs. The <button type="button" class="term" data-w="flowtable">flowtable</button> is the short cut of Linux for known connections.</p></div>';
}

/* ---- everything as text ---- */
const ALL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
/* The wheel scrolls this page. With Ctrl it zooms the drawing under the pointer. */
function paperOf(d) {
	const sheet = d.querySelector('.sheet'), all = d.querySelector('[data-z="0"]'), p = panZoom(sheet, { wheel: e => e.ctrlKey || e.metaKey, touch: false, changed: f => { all.hidden = !f; sheet.classList.toggle('free', f); } });
	d.lastChild.onclick = e => { const b = e.target.closest('button'); if (b) +b.dataset.z ? p.zoom(+b.dataset.z) : p.reset(); };
	const b = sheet.firstChild.viewBox.baseVal; sheet.style.aspectRatio = b.width + '/' + b.height; new ResizeObserver(() => p.draw()).observe(sheet);
}
function prose() {
	const b = Object.entries(BLOCKS);
	return '<h2>The whole page as text</h2><p>The same stories, with one flat drawing for each path. Its buttons zoom it. ' + (coarse.matches ? 'Then a finger moves it.' : 'Drag to move it. Ctrl and the wheel zoom it too.') + '</p><ol class="toc">' + STORIES.map(s => '<li><a href="#text/' + s.id + '">' + esc(s.n) + '</a></li>').join('') + '<li><a href="#text/blocks">The blocks</a></li><li><a href="#text/words">Words</a></li></ol>' +
	STORIES.map((s, i) => '<h2 id="t-' + s.id + '">' + (i + 1) + '. ' + esc(s.n) + '</h2><p>' + rich(s.t) + '</p>' + s.tracks.map((t, j) => '<h3>' + esc(t.n) + '</h3><div class="draw"><div class="roll"><div class="sheet">' + drawing(s, t, null, { id: 'x' + i + '-' + j }) + '</div></div><div class="strip-btn"><button type="button" data-z="0.8" aria-label="Zoom in">+</button><button type="button" data-z="1.25" aria-label="Zoom out">−</button><button type="button" data-z="0" aria-label="Show all" hidden>' + ALL + '</button></div></div><ol>' + t.steps.map(x => '<li><b>' + esc(x.h) + '.</b> ' + esc(plain(x.t)) + ' <span class="muted">' + esc(whoText(x)) + '</span>' + (x.cmd ? '<br><code>' + esc(x.cmd) + '</code>' : '') + '</li>').join('') + '</ol>').join('')).join('') +
	'<h2 id="t-blocks">The blocks</h2><dl>' + b.map(([, x]) => '<dt>' + esc(x.n) + '</dt><dd>' + esc(plain(x.t)) + (x.c ? ' <code>' + esc(x.c.switchdev || x.c['*']) + '</code>' : '') + '</dd>').join('') + '</dl>' +
	'<h2 id="t-words">Words</h2><dl>' + Object.values(WORDS).sort((a, c) => a[0].localeCompare(c[0])).map(([n, t]) => '<dt>' + esc(n) + '</dt><dd>' + esc(t) + '</dd>').join('') + '</dl><p class="muted">The 3D view uses three.js, under the <a href="vendor/LICENSE">MIT licence</a>. This page loads nothing from other sites.</p>';
}

/* ---- which view ---- */
function hash() { if (S.view === 'stories') history.replaceState(null, '', '#' + story().id + '/' + track().id + '/' + (S.step + 1)); }
async function route() {
	const [a, b, c] = location.hash.slice(1).split('/').map(decodeURIComponent), v = ['map', 'numbers', 'text'].includes(a) ? a : 'stories'; S.view = v;
	for (const x of ['stories', 'map', 'numbers', 'text']) $('#v-' + x).hidden = x !== v;
	document.querySelectorAll('.tabs a').forEach(t => t.dataset.view === v ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current'));
	pop.hidden = true; popFor = null;
	if (v === 'stories') {
		const s = STORIES.findIndex(x => x.id === a), t = s < 0 ? -1 : STORIES[s].tracks.findIndex(x => x.id === b);
		if (s >= 0) { S.story = s; S.track = Math.max(0, t); S.step = Math.max(0, Math.min(track().steps.length - 1, (c | 0) - 1)); S.p = 0; }
		panel(); await showMode(); stepped(); followed();
	} else if (v === 'numbers') { if (!$('#v-numbers').firstChild) $('#v-numbers').innerHTML = numbers(); scrollTo(0, 0); }
	else if (v === 'text') { if (!$('#v-text').firstChild) { $('#v-text').innerHTML = prose(); $('#v-text').querySelectorAll('.draw').forEach(paperOf); } const h = b && document.getElementById('t-' + b); h ? h.scrollIntoView() : scrollTo(0, 0); }
	else { if (!map) { const m = await import('./map.js'); map = m.createMap($('#map'), () => reduce.matches); $('#map').addEventListener('open', e => history.replaceState(null, '', '#map/' + encodeURIComponent(e.detail))); } map.resize(); map.open(b && b !== '' ? b : 'IPQ8074', !b); if (!b) scrollTo(0, 0); }
}
addEventListener('hashchange', route);
reduce.addEventListener('change', () => { S.moving = !reduce.matches; if (reduce.matches) S.mode = 'flat'; route(); });
await route();
/* for the test and the preview picture */
window.howItWorks = { S, STORIES, go, pick, get scene() { return scene; }, wake };
