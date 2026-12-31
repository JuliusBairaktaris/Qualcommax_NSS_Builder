/* The same model as a flat drawing. */
import { BLOCKS } from './data.js';
import { CE_X, LANE, SOFT, baseId, blockOf, touched, visible } from './paths.js';

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const TRAY = id => ['tray', 'cores', 'nss'].includes(BLOCKS[id].k);
/* A path runs over these and under all others, so that no line crosses a name. */
const OPEN = id => TRAY(id) || BLOCKS[id].k === 'step' || id === 'ce';

/* Where the drawing needs other places or sizes than the model. tx: middle of the name, fs: its size. */
const BAR = { z: -2, d: 21.8 }, LEFT = { x: -11.2, w: 4.2 }, RIGHT = { x: -6.5, w: 4.2 }, RING = { w: 4.6, d: 4.6 }, SMALL = { x: 9.9, w: 3.1, d: 3.1 };
const FLAT = {
	nas: { z: -13 }, phyl: { d: 12.4 }, pcsl: { x: -19.2, w: 1.6 }, pcsw: { x: -19.2, w: 1.6, d: 4.4 },
	ppe: { x: -8.9, w: 15.6 }, mac: { x: -15.6, w: 1.5, ...BAR }, vp: { x: -2, w: 1.3, ...BAR },
	parser: { ...LEFT, z: -10.2 }, acl: { ...RIGHT, z: -10.2 }, fdb: { ...LEFT, z: -5 }, flow: { ...RIGHT, z: -5, fs: 0.84 }, queues: { x: -8.85, w: 8.9, z: 1 }, sched: { x: -8.85, w: 8.9, z: 6.6 },
	edma: { tx: 2.75, fs: 0.84 }, rx: { ...RING, z: -10.4 }, tx: { ...RING, z: -5.2 }, fill: { ...RING, z: 0, fs: 0.8 }, loop: { ...RING, z: 5.4 },
	p2t: { x: -0.7, z: 13.35, w: 3.8, d: 3.8, fs: 0.8 }, r2p: { x: 10, z: 13.35, w: 3.8, d: 3.8, fs: 0.8 }, pcie: { z: 12, d: 3.4, fs: 0.8 },
	arm: { tx: 15.9 }, drv: { tx: 15.9 }, m80211: { tx: 15.9 }, stack: { tx: 15.9 },
	wifi: { z: 1.85, d: 15.5 }, tcl: { ...SMALL, z: -3.9 }, wbm: { ...SMALL, z: -0.35 }, reo: { ...SMALL, z: 3.2 }, wtx: { x: 15, w: 4.3, fs: 0.78 }, wrx: { x: 15, w: 4.3, fs: 0.78 }, radio: { x: 19.55, w: 2 }, phone: { w: 4.6, d: 3.6 },
};
const place = id => ({ ...BLOCKS[id], ...FLAT[id] });

function wrapText(t, w, size) {
	const max = Math.max(4, w / (size * 0.54)), lines = [''];
	for (const word of t.split(' ')) { const l = lines[lines.length - 1]; if (l && (l + ' ' + word).length > max) lines.push(word); else lines[lines.length - 1] = l ? l + ' ' + word : word; }
	return lines;
}

