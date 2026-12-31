/* The register map: a strip that can be zoomed from 1.5 GB down to one register. */
import { MAP as RAW, SRC } from './regmap.js';

const M = RAW.map((r, i) => { const [f, l] = r[6].split(':'); return { i, p: r[0], n: r[1], a: r[2], s: r[3], u: r[4], t: r[5], src: SRC[f] + '#L' + l, own: r[7] & 1, tried: r[7] & 2, near: r[7] & 4, c: [] }; });
for (const e of M) { if (e.p !== null) M[e.p].c.push(e.i); e.d = e.p === null ? 0 : M[e.p].d + 1; }
export const byName = n => M.findIndex(e => e.n === n);
export const USERS = {
	h: 'Linux network drivers', w: 'Linux Wi-Fi drivers', f: 'Wi-Fi firmware and hardware', n: 'Firmware of the network cores', m: 'Several', 0: 'Nobody',
};
const hex = v => '0x' + v.toString(16).padStart(8, '0');
const size = s => s >= 1 << 20 ? +(s / (1 << 20)).toFixed(1) + ' MB' : s >= 1024 ? +(s / 1024).toFixed(1) + ' KB' : s + ' bytes';
export const range = e => hex(e.a) + ' – ' + hex(e.a + e.s - 1);
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

