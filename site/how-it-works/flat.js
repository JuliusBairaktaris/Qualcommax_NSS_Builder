/* The same model as a flat drawing. */
import { BLOCKS } from './data.js';
import { CE_X, baseId, blockOf, touched, visible } from './paths.js';

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const place = id => { const b = BLOCKS[id]; return { ...b, ...(b.f || {}) }; };
/* Where the flat drawing needs other places than the model. */
BLOCKS.lut.f ||= { x: -6.6, w: 3.8 };
BLOCKS.wifi.f ||= { z: BLOCKS.wifi.z + 0.65, d: BLOCKS.wifi.d + 1.3 };
BLOCKS.phone.f ||= { w: 4.6, d: 3.6 };
BLOCKS.ddr.f ||= { x: 1.2, w: 9.8 };

function wrapText(t, w, size) {
	const max = Math.max(4, w / (size * 0.54)), lines = [''];
	for (const word of t.split(' ')) { const l = lines[lines.length - 1]; if (l && (l + ' ' + word).length > max) lines.push(word); else lines[lines.length - 1] = l ? l + ' ' + word : word; }
	return lines;
}

function pointsOf(route) {
	const names = route.split(' ');
	return names.map((s, i) => {
		const id = baseId(s), side = s.endsWith('-') ? -1 : s.endsWith('+') ? 1 : 0;
		if (/^ce1/.test(id)) return [CE_X(+id.slice(2)), BLOCKS.ce.z];
		const b = place(id); let x = b.x, z = b.z;
		if (side) x += side * (b.k === 'plate' || b.k === 'cores' ? 2.6 : 1.8);
		if (id === 'mac' || id === 'vp') {
			const nb = [names[i - 1], names[i + 1]].filter(Boolean).map(baseId).map(k => place(blockOf(k)));
			if (nb.length) z = Math.max(-10, Math.min(7, nb.reduce((a, q) => a + q.z, 0) / nb.length));
		}
		if (id === 'edma') z = 3.4;
		return [x, z];
	});
}

/* A path begins and ends at the edge of a block, not on its name. */
function toEdge(p, q, id) {
	if (/^ce1/.test(id)) return p;
	const b = place(id), dx = q[0] - p[0], dz = q[1] - p[1], t = [];
	if (dx) t.push((b.x + Math.sign(dx) * (b.w / 2 + 0.5) - p[0]) / dx);
	if (dz) t.push((b.z + Math.sign(dz) * (b.d / 2 + 0.5) - p[1]) / dz);
	const k = Math.min(...t);
	return k > 0 && k < 0.95 ? [p[0] + k * dx, p[1] + k * dz] : p;
}

function boxOf(steps) {
	const b = [1e9, 1e9, -1e9, -1e9];
	for (const st of steps) for (const id of touched(st).keys()) { const q = place(blockOf(id)); b[0] = Math.min(b[0], q.x - q.w / 2); b[1] = Math.min(b[1], q.z - q.d / 2); b[2] = Math.max(b[2], q.x + q.w / 2); b[3] = Math.max(b[3], q.z + q.d / 2); }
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
	const o = [], names = [];
	o.push('<rect class="s-board" x="-33.5" y="-21.6" width="68" height="40.4" rx="1"/><rect class="s-soc" x="-19.4" y="-15.5" width="41" height="31.4" rx="0.7"/>');
	if (vis.has('stack')) o.push('<rect class="s-soft" x="7.6" y="-28" width="9.6" height="12" rx="0.6"/><text class="s-cap" x="12.4" y="-26.85">On the Arm cores</text>');
	const order = [...vis].sort((p, q) => (BLOCKS[p].k === 'tray' ? 0 : 1) - (BLOCKS[q].k === 'tray' ? 0 : 1));
	for (const k of order) {
		const q = place(k), w = lit.get(k), tray = q.k === 'tray', cl = ['s-b', tray ? 's-tray' : '', w ? 's-' + w : '', dim.has(k) && !w ? 's-dim' : '', sel === k ? 's-sel' : ''].join(' ');
		const name = q.nm?.[story.id] || q.n;
		o.push('<g class="' + cl + '" data-id="' + k + '"><title>' + esc(name) + '</title><rect x="' + (q.x - q.w / 2) + '" y="' + (q.z - q.d / 2) + '" width="' + q.w + '" height="' + q.d + '" rx="' + (q.k === 'ring' ? Math.min(q.w, q.d) / 2 : 0.4) + '"/>');
		if (q.k === 'ring') o.push('<circle class="s-ring" cx="' + q.x + '" cy="' + q.z + '" r="' + (q.w / 2 - 0.45) + '"/>');
		if (k === 'ce') for (let i = 0; i < 12; i++) o.push('<circle class="s-ce ' + (lit.has('ce' + i) ? 's-on' : '') + '" cx="' + CE_X(i) + '" cy="' + q.z + '" r="0.36"/>');
		if (q.k === 'queues') for (let i = 0; i < 8; i++) o.push('<line class="s-q" x1="' + (q.x - 3.9 + i * 1.11) + '" x2="' + (q.x - 3.9 + i * 1.11) + '" y1="' + (q.z + 0.5) + '" y2="' + (q.z + 1.9) + '"/>');
		const tc = w ? ' s-tl' : dim.has(k) ? ' s-dim' : '', T = (x, y, l, more = '') => names.push('<text class="s-t' + (tray ? ' s-tt' : '') + tc + '" x="' + x + '" y="' + y.toFixed(2) + '"' + more + '>' + esc(l) + '</text>');
		if (tray) { const l = wrapText(name, q.w + 1.5, 0.92); l.forEach((t, i) => T(q.x, q.z + q.d / 2 - 0.55 - (l.length - 1 - i) * 1.05, t)); }
		else if (k === 'ce') T(q.x, q.z - 0.95, name);
		else if (q.d > q.w * 1.7) T(0, 0.33, name, ' transform="translate(' + q.x + ' ' + q.z + ') rotate(-90)"');
		else { const l = wrapText(name, q.w + (q.k === 'ring' ? 1.4 : 0), 0.92), cy = k === 'queues' ? q.z - 0.9 : q.z; l.forEach((t, i) => T(q.x, cy + 0.33 + (i - (l.length - 1) / 2) * 1.05, t)); }
		o.push('</g>');
	}
	for (const st of steps) for (const [route, what, who] of st.p) {
		const p = pointsOf(route), ids = route.split(' ').map(baseId), n = p.length - 1;
		if (n > 0) [p[0], p[n]] = [toEdge(p[0], p[1], ids[0]), toEdge(p[n], p[n - 1], ids[n])];
		const d = p.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(2) + ' ' + q[1].toFixed(2)).join(' ');
		o.push('<path class="s-p s-p' + who + ' s-w' + what + '" d="' + d + '" marker-end="url(#' + id + '-' + who + ')"/>');
	}
	const heads = ['h', 'a', 'n'].map(w => '<marker id="' + id + '-' + w + '" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="1.5" markerHeight="1.5" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path class="s-m' + w + '" d="M0 0 10 5 0 10z"/></marker>').join('');
	const label = story.n + ', ' + track.n + (step === null ? '' : ', step ' + (step + 1) + ': ' + track.steps[step].h);
	return '<svg class="flat" role="img" aria-label="' + esc(label) + '" viewBox="' + [b[0], b[1], b[2] - b[0], b[3] - b[1]].map(v => v.toFixed(2)).join(' ') + '"><defs>' + heads + '</defs>' + o.join('') + names.join('') + '</svg>';
}
