/* Playback, tables, controls. Rewinding replays the scenario from its start, so every state can be reached again exactly. */
{
const O = OSPF, $ = i => document.getElementById(i), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const S = SCENARIOS; let c, sim, base, blog, acts, hist, sel, link, playing = false, step = false, speed = 1, dwell = 0, calm = 0, view, drawn = '', probes = [], treeOn = false, treeN = 99, treeT = 0, lastT = 0, pulse = {}, seen = 0, note = '', fixed = false, lastDraw = 0, fsm, dbPick = null;
const lastScript = () => Math.max(0, ...(c.script || []).map(a => base + a.t * 1000), ...acts.map(a => a.t));
const rel = t => ((t - base) / 1000).toFixed(3) + ' s', live = () => sim.R[sel];
const hot = x => (sim.incident >= base ? x.at >= sim.incident : x.at >= base && x.lg >= sim.log.length - 14);
function make(t) { sim = new O.Sim(c.topo()); sim.run(base); blog = base ? sim.log.length : 0; for (const a of c.script || []) sim.at(base + a.t * 1000, () => sim.act(a)); for (const a of acts) sim.at(a.t, () => sim.act(a.a)); if (t > base) sim.run(t); seen = sim.log.length; if (view) view.sim = sim; }
function load(id, keep) {
  c = S.find(s => s.id === id) || S[0]; base = (c.warm || 0) * 1000; acts = []; hist = []; note = ''; fixed = false; calm = 0; dwell = 0; make(base); if (!keep) sel = c.sel; link = null; probes = (c.probes || []).slice(); treeOn = c.tab === 'spf'; treeN = c.grow && !still ? 1 : 99; treeT = performance.now(); $('tree').checked = treeOn;
  const topo = c.topo(); view.build(topo, sim); $('lesson').value = c.id; $('dst').value = '';
  const i = S.indexOf(c); $('prev').disabled = !i; $('next').disabled = i === S.length - 1;
  $('ltitle').textContent = c.title; $('ltext').textContent = c.text; $('see').innerHTML = c.see.map(x => `<li>${x}</li>`).join(''); $('real').textContent = c.real || ''; $('real').hidden = !c.real; $('fix').hidden = !c.fixes; $('fixes').innerHTML = (c.fixes || []).map((f, k) => `<button data-fix="${k}">${f.t}</button>`).join(''); $('fixmsg').textContent = ''; $('fixes').hidden = false; document.body.classList.toggle('hasfix', !!c.fixes);
  $('links').innerHTML = Object.values(sim.L).map(l => `<option value="${l.id}">${sim.lname(l)}</option>`).join(''); link = $('links').value;
  playing = !still; tab(c.id === 'spf' ? 'spf' : 'lesson');
}
function seek(t) { make(Math.max(base, t)); calm = 0; dwell = 0; draw(true); }
function act(a) { const later = acts.some(x => x.t > sim.now); acts = acts.filter(x => x.t <= sim.now); const e = { t: sim.now + 0.01, a }; if (later) { make(sim.now); } acts.push(e); sim.at(e.t, () => sim.act(a)); hist.length = Math.min(hist.length, sim.log.length - blog); playing = true; step = false; calm = 0; dwell = 0; draw(true); }
function tab(t) { document.body.dataset.tab = t; document.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t)); if (sim && view) draw(true); }
/* use smaller rows only when a table would not fit */
function fit() { for (const e of document.querySelectorAll('.fit,#bot')) { e.classList.remove('tight'); if (e.scrollHeight > e.clientHeight + 1) e.classList.add('tight'); } }
function pick(id) { sel = id; dbPick = null; treeN = 99; draw(true); }