export function createMap(root, still) {
	root.innerHTML = '<div class="map-tools"><div class="chips" role="group" aria-label="What to list"><button data-f="in" aria-pressed="true">All blocks</button><button data-f="own">Rings of this driver</button><button data-f="tried">Used by the experiment</button><button data-f="none">Used by nobody</button></div>' +
		'<label class="find"><span class="sr">Find a name or an address</span><input type="search" placeholder="Name or address" autocomplete="off" spellcheck="false"></label></div>' +
		'<div class="map-bar"><nav class="crumbs" aria-label="Where you are"></nav><div class="strip-btn"><button data-z="0.5" aria-label="Zoom in">+</button><button data-z="2" aria-label="Zoom out">−</button></div></div>' +
		'<div class="strip"><canvas tabindex="0" role="application" aria-label="Address space. Arrow keys move, plus and minus zoom, Enter opens the block in the middle. The table below has the same blocks."></canvas></div>' +
		'<ul class="legend map-legend"></ul><div class="map-cols"><div class="map-info card" aria-live="polite"></div><div class="map-list"></div></div>';
	const cv = root.querySelector('canvas'), cx = cv.getContext('2d'), info = root.querySelector('.map-info'), list = root.querySelector('.map-list'), crumbs = root.querySelector('.crumbs');
	root.querySelector('.map-legend').innerHTML = ['h', 'w', 'f', 'n', 'm', '0'].map(k => [k, USERS[k]]).map(([k, v]) => '<li><i class="u u' + k + '"></i>' + v + '</li>').join('') + '<li><i class="u uo"></i>Ring of this driver</li><li><i class="u ut"></i>Used by the experiment of story 5</li>';
	let W = 0, H = 0, dpr = 1, v0 = M[0].a, v1 = M[0].a + M[0].s, sel = 0, focus = 0, filter = 'in', q = '', hov = -1, raf = 0, fly = null, lane = 46;
	const HEAD = 58, LANES = 5;
	let css = {};
	const readCss = () => { const s = getComputedStyle(document.documentElement); for (const k of ['fg', 'muted', 'line', 'card', 'bg', 'c-h', 'c-w', 'c-f', 'c-n', 'c-m', 'c-own', 'c-tried']) css[k] = s.getPropertyValue('--' + k).trim(); };

	const X = a => (a - v0) / (v1 - v0) * W;
	function draw() {
		raf = 0;
		if (!W) return;
		cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
		cx.textBaseline = 'middle'; cx.font = '12px system-ui, sans-serif';
		/* where in the whole space */
		cx.fillStyle = css['c-m']; cx.beginPath(); cx.roundRect(0, 4, W, 10, 5); cx.fill();
		for (const i of M[0].c) { const e = M[i], a = e.a / M[0].s * W, w = Math.max(2, e.s / M[0].s * W); cx.fillStyle = color(e); cx.fillRect(a, 5, w, 8); }
		const a0 = v0 / M[0].s * W, aw = Math.max(5, (v1 - v0) / M[0].s * W);
		cx.strokeStyle = css.fg; cx.lineWidth = 2; cx.beginPath(); cx.roundRect(Math.max(1, Math.min(W - aw - 1, a0 - (aw === 5 ? 2.5 : 0))), 1.5, aw - (aw > 5 ? 2 : 0), 15, 4); cx.stroke();
		/* scale */
		const step = 2 ** Math.ceil(Math.log2((v1 - v0) / (W / 110))); cx.lineWidth = 1; cx.textAlign = 'center';
		for (let a = Math.ceil(v0 / step) * step; a <= v1; a += step) { const x = X(a); cx.strokeStyle = css.line; cx.beginPath(); cx.moveTo(x + 0.5, 46); cx.lineTo(x + 0.5, H); cx.stroke(); cx.fillStyle = css.muted; if (x > 34 && x < W - 34) cx.fillText(hex(a), x, 34); }
		/* blocks */
		const last = new Array(LANES + 1).fill(-1);
		cx.textAlign = 'left';
		const walk = i => {
			const e = M[i], x = X(e.a), w = e.s / (v1 - v0) * W;
			if (x > W || x + w < 0) return;
			if (e.d) {
				const y = HEAD + (e.d - 1) * (lane + 5), ww = Math.max(w - (w > 5 ? 2 : 0), 2);
				if (w >= 1 || x - last[e.d] >= 1 || i === sel) {
					last[e.d] = x + ww;
					const L = Math.max(x, 0), R = Math.min(x + ww, W), rr = Math.min(5, ww / 2);
					cx.fillStyle = color(e); cx.beginPath(); cx.roundRect(x, y, ww, lane, rr);
					if (e.u === '0') { cx.strokeStyle = css.muted; cx.setLineDash([3, 3]); cx.lineWidth = 1; if (ww > 4) { cx.fillStyle = css.card; cx.fill(); cx.stroke(); } else { cx.fillStyle = css.muted; cx.fill(); } cx.setLineDash([]); } else cx.fill();
					if (e.own && ww > 3) { cx.fillStyle = css['c-own']; cx.fillRect(x + 1, y + lane - 5, ww - 2, 4); }
					if (e.tried && ww > 3) { cx.fillStyle = css['c-tried']; cx.fillRect(x + 1, y + 1, ww - 2, 4); }
					if (i === sel || i === hov) { cx.strokeStyle = css.fg; cx.lineWidth = i === sel ? 2.5 : 1.5; cx.beginPath(); cx.roundRect(x, y, ww, lane, rr); cx.stroke(); }
					const room = R - L - 10;
					if (room > 8) { cx.fillStyle = { h: '#fff', w: '#191919', n: '#191919', f: '#191919' }[e.u] || css.fg; let t = e.n; if (cx.measureText(t).width > room) { const up = M[e.p].n + ' '; t = e.n.startsWith(up) ? e.n.slice(up.length) : e.n.replace(/^(TXDESC|RXDESC|RXFILL|TXCMPL|Core|uniphy) ?/, ''); if (t === e.n) t = e.n.split(/[ :(]/)[0]; else if (cx.measureText(t).width > room) t = { source: 'src', destination: 'dst' }[t] || t.slice(0, 3); } if (cx.measureText(t).width <= room) cx.fillText(t, L + 5, y + lane / 2 + 0.5); }
				}
			}
			if (w > 6 && e.d < LANES) for (const c of e.c) walk(c);
		};
		walk(0);
	}
	const color = e => css['c-' + (e.u === '0' ? 'm' : e.u)];
	const ask = () => { if (!raf) raf = requestAnimationFrame(draw); };

	/* van Wijk and Nuij: a flight that zooms out for a long way */
	function flyTo(a, b, now) {
		const w1 = b - a, m = w1 * 0.04; a = Math.max(0, a - m); b = Math.min(M[0].s, b + m);
		if (now || still()) { v0 = a; v1 = b; fly = null; ask(); return; }
		const u0 = (v0 + v1) / 2, W0 = v1 - v0, u1 = (a + b) / 2, W1 = b - a, rho = 1.35, du = Math.abs(u1 - u0); let S, at;
		if (du / W0 < 1e-6) { S = Math.log(W1 / W0) / rho; const k = Math.sign(S) || 1; S = Math.abs(S); at = s => [u0, W0 * Math.exp(k * rho * s)]; }
		else { const b0 = (W1 * W1 - W0 * W0 + rho ** 4 * du * du) / (2 * W0 * rho * rho * du), b1 = (W1 * W1 - W0 * W0 - rho ** 4 * du * du) / (2 * W1 * rho * rho * du), r0 = -Math.asinh(b0), r1 = -Math.asinh(b1); S = (r1 - r0) / rho;
			at = s => { const c = Math.cosh(r0), u = W0 / (rho * rho) * (c * Math.tanh(rho * s + r0) - Math.sinh(r0)); return [u0 + (u1 - u0) * (u / du), W0 * c / Math.cosh(rho * s + r0)]; }; }
		if (!isFinite(S) || S === 0) { v0 = a; v1 = b; fly = null; ask(); return; }
		const T = Math.min(1500, 260 + Math.abs(S) * 170), t0 = performance.now(), me = fly = {};
		const go = t => { if (fly !== me) return; let k = Math.min(1, (t - t0) / T); k = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2; if (k >= 1) { v0 = a; v1 = b; fly = null; } else { const [u, w] = at(k * S); v0 = u - w / 2; v1 = u + w / 2; } draw(); if (fly) requestAnimationFrame(go); };
		requestAnimationFrame(go);
	}
	const span = i => { const e = M[i]; if (!e.c.length) { const p = M[e.p ?? 0], pad = e.s * (e.s < 64 ? 3 : 1.2); return [Math.max(p.a, e.a - pad), Math.min(p.a + p.s, e.a + e.s + pad)]; } const c = e.c.map(k => M[k]); return i && e.d > 1 ? [Math.min(...c.map(k => k.a)), Math.max(...c.map(k => k.a + k.s))] : [e.a, e.a + e.s]; };

	function open(i, now) {
		sel = i; focus = M[i].c.length ? i : M[i].p ?? 0; flyTo(...span(i), now); show(); root.dispatchEvent(new CustomEvent('open', { detail: M[i].n }));
	}
	function show() {
		const path = []; for (let i = focus; i !== null; i = M[i].p) path.unshift(i);
		crumbs.innerHTML = path.map(i => '<button data-i="' + i + '"' + (i === focus ? ' aria-current="true"' : '') + '>' + esc(M[i].n) + '</button>').join('<span>›</span>');
		const e = M[sel];
		info.innerHTML = '<h3>' + esc(e.n) + '</h3><p class="mono">' + range(e) + '<br><span class="muted">' + size(e.s) + '</span></p><p>' + esc(e.t) + '</p><p><i class="u u' + e.u + '"></i>Used by: ' + USERS[e.u] + '</p>' + (e.own ? '<p><i class="u uo"></i>A ring that this driver uses</p>' : '') + (e.tried ? '<p><i class="u ut"></i>Used by the experiment of story 5</p>' : '') +
			'<p><a href="' + e.src + '" target="_blank" rel="noopener">Open the source</a></p>';
		const hit = e => { if (q) { const n = /^0x[0-9a-f]+$/i.test(q) ? +q : NaN; return isNaN(n) ? e.n.toLowerCase().includes(q) : e.d > 0 && n >= e.a && n < e.a + e.s; } return filter === 'own' ? e.own && e.s > 4 : filter === 'tried' ? e.tried || e.near : filter === 'none' ? e.u === '0' && e.s > 4 : e.p === focus; };
		const rows = M.filter(hit).slice(0, 120);
		list.innerHTML = rows.length ? '<table><thead><tr><th>Name</th><th>Address</th><th>Used by</th><th class="wide">What it is</th><th><span class="sr">Source</span></th></tr></thead><tbody>' + rows.map(e => '<tr' + (e.i === sel ? ' class="on"' : '') + '><td><button data-i="' + e.i + '">' + esc(e.n) + '</button></td><td class="mono">' + hex(e.a) + '<br><span class="muted">' + size(e.s) + '</span></td><td><i class="u u' + e.u + '" title="' + USERS[e.u] + '"></i><span>' + USERS[e.u] + '</span></td><td class="wide">' + esc(e.t) + '</td><td><a href="' + e.src + '" target="_blank" rel="noopener" aria-label="Source of ' + esc(e.n) + '">source</a></td></tr>').join('') + '</tbody></table>' : '<p class="muted">Nothing found.</p>';
	}

	/* pointer, wheel, keys */
	function under(x, y) {
		const d = Math.floor((y - HEAD) / (lane + 5)) + 1; if (y < HEAD || d < 1) return -1; let best = -1, bw = 1e9;
		const go = i => { const e = M[i], a = X(e.a), w = Math.max(3, e.s / (v1 - v0) * W); if (x < a - 3 || x > a + w + 3) return; if (e.d === d) { const off = x < a ? a - x : x > a + w ? x - a - w : 0; if (off < bw) { bw = off; best = i; } } if (e.d < d && e.s / (v1 - v0) * W > 6) for (const c of e.c) go(c); };
		go(0); return best;
	}
	const clamp = () => { const full = M[0].s; let w = Math.min(full, Math.max(24, v1 - v0)); let c = (v0 + v1) / 2; v0 = Math.max(0, Math.min(full - w, c - w / 2)); v1 = v0 + w; };
	function zoom(f, x = W / 2) { fly = null; const a = v0 + x / W * (v1 - v0); v0 = a - (a - v0) * f; v1 = a + (v1 - a) * f; clamp(); ask(); }
	const ptr = new Map(); let moved = 0, pinch = 0;
	const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
	cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, at(e)); moved = 0; fly = null; if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.abs(a[0] - b[0]); } });
	cv.addEventListener('pointermove', e => {
		const p = at(e), o = ptr.get(e.pointerId);
		if (!o) { const h = under(...p); if (h !== hov) { hov = h; cv.style.cursor = h < 0 ? 'grab' : 'pointer'; cv.title = h < 0 ? '' : M[h].n; ask(); } return; }
		moved += Math.abs(p[0] - o[0]) + Math.abs(p[1] - o[1]); ptr.set(e.pointerId, p);
		if (ptr.size === 1) { const d = (p[0] - o[0]) / W * (v1 - v0); v0 -= d; v1 -= d; clamp(); ask(); }
		else if (ptr.size === 2) { const [a, b] = [...ptr.values()], now = Math.max(20, Math.abs(a[0] - b[0])); if (pinch) zoom(pinch / now, (a[0] + b[0]) / 2); pinch = now; }
	});
	const up = e => { const p = ptr.get(e.pointerId); ptr.delete(e.pointerId); if (p && moved < 6 && e.type === 'pointerup') { const i = under(...p); if (i >= 0) open(i); } };
	cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { if (hov >= 0) { hov = -1; ask(); } });
	cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.006), at(e)[0]); }, { passive: false });
	cv.addEventListener('keydown', e => { const w = v1 - v0; if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { fly = null; const d = w * 0.15 * (e.key === 'ArrowLeft' ? -1 : 1); v0 += d; v1 += d; clamp(); ask(); } else if (e.key === '+' || e.key === '=') zoom(0.6); else if (e.key === '-') zoom(1.6); else if (e.key === 'Enter') { let b = -1; for (let y = HEAD + 5; y < H; y += lane + 5) { const i = under(W / 2, y); if (i > 0) b = i; } if (b > 0) open(b); } else if (e.key === 'Escape' || e.key === 'Backspace') open(M[focus].p ?? 0); else return; e.preventDefault(); e.stopPropagation(); });
	root.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.z) zoom(+b.dataset.z); else if (b.dataset.i) { q = ''; root.querySelector('input').value = ''; if (crumbs.contains(b)) setFilter('in'); open(+b.dataset.i); if (list.contains(b) === false && crumbs.contains(b)) crumbs.querySelector('[aria-current]')?.focus(); } else if (b.dataset.f) { q = ''; root.querySelector('input').value = ''; setFilter(b.dataset.f); show(); } });
	const setFilter = f => { filter = f; root.querySelectorAll('[data-f]').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === f)); };
	root.querySelector('input').addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); show(); });

	function resize() { const r = cv.parentElement.clientWidth; if (!r) return; W = r; lane = W < 600 ? 40 : 46; H = HEAD + LANES * (lane + 5) + 2; dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.height = H + 'px'; readCss(); draw(); }
	new ResizeObserver(resize).observe(cv.parentElement);
	show();
	return { open: (n, now) => { const i = byName(n); if (i >= 0) { setFilter('in'); open(i, now); } }, theme() { readCss(); ask(); }, resize };
}
