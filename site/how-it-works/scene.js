/* The model in 3D. */
import * as T from './vendor/three.min.js';
import { BLOCKS } from './data.js';
import { CE_X, LANE, SOFT, baseId, blockOf, touched, visible } from './paths.js';

const LOOK = {
	light: {
		bg: 0xdfe5ea, board: 0x5d8c80, trace: 0x82aba0, soc: 0xaab5c0, tray: 0xc9d2da, die: 0xf4f6f8, metal: 0xb9c0c8, dark: 0x3b444e, plate: 0xb9cbdc,
		arm: 0xf7e6d6, nss: 0xd8efe8, card: 0x5f7f92, h: 0x257de0, a: 0xf47230, n: 0x00b894, mark: 0xffb800, ghost: 0x55616c, env: 0.42, hemi: 0.75, sun: 1.75, glow: 0.12,
	},
	dark: {
		bg: 0x14171b, board: 0x1d3a36, trace: 0x2c514b, soc: 0x20262d, tray: 0x2a323b, die: 0x46515d, metal: 0x7b858f, dark: 0x14181d, plate: 0x5b6d80,
		arm: 0x574a40, nss: 0x3d534d, card: 0x2a3d4c, h: 0x4a9cf5, a: 0xf2742f, n: 0x12c2a0, mark: 0xffc93c, ghost: 0x6b7885, env: 0.42, hemi: 0.75, sun: 2.1, glow: 0.16,
	},
};
const SPEED = 8.5;		/* units a second */
const GAP = 2.7;		/* between two frames */
const STEP = 0.2;		/* between two points of a path */
const MAX = 420;		/* moving things of one kind */
const RAD = Math.PI / 180;
const AZ = -9 * RAD, EL = 50 * RAD;