/* playback: slow while a packet is on a link, fast while only timers run */
function tick(now) {
  requestAnimationFrame(tick); const dt = Math.min(0.1, (now - lastT) / 1000 || 0); lastT = now;
  if (playing) {
    if (dwell > 0) dwell -= dt * speed; else {
      const fly = sim.flight.some(p => !p.quiet), from = sim.now, n0 = sim.log.length; const halted = sim.run(sim.now + (fly ? dt / 1.25 : dt * 9000) * speed, true);
      if (halted) { const nw = sim.log.slice(n0); for (const l of nw) if (l.kind === 'spf') pulse[l.r] = now + 900; dwell = Math.max(0, ...nw.map(l => ({ nbr: 0.35, dr: 0.8, act: 1, err: 0.7, spf: l.ch ? 0.7 : 0.15, lsa: 0.3, if: 0.2 }[l.kind] || 0))); if (step && nw.length && sim.now > from) { playing = step = false; } }
      const done = sim.now > lastScript() && sim.quiet(); calm = done ? calm + dt : 0; if (calm > 0.6) { playing = false; note = 'Settled. Nothing left to do until something changes.'; } else note = '';
      if (c.fixes && !fixed && !acts.length && sim.now - base > 32000) { playing = false; note = 'You have seen the symptoms. Choose a fix.'; }
    }
  }
  if (treeOn && treeN < 90 && now - treeT > 900) { treeT = now; treeN++; const st = spfSteps(); if (st && treeN >= st.length) treeN = 99; draw(true); }
  if (sim.log.length !== seen || now - lastDraw > 400 || playing !== drawn) draw(sim.log.length !== seen);
  const st = treeOn && spfSteps(), tr = st ? st.slice(0, treeN) : null;
  view.frame(sim, { sel, link, hot, pulse, still, live: playing || (!still && probes.length) || Object.values(pulse).some(t => t > now - 60), tree: tr, dist: tr ? Object.fromEntries(tr.filter(s => s.v[0] === 'r').map(s => [s.v.slice(2), s.d])) : null, probes: probes.map(([a, b]) => ({ res: sim.trace(a, b) })) }, now);
}
const spfSteps = () => { const r = live(); const a = Object.keys(r.spf); return a.length ? r.spf[a[0]] : null; };

