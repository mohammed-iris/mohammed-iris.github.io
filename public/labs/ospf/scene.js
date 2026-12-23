/* Flat network diagram and the neighbour state machine, both in SVG. They read the engine state and never change it. */
(function (root) {
'use strict';
const PK = { Hello: '#7a8794', DBD: '#1f9e8f', LSR: '#8b5cd6', LSU: '#ffc400', LSAck: '#5fae57' }, LT = { 1: '#2f7fd1', 2: '#1f9e8f', 3: '#f0801f', 4: '#d6539a', 5: '#d93a3a', 7: '#8b5cd6' };
const OK = '#2f9e55', BAD = '#e03131', WAIT = '#f0a020', BLUE = '#2f7fd1', NS = 'http://www.w3.org/2000/svg';
const mk = (host, cls) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('class', cls); host.append(s); return s; }, g = s => s.appendChild(document.createElementNS(NS, 'g'));
const put = (e, h) => { if (e._h !== h) e.innerHTML = e._h = h; }, mid = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], F = n => n.toFixed(1);
class View {
  constructor(host, on) {
    this.host = host; this.on = on; this.dirty = true; this.el = mk(host, 'net'); this.el.setAttribute('role', 'img');
    this.gs = g(this.el); this.gt = g(this.el); this.gl = g(this.el); this.gn = g(this.el); this.gd = g(this.el);
    this.ro = new ResizeObserver(() => { this.dirty = true; }); this.ro.observe(host);
    this.el.addEventListener('pointerdown', e => { const t = e.target.closest('[data-k]'); if (!t) return; const [k, v] = t.dataset.k.split(':'); on(k === 'r' ? { r: v } : k === 'l' ? { l: v } : { p: this.vis[+v] }); });
  }
  build(topo, sim) { this.topo = topo; this.sim = sim; this.dirty = true; const rs = Object.entries(topo.areas).filter(a => a[1].rect); this.areas = rs; this.box = [0, 1, 2, 3].map(i => (i < 2 ? Math.min : Math.max)(...rs.map(a => a[1].rect[i]))); }
  fit() {
    const w = this.host.clientWidth, h = this.host.clientHeight, b = this.box, m = 6; this.w = w; this.h = h; this.el.setAttribute('viewBox', `0 0 ${w} ${h}`);
    this.X = x => m + (x - b[0]) / (b[2] - b[0]) * (w - 2 * m); this.Y = z => m + (z - b[1]) / (b[3] - b[1]) * (h - 2 * m);
    this.R = Math.max(19, Math.min(34, h / 8, w / 16)); this.P = {}; for (const r of this.topo.routers) this.P[r.id] = [this.X(r.x), this.Y(r.z)];
    this.hub = l => [this.X(l.x), this.Y(l.z)];
  }
  ends(l) { return l.type === 'lan' ? l.members : [l.a, l.b]; }
  frame(sim, u, now) {
    if (!this.dirty && !u.live) return; this.sim = sim; if (this.dirty) this.fit(); this.dirty = false; if (!this.w || !this.h) return; const P = this.P, R = this.R, slim = this.w < 480;
    put(this.gs, this.areas.map(([id, a]) => { const [x0, z0, x1, z1] = a.rect, x = this.X(x0) + 1, y = this.Y(z0); return `<rect class="ar a${id}" x="${F(x)}" y="${F(y)}" width="${F(this.X(x1) - x - 1)}" height="${F(this.Y(z1) - y)}" rx="6"/><text class="al" x="${F((x + this.X(x1)) / 2)}" y="${F(this.Y(z1) - 9)}">Area ${id}${a.type === 'normal' ? '' : ', ' + (a.type === 'nssa' ? 'NSSA' : a.type)}</text>`; }).join(''));
    let L = '', T = '';
    for (const t of this.topo.links) {
      const l = sim.L[t.id], es = this.ends(t), hub = t.type === 'lan' ? this.hub(t) : null, bad = !l.up || l.silent;
      es.forEach((e, i) => { const a = P[e], far = hub || P[es[1 - i]], end = hub || mid(a, far, 0.5), d = Math.hypot(far[0] - a[0], far[1] - a[1]) || 1, f = l.ends.find(x => x.r.id === e), st = Math.max(-1, ...[...f.nbrs.values()].map(n => n.state)), pt = mid(a, far, (R + 3) / d), stop = l.up ? end : mid(a, end, 0.72); L += `<path class="ln2${bad ? ' bad' : ''}" ${l.silent ? 'stroke-dasharray="7 6"' : ''} d="M${F(a[0])} ${F(a[1])}L${F(stop[0])} ${F(stop[1])}"/><path class="hit" data-k="l:${t.id}" d="M${F(a[0])} ${F(a[1])}L${F(end[0])} ${F(end[1])}"/><rect x="${F(pt[0] - 5)}" y="${F(pt[1] - 5)}" width="10" height="10" rx="2" fill="${!f.up || !f.r.on ? BAD : st >= 6 ? OK : WAIT}"/>`; });
      const c = hub || mid(P[es[0]], P[es[1]], 0.5), cs = [...new Set(l.ends.map(f => f.cost))], vert = !hub && Math.abs(P[es[0]][0] - P[es[1]][0]) < Math.abs(P[es[0]][1] - P[es[1]][1]), tx = !l.up ? 'cut' : l.silent ? 'silent, ports up' : hub ? `switch, cost ${cs[0]}` : cs.length > 1 ? l.ends.map(f => f.r.id + ' ' + f.cost).join(', ') : (slim ? '' : 'cost ') + cs[0], w = tx.length * 7.2 + 12;
      if (hub) L += `<rect class="sw" x="${F(c[0] - w / 2)}" y="${F(c[1] - 13)}" width="${F(w)}" height="26" rx="5" data-k="l:${t.id}"/><text class="swt" x="${F(c[0])}" y="${F(c[1] + 4.5)}">${tx}</text>`;
      else T += `<rect class="ct${u.link === t.id ? ' on' : ''}" x="${F(c[0] - w / 2)}" y="${F(c[1] - 10)}" width="${F(w)}" height="20" rx="5" data-k="l:${t.id}"/><text class="cx${bad ? ' bad' : ''}" x="${F(c[0])}" y="${F(c[1] + 4.5)}">${tx}</text>`;
    }
    put(this.gl, L); this.tree(u);
    let N = T;
    for (const t of this.topo.routers) {
      const r = sim.R[t.id], [x, y] = P[t.id], d = u.dist ? u.dist[r.rid] : undefined, lo = r.ifs.filter(f => f.type === 'loop'), up = y < this.h * 0.42 ? y - R - 22 > 0 : y > this.h * 0.58 && y + R + 24 > this.h, ty = up ? y - R - 9 : y + R + 17;
      const sub = !r.on ? 'off' : d !== undefined ? 'cost ' + d : r.rid;
      N += `<g data-k="r:${t.id}" class="rt${r.on ? '' : ' off'}${u.sel === t.id ? ' on' : ''}">`;
      if (r.on) lo.forEach((f, i) => { const a = -0.75 - i * 0.6, cx = x + Math.cos(a) * (R + 5), cy = y + Math.sin(a) * (R + 5); N += `<circle class="lo" cx="${F(cx)}" cy="${F(cy)}" r="8"/>`; });
      N += `<circle class="body" cx="${F(x)}" cy="${F(y)}" r="${F(R)}"/><text class="nm" x="${F(x)}" y="${F(y + 6)}">${t.id}</text><text class="id" x="${F(x)}" y="${F(ty)}">${sub}</text>`;
      if (this.topo.showLoop && r.on && lo.length && lo.some(f => f.ip !== r.rid)) N += `<text class="lt" x="${F(x)}" y="${F(up ? ty - 17 : ty + 17)}">${lo.map(f => f.ip + '/' + f.plen).join(', ')}</text>`;
      N += '</g>';
    }
    put(this.gn, N); let D = ''; for (const t of this.topo.routers) { const k = 1 - ((u.pulse[t.id] || 0) - now) / 900; if (k >= 0 && k < 1) D += `<circle cx="${F(P[t.id][0])}" cy="${F(P[t.id][1])}" r="${F(R + k * 20)}" fill="none" stroke="${BLUE}" stroke-width="4" opacity="${F(1 - k)}"/>`; }
    this.gd.innerHTML = this.pings(u, now) + D + this.packets(sim);
  }
  vpos(v) { const id = v.slice(2); if (v[0] === 'r') { const r = Object.values(this.sim.R).find(x => x.rid === id); return r && this.P[r.id]; } const l = Object.values(this.sim.L).find(k => k.type === 'lan' && k.ends.some(f => f.ip === id)); return l && this.hub(l); }
  tree(u) { let h = ''; for (const s of u.tree || []) for (const p of s.par) { const a = this.vpos(p), b = this.vpos(s.v); if (!a || !b) continue; const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, e = mid(a, b, 1 - (this.R + 13) / d), t = mid(a, b, 1 - (this.R + 2) / d), n = [-(b[1] - a[1]) / d * 9, (b[0] - a[0]) / d * 9]; h += `<path d="M${F(a[0])} ${F(a[1])}L${F(e[0])} ${F(e[1])}" stroke="${BLUE}" stroke-width="7" opacity=".85"/><path fill="${BLUE}" d="M${F(t[0])} ${F(t[1])}L${F(e[0] + n[0])} ${F(e[1] + n[1])}L${F(e[0] - n[0])} ${F(e[1] - n[1])}z"/>`; } put(this.gt, ''); put(this.gl2 || (this.gl2 = this.el.insertBefore(document.createElementNS(NS, 'g'), this.gn)), h); }
  pings(u, now) {
    return (u.probes || []).map((p, i) => { const c = p.res.ok ? ['#0a8f5a', '#7a3fd0'][i % 2] : BAD, o = 11 + i * 9; let pts = []; p.res.path.forEach((id, j) => { const l = p.res.links[j - 1], t = l && this.topo.links.find(x => x.id === l); if (t && t.type === 'lan') pts.push(this.hub(t)); pts.push(this.P[id]); }); if (pts.length < 2) return ''; if (!p.res.ok) pts[pts.length - 1] = mid(pts[pts.length - 2], pts[pts.length - 1], 0.45);
      let h = '', tot = 0; const sg = pts.slice(1).map((b, j) => { const a = pts[j], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [(b[1] - a[1]) / d * o, -(b[0] - a[0]) / d * o], q = [[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], d, tot]; tot += d; return q; });
      for (const [a, b] of sg) h += `<path d="M${F(a[0])} ${F(a[1])}L${F(b[0])} ${F(b[1])}" stroke="${c}" stroke-width="1.5" stroke-dasharray="3 4"/>`;
      for (let k = 0; k < 3; k++) { const d = ((u.still ? 0.2 * tot : now * 0.11) + k * tot / 3) % tot, s = sg.find(q => d <= q[3] + q[2]) || sg[0], q = mid(s[0], s[1], (d - s[3]) / s[2]); h += `<circle cx="${F(q[0])}" cy="${F(q[1])}" r="5" fill="${c}"/>`; } return h; }).join('');
  }
  packets(sim) {
    const vis = this.vis = sim.flight.filter(p => !p.quiet), lone = vis.length < 9; let h = '';
    vis.forEach((p, vi) => { const t = this.topo.links.find(l => l.id === p.link.id), hub = t.type === 'lan' ? this.hub(t) : null, A = this.P[p.from.r.id], fr = Math.min(1, (sim.now - p.t0) / (p.t1 - p.t0)), same = vis.slice(0, vi).filter(q => q.from === p.from).length, l = p.body.lsas || p.body.hdrs || p.body.reqs || [], tx = p.type + (lone && l.length && p.type !== 'DBD' ? ` T${l[0].type} ${l[0].lsid}${l.length > 1 ? ' +' + (l.length - 1) : ''}` : '');
      (hub && fr >= 0.5 ? p.to.map(x => this.P[x.r.id]) : [null]).forEach(B => { let a = A, b, f = fr; if (hub) { if (B) { a = hub; b = B; f = fr * 2 - 1; } else { b = hub; f = fr * 2; } } else b = this.P[t.a === p.from.r.id ? t.b : t.a]; if (p.lost) f = Math.min(f, 0.5);
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d], e = (this.R + 8) / d, q = mid(a, b, e + f * (1 - 2 * e)), o = 17 + same * 21, x = q[0] + n[0] * o, y = q[1] + n[1] * o, w = tx.length * 7 + 12, side = Math.abs(n[0]) > 0.6 ? n[0] : 0, X = Math.max(2, Math.min(this.w - w - 2, side > 0 ? x - 9 : side < 0 ? x - w + 9 : x - w / 2));
        h += `<g data-k="p:${vi}" class="pk" opacity="${p.lost ? Math.max(0.12, 1 - fr) : 1}"><rect x="${F(X)}" y="${F(y - 10)}" width="${F(w)}" height="20" rx="4" fill="${PK[p.type]}"/><text x="${F(X + w / 2)}" y="${F(y + 4.5)}" fill="${p.type === 'LSU' || p.type === 'LSAck' ? '#101418' : '#fff'}">${tx}</text></g>`; }); });
    return h;
  }
}

