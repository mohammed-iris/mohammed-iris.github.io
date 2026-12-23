/* OSPFv2 discrete-event engine, after RFC 2328 (and RFC 3101 for NSSA). Time is in milliseconds. No DOM. */
(function (root) {
'use strict';
const ST = ['Down','Init','2-Way','ExStart','Exchange','Loading','Full'];
const D = 0, INIT = 1, TWO = 2, EXS = 3, EXC = 4, LOAD = 5, FULL = 6;
const HOP = 1, RXMT = 5000, MAXAGE = 3600, SEQ0 = 0x80000001;
const T_START = 50, T_HOLD = 200, T_MAX = 5000;
const ip2n = s => s.split('.').reduce((a, b) => a * 256 + +b, 0);
const n2ip = n => [24, 16, 8, 0].map(k => Math.floor(n / 2 ** k) % 256).join('.');
const maskOf = p => n2ip(p ? 2 ** 32 - 2 ** (32 - p) : 0);
const plenOf = m => { let n = ip2n(m), c = 0; while (n) { n = (n * 2) % 2 ** 32; c++; } return c; };
const netOf = (ip, p) => n2ip(Math.floor(ip2n(ip) / 2 ** (32 - p)) * 2 ** (32 - p));
const pfx = (ip, p) => netOf(ip, p) + '/' + p;
const inPfx = (ip, px) => { const [n, p] = px.split('/'); return netOf(ip, +p) === n; };
const keyOf = l => l.type + '|' + l.lsid + '|' + l.adv;
const hex = n => '0x' + n.toString(16).toUpperCase();
function cksum(l) { const s = JSON.stringify([l.type, l.lsid, l.adv, l.seq, l.body]); let a = 0, b = 0; for (let i = 0; i < s.length; i++) { a = (a + s.charCodeAt(i)) % 255; b = (b + a) % 255; } return b * 256 + a; }
function lsaLen(l) { const b = l.body; return 20 + (l.type === 1 ? 4 + 12 * b.links.length : l.type === 2 ? 4 + 4 * b.routers.length : l.type <= 4 ? 8 : 16); }
const LNAME = { 1: 'Router', 2: 'Network', 3: 'Summary', 4: 'ASBR summary', 5: 'External', 7: 'NSSA external' };

class Sim {
  constructor(topo) {
    this.now = 0; this.q = []; this.n = 0; this.log = []; this.flight = []; this.pid = 0; this.incident = -1; this.halt = false;
    this.topo = topo; this.areas = topo.areas; this.R = {}; this.L = {};
    for (const l of topo.links) this.L[l.id] = { ...l, up: true, silent: false, ends: [] };
    topo.routers.forEach((c, i) => {
      const r = this.R[c.id] = { id: c.id, cfg: c, idx: i, on: true, ifs: [], ext: (c.ext || []).map(x => ({ ...x })), gen: 0 };
      (c.loops || []).forEach((o, k) => this.addLoop(r, o, k));
    });
    for (const l of Object.values(this.L)) {
      const m = l.type === 'lan' ? l.members : [l.a, l.b]; const [net, p] = l.net.split('/');
      m.forEach((id, k) => {
        const r = this.R[id], o = (l.opt || {})[id] || {}, k2 = o.host || (l.type === 'lan' ? +id.replace(/\D/g, '') : k + 1);
        const f = { id: id + ':' + l.id, r, name: 'Gi0/' + r.ifs.filter(x => x.type !== 'loop').length, link: l, ip: n2ip(ip2n(net) + k2), plen: +p, cost: o.cost || l.cost || 10, area: o.area ?? l.area ?? 0, type: l.type, prio: o.prio ?? 1, hello: o.hello || 10, dead: o.dead || (o.hello ? o.hello * 4 : 40), mtu: o.mtu || 1500, up: true };
        this.resetIf(f); r.ifs.push(f); l.ends.push(f);
      });
    }
    for (const r of Object.values(this.R)) { this.wipe(r); r.rid = this.pickRid(r); this.at(r.idx * 120, () => this.boot(r)); }
  }
  addLoop(r, o, k) { r.ifs.push({ id: r.id + ':lo' + k, r, name: 'Loopback' + k, ip: o.ip, plen: o.plen || 32, cost: 1, area: o.area || 0, type: 'loop', p2pMode: !!o.p2p, up: true, nbrs: new Map() }); }
  pickRid(r) { if (r.cfg.rid) return r.cfg.rid; const hi = a => a.filter(f => f.up).map(f => f.ip).sort((x, y) => ip2n(y) - ip2n(x))[0]; return hi(r.ifs.filter(f => f.type === 'loop')) || hi(r.ifs); }
  resetIf(f) { f.nbrs = new Map(); f.state = 'Down'; f.dr = f.bdr = '0.0.0.0'; f.lastHello = ''; f.gen = (f.gen || 0) + 1; }
  wipe(r) { r.gen++; r.db = {}; r.ext5 = new Map(); r.own = new Map(); r.thr = {}; r.rib = new Map(); r.gone = []; r.spf = {}; r.rt = {}; r.spfN = 0; r.spfAt = -1; r.spfThr = {}; r.spfSet = false; r.out = null; r.asbrT = new Map(); }

  /* scheduler */
  at(t, fn) { const e = { t: Math.max(t, this.now), n: this.n++, fn }; let i = this.q.length; while (i && (this.q[i - 1].t < e.t || (this.q[i - 1].t === e.t && this.q[i - 1].n < e.n))) i--; this.q.splice(i, 0, e); }
  run(t, stop) { this.halt = false; while (this.q.length && this.q[this.q.length - 1].t <= t) { const e = this.q.pop(); this.now = e.t; e.fn(); if (stop && this.halt) return true; } this.now = Math.max(this.now, t); return false; }
  say(kind, r, text, x) { this.log.push({ t: this.now, kind, r: r ? r.id : null, text, ...x }); if (kind !== 'pkt') this.halt = true; }

  /* lifecycle */
  boot(r) { r.on = true; const g = r.gen; this.say('if', r, `${r.id} starts OSPF with router ID ${r.rid}`); for (const f of r.ifs) if (f.type !== 'loop' && f.link.up) this.ifUp(f); this.originate(r); this.at(this.now + 1, () => { if (r.gen === g) this.needSpf(r); }); }
  ifUp(f) {
    f.up = true; this.resetIf(f); f.state = f.type === 'lan' ? (f.prio ? 'Waiting' : 'DROther') : 'P2P';
    const g = f.gen; const tick = () => { if (f.gen !== g || !f.r.on) return; this.hello(f); this.at(this.now + f.hello * 1000, tick); }; tick();
    if (f.state === 'Waiting') this.at(this.now + f.dead * 1000, () => { if (f.gen === g && f.state === 'Waiting') { this.say('dr', f.r, `${f.r.id} wait timer (${f.dead} s) ends, so it runs the election`); this.elect(f); } });
  }
  ifDown(f, why) {
    if (!f.up) return; f.up = false; this.say('if', f.r, `${f.r.id} ${f.name} goes down${why ? ' (' + why + ')' : ''}`);
    for (const n of [...f.nbrs.values()]) this.kill(f, n, 'interface down', true);
    this.resetIf(f);
    for (const [p, e] of [...f.r.rib]) { e.nh = e.nh.filter(h => h.f !== f); if (!e.nh.length && !(e.f && e.f !== f && e.f.up)) this.dropRoute(f.r, p, e); }
    this.originate(f.r); this.needSpf(f.r);
  }
  dropRoute(r, p, e) { r.rib.delete(p); r.gone.push({ p, code: e.code, cost: e.cost, at: this.now, lg: this.log.length }); }
  linkCheck(l) { return l.up && l.ends.every(f => f.r.on); }
  sync(l, why) { for (const f of l.ends) { const ok = f.r.on && l.up && (l.type === 'lan' || this.linkCheck(l)); if (ok && !f.up) { this.say('if', f.r, `${f.r.id} ${f.name} comes up`); this.ifUp(f); this.originate(f.r); this.needSpf(f.r); } else if (!ok && f.up && f.r.on) this.ifDown(f, why); } }

  /* user and script actions */
  act(a) {
    this.incident = this.now; const l = this.L[a.link], r = this.R[a.r];
    const A = {
      cut: () => { this.say('act', null, `Link ${this.lname(l)} is cut`); l.up = false; this.flight = this.flight.filter(p => p.link !== l); this.sync(l, 'no carrier'); },
      restore: () => { this.say('act', null, `Link ${this.lname(l)} is restored`); l.up = true; l.silent = false; this.sync(l); },
      silent: () => { l.silent = true; this.say('act', null, `Link ${this.lname(l)} stops passing packets, but both ports stay up`); },
      cost: () => { l.ends.forEach(f => { if (!a.r || f.r.id === a.r) f.cost = a.cost; }); this.say('act', null, `Cost of ${this.lname(l)} is now ${a.cost}${a.r ? ' on ' + a.r : ' on both ends'}`); l.ends.forEach(f => { this.originate(f.r); this.needSpf(f.r); }); },
      off: () => { this.say('act', null, `${r.id} loses power`); r.on = false; this.wipe(r); r.ifs.forEach(f => { if (f.type !== 'loop') { this.resetIf(f); f.up = false; } }); this.flight = this.flight.filter(p => p.from.r !== r); r.ifs.forEach(f => f.link && this.sync(f.link, 'no carrier')); },
      on: () => { this.say('act', null, `${r.id} powers on`); r.on = true; r.rid = this.pickRid(r); r.ifs.forEach(f => { if (f.type !== 'loop') f.up = f.link.up && f.link.ends.every(x => x.r.on || f.type === 'lan'); }); r.ifs.forEach(f => { if (f.link && f.link.type !== 'lan') for (const x of f.link.ends) if (x !== f && x.r.on && f.link.up && !x.up) { this.ifUp(x); this.originate(x.r); } }); const up = r.ifs.filter(f => f.type !== 'loop' && !f.up); this.boot(r); up.forEach(f => { f.up = false; this.resetIf(f); }); },
      loop: () => { const k = r.ifs.filter(f => f.type === 'loop').length; this.addLoop(r, a.loop, k); this.say('act', r, `${r.id} gets Loopback${k} ${a.loop.ip}/${a.loop.plen || 32}`); this.originate(r); this.needSpf(r); },
      loopMode: () => { const f = r.ifs.find(x => x.type === 'loop'); f.p2pMode = a.p2p; this.say('act', r, `${r.id} Loopback0: "ip ospf network point-to-point" ${a.p2p ? 'added' : 'removed'}`); this.originate(r); },
      clear: () => this.clear(r),
      redist: () => { r.ext.push({ ...a.ext }); this.say('act', r, `${r.id} redistributes ${a.ext.net} as E${a.ext.e}, metric ${a.ext.metric}`); this.originate(r); this.needSpf(r); },
      set: () => { const f = r.ifs.find(x => x.link === l); Object.assign(f, a.set); if (a.set.hello) f.dead = a.set.hello * 4; this.say('act', r, `${r.id} ${f.name}: ${Object.entries(a.set).map(([k, v]) => k + ' set to ' + v).join(', ')}`); if (a.set.area !== undefined) { for (const n of [...f.nbrs.values()]) this.kill(f, n, 'area changed'); } const g = f.gen; if (f.up) { this.resetIf(f); this.ifUp(f); } this.originate(r); this.needSpf(r); },
      rid: () => { r.cfg = { ...r.cfg, rid: a.rid }; this.say('act', r, `${r.id}: router-id ${a.rid} configured`); this.clear(r); }
    };
    A[a.do]();
  }
  clear(r) {
    this.say('act', r, `${r.id}: clear ip ospf process`);
    this.turn(r, () => { for (const o of [...r.own.values()]) this.flush(r, o); });
    this.at(this.now + 10, () => { const old = r.rid; for (const f of r.ifs) if (f.type !== 'loop') for (const n of [...f.nbrs.values()]) this.kill(f, n, 'process cleared', true); r.on = true; this.wipe(r); r.rid = this.pickRid(r); if (old !== r.rid) this.say('if', r, `${r.id} router ID changes from ${old} to ${r.rid}`); this.boot(r); });
  }
  lname(l) { return l.type === 'lan' ? 'LAN ' + l.net : l.a + '–' + l.b; }

  /* packets */
  send(f, dst, type, body) {
    if (!f.up || !f.r.on) return;
    const p = { id: ++this.pid, type, from: f, src: f.ip, dst, rid: f.r.rid, area: f.area, body, link: f.link, t0: this.now, t1: this.now + HOP, lost: f.link.silent };
    p.to = f.link.ends.filter(x => x !== f && (dst === '224.0.0.5' || (dst === '224.0.0.6' && (x.state === 'DR' || x.state === 'BDR')) || x.ip === dst));
    p.quiet = false;
    if (type === 'Hello') { const s = JSON.stringify(body); p.quiet = p.lost ? !f.nbrs.size : s === f.lastHello && !p.to.some(x => x.up && x.r.on && ![...x.nbrs.values()].some(n => n.ip === f.ip)); f.lastHello = s; }
    this.flight.push(p); if (!p.quiet) { this.log.push({ t: this.now, kind: 'pkt', r: f.r.id, text: this.ptext(p), pkt: p }); this.halt = true; }
    this.at(p.t1, () => { const i = this.flight.indexOf(p); if (i < 0) return; this.flight.splice(i, 1); if (p.lost || f.link.silent) return; for (const x of p.to) if (x.up && x.r.on && x.state !== 'Down') this.turn(x.r, () => this.recv(x, p)); });
  }
  ptext(p) {
    const b = p.body, who = p.dst === '224.0.0.5' ? 'all OSPF routers' : p.dst === '224.0.0.6' ? 'the DR and BDR' : p.to.map(x => x.r.id).join(', ') || p.dst, s = p.from.r.id;
    const list = a => a.slice(0, 3).map(l => 'Type ' + l.type + ' ' + l.lsid).join(', ') + (a.length > 3 ? ` and ${a.length - 3} more` : '');
    if (p.type === 'Hello') return `${s} sends Hello to ${who}` + (b.nbrs.length ? `, listing ${b.nbrs.join(', ')}` : ', listing no neighbours') + (p.lost ? ' (lost)' : '');
    if (p.type === 'DBD') return `${s} sends DBD to ${who}: ` + (b.I ? 'opening bid to be master' : b.hdrs.length ? `${b.hdrs.length} LSA header${b.hdrs.length > 1 ? 's' : ''}` : 'empty, confirms the last one');
    if (p.type === 'LSR') return `${s} asks ${who} for ${list(b.reqs)}`;
    if (p.type === 'LSU') return `${s} sends LSU to ${who}: ${list(b.lsas)}` + (b.lsas.some(l => l.age >= MAXAGE) ? ' (MaxAge, flush)' : '') + (b.rx ? ' (retransmission)' : '');
    return `${s} acknowledges ${list(b.hdrs)}`;
  }
  turn(r, fn) { if (r.out) return fn(); r.out = new Map(); fn(); const o = r.out; r.out = null; if (o) for (const [f, m] of o) this.send(f, f.type === 'lan' && f.state !== 'DR' && f.state !== 'BDR' ? '224.0.0.6' : '224.0.0.5', 'LSU', { lsas: [...m.values()] }); }
  hello(f) { const at = this.areas[f.area] || {}; this.send(f, '224.0.0.5', 'Hello', { mask: maskOf(f.plen), hello: f.hello, dead: f.dead, prio: f.prio, E: !/stub|nssa/.test(at.type || ''), N: at.type === 'nssa', dr: f.dr, bdr: f.bdr, nbrs: [...f.nbrs.values()].filter(n => n.state >= INIT).map(n => n.rid).sort() }); }
  recv(f, p) {
    if (p.area !== f.area) return this.bad(f, p, `drops ${p.type} from ${p.src}: area ${p.area} does not match its area ${f.area}`);
    if (p.type === 'Hello') return this.rxHello(f, p);
    const n = f.nbrs.get(p.src); if (!n || n.rid !== p.rid) return;
    ({ DBD: this.rxDbd, LSR: this.rxLsr, LSU: this.rxLsu, LSAck: this.rxAck })[p.type].call(this, f, n, p);
  }
  bad(f, p, t) { const k = f.id + t; this.badSeen = this.badSeen || {}; if (this.badSeen[k] === undefined || this.now - this.badSeen[k] > 25000) { this.badSeen[k] = this.now; this.say('err', f.r, f.r.id + ' ' + t); } }
  rxHello(f, p) {
    const h = p.body, at = this.areas[f.area] || {}, r = f.r;
    if (h.hello !== f.hello || h.dead !== f.dead) return this.bad(f, p, `drops Hello from ${p.src}: hello/dead ${h.hello}/${h.dead} s, expected ${f.hello}/${f.dead} s`);
    if (f.type === 'lan' && h.mask !== maskOf(f.plen)) return this.bad(f, p, `drops Hello from ${p.src}: subnet mask differs`);
    if (h.E !== !/stub|nssa/.test(at.type || '')) return this.bad(f, p, `drops Hello from ${p.src}: stub flag differs`);
    if (p.rid === r.rid) return this.bad(f, p, `drops Hello from ${p.src}: it carries this router's own ID ${r.rid} (duplicate router ID)`);
    let n = f.nbrs.get(p.src), fresh = false;
    if (n && n.rid !== p.rid) { this.kill(f, n, 'router ID changed'); n = null; }
    if (!n) { n = { rid: p.rid, ip: p.src, rtr: p.from.r.id, state: D, req: new Map(), rx: new Map(), gen: 0, prio: h.prio, dr: h.dr, bdr: h.bdr }; f.nbrs.set(p.src, n); fresh = true; }
    n.deadAt = this.now + f.dead * 1000; const g = n; this.at(n.deadAt, () => { if (f.nbrs.get(p.src) === g && this.now >= g.deadAt) this.kill(f, g, `no Hello for ${f.dead} s`); });
    const was = { p: n.prio, dr: n.dr, b: n.bdr }; n.prio = h.prio; n.dr = h.dr; n.bdr = h.bdr;
    if (n.state === D) this.nst(f, n, INIT, 'first Hello heard');
    let chg = false;
    if (h.nbrs.includes(r.rid)) { if (n.state === INIT) { this.nst(f, n, TWO, 'sees its own ID in the Hello'); chg = true; this.adj(f, n); } }
    else if (n.state >= TWO) { this.nst(f, n, INIT, 'its own ID is gone from the Hello'); this.clr(n); chg = true; }
    if (fresh) this.at(this.now + 1, () => { if (f.up && r.on) this.hello(f); });
    if (f.type === 'lan') {
      if (f.state === 'Waiting') { if (n.state >= TWO && (h.bdr === p.src || (h.dr === p.src && h.bdr === '0.0.0.0'))) { this.say('dr', r, `${r.id} hears an existing DR/BDR and stops waiting`); this.elect(f); } }
      else if (n.state >= TWO && (chg || was.p !== h.prio || (was.dr === n.ip) !== (h.dr === n.ip) || (was.b === n.ip) !== (h.bdr === n.ip))) this.elect(f);
    }
    if (chg) this.originate(r);
  }
  nst(f, n, s, why) { if (n.state === s) return; const o = n.state; n.state = s; n.at = this.now; n.lg = this.log.length; this.say('nbr', f.r, `${f.r.id}: neighbour ${n.rtr} ${ST[o]} → ${ST[s]}${why ? ', ' + why : ''}`, { st: s, from: o, nb: n.rtr, why }); if (s === FULL || o === FULL) this.originate(f.r); }
  clr(n) { n.req.clear(); n.rx.clear(); n.gen++; n.lastDbd = null; }
  kill(f, n, why, q) { this.nst(f, n, D, why); this.clr(n); f.nbrs.delete(n.ip); this.sweep(f.r); if (!q) { if (f.type === 'lan' && f.state !== 'Waiting') this.elect(f); this.originate(f.r); } }
  wants(f, n) { return f.type !== 'lan' || ['DR', 'BDR'].includes(f.state) || n.ip === f.dr || n.ip === f.bdr; }
  adj(f, n) { if (n.state === TWO && f.state !== 'Waiting' && this.wants(f, n)) { this.nst(f, n, EXS, 'they agree to synchronise'); this.exstart(f, n); } else if (n.state > TWO && !this.wants(f, n)) { this.clr(n); this.nst(f, n, TWO, 'no adjacency needed'); } }

  /* DR election, RFC 2328 section 9.4 */
  elect(f) {
    const me = { ip: f.ip, prio: f.prio, get dr() { return f.dr; }, get bdr() { return f.bdr; }, rid: f.r.rid }, old = f.state, od = f.dr, ob = f.bdr;
    const calc = () => {
      const c = [me, ...[...f.nbrs.values()].filter(n => n.state >= TWO)].filter(x => x.prio > 0), best = a => a.sort((x, y) => y.prio - x.prio || ip2n(y.rid) - ip2n(x.rid))[0];
      const nd = c.filter(x => x.dr !== x.ip), claim = nd.filter(x => x.bdr === x.ip), b = best(claim.length ? claim : nd), d = best(c.filter(x => x.dr === x.ip)) || b;
      f.bdr = b && b !== d ? b.ip : (d === b ? '0.0.0.0' : b ? b.ip : '0.0.0.0'); f.dr = d ? d.ip : '0.0.0.0';
      f.state = f.dr === f.ip ? 'DR' : f.bdr === f.ip ? 'BDR' : 'DROther';
    };
    calc(); if (f.state !== old || f.dr === f.ip !== (od === f.ip) || f.bdr === '0.0.0.0') calc();
    if (od !== f.dr || ob !== f.bdr || old !== f.state) {
      const nm = ip => { const x = f.link.ends.find(e => e.ip === ip); return x ? x.r.id : 'none'; };
      this.say('dr', f.r, `${f.r.id} elects DR ${nm(f.dr)}, BDR ${nm(f.bdr)}, so ${f.r.id} is ${f.state}`);
      for (const n of f.nbrs.values()) if (n.state >= TWO) this.adj(f, n);
      this.originate(f.r); const g = f.gen; this.at(this.now + 1, () => { if (f.gen === g) this.hello(f); });
    }
  }

  /* database exchange */
  exstart(f, n) { this.clr(n); n.ddseq = 1000 + f.r.idx * 777 + (this.now % 500 | 0); n.master = true; this.dbd(f, n, { I: 1, M: 1, MS: 1, seq: n.ddseq, hdrs: [] }, true); }
  dbd(f, n, b, rx) { b.mtu = f.mtu; n.lastDbd = b; this.send(f, n.ip, 'DBD', b); if (rx) { const g = n.gen; const again = () => { if (n.gen === g && n.lastDbd === b && (n.state === EXS || n.state === EXC) && f.nbrs.get(n.ip) === n) { n.tries = (n.tries || 0) + 1; this.send(f, n.ip, 'DBD', { ...b }); if (n.tries < 30) this.at(this.now + RXMT, again); } }; this.at(this.now + RXMT, again); } }
  hdr(l) { return { type: l.type, lsid: l.lsid, adv: l.adv, seq: l.seq, ck: l.ck, age: this.age(l), body: l.body }; }
  heads(r, f) { const a = [...this.dbOf(r, f.area).values()]; if (!/stub|nssa/.test((this.areas[f.area] || {}).type || '')) a.push(...r.ext5.values()); return a.filter(l => this.age(l) < MAXAGE).map(l => this.hdr(l)); }
  rxDbd(f, n, p) {
    const b = p.body, r = f.r;
    if (b.mtu > f.mtu) return this.bad(f, p, `ignores DBD from ${p.src}: MTU ${b.mtu} is larger than its own ${f.mtu}`);
    if (n.state === INIT) { this.nst(f, n, TWO, 'DBD received'); this.adj(f, n); }
    const init = b.I && b.M && b.MS;
    if (n.state === EXS) {
      if (init && ip2n(n.rid) > ip2n(r.rid)) { n.master = false; n.ddseq = b.seq; this.nst(f, n, EXC, `${n.rtr} has the higher ID and is master`); this.dbd(f, n, { I: 0, M: 0, MS: 0, seq: n.ddseq, hdrs: this.heads(r, f) }); }
      else if (!b.I && !b.MS && b.seq === n.ddseq && ip2n(n.rid) < ip2n(r.rid)) { this.nst(f, n, EXC, `${r.id} has the higher ID and is master`); this.want(f, n, b.hdrs); n.ddseq++; this.dbd(f, n, { I: 0, M: 0, MS: 1, seq: n.ddseq, hdrs: this.heads(r, f) }, true); }
    } else if (n.state === EXC) {
      if (n.master) { if (!b.MS && b.seq === n.ddseq) { this.want(f, n, b.hdrs); this.xdone(f, n); } }
      else if (b.seq === n.ddseq) this.send(f, n.ip, 'DBD', n.lastDbd);
      else if (b.seq === n.ddseq + 1) { n.ddseq = b.seq; this.want(f, n, b.hdrs); this.dbd(f, n, { I: 0, M: 0, MS: 0, seq: n.ddseq, hdrs: [] }); this.xdone(f, n); }
    } else if (n.state >= LOAD) {
      if (init) { this.nst(f, n, EXS, 'peer restarted the exchange'); this.exstart(f, n); }
      else if (!n.master && b.seq === n.ddseq && b.MS) this.send(f, n.ip, 'DBD', n.lastDbd);
    }
  }
  want(f, n, hs) { for (const h of hs) { const c = this.find(f.r, f.area, h); if (!c || this.cmp(h, this.hdr(c)) > 0) n.req.set(keyOf(h), h); } }
  xdone(f, n) { if (!n.req.size) return this.nst(f, n, FULL, 'databases already match'); this.nst(f, n, LOAD, `${n.req.size} LSA${n.req.size > 1 ? 's' : ''} missing or older`); this.lsr(f, n); }
  lsr(f, n) { this.send(f, n.ip, 'LSR', { reqs: [...n.req.values()] }); const g = n.gen; this.at(this.now + RXMT, () => { if (n.gen === g && n.state === LOAD && n.req.size) this.lsr(f, n); }); }
  rxLsr(f, n, p) { if (n.state < EXC) return; const a = p.body.reqs.map(q => this.find(f.r, f.area, q)).filter(Boolean); if (a.length) this.lsuTo(f, n, a); }
  lsuTo(f, n, a, rx) { this.send(f, n.ip, 'LSU', { lsas: a.map(l => this.tx(l)), rx }); }
  tx(l) { return { ...this.hdr(l), age: Math.min(MAXAGE, this.age(l) + 1) }; }

  /* database */
  dbOf(r, a) { return r.db[a] || (r.db[a] = new Map()); }
  store(r, a, type) { return type === 5 ? r.ext5 : this.dbOf(r, a); }
  find(r, a, h) { return this.store(r, a, h.type).get(keyOf(h)); }
  age(l) { return l.age0 >= MAXAGE ? MAXAGE : Math.min(MAXAGE, l.age0 + Math.floor((this.now - l.at) / 1000)); }
  cmp(a, b) { if (a.seq !== b.seq) return a.seq > b.seq ? 1 : -1; if (a.ck !== b.ck) return a.ck > b.ck ? 1 : -1; const x = a.age >= MAXAGE, y = b.age >= MAXAGE; return x === y ? 0 : x ? 1 : -1; }
  install(r, a, l) { const s = this.store(r, a, l.type), k = keyOf(l), o = s.get(k), n = { type: l.type, lsid: l.lsid, adv: l.adv, seq: l.seq, ck: l.ck, body: l.body, age0: l.age, at: this.now, lg: this.log.length, area: l.type === 5 ? 'AS' : a, prevSeq: o ? o.seq : null }; s.set(k, n); this.unrx(r, k, n);
    if (!o || (this.age(o) >= MAXAGE) !== (n.age0 >= MAXAGE) || JSON.stringify(o.body) !== JSON.stringify(n.body)) this.needSpf(r); return n; }
  unrx(r, k, n) { for (const f of r.ifs) for (const x of f.nbrs.values()) { const o = x.rx.get(k); if (o && this.cmp(this.hdr(n), this.hdr(o)) > 0) x.rx.delete(k); } }
  scope(r, a, type) { return r.ifs.filter(f => f.type !== 'loop' && f.up && (type === 5 ? !/stub|nssa/.test((this.areas[f.area] || {}).type || '') : f.area === a)); }
  rxLsu(f, n, p) {
    if (n.state < EXC) return; const r = f.r, acks = [], direct = [], back = [];
    for (const l of p.body.lsas) {
      const at = (this.areas[f.area] || {}).type || ''; if ((l.type === 5 && /stub|nssa/.test(at)) || (l.type === 7 && at !== 'nssa')) continue;
      const k = keyOf(l), cur = this.find(r, f.area, l), c = cur ? this.cmp(l, this.hdr(cur)) : 1;
      if (l.age >= MAXAGE && !cur && !r.ifs.some(i => [...i.nbrs.values()].some(x => x.state === EXC || x.state === LOAD))) { direct.push(l); continue; }
      if (c > 0) {
        const inst = this.install(r, f.area, l); const echoed = this.flood(r, f.area, inst, f, n);
        if (!echoed && !(f.state === 'BDR' && n.ip !== f.dr)) acks.push(l);
        const q = n.req.get(k); if (q && this.cmp(l, q) >= 0) n.req.delete(k);
        if (l.adv === r.rid) this.fight(r, f.area, inst);
      } else {
        const q = n.req.get(k); if (q && this.cmp(l, q) >= 0) n.req.delete(k);
        if (c === 0) { if (n.rx.has(k)) { n.rx.delete(k); if (f.state === 'BDR' && n.ip === f.dr) acks.push(l); } else direct.push(l); p.dup = (p.dup || 0) + 1; }
        else if (this.age(cur) < MAXAGE) back.push(cur);
      }
    }
    if (p.dup === p.body.lsas.length) this.log.push({ t: this.now, kind: 'dup', r: r.id, text: `${r.id} already has this instance, so it does not flood it again` });
    if (acks.length) this.at(this.now + 2, () => this.send(f, f.type === 'lan' && !['DR', 'BDR'].includes(f.state) ? '224.0.0.6' : '224.0.0.5', 'LSAck', { hdrs: acks }));
    if (direct.length) this.send(f, n.ip, 'LSAck', { hdrs: direct });
    if (back.length) this.lsuTo(f, n, back);
    if (n.state === LOAD && !n.req.size) this.nst(f, n, FULL, 'everything requested has arrived');
    this.sweep(r);
  }
  rxAck(f, n, p) { if (n.state < EXC) return; for (const h of p.body.hdrs) { const k = keyOf(h), o = n.rx.get(k); if (o && this.cmp(h, this.hdr(o)) === 0) n.rx.delete(k); } this.sweep(f.r); }
  flood(r, area, l, inF, inN) {
    let echoed = false; const k = keyOf(l), h = this.hdr(l);
    for (const f of this.scope(r, area, l.type)) {
      let any = false;
      for (const n of f.nbrs.values()) {
        if (n.state < EXC) continue;
        if (n.state < FULL) { const q = n.req.get(k); if (q) { const c = this.cmp(h, q); if (c < 0) continue; n.req.delete(k); if (c === 0) continue; } }
        if (n === inN) continue; n.rx.set(k, l); any = true;
      }
      if (!any) continue;
      if (f === inF && (inN.ip === f.dr || inN.ip === f.bdr) && f.type === 'lan') continue;
      if (f === inF && f.state === 'BDR') continue;
      if (f === inF) echoed = true;
      if (!r.out.has(f)) r.out.set(f, new Map()); r.out.get(f).set(k, this.tx(l));
      this.rxTimer(f);
    }
    return echoed;
  }
  rxTimer(f) { if (f.rxOn) return; f.rxOn = true; this.at(this.now + RXMT, () => { f.rxOn = false; if (!f.up || !f.r.on) return; let more = false; for (const n of f.nbrs.values()) if (n.rx.size && n.state >= EXC) { more = true; const old = [...n.rx.values()].filter(l => this.now - l.at >= RXMT - 1000); if (old.length) this.lsuTo(f, n, old, true); } if (more) this.rxTimer(f); }); }
  sweep(r) { const busy = r.ifs.some(f => [...f.nbrs.values()].some(n => n.state === EXC || n.state === LOAD)); if (busy) return; for (const s of [...Object.values(r.db), r.ext5]) for (const [k, l] of s) if (l.age0 >= MAXAGE && !r.ifs.some(f => [...f.nbrs.values()].some(n => n.rx.has(k)))) s.delete(k); }

  /* origination, with the IOS XE throttle 50 / 200 / 5000 ms */
  thr(o) { if (o.last === undefined || this.now - o.last > 2 * T_MAX) { o.hold = T_HOLD; o.last = this.now + T_START; return o.last; } const t = Math.max(this.now + 1, o.last + o.hold); o.hold = Math.min(T_MAX, o.hold * 2); o.last = t; return t; }
  put(r, area, type, lsid, body) {
    const l = { type, lsid, adv: r.rid, area, body }, ok = area + '/' + keyOf(l), prev = r.own.get(ok); l.k = ok; l.js = JSON.stringify(body);
    if (prev && prev.js === l.js) return; l.pend = prev && prev.pend; r.own.set(ok, l); this.later(r, l);
  }
  later(r, l) { if (l.pend) return; l.pend = true; const g = r.gen, t = r.thr[l.k] || (r.thr[l.k] = {}); this.at(this.thr(t), () => { const o = r.own.get(l.k); if (r.gen !== g || !r.on || !o) return; o.pend = false; this.turn(r, () => this.emit(r, o)); }); }
  emit(r, o, over) {
    const cur = this.find(r, o.area, o); if (cur && !over && cur.age0 < MAXAGE && JSON.stringify(cur.body) === o.js) return;
    const l = { type: o.type, lsid: o.lsid, adv: o.adv, body: o.body, seq: cur ? cur.seq + 1 : SEQ0, age: 0 }; l.ck = cksum(l);
    const i = this.install(r, o.area, l); this.say('lsa', r, `${r.id} originates Type ${o.type} ${LNAME[o.type]} LSA ${o.lsid}, sequence ${hex(l.seq)}`); this.flood(r, o.area, i);
  }
  flush(r, o) { r.own.delete(o.k); const c = this.find(r, o.area, o); if (!c || c.age0 >= MAXAGE) return; const i = this.install(r, o.area, { ...this.hdr(c), age: MAXAGE }); this.say('lsa', r, `${r.id} withdraws Type ${o.type} LSA ${o.lsid} by flooding it at MaxAge (3600 s)`); this.turn(r, () => { this.flood(r, o.area, i); this.sweep(r); }); }
  fight(r, area, l) {
    const ok = (l.type === 5 ? 'AS' : area) + '/' + keyOf(l), o = r.own.get(ok);
    if (l.age0 >= MAXAGE && !o) return;
    this.say('lsa', r, `${r.id} receives an LSA under its own ID that it did not send, and ${o ? 'answers with a higher sequence number' : 'flushes it'}`);
    if (o) { o.js2 = 1; if (!o.pend) { o.pend = true; const g = r.gen, t = r.thr[o.k] || (r.thr[o.k] = {}); this.at(this.thr(t), () => { const x = r.own.get(ok); if (r.gen !== g || !x) return; x.pend = false; this.turn(r, () => this.emit(r, x, true)); }); } }
    else { const i = this.install(r, area, { ...this.hdr(l), age: MAXAGE }); this.flood(r, area, i); }
  }
  activeAreas(r) { return [...new Set(r.ifs.filter(f => f.up && f.type !== 'loop').map(f => f.area))]; }
  isAbr(r) { const a = this.activeAreas(r); return a.length > 1 && a.includes(0); }
  originate(r) {
    if (!r.on) return; const abr = this.isAbr(r);
    const areas = [...new Set(r.ifs.filter(f => f.up).map(f => f.area))];
    for (const a of areas) {
      const links = [];
      for (const f of r.ifs) {
        if (!f.up || f.area !== a) continue;
        const stub = { t: 3, id: netOf(f.ip, f.plen), data: maskOf(f.plen), m: f.cost };
        if (f.type === 'loop') links.push(f.p2pMode ? stub : { t: 3, id: f.ip, data: '255.255.255.255', m: f.cost });
        else if (f.type === 'p2p') { for (const n of f.nbrs.values()) if (n.state === FULL) links.push({ t: 1, id: n.rid, data: f.ip, m: f.cost }); links.push(stub); }
        else { const full = [...f.nbrs.values()].filter(n => n.state === FULL), tr = f.dr === f.ip ? full.length : full.some(n => n.ip === f.dr); links.push(tr && f.state !== 'Waiting' ? { t: 2, id: f.dr, data: f.ip, m: f.cost } : stub); }
      }
      const at = (this.areas[a] || {}).type || ''; this.put(r, a, 1, r.rid, { B: abr, E: (r.ext.length > 0 || !!r.xlate) && !/stub$/.test(at), links });
    }
    for (const f of r.ifs) if (f.type === 'lan') { const full = [...f.nbrs.values()].filter(n => n.state === FULL).map(n => n.rid); if (f.up && f.state === 'DR' && full.length) this.put(r, f.area, 2, f.ip, { mask: maskOf(f.plen), routers: [r.rid, ...full.sort()] }); else { const o = r.own.get(f.area + '/2|' + f.ip + '|' + r.rid); if (o) this.flush(r, o); } }
    for (const a of Object.keys(r.db)) { const o = r.own.get(a + '/1|' + r.rid + '|' + r.rid); if (o && !areas.includes(+a)) this.flush(r, o); }
    const nssa = areas.find(a => (this.areas[a] || {}).type === 'nssa'), norm = areas.some(a => !/stub|nssa/.test((this.areas[a] || {}).type || ''));
    for (const x of r.ext) { const [n, p] = x.net.split('/'), b = { mask: maskOf(+p), e: x.e, m: x.metric, tag: 0 }; if (nssa !== undefined) { const lo = r.ifs.find(f => f.up && f.area === nssa && f.type === 'loop') || r.ifs.find(f => f.up && f.area === nssa); this.put(r, nssa, 7, n, { ...b, fwd: lo.ip, P: 1 }); } if (norm) this.put(r, 'AS', 5, n, { ...b, fwd: '0.0.0.0' }); }
  }

  /* SPF */
  needSpf(r) { if (r.spfSet || !r.on) return; r.spfSet = true; const g = r.gen; this.at(this.thr(r.spfThr), () => { if (r.gen !== g) return; r.spfSet = false; this.turn(r, () => this.spf(r)); }); }
  live(r, a, k) { const l = this.dbOf(r, a).get(k); return l && l.age0 < MAXAGE ? l : null; }
  dijkstra(r, a) {
    const db = this.dbOf(r, a), nets = {}; for (const l of db.values()) if (l.type === 2 && l.age0 < MAXAGE) nets[l.lsid] = l;
    const rl = id => this.live(r, a, `1|${id}|${id}`), root = { id: 'r:' + r.rid, d: 0, nh: [], par: [] }; if (!rl(r.rid)) return null;
    const cand = new Map([[root.id, root]]), done = new Map(), steps = [];
    while (cand.size) {
      const v = [...cand.values()].sort((x, y) => x.d - y.d || (x.id[0] === 'n' ? -1 : 1) - (y.id[0] === 'n' ? -1 : 1) || (x.id < y.id ? -1 : 1))[0]; cand.delete(v.id); done.set(v.id, v);
      const id = v.id.slice(2), isR = v.id[0] === 'r', edges = [];
      if (isR) { for (const k of rl(id).body.links) { if (k.t === 1) { const w = rl(k.id), b = w && w.body.links.find(x => x.t === 1 && x.id === id); if (b) edges.push({ to: 'r:' + k.id, m: k.m, my: k.data, ip: b.data }); } else if (k.t === 2 && nets[k.id] && nets[k.id].body.routers.includes(id)) edges.push({ to: 'n:' + k.id, m: k.m, my: k.data, ip: null }); } }
      else for (const q of nets[id].body.routers) { const w = rl(q), b = w && w.body.links.find(x => x.t === 2 && x.id === id); if (b) edges.push({ to: 'r:' + q, m: 0, ip: b.data }); }
      for (const e of edges) {
        if (done.has(e.to)) continue; const d = v.d + e.m; let nh;
        if (v === root) { const mine = r.ifs.find(f => f.ip === e.my); if (!mine) continue; nh = [{ f: mine, ip: e.ip }]; } else if (!isR && v.nh.some(h => !h.ip)) nh = v.nh.map(h => ({ f: h.f, ip: h.ip || e.ip })); else nh = v.nh;
        const c = cand.get(e.to); if (!c || d < c.d) cand.set(e.to, { id: e.to, d, nh, par: [v.id] }); else if (d === c.d) { c.par.push(v.id); c.nh = this.mergeNh(c.nh, nh); }
      }
      steps.push({ v: v.id, d: v.d, par: v.par.slice(), cand: [...cand.values()].map(c => ({ v: c.id, d: c.d })).sort((x, y) => x.d - y.d) });
    }
    return { done, steps, nets };
  }
  mergeNh(a, b) { const o = a.slice(); for (const h of b) if (!o.some(x => x.f === h.f && x.ip === h.ip)) o.push(h); return o; }
  spf(r) {
    const rib = new Map(), areas = this.activeAreas(r), abr = this.isAbr(r); r.spf = {}; r.rt = {};
    const add = (p, e) => { const o = rib.get(p); if (!o || e.pr < o.pr || (e.pr === o.pr && (e.c2 ?? 0) < (o.c2 ?? 0)) || (e.pr === o.pr && (e.c2 ?? 0) === (o.c2 ?? 0) && e.cost < o.cost)) rib.set(p, e); else if (e.pr === o.pr && e.pr && e.cost === o.cost && (e.c2 ?? 0) === (o.c2 ?? 0)) o.nh = this.mergeNh(o.nh, e.nh); };
    for (const f of r.ifs) if (f.up) add(pfx(f.ip, f.plen), { pr: 0, code: 'C', cost: f.cost, nh: [], f, area: f.area, lo32: f.type === 'loop' && !f.p2pMode ? f.ip + '/32' : null });
    for (const a of areas) {
      const s = this.dijkstra(r, a); if (!s) continue; r.spf[a] = s.steps; r.rt[a] = new Map();
      for (const v of s.done.values()) {
        const id = v.id.slice(2); if (v.id[0] === 'n') { add(pfx(id, plenOf(s.nets[id].body.mask)), { pr: 1, code: 'O', cost: v.d, nh: v.nh.filter(h => h.ip), area: a }); continue; }
        const l = this.live(r, a, `1|${id}|${id}`); r.rt[a].set(id, { d: v.d, nh: v.nh, B: l.body.B, E: l.body.E });
        if (id !== r.rid) for (const k of l.body.links) if (k.t === 3) add(pfx(k.id, plenOf(k.data)), { pr: 1, code: 'O', cost: v.d + k.m, nh: v.nh, area: a });
      }
    }
    const asbr = new Map(); for (const a of areas) if (r.rt[a]) for (const [id, x] of r.rt[a]) if (x.E && id !== r.rid) { const o = asbr.get(id); if (!o || x.d < o.d) asbr.set(id, { d: x.d, nh: x.nh, area: a, intra: true }); }
    for (const a of abr ? [0] : areas) for (const l of this.dbOf(r, a).values()) if ((l.type === 3 || l.type === 4) && l.age0 < MAXAGE && l.adv !== r.rid) {
      const b = r.rt[a] && r.rt[a].get(l.adv); if (!b || !b.B) continue; const cost = b.d + l.body.m;
      if (l.type === 3) add(pfx(l.lsid, plenOf(l.body.mask)), { pr: 2, code: 'O IA', cost, nh: b.nh, area: a });
      else { const o = asbr.get(l.lsid); if (!o || (!o.intra && cost < o.d)) asbr.set(l.lsid, { d: cost, nh: b.nh, area: a }); else if (!o.intra && cost === o.d) o.nh = this.mergeNh(o.nh, b.nh); }
    }
    const exts = [...r.ext5.values()].map(l => [l, 'AS']); for (const a of areas) for (const l of this.dbOf(r, a).values()) if (l.type === 7) exts.push([l, a]);
    const inner = new Map(rib);
    for (const [l, a] of exts) {
      if (l.age0 >= MAXAGE || l.adv === r.rid) continue; let w = l.type === 7 ? (r.rt[a] && r.rt[a].get(l.adv)) : asbr.get(l.adv); if (!w) continue;
      if (l.body.fwd !== '0.0.0.0') { const e = this.lpm(inner, l.body.fwd); if (!e || e.pr === 0) continue; w = { d: e.cost, nh: e.nh }; }
      const e1 = l.body.e === 1, seven = l.type === 7; add(pfx(l.lsid, plenOf(l.body.mask)), { pr: (e1 ? 3 : 4), code: 'O ' + (seven ? 'N' : 'E') + l.body.e, cost: e1 ? w.d + l.body.m : w.d, c2: e1 ? undefined : l.body.m, nh: w.nh, area: a });
    }
    for (const x of r.ext) { const [n, p] = x.net.split('/'); add(pfx(n, +p), { pr: 0, code: 'S', cost: 0, nh: [], ext: true }); }
    this.commit(r, rib); r.asbrT = asbr;
    if (abr) this.summaries(r, rib, asbr);
    const x = [...r.own.values()].filter(o => (o.type === 3 || o.type === 4) && !abr); x.forEach(o => this.flush(r, o));
  }
  lpm(rib, ip) { let b = null, bp = -1; for (const [p, e] of rib) { const n = +p.split('/')[1]; if (n > bp && inPfx(ip, p)) { b = e; bp = n; } } return b; }
  sig(e) { return e.code + e.cost + '/' + (e.c2 ?? '') + e.nh.map(h => h.f.id + h.ip).sort().join(); }
  nhName(e) { return e.nh.map(h => { const x = h.f.link.ends.find(y => y.ip === h.ip); return x ? x.r.id : h.ip; }); }
  commit(r, rib) {
    let ch = 0; const txt = [];
    for (const [p, e] of rib) { const o = r.rib.get(p); if (o && this.sig(o) === this.sig(e)) { e.at = o.at; e.lg = o.lg; e.was = o.was; } else { e.at = this.now; e.lg = this.log.length; if (o) e.was = { cost: o.cost, c2: o.c2, via: this.nhName(o), at: this.now }; else { const g = r.gone.find(x => x.p === p && x.at >= this.incident); if (g) e.was = { cost: g.cost, via: [], at: this.now }; } r.gone = r.gone.filter(x => x.p !== p); if (e.pr) { ch++; if (txt.length < 2) txt.push(`${p} via ${this.nhName(e).join(' and ')}`); } } }
    for (const [p, e] of [...r.rib]) if (!rib.has(p)) { this.dropRoute(r, p, e); if (e.pr) { ch++; if (txt.length < 2) txt.push(`${p} removed`); } }
    r.rib = rib; r.spfN++; r.spfAt = this.now;
    this.say('spf', r, `${r.id} runs SPF: ${ch ? ch + ' route' + (ch > 1 ? 's' : '') + ' changed (' + txt.join('; ') + (ch > 2 ? '; …' : '') + ')' : 'no route changes'}`, { ch });
  }
  summaries(r, rib, asbr) {
    const want = new Set(), areas = this.activeAreas(r), put = (a, t, id, b) => { want.add(a + '/' + t + '|' + id + '|' + r.rid); this.put(r, a, t, id, b); };
    for (const x of areas) {
      const at = (this.areas[x] || {}).type || '';
      if (/stub$/.test(at)) put(x, 3, '0.0.0.0', { mask: '0.0.0.0', m: 1 });
      if (at !== 'totally-stub') for (const [p, e] of rib) { if (e.ext || e.pr > 2 || e.area === x || (e.pr === 2 && (x === 0 || e.area !== 0))) continue; const q = e.lo32 || p; put(x, 3, q.split('/')[0], { mask: maskOf(+q.split('/')[1]), m: e.cost }); }
      if (!/stub|nssa/.test(at)) for (const [id, o] of asbr) { if (o.area === x || (this.areas[o.area] || {}).type === 'nssa' || (!o.intra && x === 0)) continue; put(x, 4, id, { mask: '0.0.0.0', m: o.d }); }
    }
    let tr = false;
    for (const a of areas) if ((this.areas[a] || {}).type === 'nssa') {
      const abrs = [...r.rt[a]].filter(([, v]) => v.B).map(([id]) => id).concat(r.rid).sort((x, y) => ip2n(y) - ip2n(x));
      if (abrs[0] === r.rid) for (const l of this.dbOf(r, a).values()) if (l.type === 7 && l.age0 < MAXAGE && l.body.P) { const { P, ...b } = l.body; tr = true; put('AS', 5, l.lsid, b); }
    }
    for (const o of [...r.own.values()]) if ((o.type === 3 || o.type === 4 || (o.type === 5 && !r.ext.some(e => e.net.split('/')[0] === o.lsid))) && !want.has(o.k)) this.flush(r, o);
    if (tr !== !!r.xlate) { r.xlate = tr; this.originate(r); }
  }

  /* data path check */
  trace(from, ip) {
    let r = this.R[from]; const path = [from], links = []; if (!r.on) return { ok: false, path, links, why: from + ' is off' };
    for (let i = 0; i < 16; i++) {
      if (r.ifs.some(f => f.up && f.ip === ip)) return { ok: true, path, links };
      const e = this.lpm(r.rib, ip); if (e && e.ext) return { ok: true, path, links };
      if (!e) return { ok: false, path, links, why: `${r.id} has no route` };
      let f, x; if (e.pr === 0) { f = e.f; x = f.link && f.link.ends.find(y => y.ip === ip && y !== f); } else { f = e.nh[0].f; x = f.link.ends.find(y => y.ip === e.nh[0].ip); }
      if (!x || !x.up || !x.r.on || !f.up) return { ok: false, path, links, why: `${r.id} sends it on, but nobody answers` };
      links.push(f.link.id); if (f.link.silent) return { ok: false, path: [...path, x.r.id], links, why: `lost on the link ${this.lname(f.link)}` };
      r = x.r; if (path.includes(r.id)) return { ok: false, path: [...path, r.id], links, why: 'forwarding loop' }; path.push(r.id);
    }
    return { ok: false, path, links, why: 'too many hops' };
  }
  quiet() { return !this.flight.some(p => !p.quiet) && !Object.values(this.R).some(r => r.spfSet || [...r.own.values()].some(o => o.pend) || r.ifs.some(f => f.state === 'Waiting' || [...f.nbrs.values()].some(n => n.rx.size || (n.state > TWO && n.state < FULL && (n.tries || 0) < 3) || n.state === INIT && f.up))) && !Object.values(this.L).some(l => l.silent && l.ends.some(f => f.nbrs.size)) && !Object.values(this.R).some(r => r.on && r.ifs.some(f => f.type === 'lan' && [...f.nbrs.values()].some(n => !this.R[n.rtr].on))); }
}
const api = { Sim, ST, ip2n, n2ip, maskOf, plenOf, pfx, keyOf, hex, lsaLen, LNAME, MAXAGE, FULL, TWO };
if (typeof module !== 'undefined') module.exports = api; else root.OSPF = api;
})(this);
