/* Move and zoom a drawing: drag, wheel, two fingers, buttons. It changes only the viewBox. */
export function panZoom(box, { pads = () => ({ l: 0, r: 0, t: 0, b: 0 }), wheel = () => true, touch = true, changed = () => {} } = {}) {
	let svg = null, base = null, at = null, W = 0, H = 0;	/* at: what is shown, null: all of it */
	const put = v => svg.setAttribute('viewBox', [v.x, v.y, v.w, v.h].map(n => n.toFixed(3)).join(' '));
	/* All of the drawing, with room for the buttons */
	function whole() {
		const p = pads(), s = Math.min((W - p.l - p.r) / base.width, (H - p.t - p.b) / base.height);
		return { x: base.x + base.width / 2 - (p.l + (W - p.l - p.r) / 2) / s, y: base.y + base.height / 2 - (p.t + (H - p.t - p.b) / 2) / s, w: W / s, h: H / s };
	}
	/* A new drawing in the box, or a new size: what the user looks at stays. */
	function draw(size) {
		const s = box.querySelector('svg'); if (!s) return;
		if (s !== svg || !base) { svg = s; const b = s.viewBox.baseVal; base = { x: b.x, y: b.y, width: b.width, height: b.height }; }
		const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
		if (at && (size || w !== W || h !== H)) { const k = at.w / (W || w), cx = at.x + at.w / 2, cy = at.y + at.h / 2; at = { x: cx - w * k / 2, y: cy - h * k / 2, w: w * k, h: h * k }; }
		W = w; H = h; put(at || whole());
	}
	function free(v) {
		const b = base, k = 0.15;	/* a part of the drawing always stays in the picture */
		v.x = Math.max(b.x - v.w * (1 - k), Math.min(b.x + b.width - v.w * k, v.x)); v.y = Math.max(b.y - v.h * (1 - k), Math.min(b.y + b.height - v.h * k, v.y));
		const was = at; at = v; put(v); if (!was) changed(true);
	}
	function zoom(f, px = W / 2, py = H / 2) {
		if (!svg) return; const v = at || whole(), all = whole().w; f = Math.max(9 / v.w, Math.min(all * 2.5 / v.w, f));
		free({ x: v.x + px / W * v.w * (1 - f), y: v.y + py / H * v.h * (1 - f), w: v.w * f, h: v.h * f });
	}
	function move(dx, dy) { if (!svg) return; const v = at || whole(); free({ x: v.x - dx / W * v.w, y: v.y - dy / H * v.h, w: v.w, h: v.h }); }
	function reset() { const was = at; at = null; if (svg && W) put(whole()); if (was) changed(false); }

	const on = new Map(); let far = 0, dragged = false;
	const pos = e => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
	const pair = () => { const [a, b] = [...on.values()]; return [Math.hypot(a[0] - b[0], a[1] - b[1]), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
	box.addEventListener('pointerdown', e => { if (e.button || (e.pointerType === 'touch' && !touch && !at) || e.target.closest('button')) return; if (!on.size) { far = 0; dragged = false; } on.set(e.pointerId, pos(e)); });
	box.addEventListener('pointermove', e => {
		const a = on.get(e.pointerId); if (!a) return;
		if (e.pointerType === 'mouse' && !e.buttons) { on.delete(e.pointerId); return; }
		const b = pos(e), dx = b[0] - a[0], dy = b[1] - a[1];
		if (on.size === 1) {
			/* A tap may tremble a little. The capture starts with the drag, so that a tap still reaches its block. */
			far += Math.hypot(dx, dy); if (far < 6) { on.set(e.pointerId, b); return; }
			if (!dragged) { dragged = true; box.setPointerCapture(e.pointerId); box.classList.add('dragging'); }
			on.set(e.pointerId, b); move(dx, dy);
		} else if (on.size === 2) {
			const p = pair(); on.set(e.pointerId, b); const q = pair(); dragged = true;
			move(q[1] - p[1], q[2] - p[2]); if (p[0] > 8 && q[0] > 8) zoom(p[0] / q[0], q[1], q[2]);
		}
	});
	const up = e => { on.delete(e.pointerId); if (!on.size) box.classList.remove('dragging'); };
	addEventListener('pointerup', up); addEventListener('pointercancel', up);
	box.addEventListener('click', e => { if (dragged) { dragged = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
	box.addEventListener('wheel', e => { if (!wheel(e)) return; e.preventDefault(); const [x, y] = pos(e); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 24 : 1))) * (e.ctrlKey ? 0.01 : 0.004)), x, y); }, { passive: false });
	return { draw, zoom, move, reset, get free() { return !!at; } };
}
