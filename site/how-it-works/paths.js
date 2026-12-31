/* What both drawings share: which blocks a step touches, and who does the work. */
import { BLOCKS } from './data.js';

export const CE10 = { x: 18.02, z: 6.3 }, CE11 = { x: 18.98, z: 6.3 };
export const CE_X = i => 9.02 + i * 0.9055;
CE10.x = CE_X(10); CE11.x = CE_X(11);

export const baseId = s => s.replace(/[-+]$/, '');
export const RANK = { h: 1, n: 2, a: 3 };

export const SOFT = new Set(['arm', 'drv', 'm80211', 'stack']);
/* The way in (-) and the way out (+) over the steps of the software, from the middle of the block. */
export const LANE = { '-': -4.9, '+': -3.25 };

/* The block an id stands for: CE10 and CE11 are parts of one. */
export const blockOf = id => /^ce1/.test(id) ? 'ce' : id;

export function visible(story, track) {
	const out = new Set();
	for (const [id, b] of Object.entries(BLOCKS)) {
		if (b.only && !b.only.includes(story.id)) continue;
		if ((story.hide || []).includes(id) && !(track.show || []).includes(id)) continue;
		out.add(id);
	}
	return out;
}

/* Which blocks a step lights up, and in whose colour. */
export function touched(step) {
	const m = new Map();
	/* The cores and their software light up only when they work. */
	const put = (id, who) => { if (who === 'h' && SOFT.has(id)) return; if (!m.has(id) || RANK[m.get(id)] < RANK[who]) m.set(id, who); };
	for (const [path, , who] of step.p) for (const s of path.split(' ')) put(baseId(s), who);
	for (const id of step.on || []) put(id, 'h');
	/* Work of a core lights up the core, wherever its software is drawn. */
	for (const id of ['drv', 'm80211', 'stack']) if (m.has(id) && m.get(id) === 'a') put('arm', 'a');
	return m;
}

export function busiest(step) {
	let w = 'h';
	for (const [, , who] of step.p) if (RANK[who] > RANK[w]) w = who;
	return w;
}