/* tables */
const set = (id, h) => { const e = $(id); if (e._h !== h) e.innerHTML = e._h = h; };
const vname = v => { const id = v.slice(2); if (v[0] === 'n') return 'network ' + id; const r = Object.values(sim.R).find(x => x.rid === id); return r ? r.id : id; };
const cls = b => b ? ' class="hot"' : '', none = (n, t) => `<tr><td colspan="${n}" class="none">${t}</td></tr>`;
const rcost = e => e.code === 'C' ? '' : e.c2 !== undefined ? `${e.c2}` : `${e.cost}`;
function draw(force) {
  if (!sim) return; lastDraw = performance.now(); drawn = playing; seen = sim.log.length; const r = live(), log = sim.log.slice(blog); if (force) view.dirty = true;
  if (log.length > hist.length) for (let i = hist.length; i < log.length; i++) hist.push(log[i].t);
  $('play').innerHTML = playing ? '<svg viewBox="0 0 20 20"><path d="M5 3h4v14H5zM11 3h4v14h-4z"/></svg><span>Pause</span>' : '<svg viewBox="0 0 20 20"><path d="M5 3l12 7-12 7z"/></svg><span>Play</span>';
  $('clock').textContent = rel(sim.now); $('bar').max = Math.max(1, hist.length); if (document.activeElement !== $('bar') || playing) $('bar').value = log.length;
  const big = [...log].reverse().find(l => l.kind !== 'dup') || { text: c.cold ? 'All routers are about to start.' : 'The network has already converged.', kind: '' }; set('now', note || big.text); $('now').className = !note && big.kind === 'err' ? 'bad' : '';
  set('chips', Object.keys(sim.R).map(k => `<button data-r="${k}" aria-pressed="${k === sel}">${k}</button>`).join('')); document.querySelectorAll('.who').forEach(e => { e.textContent = sel; });
  const l = sim.L[link]; if ($('links').value !== link) $('links').value = link; $('cutb').textContent = l.up && !l.silent ? 'Cut link' : 'Restore link'; $('sil').hidden = !l.up || l.silent; if (document.activeElement !== $('cost')) $('cost').value = l.ends[0].cost; $('pow').textContent = (r.on ? 'Power off ' : 'Power on ') + sel; $('clr').textContent = `Restart OSPF`; $('clr').hidden = !r.on;
  const ln = [...log].reverse().find(l => l.kind === 'nbr' && l.r === sel); fsm.draw(sim, sel, ln); set('fsmt', ln ? `${ln.nb}: ${O.ST[ln.from]} → ${O.ST[ln.st]}${ln.why ? ', ' + ln.why : ''}` : c.cold ? 'Waiting for the first Hello' : 'No state change yet');
  const lf = r.ifs.find(f => f.type === 'lan'); $('ifs').hidden = !lf; if (lf) set('ifs', 'Interface ' + ['Waiting', 'DROther', 'BDR', 'DR'].map(k => `<span${lf.state === k ? ' class="on"' : ''}>${k}</span>`).join(''));
  const nb = r.ifs.flatMap(f => [...f.nbrs.values()].map(n => [f, n]));
  set('tn', nb.map(([f, n]) => `<tr${cls(n.at >= base && hot({ at: n.at, lg: n.lg }))}><td><b>${n.rtr}</b> ${n.rid}</td><td><span class="st s${n.state}">${O.ST[n.state]}</span></td><td>${f.type === 'lan' ? (n.ip === f.dr ? 'DR' : n.ip === f.bdr ? 'BDR' : 'DROther') : 'P2P'}</td><td>${Math.max(0, Math.ceil((n.deadAt - sim.now) / 1000))} s</td></tr>`).join('') || none(4, r.on ? 'No neighbours yet' : `${sel} is off`));
  const dbs = [...Object.entries(r.db).map(([a, m]) => ['Area ' + a, m]), ...(r.ext5.size ? [['Whole AS', r.ext5]] : [])];
  if (!dbs.some(d => d[0] === dbPick)) dbPick = null; const lastAt = d => Math.max(0, ...[...d[1].values()].filter(hot).map(q => q.at)), auto = dbs.length ? dbs.reduce((x, y) => lastAt(y) > lastAt(x) ? y : x)[0] : null, cur = dbPick || auto;
  set('dbs', dbs.length > 1 ? dbs.map(d => `<button data-db="${d[0]}" aria-pressed="${d[0] === cur}" class="${lastAt(d) ? 'chg' : ''}">${d[0]}</button>`).join('') : '');
  set('td', dbs.filter(d => d[0] === cur).map(([a, m]) => `` + [...m.values()].sort((x, y) => x.type - y.type || O.ip2n(x.lsid) - O.ip2n(y.lsid) || O.ip2n(x.adv) - O.ip2n(y.adv)).map(q => `<tr${cls(hot(q))}><td><i style="background:${LTCOL[q.type]}"></i>${q.type}</td><td><button class="ln" data-lsa="${a === 'Whole AS' ? 'AS' : a.slice(5)}/${O.keyOf(q)}">${q.lsid}</button></td><td>${q.adv}</td><td>…${(q.seq % 65536).toString(16).toUpperCase().padStart(4, '0')}</td><td>${sim.age(q)}</td></tr>`).join('')).join('') || none(5, 'The database is empty'));
  const gone = r.gone.filter(g => g.at >= base && g.at >= sim.incident && g.code !== 'C').map(g => `<tr class="gone"><td>${g.code}</td><td>${g.p}</td><td>${g.cost}</td><td>removed</td></tr>`).join('');
  set('conn', [...r.rib].filter(x => !x[1].pr).map(([p, e]) => p).join(', ') || 'none');
  set('tr', [...r.rib].filter(x => x[1].pr).sort((x, y) => O.ip2n(x[0].split('/')[0]) - O.ip2n(y[0].split('/')[0])).map(([p, e]) => { const via = sim.nhName(e).join(', '), w = e.was && e.was.at >= base && e.was.at >= sim.incident ? e.was : null; return `<tr${cls(e.pr && hot(e))}><td>${e.code}</td><td>${p}</td><td>${rcost(e)}${w && w.cost !== e.cost && e.c2 === undefined ? ` <s>${w.cost}</s>` : ''}</td><td>${via || (e.f ? e.f.name : 'outside OSPF')}${w && w.via.join(', ') !== via && w.via.length ? ` <s>${w.via.join(', ')}</s>` : ''}</td></tr>`; }).join('') + gone || none(4, 'No OSPF routes yet'));
  set('ti', r.ifs.map(f => `<tr><td>${f.name}</td><td>${f.ip}/${f.plen}</td><td>${f.area}</td><td>${f.cost}</td><td>${f.type === 'loop' ? 'none' : f.hello + '/' + f.dead}</td><td>${f.type === 'loop' ? '–' : f.mtu}</td><td>${f.type === 'loop' ? (f.p2pMode ? 'P2P' : 'Loopback') : f.up && r.on ? f.state : 'Down'}</td></tr>`).join(''));
  const as = Object.keys(r.spf), st = spfSteps(); set('ts', st ? st.map((s, i) => `<tr class="${i >= treeN ? 'fut' : i === treeN - 1 ? 'hot' : ''}"><td>${i + 1}</td><td><b>${vname(s.v)}</b></td><td>${s.d}</td><td>${s.par.map(vname).join(', ') || 'root'}</td><td>${s.cand.map(k => vname(k.v) + ' ' + k.d).join(', ') || 'none'}</td></tr>`).join('') : none(5, 'SPF has not run yet'));
  $('spfn').textContent = as.length ? `Area ${as[0]}${as.length > 1 ? ' shown; ' + sel + ' also runs SPF for area ' + as.slice(1).join(', ') : ''}. SPF has run ${r.spfN} times.` : '';
  set('ev', log.slice(-60).reverse().map((e, i) => { const k = blog + log.length - 1 - i; return `<li><button data-ev="${k}"><time>${rel(e.t)}</time><i style="background:${e.pkt ? PKCOL[e.pkt.type] : ({ err: '#e03131', act: '#e03131', spf: '#2f7fd1', nbr: '#2f9e55', lsa: '#ffc400' }[e.kind] || '#7a8794')}"></i><span>${e.text}</span></button></li>`; }).join('') || '<li class="none">Press Play to start.</li>');
  set('pr', probes.map(([a, b], i) => { const t = sim.trace(a, b); return `<p class="${t.ok ? 'ok' : 'bad'}"><b>${a} to ${b}</b> ${t.ok ? 'works: ' : 'fails: '}${t.path.length > 1 || t.ok ? t.path.join(' → ') + (t.ok ? '' : ', ') : ''}${t.ok ? '' : t.why}</p>`; }).join(''));
  const ips = Object.values(sim.R).flatMap(x => x.ifs.map(f => [f.ip, `${f.ip} (${x.id} ${f.name})`])); const ds = $('dst'), dv = ds.value; set('dst', '<option value="">Choose an address</option>' + ips.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')); if (dv && ds.value !== dv) ds.value = dv;
  if (c.fixes && !fixed && acts.length && c.solved(sim)) { fixed = true; $('fixmsg').textContent = 'Fixed. ' + c.why; $('fixmsg').className = 'ok'; $('fixes').hidden = true; tab('lesson'); }
  fit(); view.el.setAttribute('aria-label', `Network diagram, ${sel} selected. ${big.text}`);
}

/* field-by-field view of packets and LSAs */
const row = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`, LK = { 1: 'Point-to-point', 2: 'Transit network', 3: 'Stub network' };
function lsaHtml(l, full) {
  const b = l.body; let h = `<h3><i style="background:${LTCOL[l.type]}"></i>Type ${l.type} ${O.LNAME[l.type]} LSA</h3><dl>` + row('Link state ID', l.lsid) + row('Advertising router', l.adv) + row('Sequence', O.hex(l.seq)) + row('Age', l.age >= 3600 ? '3600 s (MaxAge: delete)' : l.age + ' s') + row('Checksum', O.hex(l.ck)) + row('Length', O.lsaLen(l) + ' bytes');
  if (!full) return h + '</dl>';
  if (l.type === 1) h += row('Flags', [b.B && 'B (area border router)', b.E && 'E (AS boundary router)'].filter(Boolean).join(', ') || 'none') + row('Links', b.links.length) + '</dl><div class="scroll"><table><thead><tr><th>Link</th><th>Link ID</th><th>Link data</th><th>Cost</th></tr></thead><tbody>' + b.links.map(k => `<tr><td>${LK[k.t]}</td><td>${k.id}</td><td>${k.data}</td><td>${k.m}</td></tr>`).join('') + '</tbody></table></div>';
  else if (l.type === 2) h += row('Mask', b.mask) + row('Attached routers', b.routers.join(', ')) + '</dl>';
  else if (l.type <= 4) h += (l.type === 3 ? row('Mask', b.mask) : '') + row('Metric', b.m) + '</dl>';
  else h += row('Mask', b.mask) + row('Metric type', 'E' + b.e) + row('Metric', b.m) + row('Forwarding address', b.fwd) + (l.type === 7 ? row('P bit', 'set: the ABR may translate it') : '') + '</dl>';
  return h;
}
function show(t, h) { playing = false; $('dt').textContent = t; $('db').innerHTML = h; if (!$('dlg').open) $('dlg').showModal(); draw(true); }
function showPkt(p) {
  const b = p.body, n = { Hello: 1, DBD: 2, LSR: 3, LSU: 4, LSAck: 5 }[p.type]; let h = `<p>${sim.ptext(p)}.</p><dl>` + row('IP', `${p.src} to ${p.dst}, protocol 89, TTL 1`) + row('OSPF version', 2) + row('Packet type', `${n} (${p.type})`) + row('Router ID', p.rid) + row('Area', p.area);
  if (p.type === 'Hello') h += row('Network mask', b.mask) + row('Hello / dead interval', `${b.hello} s / ${b.dead} s`) + row('Priority', b.prio) + row('Options', `E=${+b.E} N=${+b.N}`) + row('DR', b.dr) + row('BDR', b.bdr) + row('Neighbours heard', b.nbrs.join(', ') || 'none') + '</dl>';
  else if (p.type === 'DBD') h += row('Interface MTU', b.mtu) + row('Flags', `I=${b.I} M=${b.M} MS=${b.MS}`) + row('DD sequence', b.seq) + '</dl>' + b.hdrs.map(l => lsaHtml(l)).join('');
  else if (p.type === 'LSR') h += '</dl><ul>' + b.reqs.map(q => `<li>Type ${q.type}, ID ${q.lsid}, from ${q.adv}</li>`).join('') + '</ul>'; else h += row('LSAs', (b.lsas || b.hdrs).length) + '</dl>' + (b.lsas || b.hdrs).map(l => lsaHtml(l, p.type === 'LSU')).join('');
  show(`${p.type} from ${p.from.r.id}`, h);
}

/* controls */
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.r) pick(d.r); else if (d.t) tab(d.t); else if (d.db) { dbPick = d.db; draw(true); }
  else if (d.lsa) { const [a, k] = [d.lsa.slice(0, d.lsa.indexOf('/')), d.lsa.slice(d.lsa.indexOf('/') + 1)], l = a === 'AS' ? live().ext5.get(k) : live().db[a].get(k); if (l) show(`${sel}'s copy of ${l.lsid}`, lsaHtml(sim.hdr(l), true)); }
  else if (d.ev) { const l = sim.log[+d.ev]; if (l.pkt) showPkt(l.pkt); else { playing = false; seek(l.t); } }
  else if (d.fix) { const f = c.fixes[+d.fix]; if (fixed) return; $('fixmsg').className = ''; if (f.act) { $('fixmsg').textContent = 'Applied. Watch whether it recovers.'; act(f.act); } else { $('fixmsg').textContent = f.no; $('fixmsg').className = 'bad'; } }
});
$('play').onclick = () => { step = false; playing = !playing; calm = 0; if (playing && c.fixes && !acts.length && sim.now - base > 32000) seek(base), playing = true; draw(true); };
$('fwd').onclick = () => { step = true; playing = true; calm = 0; dwell = 0; };
$('back').onclick = () => { playing = false; const t = hist.filter(x => x < sim.now - 1e-6); seek(t.length ? t[t.length - 1] : base); };
$('zero').onclick = () => { seek(base); playing = !still; };
$('bar').oninput = e => { playing = false; const i = +e.target.value; seek(i ? hist[i - 1] : base); };
$('speed').onchange = e => { speed = +e.target.value; };
$('tree').onchange = e => { treeOn = e.target.checked; treeN = 99; draw(true); }; $('grow').onclick = () => { treeOn = $('tree').checked = true; treeN = 1; treeT = performance.now(); draw(true); };
$('links').onchange = e => { link = e.target.value; draw(true); };
$('cutb').onclick = () => { const l = sim.L[link]; act({ do: l.up && !l.silent ? 'cut' : 'restore', link }); }; $('sil').onclick = () => act({ do: 'silent', link });
$('setc').onclick = () => { const v = Math.round(+$('cost').value); if (!(v >= 1 && v <= 65535)) { $('cerr').textContent = 'Enter a cost from 1 to 65535.'; return; } $('cerr').textContent = ''; act({ do: 'cost', link, cost: v }); }; $('cost').oninput = () => { $('cerr').textContent = ''; };
$('pow').onclick = () => act({ do: live().on ? 'off' : 'on', r: sel }); $('clr').onclick = () => act({ do: 'clear', r: sel });
$('dst').onchange = e => { if (e.target.value) probes = [[sel, e.target.value]]; draw(true); };
$('close').onclick = () => $('dlg').close(); $('dlg').onclick = e => { if (e.target === $('dlg')) $('dlg').close(); };
$('lesson').onchange = e => { location.hash = e.target.value; }; const go = k => { location.hash = S[S.indexOf(c) + k].id; }; $('prev').onclick = () => go(-1); $('next').onclick = () => go(1);
const gs = [...new Set(S.map(s => s.group))]; $('lesson').innerHTML = gs.map(g => `<optgroup label="${g}">${S.filter(s => s.group === g).map(s => `<option value="${s.id}">${S.indexOf(s) + 1}. ${s.title}</option>`).join('')}</optgroup>`).join('');
view = new View($('stage'), g => { if (g.p) showPkt(g.p); else if (g.r) pick(g.r); else { link = g.l; draw(true); } });
addEventListener('hashchange', () => load(location.hash.slice(1)));
fsm = new States($('fsm')); const mq = matchMedia('(max-width:679px)'), home = () => { for (const k of ['s-nbr', 's-db', 's-rib']) (mq.matches ? $('bot') : $('right')).append($(k)); if (!mq.matches && /nbr|db|rib/.test(document.body.dataset.tab)) tab('lesson'); }; home(); mq.addEventListener('change', home); addEventListener('resize', () => draw(true)); $('about').onclick = () => show('What this simulator simplifies', $('simp').innerHTML);
const start = d => { load(location.hash.slice(1) || (d && d.id) || 'down'); if (d && d.sel && sim.R[d.sel]) pick(d.sel); requestAnimationFrame(tick); };
const hotc = window.claude && window.claude.hot; if (hotc && hotc.snapshot) hotc.snapshot(() => ({ id: c.id, sel })); if (hotc && hotc.ready) hotc.ready(start); else start(hotc && hotc.data);
window.LAB = { get sim() { return sim; }, get view() { return view; }, get playing() { return playing; }, set playing(v) { playing = v; }, seek, act, load, get base() { return base; } };
}
