/* Topologies, scripted events and lesson text. Positions are x (left to right) and z (back to front). */
(function (root) {
'use strict';
const lo = (n, o) => [{ ip: `${n}.${n}.${n}.${n}`, ...o }];
const R = (n, x, z, o) => ({ id: 'R' + n, rid: `${n}.${n}.${n}.${n}`, loops: lo(n, { area: (o && o.la) || 0 }), x, z, ...o });
const P = (a, b, cost, o) => ({ id: `L${a}${b}`, type: 'p2p', a: 'R' + a, b: 'R' + b, cost: cost || 10, area: 0, net: `10.0.${a}${b}.0/30`, ...o });
const A0 = r => ({ 0: { type: 'normal', rect: r } });
const square = () => ({ areas: A0([-5.2, -4, 5.2, 4]), routers: [R(1, -3.3, -2.2), R(2, 3.3, -2.2), R(3, -3.3, 2.2), R(4, 3.3, 2.2)], links: [P(1, 2), P(1, 3), P(2, 4), P(3, 4)] });
const lan = () => ({ areas: A0([-5.4, -4, 5.4, 4]), routers: [R(1, -3.6, -2.3), R(2, 3.6, -2.3), R(3, -3.6, 2.3), R(4, 3.6, 2.3)], links: [{ id: 'LAN', type: 'lan', members: ['R1', 'R2', 'R3', 'R4'], cost: 10, area: 0, net: '10.0.0.0/24', x: 0, z: 0, opt: { R1: { prio: 1 }, R2: { prio: 1 }, R3: { prio: 1 }, R4: { prio: 0 } } }] });
const pair = o => ({ areas: { 0: { type: 'normal', rect: [-5, -2.8, 5, 2.8] }, ...(o && o.areas) }, routers: [R(1, -3.2, 0), R(2, 3.2, 0)], links: [P(1, 2, 10, { opt: (o && o.opt) || {} })] });
const areas3 = (t1, x) => ({
  areas: { 1: { type: t1 || 'normal', rect: [-8, -3.2, -2.6, 3.2] }, 0: { type: 'normal', rect: [-2.6, -3.2, 2.6, 3.2] }, 2: { type: 'normal', rect: [2.6, -3.2, 8, 3.2] } },
  routers: [R(1, -6.6, 0, { la: 1, ...(x && x.R1) }), R(2, -2.6, 0), R(3, 2.6, 0), R(4, 6.6, 0, { la: 2, ...(x && x.R4) })],
  links: [P(1, 2, 10, { area: 1 }), P(2, 3), P(3, 4, 10, { area: 2 })]
});
const S = [];
const add = (group, id, title, o) => S.push({ group, id, title, ...o });

add('Neighbours', 'adjacency', 'Two routers become neighbours', { topo: () => pair(), sel: 'R1', cold: true, tab: 'nbr',
  text: 'Both routers start knowing only themselves. Hellos prove the path works both ways. Then the routers compare LSA headers (DBD), ask for what is missing (LSR) and receive it (LSU).',
  see: ['2-Way needs your own router ID inside the other side\'s Hello', 'The higher router ID, R2, becomes master of the DBD exchange', 'Full means both databases match'],
  real: 'On a real router, watch the same steps with "debug ip ospf adj".' });
add('Neighbours', 'dr', 'Electing a DR and BDR', { topo: lan, sel: 'R1', cold: true, tab: 'nbr',
  text: 'Four routers share one Ethernet segment. Without a DR they would need 6 adjacencies. With one, everybody syncs only with the DR and BDR. R4 has priority 0, so it can never win.',
  see: ['Everyone waits 40 s before voting', 'Equal priority, so the highest router ID wins: R3 is DR, R2 is BDR', 'R1 and R4 stay at 2-Way with each other, which is healthy'],
  real: 'On a two-router link, "ip ospf network point-to-point" skips this 40 s wait.' });
add('Neighbours', 'drfail', 'The DR dies', { topo: lan, sel: 'R1', warm: 100, tab: 'nbr', script: [{ t: 1, do: 'off', r: 'R3' }],
  text: 'R3 is the DR and loses power. The switch keeps everyone\'s port up, so nobody notices until the 40 s dead timer runs out. The BDR already has every adjacency, so it takes over at once.',
  see: ['R2 moves from BDR to DR, and R1 becomes the new BDR', 'The new DR creates a new Type 2 LSA', 'Power R3 back on: it does not take the DR role back'],
  real: 'BFD detects this in well under a second instead of 40 s.' });
add('Flooding and SPF', 'flood', 'One LSA floods the area', { topo: () => ({ areas: A0([-6.4, -4, 6.4, 4]), routers: [R(1, -4.8, 0), R(2, -1.6, -2.5), R(3, -1.6, 2.5), R(4, 2.4, -2.5), R(5, 2.4, 2.5), R(6, 5, 0)], links: [P(1, 2), P(1, 3), P(2, 3), P(2, 4), P(3, 5), P(4, 5), P(4, 6), P(5, 6)] }), sel: 'R6', warm: 60, tab: 'db', script: [{ t: 1, do: 'cost', link: 'L12', r: 'R1', cost: 50 }],
  text: 'R1 changes the cost of one interface. It creates one new Router LSA with the next sequence number. Every router installs it, passes it on, and drops any copy it already has.',
  see: ['The sequence number rises by one', 'R2 and R3 send it to each other: both copies are duplicates and stop there', 'An acknowledgement or a duplicate confirms delivery. Without either, the LSA is sent again after 5 s'],
  real: 'LSA contents never change on the way. Only the age field goes up, by 1 s per hop.' });
add('Flooding and SPF', 'spf', 'Growing the shortest-path tree', { topo: () => ({ areas: A0([-6.4, -4, 6.4, 4]), routers: [R(1, -4.8, 0), R(2, -1.6, -2.5), R(3, -1.6, 2.5), R(4, 2.2, -2.5), R(5, 2.2, 2.5), R(6, 5, 0)], links: [P(1, 2, 10), P(1, 3, 4), P(2, 3, 3), P(2, 4, 5), P(3, 5, 12), P(4, 5, 2), P(4, 6, 8), P(5, 6, 9)] }), sel: 'R1', warm: 60, tab: 'spf', grow: true,
  text: 'Every router runs Dijkstra on its own copy of the database, with itself as the root. It always adds the cheapest candidate next. Press Grow tree to watch it.',
  see: ['R1 reaches R2 through R3 at cost 7, not directly at cost 10', 'R4 costs 12, R5 costs 14 and R6 costs 20', 'Select another router: same map, different tree'],
  real: 'Cisco cost = reference bandwidth ÷ interface bandwidth. With the default 100 Mb/s reference, 100 Mb/s, 1 Gb/s and 10 Gb/s all cost 1.' });
add('Failures', 'down', 'A link is cut', { topo: square, sel: 'R2', warm: 60, tab: 'rib', script: [{ t: 1, do: 'cut', link: 'L13' }], probes: [['R1', '3.3.3.3']],
  text: 'The cable between R1 and R3 is cut. Both ends lose carrier, so they react at once: no dead timer. Each floods a new Router LSA without that link.',
  see: ['R1 now reaches R3 the long way: cost 11 becomes 31', 'R2 had two equal paths to 3.3.3.3 and keeps one', 'For a few milliseconds R1 and R2 may point at each other: a micro-loop, until R2 also runs SPF'],
  real: 'Here SPF waits 50 ms, the IOS XE default. Older IOS waited 5 s.' });
add('Failures', 'silent', 'The neighbour goes silent', { topo: square, sel: 'R1', warm: 60, tab: 'nbr', script: [{ t: 1, do: 'silent', link: 'L13' }], probes: [['R1', '3.3.3.3']],
  text: 'A device in the middle of R1–R3, such as a media converter or a provider switch, stops passing traffic while both ports stay up. OSPF can only count missed Hellos.',
  see: ['Traffic is lost for up to 40 s, though the tables look healthy', 'Then the dead timer fires, and flooding and SPF finish in milliseconds', 'Detection is the slow part, not SPF'],
  real: 'This is why BFD is used on provider links.' });
add('Failures', 'flap', 'A flapping link', { topo: square, sel: 'R2', warm: 60, tab: 'db', script: [1, 2, 3, 4, 5, 6, 7, 8].map((k, i) => ({ t: 1 + i * 0.6, do: i % 2 ? 'restore' : 'cut', link: 'L13' })),
  text: 'The link goes down and up every 0.6 s. If every change ran at full speed, the whole area would be busy with it. Throttling makes routers wait longer each time.',
  see: ['The wait between SPF runs doubles: 200, 400, 800 ms, up to 5 s', 'Sequence numbers climb on R1 and R3', 'The network settles after the last change'],
  real: 'The command is "timers throttle spf 50 200 5000".' });
add('Areas', 'multi', 'Areas and summary LSAs', { topo: () => areas3(), sel: 'R4', warm: 80, tab: 'db', script: [{ t: 1, do: 'loop', r: 'R1', loop: { ip: '172.16.1.1', area: 1 } }], probes: [['R4', '1.1.1.1']],
  text: 'R1 adds a new loopback in area 1. Its Router LSA stops at R2, the ABR. R2 tells area 0 only "I can reach this prefix at this cost" in a Type 3 LSA. R3 then writes its own Type 3 for area 2.',
  see: ['R1\'s Type 1 never enters area 0', 'The advertising router changes at each ABR: 2.2.2.2, then 3.3.3.3', 'R4 sees the prefix as O IA, cost 31'],
  real: 'Inside an area OSPF is link-state. Between areas it works like distance-vector, so all areas must meet at area 0.' });
add('Areas', 'e2', 'External routes: Types 5 and 4', { topo: () => areas3(), sel: 'R4', warm: 80, tab: 'db', script: [{ t: 1, do: 'redist', r: 'R1', ext: { net: '192.168.50.0/24', e: 2, metric: 20 } }],
  text: 'R1 redistributes 192.168.50.0/24 from outside OSPF. That makes R1 an ASBR. The Type 5 LSA travels unchanged through every area. Routers in other areas also need a Type 4 to find R1.',
  see: ['Type 5 keeps R1 (1.1.1.1) as advertising router everywhere', 'R2 creates a Type 4 that points to R1', 'R4 shows O E2 with metric 20, the same on every router'],
  real: 'E2 is the Cisco default for redistribution.' });
add('Areas', 'e1e2', 'E1 against E2', { topo: () => ({ areas: A0([-6.4, -3.4, 6.4, 3.4]), routers: [R(1, -5, 0), R(2, -1.7, 0), R(3, 1.7, 0), R(4, 5, 0)], links: [P(1, 2), P(2, 3), P(3, 4)] }), sel: 'R3', warm: 60, tab: 'rib', script: [{ t: 1, do: 'redist', r: 'R1', ext: { net: '192.168.1.0/24', e: 1, metric: 20 } }, { t: 2, do: 'redist', r: 'R4', ext: { net: '192.168.1.0/24', e: 1, metric: 25 } }, { t: 4, do: 'redist', r: 'R1', ext: { net: '192.168.2.0/24', e: 2, metric: 20 } }, { t: 5, do: 'redist', r: 'R4', ext: { net: '192.168.2.0/24', e: 2, metric: 25 } }],
  text: 'R1 and R4 both announce two outside networks. R1 uses metric 20, R4 uses 25. E1 adds the cost inside your network. E2 compares only the outside metric first.',
  see: ['192.168.1.0 (E1): R3 picks R4, because 25 + 10 beats 20 + 20', '192.168.2.0 (E2): R3 picks far-away R1, because 20 beats 25', 'E1 always wins over E2 for the same prefix'],
  real: 'With two internet edges, E1 sends each router to its nearest exit.' });
add('Areas', 'stub', 'Stub area', { topo: () => areas3('stub', { R4: { ext: [{ net: '192.168.50.0/24', e: 2, metric: 20 }] } }), sel: 'R1', cold: true, tab: 'db', probes: [['R1', '192.168.50.1']],
  text: 'Area 1 is a stub, so the ABR R2 keeps Type 5 and Type 4 LSAs out. It sends one default route instead. R4 in area 2 redistributes 192.168.50.0/24.',
  see: ['R2 holds the Type 5. R1 never gets it', 'R1 has 0.0.0.0/0 through R2 and still reaches 192.168.50.1', 'Type 3 LSAs still enter. A totally stubby area blocks those too'],
  real: 'All routers in the area must agree on the stub setting, or the Hellos are dropped.' });
add('Areas', 'nssa', 'NSSA and Type 7', { topo: () => areas3('nssa'), sel: 'R4', warm: 80, tab: 'db', script: [{ t: 1, do: 'redist', r: 'R1', ext: { net: '192.168.50.0/24', e: 2, metric: 20 } }],
  text: 'Area 1 must stay free of Type 5, but R1 needs to redistribute a route. In an NSSA it uses Type 7. The ABR R2 translates it into a normal Type 5 for everyone else.',
  see: ['R2 shows O N2. R3 and R4 show O E2', 'The Type 5 has R2 as advertising router', 'The forwarding address still points to R1\'s loopback, 1.1.1.1'],
  real: 'With several ABRs, only the one with the highest router ID translates.' });
add('Loopbacks', 'loop', 'Why loopbacks stay reachable', { topo: square, sel: 'R1', warm: 60, tab: 'rib', script: [{ t: 3, do: 'cut', link: 'L13' }], probes: [['R1', '3.3.3.3'], ['R1', '10.0.13.2']],
  text: 'A loopback is an interface with no cable: the small gold ring on each router. It stays up while the router runs. R1 tests two addresses on R3: its loopback 3.3.3.3, and its port 10.0.13.2 on the R1–R3 link.',
  see: ['Before the cut, both work', 'After the cut, 10.0.13.2 is gone, but 3.3.3.3 is reached through R2 and R4', 'OSPF sends no Hellos on a loopback. It only lists it as a stub link'],
  real: 'So iBGP, SSH, SNMP and tunnels should use loopback addresses.' });
add('Loopbacks', 'loop32', 'Why a /24 loopback shows as /32', { topo: () => { const t = pair(); t.routers[0].loops = [{ ip: '10.1.1.1', plen: 24 }]; t.routers[0].rid = '1.1.1.1'; t.showLoop = true; return t; }, sel: 'R2', warm: 60, tab: 'rib', script: [{ t: 3, do: 'loopMode', r: 'R1', p2p: true }],
  text: 'R1\'s Loopback0 is 10.1.1.1/24, but R2 learns 10.1.1.1/32. OSPF knows no other host can sit on a loopback, so it advertises only that one address. After 3 s, R1 gets the point-to-point network type.',
  see: ['First R2 has 10.1.1.1/32, cost 11', 'Then the route becomes 10.1.1.0/24, still cost 11', 'In R1\'s Router LSA, the stub link mask changes'],
  real: 'The command is "ip ospf network point-to-point" under the loopback.' });
add('Loopbacks', 'rid', 'How the router ID is chosen', { topo: () => ({ showLoop: true, areas: A0([-5.6, -3, 5.6, 3]), routers: [R(1, -4, 0), { id: 'R2', loops: [{ ip: '2.2.2.2' }], x: 0, z: 0 }, { id: 'R3', loops: [], x: 4, z: 0 }], links: [P(1, 2), P(2, 3)] }), sel: 'R2', cold: true, tab: 'nbr', script: [{ t: 60, do: 'loop', r: 'R2', loop: { ip: '22.22.22.22' } }, { t: 75, do: 'clear', r: 'R2' }],
  text: 'R1 has a configured router-id. R2 has only a loopback. R3 has neither. The order is: configured router-id, then highest loopback address, then highest address on another interface.',
  see: ['R1 is 1.1.1.1, R2 is 2.2.2.2, R3 is 10.0.23.2', 'At 60 s R2 gets loopback 22.22.22.22, and its ID does not move', 'At 75 s the OSPF process is cleared, and only then the ID changes'],
  real: 'Always configure router-id, so that a new loopback cannot change it at the next reload.' });
const full = s => ['R1', 'R2'].every(r => s.R[r].ifs.some(f => [...f.nbrs.values()].some(n => n.state === 6)));
add('Break and fix', 'mtu', 'Stuck in ExStart', { topo: () => pair({ opt: { R1: { mtu: 1500 }, R2: { mtu: 1400 } } }), sel: 'R1', cold: true, tab: 'nbr', solved: full,
  text: 'The routers see each other, but the adjacency never reaches Full. Read the neighbour table and the event list, then choose a fix.',
  see: ['Hellos are small, so they pass', 'The DBD packets keep repeating every 5 s'],
  fixes: [{ t: 'Set both hello timers to 10 s', no: 'The Hellos already match. The routers got past 2-Way, so the timers are fine.' }, { t: 'Set the MTU on R2 to 1500', act: { do: 'set', link: 'L12', r: 'R2', set: { mtu: 1500 } } }, { t: 'Move R2 to area 0', no: 'R2 is already in area 0. With different areas they would never see each other.' }],
  why: 'R2 ignored R1\'s DBD because it announced a larger MTU than R2\'s own 1400 bytes. "ip ospf mtu-ignore" hides the message, but matching the MTU fixes the cause.' });
add('Break and fix', 'area', 'No neighbour at all', { topo: () => pair({ areas: { 1: { type: 'normal' } }, opt: { R2: { area: 1 } } }), sel: 'R1', cold: true, tab: 'nbr', solved: full,
  text: 'The cable is good and ping works, but the neighbour table stays empty on both sides.',
  see: ['Hellos arrive, and are dropped', 'The event list tells you which field does not match'],
  fixes: [{ t: 'Set the MTU to 1500 on both sides', no: 'MTU matters only later, in the DBD exchange. Here no neighbour exists yet.' }, { t: 'Change R1\'s router ID', no: 'The router IDs differ already: 1.1.1.1 and 2.2.2.2.' }, { t: 'Put R2\'s interface in area 0', act: { do: 'set', link: 'L12', r: 'R2', set: { area: 0 } } }],
  why: 'The area number is in every OSPF header. Both ends of a link must use the same area.' });
add('Break and fix', 'timer', 'Hellos arrive but are ignored', { topo: () => pair({ opt: { R2: { hello: 30 } } }), sel: 'R1', cold: true, tab: 'nbr', solved: full,
  text: 'Again no neighbour appears. The area numbers match this time.',
  see: ['Click a Hello and compare its timers with the other side', 'Hello and dead intervals must both match'],
  fixes: [{ t: 'Set the hello interval on R2 to 10 s', act: { do: 'set', link: 'L12', r: 'R2', set: { hello: 10 } } }, { t: 'Raise R1\'s OSPF priority', no: 'Priority matters only for DR election on a shared segment.' }, { t: 'Clear the OSPF process on R1', no: 'A restart sends the same Hellos with the same timers.' }],
  why: 'R2 used 30/120 s, the default for non-broadcast networks. R1 used 10/40 s, the default for Ethernet and point-to-point.' });
add('Break and fix', 'dup', 'Routes come and go', { topo: () => ({ areas: A0([-5.6, -3, 5.6, 3]), routers: [R(1, -4, 0), R(2, 0, 0), { ...R(3, 4, 0), rid: '1.1.1.1' }], links: [P(1, 2), P(2, 3)] }), sel: 'R2', cold: true, tab: 'db', solved: s => s.R.R3.rid === '3.3.3.3' && s.R.R2.ifs.filter(f => f.link).every(f => [...f.nbrs.values()].some(n => n.state === 6)),
  text: 'All neighbours reach Full, yet routes to R1 and R3 keep changing on R2. Watch one sequence number in R2\'s database.',
  see: ['The sequence of LSA 1.1.1.1 never stops climbing', 'Two routers keep answering each other'],
  fixes: [{ t: 'Replace the cable between R1 and R2', no: 'The neighbours stay Full. A bad cable would drop them.' }, { t: 'Set R3\'s router-id to 3.3.3.3', act: { do: 'rid', r: 'R3', rid: '3.3.3.3' } }, { t: 'Raise the cost of R2–R3', no: 'The cost changes the path, but the two routers would keep fighting.' }],
  why: 'R3 was a copy of R1\'s configuration, with router-id 1.1.1.1. Each saw the other\'s LSA as its own old one and sent a newer copy, without end.' });
if (typeof module !== 'undefined') module.exports = S; else root.SCENARIOS = S;
})(this);