/* Free lanes between the blocks. Up to side they are places from left to right, then from top to bottom. */
const WAY = { gap: 6.85, inner: 6.05, left: 0.25, data: 7.6, rings: 7.75, send: 12.1, side: -0.7, memory: -16.05, top: -12.4, cores: -8.3, row: -8, cross: -7.8, over: -6.55, ce: 4.6, engine: 4.6, card: 8.6, under: 9.95, low: 15.5 };
const RINGS = ['rx', 'tx', 'fill', 'loop'], WIFI = ['tcl', 'wbm', 'reo'], SWITCH = ['flow', 'queues', 'sched'];
/* The way from a to b, both given as [id, x, z]. null: straight, or see the other direction. */
function lanes([a, ax, az], [b, bx, bz]) {
	const W = WAY, is = (l, id) => l.includes(id), A = [ax, az], B = [bx, bz];
	if (SOFT.has(a) && !SOFT.has(b)) {
		const out = [A, [ax, W.cores], [W.gap, W.cores]];
		if (is(RINGS, b)) return [...out, [W.gap, b === 'rx' ? W.cores : bz - 2], B];
		if (is(SWITCH, b)) return [...out, [W.gap, W.cross], [W.side, W.cross], [W.side, bz], B];
		if (b === 'nss') return [...out, [W.gap, W.under], [bx, W.under], B];
		if (b === 'pcie') return [...out, [W.gap, W.card], [bx, W.card], B];
		if (b === 'p2t') return [...out, [W.gap, bz], B];
		if (b === 'tcl') return [A, [ax, W.over], B];
		if (is(WIFI, b)) return [A, [ax, W.over], [W.rings, W.over], [W.rings, bz - 2.1], B];
	}
	if (a === 'ddr') {
		if (b === 'edma') return [[W.inner, az], [W.inner, bz], B];
		if (is(RINGS, b) && b !== 'rx') return [[W.left, az], [W.left, bz - 2.4], B];
		if (b === 'wtx') return [[W.data, az], [W.data, W.over], [bx, W.over], B];
		if (b === 'wrx') return [[W.data, az], [W.data, W.over], [W.send, W.over], [W.send, bz - 0.8], [bx, bz - 0.8]];
		if (b === 'pcie') return [[W.gap, az], [W.gap, W.card], [bx, W.card], B];
		if (b === 'ce') return [[7.85, az], [7.85, -6.75], [18.08, -6.75], [18.08, W.ce], [bx, W.ce], B];
	}
	if (b === 'ddr' && is(RINGS, a) && a !== 'rx') return [A, [W.inner, az - 2.4], [W.inner, bz]];
	if (a === 'lut' && b === 'ce') return [A, [ax, W.memory], [7.4, W.memory], [7.4, -6.3], [17.6, -6.3], [17.6, W.ce], [bx, W.ce], B];
	if (a === 'nss') {
		if (is(RINGS, b)) { const x = b === 'rx' ? W.gap : W.inner; return [A, [x, az], [x, bz + (b === 'rx' ? 2 : 2.4)], B]; }
		if (is(WIFI, b)) return [A, [ax, W.under], [W.rings, W.under], [W.rings, bz + 2.1], B];
	}
	if (a === 'ce') {
		if (is(RINGS, b)) return [A, [ax, W.under], [W.gap, W.under], [W.gap, bz + 2], B];
		if (is(WIFI, b)) return [A, [ax, W.ce], [W.send, W.ce], [W.send, Math.min(W.ce, bz + 1.7)], B];
	}
	if (a === 'edma') {
		if (b === 'vp') return [A, [bx, az]];
		if (b === 'p2t') return [A, [ax, az + 2], [bx, az + 2], B];
		if (b === 'r2p') return [A, [bx, az], B];
	}
	if (a === 'parser' && b === 'vp') return [A, [ax, W.top], [bx, W.top]];
	if (a === 'parser' && b === 'flow' || a === 'acl' && b === 'fdb') return [A, [ax, W.row], [bx, W.row], B];
	if (a === 'wtx' && b === 'wbm') return [[ax - 1.4, az + 0.8], B];
	if (a === 'p2t' && b === 'pcie') return [A, [ax, W.low], [bx, W.low], B];
	if (a === 'peer' && b === 'ant') return [A, [bx + 1, az], [bx + 1, bz]];
	return null;
}

/* Two blocks side by side: a straight line where both have an edge. shift: with a line in each direction, both make room. */
function straight(a, b, shift) {
	const p = place(blockOf(a[0])), q = place(blockOf(b[0]));
	const mid = (c, s) => { const lo = Math.max(p[c] - p[s] / 2, q[c] - q[s] / 2) + 0.5, hi = Math.min(p[c] + p[s] / 2, q[c] + q[s] / 2) - 0.5; return lo > hi ? null : Math.max(lo, Math.min(hi, (p[s] < q[s] ? p : q)[c])); };
	const z = mid('z', 'd'), x = mid('x', 'w');
	if (z !== null) { const o = z + (shift ? Math.sign(a[1] - b[1]) * 0.6 : 0); return [[a[1], o], [b[1], o]]; }
	if (x !== null) { const o = x + (shift ? Math.sign(a[2] - b[2]) * 0.6 : 0); return [[o, a[2]], [o, b[2]]]; }
	return [[a[1], a[2]], [b[1], b[2]]];
}