/* Neighbour state machine: one token per router that could be a neighbour of the selected one. */
const SN = ['Down', 'Init', '2-Way', 'ExStart', 'Exchange', 'Loading', 'Full'];
const HINT = ['No Hello heard, or the neighbour was lost', 'A Hello was heard, but it does not list this router yet', 'Both sides see each other. DROthers stop here with each other', 'The two agree who is master', 'They swap LSA headers in DBD packets', 'Missing LSAs are requested and received', 'Both databases match'];
class States {
  constructor(host) { this.host = host; this.el = mk(host, 'fsm'); this.el.setAttribute('role', 'img'); this.a = g(this.el); this.b = g(this.el); this.tk = new Map(); }
  draw(sim, sel, last) {
    const w = this.host.clientWidth, h = 82, c = w / 7, bw = Math.min(82, c - (w < 480 ? 5 : 9)), y = 22, r = sim.R[sel], X = i => c * (i + 0.5); if (!w) return; this.el.setAttribute('viewBox', `0 0 ${w} ${h}`); this.el.classList.toggle('sm', w < 480);
    const T = []; for (const f of r.ifs) if (f.link) for (const x of f.link.ends) if (x !== f) { const n = f.nbrs.get(x.ip); T.push({ id: x.r.id, s: r.on && n ? n.state : 0 }); }
    const at = new Set(T.map(t => t.s)); let s = '';
    for (let i = 0; i < 6; i++) { const on = last && last.from === i && last.st === i + 1; s += `<path class="ed${on ? ' go' : ''}" d="M${F(X(i) + bw / 2)} ${y + 12}H${F(X(i + 1) - bw / 2 - 1)}"/>`; }
    if (last && last.st !== last.from + 1) { const a = X(last.from), b = X(last.st), bk = last.st < last.from; s += `<path class="ed ${bk ? 'bk' : 'go'}" d="M${F(a)} ${y}C${F(a)} 0 ${F(b)} 0 ${F(b)} ${y - 7}"/><path class="${bk ? 'hb' : 'hg'}" d="M${F(b - 5)} ${y - 8}h10l-5 8z"/>`; }
    SN.forEach((n, i) => { s += `<g class="sn${at.has(i) ? ' at' + (i === 6 ? ' full' : '') : ''}"><title>${HINT[i]}</title><rect x="${F(X(i) - bw / 2)}" y="${y}" width="${F(bw)}" height="24" rx="6"/><text x="${F(X(i))}" y="${y + 16.5}">${n}</text></g>`; });
    put(this.a, s); const seen = new Set();
    for (const t of T) { const m = T.filter(x => x.s === t.s), i = m.indexOf(t), row = Math.floor(i / 2), inRow = Math.min(2, m.length - row * 2), x = X(t.s) + (i % 2 - (inRow - 1) / 2) * 27, yy = 50 + row * 17; let e = this.tk.get(t.id); if (!e) { e = g(this.b); e.setAttribute('class', 'tk'); e.innerHTML = `<rect x="-12.5" width="25" height="16" rx="8"/><text y="12.5">${t.id}</text>`; this.tk.set(t.id, e); } const tr = `translate(${F(x)}px,${yy}px)`; if (e.style.transform !== tr) e.style.transform = tr; seen.add(t.id); }
    for (const [k, e] of this.tk) if (!seen.has(k)) { e.remove(); this.tk.delete(k); }
    this.el.setAttribute('aria-label', T.map(t => `${t.id} is ${SN[t.s]}`).join(', '));
  }
}
root.View = View; root.States = States; root.PKCOL = PK; root.LTCOL = LT;
})(window);