export function createScene(canvas, wrap) {
	const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
	renderer.outputColorSpace = T.SRGBColorSpace;
	renderer.toneMapping = T.NeutralToneMapping;
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = T.PCFShadowMap;
	renderer.shadowMap.autoUpdate = false;

	const scene = new T.Scene();
	const camera = new T.PerspectiveCamera(32, 1, 1, 600);
	const controls = new T.OrbitControls(camera, canvas);
	Object.assign(controls, { enableDamping: true, dampingFactor: 0.12, minDistance: 14, maxDistance: 230, maxPolarAngle: 84 * RAD, zoomSpeed: 0.8, zoomToCursor: true });
	const pm = new T.PMREMGenerator(renderer);
	scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture;
	pm.dispose();

	const hemi = new T.HemisphereLight(0xffffff, 0x9aa5b0, 1);
	const sun = new T.DirectionalLight(0xffffff, 2);
	sun.position.set(-26, 60, 34);
	sun.castShadow = true;
	sun.shadow.mapSize.set(2048, 2048);
	Object.assign(sun.shadow.camera, { left: -52, right: 52, top: 40, bottom: -40, near: 10, far: 140 });
	sun.shadow.bias = -0.0004;
	sun.shadow.normalBias = 0.05;
	scene.add(hemi, sun);

	/* ---- materials: one per block, so that each can light up on its own ---- */
	const shared = {};
	const mat = (role, o = {}) => { const m = new T.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05, ...o }); m.userData.role = role; return m; };
	for (const r of ['board', 'trace', 'soc', 'metal', 'dark', 'bg']) shared[r] = mat(r);
	shared.metal.metalness = 0.75; shared.metal.roughness = 0.35;
	shared.board.roughness = 0.8; shared.bg.roughness = 1; shared.bg.envMapIntensity = 0;

	const hits = [], parts = {};
	const rounded = (w, h, d, r = 0.18) => new T.RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
	const mesh = (g, m, x, y, z, parent, cast = true) => {
		const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o;
	};

	/* table, board and chip */
	const ground = mesh(new T.PlaneGeometry(900, 900), shared.bg, 0, -1.3, 0, scene, false);
	ground.rotation.x = -Math.PI / 2;
	const board = new T.Group(); scene.add(board);
	mesh(rounded(68, 0.6, 41, 0.28), shared.board, 0.5, -0.35, -1.6, board);
	mesh(rounded(41, 0.6, 31.4, 0.25), shared.soc, 1.1, 0.2, 0.2, board);
	const TOP = 0.5;	/* of the chip */

	{	/* traces and small parts, only for the eye */
		const runs = [];
		for (let i = 0; i < 8; i++) runs.push([-28, -11.2 + i * 0.75, -19.5, -11.2 + i * 0.75]);
		for (let i = 0; i < 4; i++) runs.push([-28, 2.9 + i * 0.75, -19.5, 2.9 + i * 0.75]);
		for (let i = 0; i < 14; i++) runs.push([-2.8 + i * 0.75, -16.6, -2.8 + i * 0.75, -15.6]);
		for (let i = 0; i < 5; i++) runs.push([21.7, -2.2 + i * 0.9, 24.4, -2.2 + i * 0.9], [21.7, 10.8 + i * 0.8, 24.4, 10.8 + i * 0.8]);
		const g = new T.InstancedMesh(new T.BoxGeometry(1, 0.05, 0.16), shared.trace, runs.length);
		const m = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3(), up = new T.Vector3(0, 1, 0);
		runs.forEach(([x1, z1, x2, z2], i) => {
			q.setFromAxisAngle(up, x1 === x2 ? Math.PI / 2 : 0);
			m.compose(p.set((x1 + x2) / 2, -0.03, (z1 + z2) / 2), q, s.set(Math.hypot(x2 - x1, z2 - z1), 1, 1)); g.setMatrixAt(i, m);
		});
		g.receiveShadow = true; board.add(g);
		const spots = [];
		let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
		while (spots.length < 90) {
			const x = -32 + rnd() * 65, z = -21 + rnd() * 39;
			const inside = (cx, cz, w, d) => Math.abs(x - cx) < w / 2 && Math.abs(z - cz) < d / 2;
			if (inside(1.1, 0.2, 43.5, 34) || inside(-30.5, -4.5, 8, 24) || inside(-24, -3, 14, 22) || inside(0, -18.3, 19, 5.6) || inside(28, 6, 11, 23)) continue;
			spots.push([x, z, rnd() > 0.5 ? 0 : Math.PI / 2, 0.7 + rnd() * 0.8]);
		}
		const smd = new T.InstancedMesh(rounded(0.9, 0.36, 0.5, 0.06), shared.metal, spots.length);
		spots.forEach(([x, z, r, k], i) => { q.setFromAxisAngle(up, r); m.compose(p.set(x, 0.1, z), q, s.set(k, 1, k)); smd.setMatrixAt(i, m); });
		smd.castShadow = smd.receiveShadow = true; board.add(smd);
	}

	/* ---- blocks ---- */
	const onChip = new Set(['pcsl', 'pcsw', 'ppe', 'edma', 'arm', 'nss', 'wifi', 'pcie', 'p2t', 'r2p']);
	const inTray = new Set(['mac', 'parser', 'acl', 'fdb', 'flow', 'queues', 'sched', 'vp', 'rx', 'tx', 'fill', 'loop', 'tcl', 'wbm', 'reo', 'wtx', 'wrx', 'radio', 'ce', 'drv', 'm80211', 'stack']);
	const floor = id => inTray.has(id) ? TOP + 0.25 : onChip.has(id) ? TOP : ['pc', 'nas', 'inet', 'phone', 'peer'].includes(id) ? -1.3 : -0.05;
	const seg = rounded(0.52, 0.42, 0.74, 0.08), segS = rounded(0.2, 0.26, 0.26, 0.05);

	function ringMesh(r, n, geo, m, parent, x, y, z) {
		const o = new T.InstancedMesh(geo, m, n), M = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), p = new T.Vector3(), one = new T.Vector3(1, 1, 1);
		for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; q.setFromAxisAngle(up, -a); M.compose(p.set(Math.cos(a) * r, 0, Math.sin(a) * r), q, one); o.setMatrixAt(i, M); }
		o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o;
	}

	for (const [id, b] of Object.entries(BLOCKS)) {
		const g = new T.Group(); scene.add(g);
		const y0 = floor(id), m = mat('die'), P = { id, g, mats: [m], spin: [], top: y0 + b.h, b };
		const at = (geo, mt, x, y, z, cast) => mesh(geo, mt, b.x + x, y0 + y, b.z + z, g, cast);
		switch (b.k) {
		case 'tray': m.userData.role = 'tray'; m.roughness = 0.7; at(rounded(b.w, b.h, b.d, 0.12), m, 0, b.h / 2, 0, false); break;
		case 'die': at(rounded(b.w, b.h, b.d), m, 0, b.h / 2, 0); break;
		case 'chip': { m.userData.role = 'dark'; at(rounded(b.w, b.h, b.d, 0.12), m, 0, b.h / 2 + 0.05, 0);
			const pins = new T.InstancedMesh(new T.BoxGeometry(0.5, 0.1, 0.16), shared.metal, 24), M = new T.Matrix4();
			for (let i = 0; i < 24; i++) { M.makeTranslation(b.x + (i % 2 ? 1 : -1) * (b.w / 2 + 0.1), y0 + 0.08, b.z + ((i >> 1) - 5.5) * (b.d - 0.8) / 12); pins.setMatrixAt(i, M); }
			g.add(pins); break; }
		case 'ddr': m.userData.role = 'dark'; for (const s of b.w > 5 ? [-1, 1] : [0]) at(rounded(b.w > 5 ? b.w / 2 - 0.4 : b.w, b.h, b.d, 0.1), m, s * b.w / 4, b.h / 2, 0); break;
		case 'jack': { const met = mat('metal', { metalness: 0.7, roughness: 0.35 }); P.mats.push(met); m.userData.role = 'dark';
			at(rounded(b.w, b.h, b.d, 0.14), met, 0, b.h / 2, 0); at(new T.BoxGeometry(0.3, b.h * 0.6, b.d * 0.66), m, -b.w / 2 - 0.02, b.h * 0.46, 0, false); break; }
		case 'cores': case 'nss': { const c = b.k === 'cores' ? 'arm' : 'nss', die = mat(c); m.userData.role = 'tray'; m.roughness = 0.7; P.mats.push(die); P.top = y0 + 1.5;
			at(rounded(b.w, b.h, b.d, 0.12), m, 0, b.h / 2, 0, false);
			const n = c === 'arm' ? [-4.45, -1.5, 1.45, 4.4].map(x => [x, 2.8]) : [[-1.8, 0], [1.8, 0]];
			for (const [x, z] of n) at(rounded(c === 'arm' ? 2.65 : 2.9, c === 'arm' ? 0.8 : 1.25, c === 'arm' ? 1.75 : 3, 0.2), die, x, c === 'arm' ? 0.6 : 0.85, z); break; }
		case 'step': m.userData.role = 'plate'; at(rounded(b.w, b.h, b.d, 0.14), m, 0, b.h / 2, 0); break;
		case 'ring': { const base = at(new T.CylinderGeometry(b.r + 0.62, b.r + 0.62, 0.16, 40), shared.metal, 0, 0.08, 0, false); base.material = mat('tray'); P.mats.push(base.material);
			P.spin.push(ringMesh(b.r, b.r > 1.5 ? 16 : 12, seg, m, g, b.x, y0 + 0.45, b.z)); P.top = y0 + 0.8; break; }
		case 'ces': { m.userData.role = 'tray'; at(rounded(b.w, 0.16, b.d, 0.07), m, 0, 0.08, 0, false); P.top = y0 + 0.5; P.ce = [];
			for (let i = 0; i < 12; i++) { const c = mat('die'); P.ce.push(c); P.spin.push(ringMesh(0.3, 8, segS, c, g, CE_X(i), y0 + 0.32, b.z)); } break; }
		case 'queues': { m.userData.role = 'tray'; at(rounded(b.w, b.h, b.d, 0.12), m, 0, b.h / 2, 0); P.top = y0 + 1.6; break; }
		case 'fem': { m.userData.role = 'metal'; m.metalness = 0.6; at(rounded(4, 0.8, b.d, 0.12), m, -1.2, 0.4, 0); P.top = y0 + 1.2;
			for (const z of [-3, -1, 1, 3]) { at(new T.CylinderGeometry(0.3, 0.42, 0.9, 16), shared.dark, 3.4, 0.45, z); at(new T.CylinderGeometry(0.17, 0.2, 9, 16), shared.dark, 3.4, 5, z); } break; }
		case 'card': { m.userData.role = 'card'; at(rounded(b.w, 0.35, b.d, 0.1), m, 0, 0.6, 0); const can = mat('metal', { metalness: 0.7, roughness: 0.35 }); P.mats.push(can); at(rounded(3.6, 0.7, 3.4, 0.1), can, -0.4, 1.1, 0); P.top = y0 + 1.5;
			for (const z of [-1.5, 1.5]) at(new T.CylinderGeometry(0.17, 0.2, 7, 16), shared.dark, 2.9, 4.2, z); break; }
		case 'pc': { m.userData.role = 'dark'; at(rounded(0.35, 3.2, 5, 0.14), m, 0, 2.9, 0); at(rounded(0.3, 1.4, 0.8, 0.1), shared.metal, -0.2, 0.8, 0); at(rounded(2, 0.2, 2.4, 0.08), shared.metal, -0.2, 0.1, 0);
			const s = mat('h', { roughness: 0.3 }); s.userData.screen = 1; P.mats.push(s); at(rounded(0.06, 2.7, 4.5, 0.03), s, 0.19, 2.9, 0, false); P.top = y0 + 4.6;
			const r = -0.95; g.rotation.y = r; g.position.set(b.x - b.x * Math.cos(r) - b.z * Math.sin(r), 0, b.z + b.x * Math.sin(r) - b.z * Math.cos(r)); break; }
		case 'box': m.userData.role = 'dark'; at(rounded(b.w, b.h, b.d, 0.25), m, 0, b.h / 2, 0); for (const z of [-0.8, 0.8]) at(rounded(0.1, 2.6, 1.3, 0.04), shared.metal, b.w / 2, b.h / 2, z, false); break;
		case 'phone': { m.userData.role = 'dark'; const s = mat('h', { roughness: 0.3 }); s.userData.screen = 1; P.mats.push(s); g.position.set(b.x, y0, b.z); g.rotation.z = 0.5;
			mesh(rounded(b.w, 0.3, b.d, 0.14), m, 0, 0.95, 0, g); mesh(rounded(b.w - 0.3, 0.05, b.d - 0.5, 0.02), s, 0, 1.11, 0, g, false); P.top = y0 + 1.6; break; }
		case 'peer': m.userData.role = 'die'; at(rounded(b.w, b.h, b.d, 0.4), m, 0, b.h / 2, 0); for (const x of [-1.8, 1.8]) at(new T.CylinderGeometry(0.14, 0.17, 4.6, 14), shared.dark, x, 3.2, -1.6); break;
		case 'globe': { const s = at(new T.SphereGeometry(2.3, 32, 20), m, 0, 2.6, 0); m.roughness = 0.4; const w = mat('h'); P.mats.push(w);
			for (const [rx, ry] of [[Math.PI / 2, 0], [0, 0], [0, Math.PI / 3], [0, -Math.PI / 3]]) { const t = new T.Mesh(new T.TorusGeometry(2.33, 0.045, 8, 64), w); t.position.copy(s.position); t.rotation.set(rx, ry, 0); g.add(t); } P.top = y0 + 5.1; break; }
		}
		g.traverse(o => { if (o.isMesh) { o.userData.id = id; hits.push(o); } });
		parts[id] = P;
		P.state = { lit: 0, who: 'h', fade: 1, to: 0, fadeTo: 1 };
	}

	/* bars of the queues */
	const BARS = 16, barMat = mat('h'), bars = new T.InstancedMesh(rounded(0.62, 1, 0.8, 0.08), barMat, BARS), level = new Float32Array(BARS), want = new Float32Array(BARS);
	bars.castShadow = false; bars.userData.id = 'queues'; bars.frustumCulled = false; parts.queues.g.add(bars); hits.push(bars);
	const LEVELS = {
		none: () => 0.04, low: i => i % 5 === 1 ? 0.22 : 0.06,
		full: i => [0.95, 0.9, 0.12, 0.8, 0.1, 0.7, 0.08, 0.3][i % 8],
		fair: i => i % 4 === 0 ? 0.1 : 0.5,
		class: i => [0.75, 0.55, 0.3, 0.12][i >> 2],
	};

	/* ---- paths ---- */
	const faint = new T.MeshBasicMaterial({ transparent: true, opacity: 0.35, depthWrite: false });
	const pathMat = {}, tokenCol = {};
	for (const w of ['h', 'a', 'n']) { pathMat[w] = new T.MeshBasicMaterial({ transparent: true, opacity: 0.75 }); tokenCol[w] = new T.Color(); }
	const markCol = new T.Color();
	const paths = new T.Group(); scene.add(paths);

	function anchor(s, last) {
		const id = baseId(s), side = s.endsWith('-') ? -1 : s.endsWith('+') ? 1 : 0;
		if (/^ce1/.test(id)) return new T.Vector3(CE_X(+id.slice(2)), parts.ce.top + 0.3, BLOCKS.ce.z);
		const P = parts[id], b = P.b;
		let x = b.x, z = b.z, y = P.top + 0.35;
		if (side) {
			x += SOFT.has(id) ? LANE[side < 0 ? '-' : '+'] : side * 1.8;
		}
		if (id === 'arm') z += 2.8;
		if (id === 'ant') { x += 3.4 - 0; y = 9.6; z += 1; }
		if (id === 'card') y = P.top + 0.3;
		if (id === 'inet') y = 1.4;
		if (id === 'pc') { x += 0.8; y = 1.6; }
		if (['lan1', 'lan2', 'lan3', 'wan'].includes(id)) y = P.top + 0.25;
		if (id === 'edma') { y = TOP + 1.6; z = 3.4; }
		if (id === 'mac' || id === 'vp') z = last ?? z;
		return new T.Vector3(x, y, z);
	}

	function buildPath([route, what, who, gap], mark) {
		const names = route.split(' '), pts = [];
		let markAt = -1, prevZ = null;
		names.forEach((s, i) => {
			const id = baseId(s);
			let z = null;
			if (id === 'mac' || id === 'vp') {	/* a strip is crossed where the neighbour is */
				const nb = [names[i - 1], names[i + 1]].filter(Boolean).map(baseId).map(k => BLOCKS[blockOf(k)]).filter(Boolean);
				z = nb.length ? nb.reduce((a, b) => a + b.z, 0) / nb.length : BLOCKS[id].z;
				z = Math.max(-10, Math.min(7, z));
			}
			const p = anchor(s, z);
			/* Frames between the memory and the Wi-Fi go around the cores. */
			const last = i && baseId(names[i - 1]);
			if ((last === 'ddr' && ['wtx', 'pcie'].includes(id)) || (id === 'ddr' && ['wrx', 'pcie'].includes(last))) pts.push(...[-14.6, -7].map(q => new T.Vector3(7.35, 1.9, q)).sort((q, r) => last === 'ddr' ? q.z - r.z : r.z - q.z));
			else if (pts.length) {
				const a = pts[pts.length - 1], d = a.distanceTo(p), flat = Math.hypot(a.x - p.x, a.z - p.z);
				const lift = flat < 0.5 ? 0 : Math.min(0.25 + d * 0.13, 3.2);
				const mid = new T.Vector3((a.x + p.x) / 2, Math.max(a.y, p.y) + lift, (a.z + p.z) / 2);
				if (Math.abs(a.y - p.y) > 3) mid.y = (a.y + p.y) / 2 + lift;
				pts.push(mid);
			}
			if (id === mark) markAt = pts.length;
			pts.push(p); prevZ = p.z;
		});
		const curve = new T.CatmullRomCurve3(pts, false, 'centripetal'), len = curve.getLength(), n = Math.max(2, Math.ceil(len / STEP));
		const P = new Float32Array((n + 1) * 3), v = new T.Vector3();
		for (let i = 0; i <= n; i++) { curve.getPointAt(i / n, v); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
		let markS = Infinity;
		if (markAt >= 0) { let best = 1e9; const c = pts[markAt]; for (let i = 0; i <= n; i++) { const d = (P[i * 3] - c.x) ** 2 + (P[i * 3 + 1] - c.y) ** 2 + (P[i * 3 + 2] - c.z) ** 2; if (d < best) { best = d; markS = i / n * len; } } }
		const tube = new T.Mesh(new T.TubeGeometry(curve, Math.min(240, Math.ceil(len * 2)), 0.075, 6), faint);
		tube.renderOrder = 1; paths.add(tube);
		return { P, n, len, what, who, gap: gap || GAP, ids: names.map(baseId), start: 0, markS, tube };
	}

	let track = null, built = [], cur = [], boxes = [], clock = 0, step = null, hold = false;
	function setTrack(story, tr) {
		for (const c of paths.children) c.geometry.dispose();
		paths.clear();
		track = tr;
		built = tr.steps.map(st => {
			const segs = st.p.map(p => buildPath(p, st.m));
			segs.forEach((s, i) => { let t = 0; for (let k = 0; k < i; k++) { const e = segs[k]; if (s.ids.includes(e.ids.at(-1))) t = Math.max(t, e.start + e.len / SPEED); } s.start = Math.min(t, 5); });
			return segs;
		});
		const vis = visible(story, tr), dim = new Set(story.dim || []);
		for (const [id, P] of Object.entries(parts)) { P.g.visible = vis.has(id); P.state.fadeTo = dim.has(id) ? 0.4 : 1; }
		renderer.shadowMap.needsUpdate = true;
		boxes = tr.steps.map(st => boxOf(st));
	}

	/* The corners of all that a step touches. */
	function boxOf(st) {
		const out = [];
		for (const id of touched(st).keys()) { const P = parts[blockOf(id)], B = P.b, y = id === 'ant' ? 9.5 : P.top + 1.2; for (let k = 0; k < 4; k++) out.push(new T.Vector3(B.x + (k & 1 ? 0.5 : -0.5) * B.w, y, B.z + (k & 2 ? 0.5 : -0.5) * B.d)); }
		return out;
	}

	function setStep(i, whole) {
		step = track.steps[i]; clock = whole ? 60 : 0; cur = built[i];
		built.forEach((segs, k) => segs.forEach(s => { s.tube.material = k === i ? pathMat[s.who] : faint; s.tube.visible = true; s.tube.scale.setScalar(1); }));
		const t = touched(step);
		for (const [id, P] of Object.entries(parts)) { const w = t.get(id); P.state.to = w ? 1 : 0; if (w) P.state.who = w; }
		parts.ce.lit = [10, 11].filter(n => t.has('ce' + n));
		const f = LEVELS[step.q || 'none']; for (let k = 0; k < BARS; k++) want[k] = f(k);
		if (follow) fit(i);
		dirty = true;
	}

	/* ---- moving things ---- */
	const frameMat = new T.MeshStandardMaterial({ roughness: 0.35, metalness: 0 }), noteMat = new T.MeshStandardMaterial({ roughness: 0.35 }), markMat = new T.MeshStandardMaterial({ roughness: 0.4 });
	const frames = new T.InstancedMesh(rounded(1.15, 0.62, 0.8, 0.14), frameMat, MAX), notes = new T.InstancedMesh(rounded(0.62, 0.16, 0.62, 0.07), noteMat, MAX), marks = new T.InstancedMesh(rounded(0.34, 0.3, 0.86, 0.06), markMat, MAX);
	for (const o of [frames, notes, marks]) { o.instanceMatrix.setUsage(T.DynamicDrawUsage); o.frustumCulled = false; o.count = 0; o.renderOrder = 3; scene.add(o); }
	for (const o of [frames, notes]) { o.instanceColor = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); o.instanceColor.setUsage(T.DynamicDrawUsage); }

	function put(o, n, x, y, z, dx, dz, col) {
		const a = o.instanceMatrix.array, k = n * 16; const l = Math.hypot(dx, dz), up = l < 1e-3; const c = up ? 1 : dx / l, s = up ? 0 : dz / l;
		a[k] = c; a[k + 1] = 0; a[k + 2] = s; a[k + 3] = 0; a[k + 4] = 0; a[k + 5] = 1; a[k + 6] = 0; a[k + 7] = 0; a[k + 8] = -s; a[k + 9] = 0; a[k + 10] = c; a[k + 11] = 0; a[k + 12] = x; a[k + 13] = y; a[k + 14] = z; a[k + 15] = 1;
		if (col) { const b = o.instanceColor.array; b[n * 3] = col.r; b[n * 3 + 1] = col.g; b[n * 3 + 2] = col.b; }
	}

	function moveTokens() {
		let nf = 0, nn = 0, nm = 0;
		for (const s of cur) {
			const run = (clock - s.start) * SPEED; if (run <= 0) continue;
			const first = Math.floor(run / s.gap), phase = run - first * s.gap;
			for (let j = 0; ; j++) {
				const d = phase + j * s.gap; if (d > s.len || d > run) break;
				const f = d / s.len * s.n, i = Math.min(s.n - 1, f | 0), t = f - i, P = s.P, a = i * 3;
				const x = P[a] + (P[a + 3] - P[a]) * t, y = P[a + 1] + (P[a + 4] - P[a + 1]) * t, z = P[a + 2] + (P[a + 5] - P[a + 2]) * t, dx = P[a + 3] - P[a], dz = P[a + 5] - P[a + 2];
				if (s.what === 'f') { if (nf < MAX) { put(frames, nf++, x, y, z, dx, dz, tokenCol[s.who]); if (d > s.markS && (first - j) % 2 === 0 && nm < MAX) put(marks, nm++, x, y + 0.24, z, dx, dz, null); } }
				else if (nn < MAX) put(notes, nn++, x, y, z, dx, dz, tokenCol[s.who]);
			}
		}
		frames.count = nf; notes.count = nn; marks.count = nm;
		frames.instanceMatrix.needsUpdate = notes.instanceMatrix.needsUpdate = marks.instanceMatrix.needsUpdate = true;
		frames.instanceColor.needsUpdate = notes.instanceColor.needsUpdate = true;
	}

	/* ---- colours ---- */
	let look = LOOK.light; const c0 = new T.Color(), c1 = new T.Color();
	function setTheme(dark) {
		look = dark ? LOOK.dark : LOOK.light;
		scene.background = new T.Color(look.bg); scene.fog = new T.Fog(look.bg, 150, 420);
		for (const r in shared) shared[r].color.setHex(look[r]);
		scene.environmentIntensity = look.env; hemi.intensity = look.hemi; sun.intensity = look.sun; hemi.groundColor.setHex(look.bg);
		faint.color.setHex(look.ghost); faint.opacity = dark ? 0.26 : 0.3;
		for (const w of ['h', 'a', 'n']) { pathMat[w].color.setHex(look[w]); tokenCol[w].setHex(look[w]); }
		markMat.color.setHex(look.mark); markMat.emissive.setHex(look.mark); markMat.emissiveIntensity = 0.5;
		frameMat.emissive.setHex(0xffffff); frameMat.emissiveIntensity = dark ? 0.1 : 0.04; noteMat.emissive.setHex(0xffffff); noteMat.emissiveIntensity = dark ? 0.16 : 0.06;
		for (const P of Object.values(parts)) P.state.lit = -1;
		dirty = true;
	}

	function paint(P, k) {
		const s = P.state; let go = false;
		for (const f of ['lit', 'fade']) { const to = f === 'lit' ? s.to : s.fadeTo; if (s[f] < 0) { s[f] = to; go = true; } else if (Math.abs(s[f] - to) > 0.004) { s[f] += (to - s[f]) * k; go = true; } else if (s[f] !== to) { s[f] = to; go = true; } }
		if (sel === P.id !== s.sel) { s.sel = sel === P.id; go = true; }
		if (!go) return false;
		c1.setHex(look[s.who]);
		const all = P.ce ? [...P.mats, ...P.ce] : P.mats;
		all.forEach((m, i) => {
			let l = s.lit * 1; const role = m.userData.role;
			if (P.ce && i >= P.mats.length) { const n = i - P.mats.length; l = P.lit?.includes(n) ? 1 : P.lit?.length ? 0 : l; }
			const strong = role === 'tray' || role === 'metal' || role === 'card' ? 0.25 : role === 'plate' ? 0.7 : 0.5;
			m.color.setHex(look[role] ?? look.die).lerp(c1, l * strong);
			if (m.userData.screen) m.color.setHex(look.h).lerp(c0.setHex(look.dark), 0.35 * (1 - l));
			m.emissive.copy(c1); m.emissiveIntensity = l * look.glow * (role === 'tray' || role === 'metal' ? 0.25 : 1) + (s.sel ? 0.35 : 0);
			const o = s.fade < 0.999 ? s.fade : 1;
			const tr = o < 0.999; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } m.opacity = o;
		});
		if (P.id === 'queues') barMat.color.setHex(look.metal).lerp(c1, Math.max(0, s.lit));
		return true;
	}

	/* ---- camera ---- */
	let quality = 1, slow = 0, seen = 0, follow = true, dirty = true, sel = null, w = 1, h = 1, pad = { l: 0, r: 0, t: 0, b: 0 };
	const goal = { t: new T.Vector3(), d: 110 }, dir = new T.Vector3(), rt = new T.Vector3(), upv = new T.Vector3(), v = new T.Vector3(), sph = { az: AZ, el: EL };
	let flying = false;
	const g1 = { t: new T.Vector3(), d: 0 }, g2 = { t: new T.Vector3(), d: 0 };
	function fit(i, now) {
		const tall = h > w * 0.9, mix = tall ? 0.12 : 0.5;
		frameOf(boxes[i], g1); frameOf(boxes.flat(), g2);
		g1.d = Math.max(g1.d, tall ? 46 : 56);
		goal.t.lerpVectors(g1.t, g2.t, mix); goal.d = g1.d ** (1 - mix) * g2.d ** mix;
		goal.az = sph.az; goal.el = sph.el; flying = true; if (now) fly(1);
	}
	/* The nearest place from which all these points are seen, with room for the buttons. */
	function frameOf(pts, g) {
		dir.set(Math.sin(sph.az) * Math.cos(sph.el), Math.sin(sph.el), Math.cos(sph.az) * Math.cos(sph.el));
		rt.set(Math.cos(sph.az), 0, -Math.sin(sph.az)); upv.crossVectors(dir, rt);
		const th = Math.tan(camera.fov * RAD / 2), aw = (w - pad.l - pad.r) / w, ah = (h - pad.t - pad.b) / h, tw = th * camera.aspect;
		g.t.set(0, 0, 0); for (const p of pts) g.t.addScaledVector(p, 1 / pts.length);
		let lo = 14;
		for (let r = 0; r < 4; r++) {
			lo = 14; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
			for (const p of pts) { v.copy(p).sub(g.t); lo = Math.max(lo, Math.abs(v.dot(rt)) / (tw * aw * 0.92) + v.dot(dir), Math.abs(v.dot(upv)) / (th * ah * 0.92) + v.dot(dir)); }
			for (const p of pts) { v.copy(p).sub(g.t); const dd = lo - v.dot(dir), X = v.dot(rt) / dd, Y = v.dot(upv) / dd; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
			g.t.addScaledVector(rt, (x0 + x1) / 2 * lo).addScaledVector(upv, (y0 + y1) / 2 * lo);
		}
		g.d = Math.min(220, lo);
		g.t.addScaledVector(rt, (pad.r - pad.l) / w * tw * g.d).addScaledVector(upv, (pad.t - pad.b) / h * th * g.d);
	}
	const off = new T.Vector3();
	function fly(k) {
		controls.target.lerp(goal.t, k);
		off.subVectors(camera.position, controls.target);
		let d = off.length() || 1, az = Math.atan2(off.x, off.z), el = Math.asin(Math.max(-1, Math.min(1, off.y / d)));
		if (k === 1) { d = goal.d; az = goal.az; el = goal.el; }
		let da = goal.az - az; da -= Math.round(da / (2 * Math.PI)) * 2 * Math.PI;
		d += (goal.d - d) * k; az += da * k; el += (goal.el - el) * k;
		camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(controls.target);
		if (Math.abs(goal.d - d) < 0.05 && controls.target.distanceTo(goal.t) < 0.03 && Math.abs(da) < 0.002) flying = false;
	}
	controls.addEventListener('start', () => { follow = false; flying = false; wrap.dispatchEvent(new CustomEvent('free')); });
	controls.addEventListener('change', () => { dirty = true; });

	function resize(W, H, p) {
		if (p) pad = p; w = Math.max(1, W); h = Math.max(1, H);
		renderer.setPixelRatio(Math.max(1, Math.min(devicePixelRatio || 1, 2) * quality)); renderer.setSize(w, h, false);
		camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true;
	}

	/* ---- one picture ---- */
	const M = new T.Matrix4(); let viewChanged = true; const lastCam = new T.Matrix4();
	function tick(dt, moving, real) {
		let live = false; const k = 1 - Math.exp(-dt * 7);
		/* A device that is too slow for the sharp picture gets a softer one. */
		if (real) { seen++; if (real > 0.026) slow++; if (seen === 90) { if (slow > 60 && renderer.getPixelRatio() > 1) { quality *= 0.75; resize(w, h); } seen = slow = 0; } }
		if (flying) { fly(1 - Math.exp(-dt * 4.2)); live = true; }
		controls.update();
		for (const id in parts) { const P = parts[id]; if (paint(P, k)) live = true; if (moving && P.state.to && P.g.visible) for (let i = 0; i < P.spin.length; i++) if (!P.ce || !P.lit?.length || P.lit.includes(i)) P.spin[i].rotation.y -= dt * 0.7; }
		let ch = false;
		for (let i = 0; i < BARS; i++) { const to = want[i] + (moving && want[i] > 0.1 ? 0.05 * Math.sin(clock * 2.3 + i * 1.7) : 0); if (Math.abs(level[i] - to) > 0.002) { level[i] += (to - level[i]) * k; ch = true; } }
		if (ch || dirty) {
			for (let i = 0; i < BARS; i++) { const hh = 0.1 + level[i] * 2.6; M.makeScale(1, hh, 1); M.setPosition(BLOCKS.queues.x + (i % 8 - 3.5) * 1.02, floor('queues') + 0.5 + hh / 2, BLOCKS.queues.z + (i < 8 ? -1.05 : 1.05)); bars.setMatrixAt(i, M); }
			bars.instanceMatrix.needsUpdate = true; live = true;
		}
		if (moving) { clock += dt; live = true; }
		if (!live && !dirty) return false;
		moveTokens(); camera.updateMatrixWorld();
		viewChanged = !lastCam.equals(camera.matrixWorld) || dirty; lastCam.copy(camera.matrixWorld);
		renderer.render(scene, camera); dirty = false;
		return true;
	}

	/* Where the label of a block is on the screen */
	const LA = {}; for (const [id, P] of Object.entries(parts)) { const b = P.b; LA[id] = new T.Vector3(b.x, P.top + 0.5, b.z);
		if (b.k === 'tray') LA[id].set(b.x, P.top, b.z + b.d / 2 + 0.2); if (b.k === 'cores' || b.k === 'nss') LA[id].set(b.x, P.top - 1, b.z + b.d / 2 + 0.3);
		if (b.k === 'step') LA[id].set(16.9, P.top, b.z); if (id === 'ant') LA[id].set(b.x - 1, 1.4, b.z + 4.6); if (id === 'ddr') LA[id].set(b.x, P.top, b.z); if (id === 'ce') LA[id].set(b.x, P.top - 0.6, b.z + 1); }
	function project(id, out) { v.copy(LA[id]); if (id === 'ce' && parts.ce.lit?.length) v.x = CE_X(parts.ce.lit[0]); v.project(camera); out.x = (v.x + 1) / 2 * w; out.y = (1 - v.y) / 2 * h; out.on = v.z < 1 && parts[id].g.visible; return out; }

	const ray = new T.Raycaster(), nd = new T.Vector2();
	function pick(x, y) {
		nd.set(x / w * 2 - 1, 1 - y / h * 2); ray.setFromCamera(nd, camera);
		return ray.intersectObjects(hits, false).find(q => q.object.parent.visible)?.object.userData.id || null;
	}

	return {
		setTheme, setTrack, setStep, resize, tick, project, pick,
		get viewChanged() { return viewChanged; },
		get follow() { return follow; },
		set follow(f) { follow = f; if (f && step) { sph.az = AZ; sph.el = EL; fit(track.steps.indexOf(step)); dirty = true; } },
		select(id) { sel = id; dirty = true; },
		fit: now => step && fit(track.steps.indexOf(step), now),
		zoom(f) { off.subVectors(camera.position, controls.target).multiplyScalar(f); const l = off.length(); if (l > 14 && l < 230) { camera.position.copy(controls.target).add(off); follow = false; flying = false; dirty = true; wrap.dispatchEvent(new CustomEvent('free')); } },
		/* What a drag does: turn the model or move it. The other mouse button and two fingers do the other. */
		set turns(on) { controls.mouseButtons.LEFT = on ? 0 : 2; controls.mouseButtons.RIGHT = on ? 2 : 0; controls.touches.ONE = on ? 0 : 1; },
		move(dx, dy) { const k = 2 * camera.position.distanceTo(controls.target) * Math.tan(camera.fov * RAD / 2) / h; rt.setFromMatrixColumn(camera.matrix, 0).multiplyScalar(-dx * k); upv.setFromMatrixColumn(camera.matrix, 1).multiplyScalar(dy * k); off.addVectors(rt, upv); camera.position.add(off); controls.target.add(off); follow = false; flying = false; dirty = true; wrap.dispatchEvent(new CustomEvent('free')); },
		turn(a, e) { off.subVectors(camera.position, controls.target); const d = off.length(); let az = Math.atan2(off.x, off.z) + a, el = Math.asin(off.y / d) + e; el = Math.max(8 * RAD, Math.min(88 * RAD, el)); camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(controls.target); follow = false; flying = false; dirty = true; wrap.dispatchEvent(new CustomEvent('free')); },
		skip(t = 60) { clock = t; dirty = true; },
		redraw() { dirty = true; },
		view(az, el, k = 1) { sph.az = az * RAD; sph.el = el * RAD; frameOf(boxes.flat(), g2); goal.t.copy(g2.t); goal.d = g2.d * k; goal.az = sph.az; goal.el = sph.el; fly(1); flying = follow = false; dirty = true; },
		info: renderer.info,
	};
}