const pairs = route => { const n = route.split(' '); return n.slice(1).map((k, i) => baseId(n[i]) + ' ' + baseId(k)); };
/* The corners of a route. all: the pairs of blocks that all routes of the drawing connect. */
function pointsOf(route, all) {
	const at = route.split(' ').map(s => {
		const id = baseId(s), side = /[-+]$/.exec(s)?.[0];
		if (/^ce1/.test(id)) return ['ce', CE_X(+id.slice(2)), BLOCKS.ce.z];
		const b = place(id), z = { arm: WAY.cores, nss: b.z + (side === '-' ? -1.1 : 0.1), edma: WAY.engine }[id] ?? b.z;
		return [id, b.x + (side ? SOFT.has(id) ? LANE[side] : side === '-' ? -1.8 : 1.8 : 0), z];
	});
	const out = [];
	for (let i = 1; i < at.length; i++) {
		const a = at[i - 1], b = at[i];
		if (SOFT.has(a[0]) && SOFT.has(b[0])) out.push([a[1], a[2]], [b[1], b[2]]);
		else out.push(...(lanes(a, b) || lanes(b, a)?.reverse() || straight(a, b, all.has(b[0] + ' ' + a[0]))));
	}
	return out.filter((p, i) => !i || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 0.01);
}

/* The line through these points, with round corners. */
function lineOf(p) {
	let d = 'M' + p[0][0].toFixed(2) + ' ' + p[0][1].toFixed(2);
	for (let i = 1; i < p.length; i++) {
		const a = p[i - 1], b = p[i], c = p[i + 1], f = v => v.toFixed(2);
		if (!c) { d += 'L' + f(b[0]) + ' ' + f(b[1]); break; }
		const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]), r = Math.min(0.6, l1 / 2, l2 / 2);
		d += 'L' + f(b[0] + (a[0] - b[0]) / l1 * r) + ' ' + f(b[1] + (a[1] - b[1]) / l1 * r) + 'Q' + f(b[0]) + ' ' + f(b[1]) + ' ' + f(b[0] + (c[0] - b[0]) / l2 * r) + ' ' + f(b[1] + (c[1] - b[1]) / l2 * r);
	}
	return d;
}

/* The last corner, moved back so that the arrow ends at the edge of its block. */
function toEdge(p, q, id) {
	if (SOFT.has(id) || id === 'nss') return p;
	const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), b = place(blockOf(id)), m = 0.5; let k;
	if (/^ce1/.test(id)) k = (0.4 + m) / l;
	else if (b.k === 'ring') k = (b.w / 2 + m) / l;
	else { const t = []; if (dx) t.push((b.x + Math.sign(dx) * (b.w / 2 + m) - p[0]) / dx); if (dz) t.push((b.z + Math.sign(dz) * (b.d / 2 + m) - p[1]) / dz); k = Math.min(...t); }
	return k > 0 && k < 1 ? [p[0] + k * dx, p[1] + k * dz] : p;
}

/* All blocks and lines of these steps. */
function boxOf(steps) {
	const b = [1e9, 1e9, -1e9, -1e9];
	for (const st of steps) for (const id of touched(st).keys()) { const q = place(blockOf(id)); b[0] = Math.min(b[0], q.x - q.w / 2); b[1] = Math.min(b[1], q.z - q.d / 2); b[2] = Math.max(b[2], q.x + q.w / 2); b[3] = Math.max(b[3], q.z + q.d / 2); }
	const all = new Set(steps.flatMap(st => st.p.flatMap(([route]) => pairs(route))));
	for (const st of steps) for (const [route] of st.p) for (const [x, z] of pointsOf(route, all)) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); }
	return b;
}

/* step null: all steps of the track at once. near: show only the part of this step. */
export function drawing(story, track, step, { near = false, sel = null, id = 'f' } = {}) {
	const vis = visible(story, track), dim = new Set(story.dim || []), steps = step === null ? track.steps : [track.steps[step]];
	const lit = new Map(); for (const st of steps) for (const [k, w] of touched(st)) if (!lit.has(k) || (w === 'a') || (w === 'n' && lit.get(k) === 'h')) lit.set(k, w);
	let b = boxOf(near ? steps : track.steps);
	const min = near ? 17 : 40, cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2;
	if (b[2] - b[0] < min) { b[0] = cx - min / 2; b[2] = cx + min / 2; }
	if (b[3] - b[1] < min * 0.62) { b[1] = cz - min * 0.31; b[3] = cz + min * 0.31; }
	b = [b[0] - 1.6, b[1] - 1.8, b[2] + 1.6, b[3] + 1.8];
	const o = [], over = [], names = [];
	o.push('<rect class="s-board" x="-33.5" y="-21.6" width="68" height="40.4" rx="1"/><rect class="s-soc" x="-20.6" y="-15.5" width="42.2" height="31.4" rx="0.7"/>');
	const order = [...vis].sort((p, q) => (TRAY(p) ? 0 : 1) - (TRAY(q) ? 0 : 1));
	for (const k of order) {
		const q = place(k), w = lit.get(k), tray = TRAY(k), cl = ['s-b', tray ? 's-tray' : '', w ? 's-' + w : '', dim.has(k) && !w ? 's-dim' : '', sel === k ? 's-sel' : ''].join(' ');
		const name = q.nm?.[story.id] || q.n, to = OPEN(k) ? o : over;
		to.push('<g class="' + cl + '" data-id="' + k + '"><title>' + esc(name) + '</title><rect x="' + (q.x - q.w / 2) + '" y="' + (q.z - q.d / 2) + '" width="' + q.w + '" height="' + q.d + '" rx="' + (q.k === 'ring' ? Math.min(q.w, q.d) / 2 : 0.4) + '"/>');
		if (q.k === 'ring') to.push('<circle class="s-ring" cx="' + q.x + '" cy="' + q.z + '" r="' + (q.w / 2 - 0.45) + '"/>');
		if (k === 'ce') for (let i = 0; i < 12; i++) to.push('<circle class="s-ce ' + (lit.has('ce' + i) ? 's-on' : '') + '" cx="' + CE_X(i) + '" cy="' + q.z + '" r="0.36"/>');
		if (q.k === 'queues') for (let i = 0; i < 8; i++) to.push('<line class="s-q" x1="' + (q.x - 3.9 + i * 1.11) + '" x2="' + (q.x - 3.9 + i * 1.11) + '" y1="' + (q.z + 0.5) + '" y2="' + (q.z + 1.9) + '"/>');
		const tc = w ? ' s-tl' : dim.has(k) ? ' s-dim' : '', size = q.fs ?? 0.92, T = (x, y, l, more = q.fs ? ' style="font-size:' + q.fs + 'px"' : '') => names.push('<text class="s-t' + (tray ? ' s-tt' : '') + tc + '" x="' + x + '" y="' + y.toFixed(2) + '"' + more + '>' + esc(l) + '</text>');
		if (tray) { const l = wrapText(name, q.w + 1.5, 0.92); l.forEach((t, i) => T(q.tx ?? q.x, q.z + q.d / 2 - 0.55 - (l.length - 1 - i) * 1.05, t)); }
		else if (k === 'ce') T(q.x, q.z + 1.4, name);
		else if (q.d > q.w * 1.7) T(0, 0.33, name, ' transform="translate(' + q.x + ' ' + q.z + ') rotate(-90)"');
		else { const l = wrapText(name, q.w - (q.k === 'ring' ? 0.4 : 0), size), cy = k === 'queues' ? q.z - 0.9 : q.z; l.forEach((t, i) => T(q.tx ?? q.x, cy + 0.33 + (i - (l.length - 1) / 2) * 1.05, t)); }
		to.push('</g>');
	}
	const all = new Set(steps.flatMap(st => st.p.flatMap(([route]) => pairs(route))));
	for (const st of steps) for (const [route, what, who] of st.p) {
		const p = pointsOf(route, all), n = p.length - 1;
		p[n] = toEdge(p[n], p[n - 1], baseId(route.split(' ').at(-1)));
		o.push('<path class="s-p s-p' + who + ' s-w' + what + '" d="' + lineOf(p) + '" marker-end="url(#' + id + '-' + who + ')"/>');
	}
	const heads = ['h', 'a', 'n'].map(w => '<marker id="' + id + '-' + w + '" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="1.5" markerHeight="1.5" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path class="s-m' + w + '" d="M0 0 10 5 0 10z"/></marker>').join('');
	const label = story.n + ', ' + track.n + (step === null ? '' : ', step ' + (step + 1) + ': ' + track.steps[step].h);
	return '<svg class="flat" role="img" aria-label="' + esc(label) + '" viewBox="' + [b[0], b[1], b[2] - b[0], b[3] - b[1]].map(v => v.toFixed(2)).join(' ') + '"><defs>' + heads + '</defs>' + o.join('') + over.join('') + names.join('') + '</svg>';
}
