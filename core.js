// Společné jádro hry: běží na Node serveru i uvnitř offline ukázky
const WORLD = {
  RADIUS: 110.5, ROADS: [-48, -24, 0, 24, 48], CENTERS: [-60, -36, -12, 12, 36, 60],
  LOTS: [{ x: -36, z: -12 }, { x: 36, z: 12 }, { x: -12, z: 36 }, { x: 12, z: -36 }], // parkoviště (bloky 16x16)
  // práce: místo je vždy na chodníku před budovou; spouští se příkazem v chatu
  JOBS: {}, // plní se automaticky z content.js (registr prací)
};
WORLD.SHOP = { name: "Gun shop", x: -36, z: 18.2 }; // obchod se zbraní: chodník před budovou (vstup)
// interiér obchodu: samostatná místnost daleko za ostrovem (hráč se tam teleportuje)
WORLD.SHOP_IN = { x: 400, z: 0, hw: 7.4, hd: 5.4, door: { x: 400, z: 4.6 }, counter: { x: 400, z: -1.4 } };
// ===== rozšíření mapy: park, mosty, uzavřená cesta, průmyslový ostrov (stejná data na serveru i v klientu, přirozené tvary podle náčrtu) =====
function crSpline(pts, step, closed) { // hladká křivka (Catmull-Rom) přes body; body samotné v ní zůstanou
  const out = [], n = pts.length, P = (i) => pts[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2), k = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let j = 0; j < k; j++) { const t = j / k, t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3); out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]); }
  }
  if (!closed) out.push(pts[n - 1].slice());
  return out;
}
const W2 = (() => {
  const I2 = { x: 183, z: -186 }; // střed průmyslové zóny
  // průmyslový ostrov: nepravidelný tvar podle žlutého náčrtu
  const indPoly = crSpline([[210, -261], [240, -259], [262, -244], [274, -222], [277, -188], [273, -158], [261, -137], [247, -114], [228, -104], [200, -106], [178, -120], [158, -134], [142, -148], [124, -146], [104, -166], [96, -190], [104, -211], [124, -233], [158, -240], [185, -252]], 4, true);
  // OKRUŽNÍ SILNICE (černé čáry v náčrtu): obíhá celé město, uzavírá konce všech ulic, rohy jsou zaoblené
  const RA = 72.5, RRd = 8, RC = RA - RRd, KN = [-RC, -53.3, -48, -36, -24, -18.7, -12, 0, 12, 18.7, 24, 36, 48, 53.3, RC];
  const ringLoop = (off, step) => { // uzavřená čára rovnoběžná s osou okruhu (off > 0 = ven); začíná na východě a jde po směru hodinek
    const out = [], A = RA + off, r = RRd + off, side = (f) => { for (let i = 0; i < KN.length - 1; i++) { const a = KN[i], b = KN[i + 1], k = Math.max(1, Math.ceil((b - a) / step)); for (let j = 0; j < k; j++) out.push(f(a + ((b - a) * j) / k)); } };
    const arc = (cx, cz, a0) => { const k = Math.max(2, Math.ceil((r * Math.PI) / 2 / step)); for (let j = 0; j < k; j++) { const a = a0 + ((Math.PI / 2) * j) / k; out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } };
    side((t) => [A, t]); arc(RC, RC, 0); side((t) => [-t, A]); arc(-RC, RC, Math.PI / 2); side((t) => [-A, -t]); arc(-RC, -RC, Math.PI); side((t) => [t, -A]); arc(RC, -RC, Math.PI * 1.5);
    return out;
  };
  const ringSD = (x, z) => { const qx = Math.abs(x) - RC, qz = Math.abs(z) - RC; return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - RRd; }; // vzdálenost od osy okruhu (+ venku)
  const RJ = []; for (const a of [-48, -24, 0, 24, 48]) RJ.push([a, -RA], [a, RA], [-RA, a], [RA, a]); // napojení ulic na okruh
  const SWO = 6.3; // chodník vně okruhu (osa chůze)
  // park: zelený poloostrov přes celý jihozápadní roh (vnější břeh podle náčrtu) + pás ostrova až k okruhu
  const outer = crSpline([[-82, -64], [-93, -55], [-107, -48], [-116, -37], [-118, -20], [-123, -2], [-136, 8], [-145, 25], [-146, 52], [-141, 74], [-131, 96], [-108, 104], [-80, 103], [-58, 100], [-40, 92]], 4, false);
  const parkPoly = outer.concat([[-44, 88], [-58, 80], [-70, 74], [-76, 64], [-78, -60]]); // vnitřní okraj vede pod okružní silnicí (bez mezery s vodou)
  // PLÁŽ (žlutá): jižní pobřeží, vnitřní okraj vlní, vnější jde až do vody
  const bIn = crSpline([[-46, 88.5], [-32, 89.5], [-14, 88], [4, 89], [18, 91.5], [31, 96]], 3, false), bOut = [];
  for (let i = 0; i <= 24; i++) { const a = Math.atan2(31, 99) + ((Math.atan2(-46, 99.5) - Math.atan2(31, 99)) * i) / 24; bOut.push([Math.sin(a) * 116, Math.cos(a) * 116]); }
  const beachPoly = bIn.concat(bOut);
  // silnice: tři napojení z okruhu na zakřivený pobřežní most, odtud most na průmyslový ostrov
  const via = crSpline([[118, 27], [123, 0], [124, -27], [121, -55], [117, -78], [126, -100], [143, -123], [157, -137], [172, -164]], 3, false);
  const roads = [crSpline([[RA, 24], [100, 24], [111, 25], [118, 27]], 3, false), crSpline([[RA, 0], [104, 0], [123, 0]], 3, false), crSpline([[RA, -24], [100, -24], [114, -26], [124, -27]], 3, false), via];
  // NEPRAVIDELNÉ POBŘEŽÍ OSTROVA (už žádný kruh): poloostrov se čtvrtí na severovýchodě, zátoka s pláží na jihu, mys s majákem na jihovýchodě, západ splývá s parkem
  const island = crSpline([[-84, -62], [-90, -76], [-82, -90], [-62, -96], [-44, -100], [-24, -100], [-8, -104], [4, -115], [14, -130], [34, -142], [56, -137], [71, -119], [82, -100], [95, -84], [103, -63], [107, -40], [107, -14], [108, 8], [106, 28], [100, 48], [95, 64], [94, 82], [87, 100], [76, 115], [60, 119], [48, 112], [32, 107], [14, 107], [-4, 109], [-22, 109], [-36, 105], [-46, 96], [-60, 92], [-78, 80], [-86, 60], [-87, 20], [-86, -20], [-86, -45]], 3, true);
  // nová čtvrť Harbor Heights na severovýchodním poloostrově: ulice ve tvaru U navazující na okruh + příčná ulice, domy se zahradami
  const EXT = [crSpline([[24, -RA], [24, -100], [24, -112], [30, -120], [36, -122.5], [42, -120], [48, -112], [48, -100], [48, -RA]], 3, false), crSpline([[24, -96], [36, -96], [48, -96]], 3, false)];
  const EXTH = [[13.2, -86, 1, 0], [13.2, -98, 1, 0], [13.2, -109, 1, 0], [58.8, -86, -1, 0], [58.8, -98, -1, 0], [58.8, -110, -1, 0], [58.8, -121, -1, 0], [36, -86, 0, -1], [36, -107, 0, 1]].map(([x, z, dx, dz]) => ({ x, z, dx, dz }));
  const DSW = crSpline([[18.7, -RA - 6.3], [18.7, -100], [18.7, -112], [25, -124.5], [36, -128.5], [47, -124.5], [53.3, -112], [53.3, -100], [53.3, -RA - 6.3]], 3, false); // chodník kolem čtvrti
  const MARINA = crSpline([[RC + Math.SQRT1_2 * (RRd + 6.3), RC + Math.SQRT1_2 * (RRd + 6.3)], [80, 88], [79, 99], [73, 106]], 3, false), LIGHT = { x: 69, z: 111 }; // cesta k majáku
  const HW = 4.3, SEGS = [];
  for (const r of EXT) for (let i = 0; i < r.length - 1; i++) SEGS.push({ ax: r[i][0], az: r[i][1], bx: r[i + 1][0], bz: r[i + 1][1], hw: HW, ext: 1 });
  for (const r of roads) for (let i = 0; i < r.length - 1; i++) SEGS.push({ ax: r[i][0], az: r[i][1], bx: r[i + 1][0], bz: r[i + 1][1], hw: HW });
  const spur = crSpline([[123.6, -10], [140, -7], [156, 0], [172, 10]], 3, false); // uzavřená odbočka (nedostavěný most)
  // cestičky v parku (hladké, kroutící se) + fontána a rybníček
  const F = { x: -106, z: 6, r: 3.2 }, POND = { x: -97, z: 63, r: 3.6 }, X0 = -(RA + SWO);
  const ring = (c, r, n) => Array.from({ length: n + 1 }, (_, i) => [c.x + Math.sin((i / n) * Math.PI * 2) * r, c.z - Math.cos((i / n) * Math.PI * 2) * r]);
  const PATHS = [
    crSpline([[-82, -57], [-92, -42], [-100, -22], [-104, -10], [F.x, F.z - 6]], 3, false),
    crSpline([[F.x, F.z + 6], [-114, 24], [-122, 44], [-124, 60], [-116, 78], [-100, 90], [-78, 94], [-61, 90], [-46, 86]], 3, false),
    ring(F, 6, 16),
    crSpline([[X0, -24], [-88, -27], [-100, -22]], 3, false), crSpline([[X0, 0], [-88, 3], [F.x + 6, F.z]], 3, false), crSpline([[X0, 24], [-94, 22], [-114, 24]], 3, false), crSpline([[X0, 48], [-90, 47], [-100, 46], [-122, 44]], 3, false),
    ring(POND, 5.5, 16), crSpline([[POND.x - 5.5, POND.z], [-106, 70], [-116, 78]], 3, false), crSpline([[POND.x, POND.z + 5.5], [-95, 80], [-100, 90]], 3, false), crSpline([[POND.x + 5.5, POND.z], [-87, 56], [-90, 47]], 3, false),
    crSpline([[-130, 30], [-136, 40], [-133, 56], [-124, 60]], 3, false), // vyhlídka u břehu
    crSpline([[X0, -48], [-82, -57]], 3, false), // napojení začátku parku na chodník u okruhu
  ];
  const PARKN = PATHS.length;
  // nové zelené plochy kolem města (zelená v náčrtu): severní park, východní parky, roh u pláže
  const NORTH = crSpline([[-48, -RA - SWO], [-40, -87], [-22, -92], [-6, -94], [2, -87], [0, -RA - SWO]], 3, false);
  const NE = crSpline([[RA + SWO, -48], [84, -53], [89, -46], [90, -38], [85, -32.5], [RA + SWO, -36]], 3, false);
  const EP = { x: 86.5, z: 42.5 }; // východní park se stánkem
  const SE = crSpline([[RA + SWO, 36], [85, 33], [90.5, 39], [90, 47], [84, 53], [RA + SWO, 48]], 3, false);
  const BELT = [NORTH, DSW, NE, SE, crSpline([[48, RA + SWO], [42, 87], [31, 91.5]], 3, false), MARINA];
  // pláž: promenáda podél trávy, dřevěná mola k vodě a cesta po písku u vody
  const PROM = crSpline([[-46, 86], [-30, 85.5], [-12, 84.6], [4, 85.2], [18, 87.6], [31, 91.5]], 3, false);
  const BEACHP = [PROM, crSpline([[-30, 85.5], [-31, 97]], 3, false), crSpline([[18, 87.6], [19, 99]], 3, false), crSpline([[-40, 96], [-31, 97], [-14, 100.5], [4, 101.5], [19, 99], [27, 98]], 3, false)];
  // chodník kolem okruhu (vně) = spojka všech zelených ploch; u východních napojení na most je přechod
  const swLoop = ringLoop(SWO, 3), swRuns = [[]], CROSS = [];
  const GAPS = [-24, 0, 24].map((a) => ({ e: 1, a, lo: [RA + SWO, a - 5.2], hi: [RA + SWO, a + 5.2] })).concat([24, 48].map((a) => ({ e: 0, a, lo: [a - 5.2, -RA - SWO], hi: [a + 5.2, -RA - SWO] }))); // přechody: mosty na východě, ulice do nové čtvrti na severu
  const inGap = (p) => GAPS.some((g) => (g.e ? p[0] > 70 && Math.abs(p[1] - g.a) < 5.2 : p[1] < -70 && Math.abs(p[0] - g.a) < 5.2));
  for (const p of swLoop) { const gap = inGap(p); if (gap) { if (swRuns[swRuns.length - 1].length) swRuns.push([]); } else swRuns[swRuns.length - 1].push(p); }
  if (swRuns.length > 1 && swRuns[swRuns.length - 1].length) swRuns[0] = swRuns.pop().concat(swRuns[0]); else if (!swRuns[swRuns.length - 1].length) swRuns.pop();
  for (const { lo, hi } of GAPS) { CROSS.push([lo, hi]); for (const r of swRuns) { if (Math.hypot(r[0][0] - hi[0], r[0][1] - hi[1]) < 3.1) r.unshift(hi); const e = r[r.length - 1]; if (Math.hypot(e[0] - lo[0], e[1] - lo[1]) < 3.1) r.push(lo); } }
  const net = { pts: [], edges: [], tag: [], mates: [] }, pid = (x, z, tg) => { for (let i = 0; i < net.pts.length; i++) if (Math.hypot(net.pts[i][0] - x, net.pts[i][1] - z) < 1.2) return i; net.pts.push([x, z]); net.tag.push(tg); return net.pts.length - 1; };
  const addLine = (pl, tg) => { let prev = null; for (let i = 0; i < pl.length; i++) { const id = pid(pl[i][0], pl[i][1], tg); if (prev !== null && prev !== id) net.edges.push([prev, id]); prev = id; } };
  PATHS.forEach((pl) => addLine(pl, "park")); BELT.forEach((pl) => addLine(pl, pl === NE || pl === SE ? "east" : "belt")); BEACHP.forEach((pl) => addLine(pl, "beach")); swRuns.forEach((pl) => addLine(pl, "belt"));
  for (const [a, b] of CROSS) { const i = pid(a[0], a[1], "belt"), j = pid(b[0], b[1], "belt"); net.edges.push([i, j]); net.mates.push([i, j]); }
  // lavičky a stánky podél hlavních cest (natočené k cestě), střídavě vlevo a vpravo
  const benches = [], stands = [], along = (pl, every, off, fn) => { let acc = 0, k = 0; for (let i = 1; i < pl.length - 1; i++) { acc += Math.hypot(pl[i][0] - pl[i - 1][0], pl[i][1] - pl[i - 1][1]); if (acc < every) continue; acc = 0; const dx = pl[i + 1][0] - pl[i - 1][0], dz = pl[i + 1][1] - pl[i - 1][1], l = Math.hypot(dx, dz), s = k++ % 2 ? 1 : -1, nx = (-dz / l) * s, nz = (dx / l) * s; fn(pl[i][0] + nx * off, pl[i][1] + nz * off, Math.atan2(-nx, -nz), i); } };
  along(PATHS[0], 12, 2.3, (x, z, yaw) => benches.push({ x, z, yaw }));
  along(PATHS[1], 11, 2.3, (x, z, yaw) => benches.push({ x, z, yaw }));
  along(NORTH, 13, 2.3, (x, z, yaw) => benches.push({ x, z, yaw }));
  along(SE, 9, 2.3, (x, z, yaw) => { if (Math.hypot(x - EP.x, z - EP.z) > 4) benches.push({ x, z, yaw }); });
  along(NE, 9, 2.3, (x, z, yaw) => benches.push({ x, z, yaw }));
  along(PROM, 14, -2.2, (x, z, yaw) => { if (z < 87) benches.push({ x, z, yaw }); });
  for (const [c, r, n] of [[F, 9, 5], [POND, 8, 4]]) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.5, x = c.x + Math.sin(a) * r, z = c.z - Math.cos(a) * r; benches.push({ x, z, yaw: Math.atan2(c.x - x, c.z - z) }); }
  const mateE = new Set(net.mates.map(([i, j]) => i + "," + j)), netD = (x, z) => { let d = 1e9; for (const [i, j] of net.edges) { if (mateE.has(i + "," + j)) continue; const A = net.pts[i], B = net.pts[j]; d = Math.min(d, segNear(x, z, { ax: A[0], az: A[1], bx: B[0], bz: B[1] })[2]); } return d; }; // vzdálenost od nejbližší cestičky
  const standAt = (pl, f) => { const i = Math.floor(pl.length * f), dx = pl[i + 1][0] - pl[i - 1][0], dz = pl[i + 1][1] - pl[i - 1][1], l = Math.hypot(dx, dz); for (const s of [1, -1, 1.25, -1.25]) { const nx = (dz / l) * s, nz = (-dx / l) * s, x = pl[i][0] + nx * 3.8, z = pl[i][1] + nz * 3.8; if (netD(x, z) > 1.6 || s === -1.25) return stands.push({ x, z, yaw: Math.atan2(-nx / Math.abs(s), -nz / Math.abs(s)) }); } }; // stánek nikdy na jiné cestičce
  for (const f of [0.18, 0.62]) standAt(PATHS[1], f);
  standAt(PATHS[0], 0.45);
  stands.push({ x: EP.x, z: EP.z, yaw: -Math.PI / 2, name: "East Park" }); // nový stánek ve východním parku (naproti velkému parku)
  stands.push({ x: -5, z: 90.6, yaw: Math.PI, name: "Beach bar" }); // plážový bar (stejná nabídka)
  // lehátka se slunečníky (sedí/leží na nich NPC) a osušky s opalujícími se lidmi
  const LOUNGE = [], TOWELS = [];
  for (const [x0, z0, n] of [[-43, 92.5, 4], [-25, 92, 5], [8, 93.5, 4]]) for (let i = 0; i < n; i++) LOUNGE.push({ x: x0 + i * 2.6, z: z0 + (i % 2) * 0.4, yaw: 0, lie: 1 });
  for (const [x, z, yaw] of [[-36, 99.5, 0.3], [-24, 102, -0.2], [-8, 96.5, 0.1], [-2, 97.5, -0.4], [12, 96, 0.5], [24, 95.5, 0.2], [-16, 95.5, -0.1]]) TOWELS.push({ x, z, yaw });
  const P = (a, b) => ({ x: I2.x + a, z: I2.z + b });
  const okB = benches.filter((b) => !stands.some((s) => Math.hypot(s.x - b.x, s.z - b.z) < 4) && ringSD(b.x, b.z) > 8.6 && netD(b.x, b.z) > 1.1); // lavička nesmí zasahovat do jiné cestičky
  return {
    I2, P, ISLAND: island, SWIM: 40, LGJOB: { x: -16, z: 99.5 }, TOWER: { x: -11, z: 104 }, GPOST: { x: -8.6, z: 103.2 }, RESCUE: { x: -6.5, z: 100.5 }, BAY: { x0: -46, x1: 36 }, BUOY: 20, EXT, EXTH, DSW, MARINA, LIGHT, GAPS, SEGS, HW, ROADS2: roads, JUNCS: [[118, 27], [123, 0], [124, -27]].map(([x, z]) => ({ x, z, r: 9 })) /* rozšířené křižovatky na mostě */, SPUR: spur, indPoly, ENTRY: P(-11, 22), YARD: 22,
    JOB: P(36, 29), SPAWN: P(24, 12), DEPOT: P(36, 41), OFFICE: P(18, 42),
    WH: [{ ...P(-40, -5), w: 22, d: 30, dock: 1 }, { ...P(40, -5), w: 22, d: 30, dock: -1 }], FACTORY: { ...P(0, -45), w: 36, d: 18 },
    PARK: { poly: parkPoly, outer }, PATHS, PARKN, PARKNET: net, BELT, BEACHP, NORTH, NE, SE, EP,
    RING: { A: RA, R: RRd, C: RC, SWO, loop: ringLoop, sd: ringSD, J: RJ, line: ringLoop(0, 3) }, SWRUNS: swRuns, CROSS,
    BEACH: { poly: beachPoly, inner: bIn }, LOUNGE, TOWELS,
    STANDS: stands, FOUNTAIN: F, POND, BENCHES: okB,
    TALK: [[{ x: F.x + 9, z: F.z + 6, yaw: Math.PI / 2 }, { x: F.x + 10.4, z: F.z + 6, yaw: -Math.PI / 2 }], [{ x: -128, z: 44, yaw: 0 }, { x: -128, z: 45.4, yaw: Math.PI }], [{ x: -9, z: -86, yaw: Math.PI / 2 }, { x: -7.6, z: -86, yaw: -Math.PI / 2 }]],
  };
})();
function inPoly(x, z, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; }
function segNear(x, z, s) { const ux = s.bx - s.ax, uz = s.bz - s.az, L = Math.hypot(ux, uz) || 1, t = Math.max(0, Math.min(L, ((x - s.ax) * ux + (z - s.az) * uz) / L)); const cx = s.ax + (ux / L) * t, cz = s.az + (uz / L) * t; return [cx, cz, Math.hypot(x - cx, z - cz)]; }
function polyNear(x, z, poly) { let b = null, bd = 1e9; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const r = segNear(x, z, { ax: poly[j][0], az: poly[j][1], bx: poly[i][0], bz: poly[i][1] }); if (r[2] < bd) { bd = r[2]; b = r; } } return b; }
// rychlá vzdálenost k pobřeží ostrova: úseky pobřeží v mřížce 10 m (dotaz prohledá jen okolní buňky) + řádková maska "uvnitř" po 1 m
const COAST = (() => {
  const g = new Map(), P = W2.ISLAND, n = P.length, rows = new Map();
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], s = { ax: a[0], az: a[1], bx: b[0], bz: b[1] }; for (let x = Math.floor(Math.min(a[0], b[0]) / 10); x <= Math.floor(Math.max(a[0], b[0]) / 10); x++) for (let z = Math.floor(Math.min(a[1], b[1]) / 10); z <= Math.floor(Math.max(a[1], b[1]) / 10); z++) { const k = x * 1000 + z; if (!g.has(k)) g.set(k, []); g.get(k).push(s); } }
  for (let z = -160; z <= 160; z++) { const zc = z + 0.5, xs = []; for (let i = 0, j = n - 1; i < n; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if (zi > zc !== zj > zc) xs.push(((xj - xi) * (zc - zi)) / (zj - zi) + xi); } rows.set(z, xs.sort((a, b) => a - b)); }
  return { g, rows };
})();
function coastNear(x, z, R = 3) { // nejbližší bod pobřeží (do R buněk; R >= 3 jinak přes celé pobřeží)
  const cx = Math.floor(x / 10), cz = Math.floor(z / 10); let bd = 1e18, bx = 0, bz = 0, hit = false;
  for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const l = COAST.g.get((cx + i) * 1000 + cz + j); if (l) for (const s of l) { const ux = s.bx - s.ax, uz = s.bz - s.az, L2 = ux * ux + uz * uz || 1, t = Math.max(0, Math.min(1, ((x - s.ax) * ux + (z - s.az) * uz) / L2)), px = s.ax + ux * t, pz = s.az + uz * t, d = (x - px) ** 2 + (z - pz) ** 2; if (d < bd) { bd = d; bx = px; bz = pz; hit = true; } } }
  return hit ? [bx, bz, Math.sqrt(bd)] : R < 3 ? null : polyNear(x, z, W2.ISLAND);
}
function onIsland(x, z) { const xs = COAST.rows.get(Math.floor(z)); if (!xs) return false; let c = 0; for (const v of xs) if (v < x) c++; else break; return (c & 1) === 1; } // rychlý test přes řádkovou masku
function coastD(x, z) { const b = coastNear(x, z, 2), d = b ? b[2] : 30; return (d < 3 ? inPoly(x, z, W2.ISLAND) : onIsland(x, z)) ? Math.min(d, 30) : -Math.min(d, 30); } // + na pevnině, - ve vodě (max 30 m)
function inWorld(x, z, m = 0) { // je bod na pevnině, v parku, na mostě nebo na průmyslovém ostrově?
  const cd = coastD(x, z); if (cd > 0 || (m > 0 && cd >= -m)) return true; // pevnina ostrova
  if (inPoly(x, z, W2.PARK.poly) || inPoly(x, z, W2.indPoly)) return true;
  if (m > 0 && (polyNear(x, z, W2.PARK.poly)[2] <= m || polyNear(x, z, W2.indPoly)[2] <= m)) return true;
  for (const s of W2.SEGS) if (segNear(x, z, s)[2] <= s.hw + m) return true;
  for (const j of W2.JUNCS) if (Math.hypot(x - j.x, z - j.z) <= j.r + m) return true;
  return false;
}
// PLAVÁNÍ: voda je přístupná do W2.SWIM metrů od pevniny (dál je bariéra); u pláže hlídá plavčík
function landDist(x, z) { if (inWorld(x, z)) return 0; const a = coastNear(x, z, 3)[2], b = polyNear(x, z, W2.PARK.poly)[2], c = polyNear(x, z, W2.indPoly)[2]; return Math.min(a, b, c); }
function landNear(x, z) { let best = null; for (const r of [coastNear(x, z, 3), polyNear(x, z, W2.PARK.poly), polyNear(x, z, W2.indPoly)]) if (!best || r[2] < best[2]) best = r; return best; }
function clampSwim(p) { if (landDist(p.x, p.z) <= W2.SWIM) return false; const b = landNear(p.x, p.z), l = b[2] || 1, k = (W2.SWIM - 0.05) / l; p.x = b[0] + (p.x - b[0]) * k; p.z = b[1] + (p.z - b[1]) * k; return true; }
function inBay(x, z) { return x > W2.BAY.x0 && x < W2.BAY.x1 && z > 86; } // koupaliště u pláže
function beyondBuoys(x, z) { return inBay(x, z) && coastD(x, z) < -W2.BUOY; }
function clampWorld(p) { // vrátí bod na nejbližší místo, kam se dá jít/jet (moře a zábradlí mostů jsou bariéra)
  if (inWorld(p.x, p.z)) return false;
  const c = [], b = coastNear(p.x, p.z), bl = Math.hypot(b[0] - p.x, b[1] - p.z) || 1; c.push([b[0] + ((b[0] - p.x) / bl) * 0.05, b[1] + ((b[1] - p.z) / bl) * 0.05]); // nejbližší místo na pobřeží
  for (const poly of [W2.PARK.poly, W2.indPoly]) { const r = polyNear(p.x, p.z, poly); c.push([r[0], r[1]]); }
  for (const s of W2.SEGS) { const [cx, cz, o] = segNear(p.x, p.z, s), k = (s.hw - 0.01) / (o || 1); c.push([cx + (p.x - cx) * k, cz + (p.z - cz) * k]); }
  for (const j of W2.JUNCS) { const d = Math.hypot(p.x - j.x, p.z - j.z) || 1, k = (j.r - 0.01) / d; c.push([j.x + (p.x - j.x) * k, j.z + (p.z - j.z) * k]); }
  let best = c[0], bd = 1e9; for (const q of c) { const d = Math.hypot(q[0] - p.x, q[1] - p.z); if (d < bd) { bd = d; best = q; } }
  p.x = best[0]; p.z = best[1]; return true;
}

const SLOTS = 10;
// =====================================================================================
//  REGISTR OBSAHU: vše o pracích, předmětech, obchodech a vozidlech se čte z content.js (jediný zdroj pravdy).
//  Při startu se obsah zkontroluje; chybné položky se přeskočí a do logu se vypíše, co přesně je špatně a kde.
// =====================================================================================
const CONTENT_SRC = typeof module !== "undefined" && module.exports && typeof require === "function" ? require("./content.js") : globalThis.STREETZ_CONTENT;
const LOG = (...a) => { if (!LOG.quiet) console.log("[content]", ...a); };
const ERR = (...a) => { if (!LOG.quiet) console.error("[content] ERROR", ...a); };
const JOB_TYPES = ["route", "lifeguard"]; // typy prací, které umí jádro (nová práce typu "route" = jen data, žádný kód)
function resolvePt(v, path, errors) { // { x, z } nebo název bodu na mapě (W2)
  if (v && typeof v === "object" && Number.isFinite(v.x) && Number.isFinite(v.z)) return { x: v.x, z: v.z, yaw: v.yaw };
  const key = typeof v === "string" ? v : v && v.at, w = key && W2[key];
  if (w && Number.isFinite(w.x) && Number.isFinite(w.z)) return { x: w.x, z: w.z, yaw: v && v.yaw };
  errors.push(path + ": unknown map point " + JSON.stringify(v) + " (use { x, z } or a W2 point name)"); return null;
}
const EV_TYPES = ["thief", "dog"];
function buildRegistry(src) {
  const errors = [], E = (p, m) => errors.push(p + ": " + m), num = (v) => Number.isFinite(v), R = { version: src && src.version, items: {}, shops: {}, jobs: {}, vehicles: {}, errors };
  if (!src || typeof src !== "object") { errors.push("content.js: file is missing or broken"); return R; }
  for (const [id, v] of Object.entries(src.vehicles || {})) {
    const p = "vehicles." + id, miss = ["name", "hw", "hl", "max", "acc"].filter((k) => v[k] === undefined);
    if (miss.length) { E(p, "missing " + miss.join(", ")); continue; }
    if (!["hw", "hl", "max", "acc"].every((k) => num(v[k]) && v[k] > 0)) { E(p, "hw, hl, max and acc must be positive numbers"); continue; }
    if (!num(v.color) && !(Array.isArray(v.palette) && v.palette.length)) { E(p, "needs 'color' or a non-empty 'palette'"); continue; }
    R.vehicles[id] = { cls: "Standard", steer: 0.55, hs: 0.75, wb: +(v.hl * 1.2).toFixed(2), brk: 18, lot: 0, model: id, ...v, id };
  }
  for (const [id, it] of Object.entries(src.items || {})) {
    const p = "items." + id;
    if (!it.name) { E(p, "missing name"); continue; }
    if (!num(it.stack) || it.stack < 1) { E(p, "stack must be a number >= 1"); continue; }
    if (it.use && !(Object.keys(it.use).length && Object.keys(it.use).every((k) => (k === "hp" || k === "st") && num(it.use[k])))) { E(p, "use may only contain numbers hp / st"); continue; }
    R.items[id] = { ...it, id };
  }
  if (!R.items.fist) E("items.fist", "is required (empty hand)");
  for (const [id, sh] of Object.entries(src.shops || {})) {
    const p = "shops." + id;
    if (!sh.name || (sh.where !== "interior" && sh.where !== "stands")) { E(p, "needs a name and where = \"interior\" or \"stands\""); continue; }
    const cats = new Set((sh.cats || []).map((c) => c.id)), stock = [];
    (sh.stock || []).forEach((e, i) => {
      const q = p + ".stock[" + i + "]", gives = e.gives || [[e.item, 1]];
      if (!R.items[e.item]) return E(q, "unknown item '" + e.item + "' (add it to items first)");
      if (!num(e.price) || e.price < 0) return E(q, "price must be a number >= 0");
      if (!cats.has(e.cat)) return E(q, "unknown category '" + e.cat + "' (categories: " + [...cats].join(", ") + ")");
      if (!gives.every((g) => Array.isArray(g) && R.items[g[0]] && num(g[1]) && g[1] > 0)) return E(q, "'gives' must be [[itemId, count], ...] with known items");
      if (stock.some((o) => o.item === e.item)) return E(q, "item '" + e.item + "' is listed twice in this shop");
      stock.push({ ...e, gives });
    });
    R.shops[id] = { ...sh, id, stock };
  }
  const cmdSeen = {};
  for (const [id, j] of Object.entries(src.jobs || {})) {
    const p = "jobs." + id, miss = ["type", "name", "cmd", "at"].filter((k) => j[k] === undefined);
    if (miss.length) { E(p, "missing " + miss.join(", ")); continue; }
    if (!JOB_TYPES.includes(j.type)) { E(p, "unknown type '" + j.type + "' (known: " + JOB_TYPES.join(", ") + ")"); continue; }
    if (!/^[a-z0-9_]{2,20}$/.test(j.cmd)) { E(p, "cmd must be 2-20 lowercase letters / digits"); continue; }
    if (cmdSeen[j.cmd]) { E(p, "command /" + j.cmd + " is already used by jobs." + cmdSeen[j.cmd]); continue; }
    if (!Array.isArray(j.pay) || j.pay.length !== 2 || !j.pay.every(num) || j.pay[0] > j.pay[1]) { E(p, "pay must be [min, max]"); continue; }
    const at = resolvePt(j.at, p + ".at", errors); if (!at) continue;
    const J = { color: "#ffd23f", icon: "$", desc: "", ...j, id, x: at.x, z: at.z };
    if (j.type === "route") {
      if (j.vehicle && !R.vehicles[j.vehicle]) { E(p, "unknown vehicle '" + j.vehicle + "'"); continue; }
      if (j.vehicle) { const sp = resolvePt(j.spawn, p + ".spawn", errors); if (!sp) continue; J.spawn = { x: sp.x, z: sp.z, yaw: num(sp.yaw) ? sp.yaw : 0 }; }
      if (!(j.sites === "bins" || j.sites === "addresses" || (Array.isArray(j.sites) && j.sites.length && j.sites.every((q) => Array.isArray(q) && num(q[0]) && num(q[1]))))) { E(p, "sites must be \"bins\", \"addresses\" or [[x, z], ...]"); continue; }
      const bad = ["stops", "radius", "hold"].filter((k) => !num(j[k]) || j[k] <= 0); if (bad.length) { E(p, bad.join(", ") + " must be positive numbers"); continue; }
      if (j.order !== "any" && j.order !== "seq") { E(p, "order must be \"any\" or \"seq\""); continue; }
      J.text = { start: "Job started.", progress: "Stops: {done}/{total}", paid: "+${amount}", finish: "Job finished.", ...(j.text || {}) };
      Object.assign(J, { spread: j.spread || 20, slow: j.slow || 3, payMode: j.payMode === "each" ? "each" : "end", marker: j.marker === "bin" ? "bin" : "label", inVehicle: !!j.inVehicle && !!j.vehicle });
    }
    if (j.type === "lifeguard" && j.gear && !R.items[j.gear]) { E(p, "unknown gear item '" + j.gear + "'"); continue; }
    cmdSeen[j.cmd] = id; R.jobs[id] = J;
  }
  // události ve městě (kapsář, ztracený pes)
  R.events = {};
  for (const [id, ev] of Object.entries(src.events || {})) {
    const p = "events." + id, rng = (k) => Array.isArray(ev[k]) && ev[k].length === 2 && ev[k].every(num) && ev[k][0] <= ev[k][1] && ev[k][0] >= 0;
    if (!EV_TYPES.includes(ev.type)) { E(p, "unknown type '" + ev.type + "' (known: " + EV_TYPES.join(", ") + ")"); continue; }
    const bad = ["reward", "every", "first", "near"].filter((k) => !rng(k)); if (bad.length) { E(p, bad.join(", ") + " must be [min, max]"); continue; }
    if (ev.type === "dog" && !rng("far")) { E(p, "far must be [min, max]"); continue; }
    const bi = (ev.bonus && ev.bonus.items) || []; if (bi.some((i) => !R.items[i])) { E(p + ".bonus", "unknown item in items: " + bi.filter((i) => !R.items[i]).join(", ")); continue; }
    R.events[id] = { name: id, icon: "!", ...ev, id, bonus: { chance: (ev.bonus && ev.bonus.chance) || 0, items: bi } };
  }
  // nápověda: sekce + doplňující texty (co nejde odvodit z registrů)
  const HA = ["jobs", "vehicles", "food", "shops", "controls", "money", "commands", "map", "character", "other"], hp = src.help || {};
  R.help = { sections: [], controls: hp.controls || { pc: [], touch: [] }, map: hp.map || [], extra: [] };
  const secIds = new Set();
  (hp.sections || []).forEach((sc, i) => { const p = "help.sections[" + i + "]"; if (!sc.id || !sc.title) return E(p, "needs id and title"); if (secIds.has(sc.id)) return E(p, "duplicate section id '" + sc.id + "'"); if (sc.auto && !HA.includes(sc.auto)) return E(p, "unknown auto '" + sc.auto + "' (known: " + HA.join(", ") + ")"); secIds.add(sc.id); R.help.sections.push(sc); });
  (hp.extra || []).forEach((x, i) => { const p = "help.extra[" + i + "]"; if (!secIds.has(x.section)) return E(p, "unknown section '" + x.section + "'"); if (!x.title || !x.text) return E(p, "needs title and text"); R.help.extra.push(x); });
  for (const [k, o] of [["jobs", R.jobs], ["items", R.items], ["vehicles", R.vehicles]]) for (const id in o) if (o[id].help !== undefined && typeof o[id].help !== "string") E(k + "." + id + ".help", "must be a text");
  return R;
}
const REG = buildRegistry(CONTENT_SRC);
for (const e of REG.errors) ERR(e);
LOG("loaded v" + REG.version + ": " + Object.keys(REG.jobs).length + " jobs (" + Object.keys(REG.jobs).join(", ") + "), " + Object.keys(REG.items).length + " items, " + Object.keys(REG.shops).length + " shops, " + Object.keys(REG.vehicles).length + " vehicles" + (REG.errors.length ? ", " + REG.errors.length + " error(s) - see above" : ""));
// zpětně kompatibilní názvy (starší kód a testy)
const ITEMS = REG.items, VT = REG.vehicles, JOBCFG = REG.jobs, HB = {};
for (const k in REG.vehicles) HB[k] = [REG.vehicles[k].hw, REG.vehicles[k].hl];
for (const J of Object.values(REG.jobs)) WORLD.JOBS[J.id] = { name: J.name, cmd: J.cmd, x: J.x, z: J.z, spawn: J.spawn };
const PCOL = [0xd63a2a, 0x2e6fb7, 0x2f8f5b, 0xe0a030, 0x8a4fc0, 0x1fb0c0, 0xe0609a, 0x5a6a7a, 0xc8642a, 0x3a3f8f, 0x7a9a2a, 0xb03050]; // barvy triček hráčů
const EVCFG = REG.events; /* události ve městě */
const EV_NAMES = ["Anna", "Maria", "Lucy", "Emma", "Sofia", "Tom", "Peter", "David", "Jack", "Olivia", "Nina", "Mark", "Eva", "Paul", "Kate", "Hana", "Leo", "Grace"];
const DOG_NAMES = ["Max", "Bella", "Rex", "Luna", "Charlie", "Daisy", "Rocky", "Molly", "Buddy", "Lola", "Bobby", "Toby", "Ben", "Bruno"];
const THANKS = ["Thank you so much! Here, this is for you.", "You're a hero! Please, take this.", "I can't believe you got it back! Here's a little something.", "Thank you! I was so worried. Take this, please.", "Everything's still there! Thank you - take this."];
const DOG_THANKS = ["{dog}! Oh, thank you so much! Here, take this.", "You found {dog}! You're an angel. This is for you.", "Good boy, {dog}! Thank you, really. Take this.", "{dog}, you silly dog! Thank you for bringing him back - here."];
const LGJ = () => Object.values(REG.jobs).find((j) => j.type === "lifeguard"); // nastavení plavčíka
const fillT = (t, o) => String(t || "").replace(/\{(\w+)\}/g, (m, k) => (o[k] !== undefined ? o[k] : m)); // "{done}/{total}" -> "3/12"
const payText = (J) => J.payText || "$" + J.pay[0] + "-" + J.pay[1];
function publicContent() { // co klient potřebuje pro UI (posílá se při připojení)
  const useNote = (it) => (it.use ? Object.entries(it.use).map(([k, v]) => "+" + v + (k === "hp" ? " HP" : " stamina")).join(", ") : "");
  return {
    version: REG.version,
    items: Object.fromEntries(Object.values(REG.items).map((it) => [it.id, { name: it.name, note: it.note || useNote(it), icon: it.icon || "", use: it.use || null, gun: !!it.gun, hold: !!(it.gun || it.melee), nodrop: !!it.nodrop }])),
    shops: Object.fromEntries(Object.values(REG.shops).map((sh) => [sh.id, { name: sh.name, where: sh.where, cats: (sh.cats || []).map((c) => ({ id: c.id, name: c.name, items: sh.stock.filter((e) => e.cat === c.id).map((e) => ({ id: e.item, name: e.label || REG.items[e.item].name, price: e.price, note: e.note || useNote(REG.items[e.item]) })) })) }])),
    jobs: Object.values(REG.jobs).map((J) => ({ id: J.id, type: J.type, name: J.name, cmd: "/" + J.cmd, x: J.x, z: J.z, color: J.color, icon: J.icon, desc: J.desc, pay: payText(J), marker: J.marker || "label" })),
    vehicles: Object.fromEntries(Object.values(REG.vehicles).map((v) => [v.id, { name: v.name, cls: v.cls, hw: v.hw, hl: v.hl, max: v.max, acc: v.acc, steer: v.steer, hs: v.hs, wb: v.wb, brk: v.brk, model: v.model }])),
    commands: [...COMMANDS.values()].map((c) => ({ name: c.name, args: c.args || "", desc: c.desc, cat: c.cat })),
    help: REG.help,
    stands: W2.STANDS.map((st) => ({ name: st.name || "Hot dog stand", x: st.x, z: st.z })), gunshop: { x: WORLD.SHOP.x, z: WORLD.SHOP.z },
    helpx: { // krátké doplňky položek („help“ v registru)
      jobs: Object.fromEntries(Object.values(REG.jobs).filter((J) => J.help).map((J) => [J.id, J.help])),
      items: Object.fromEntries(Object.values(REG.items).filter((J) => J.help).map((J) => [J.id, J.help])),
      vehicles: Object.fromEntries(Object.values(REG.vehicles).filter((J) => J.help).map((J) => [J.id, J.help])),
      jobVeh: Object.fromEntries(Object.values(REG.jobs).filter((J) => J.vehicle).map((J) => [J.vehicle, J.name])),
      jobInfo: Object.fromEntries(Object.values(REG.jobs).map((J) => [J.id, J.type === "route" ? { stops: J.stops, vehicle: J.vehicle ? (REG.vehicles[J.vehicle] || {}).name : "", order: J.order, payMode: J.payMode } : { shift: Math.round(J.shift / 60000) }])),
    },
  };
}
// ---------- UDÁLOSTI: systémy na sebe nevolají napřímo, poslouchají události ----------
class EventBus {
  constructor() { this.h = {}; }
  on(ev, fn) { (this.h[ev] = this.h[ev] || []).push(fn); return this; }
  emit(ev, data) { for (const fn of this.h[ev] || []) { try { fn(data); } catch (e) { console.error("[event " + ev + "] handler failed:", e); } } }
}
// ---------- PŘÍKAZY: jeden registr; /help a nápověda v klientu se z něj generují samy ----------
const COMMANDS = new Map();
function regCommand(name, def) {
  if (!/^[a-z0-9_]{2,20}$/.test(name)) { REG.errors.push("commands./" + name + ": invalid name"); ERR("commands./" + name + ": invalid name"); return false; }
  if (COMMANDS.has(name)) { const m = "commands./" + name + ": already registered by " + COMMANDS.get(name).src + " (skipped " + (def.src || "core") + ")"; REG.errors.push(m); ERR(m); return false; }
  if (typeof def.run !== "function" || !def.desc) { const m = "commands./" + name + ": needs desc and run()"; REG.errors.push(m); ERR(m); return false; }
  COMMANDS.set(name, { cat: "General", src: "core", ...def, name }); return true;
}
regCommand("help", { desc: "show all commands", run: (g, h) => g.help(h) });
regCommand("job", { desc: "show your current task", cat: "Jobs", run: (g, h) => h.send({ t: "msg", msg: h.p.job ? g.jobPub(h.p).text : "No job. Go to a $ spot on the map and type " + Object.values(REG.jobs).map((J) => "/" + J.cmd).join(", ") + "." }) });
regCommand("quitjob", { desc: "cancel your job", cat: "Jobs", run: (g, h) => (h.p.job ? (g.bus.emit("job_cancelled", { h, job: REG.jobs[h.p.job.kind] }), g.endJob(h, "Job cancelled.")) : h.send({ t: "msg", msg: "You have no job." })) });
regCommand("stats", { desc: "your statistics", run: (g, h) => g.showStats(h) });
regCommand("inv", { desc: "list your inventory", run: (g, h) => { const l = h.p.inv.slots.filter((x) => x && x.id !== "fist").map((x) => ((ITEMS[x.id] || {}).name || x.id) + " x" + x.n); h.send({ t: "msg", msg: l.length ? "Inventory: " + l.join(", ") : "Your inventory is empty." }); } });
regCommand("buy", { args: "<item>", desc: "buy an item in a shop", run: (g, h, a) => g.buy(h, (a[0] || "").toLowerCase()) });
regCommand("car", { desc: "info about your vehicle", run: (g, h) => { const v = g.vehicles.get(h.p.veh); h.send({ t: "msg", msg: v ? ((VT[v.type] || {}).name || v.type) + " " + v.plate + " | hp " + Math.round(v.hp) + "%" : "You are not in a vehicle." }); } });
regCommand("stuck", { desc: "move to the nearest sidewalk", run: (g, h) => g.unstuck(h) });
regCommand("cam", { desc: "cinema camera (first person, no HUD)", run: (g, h) => h.send({ t: "msg", msg: "Type /cam in the chat to toggle the cinema camera." }) }); // zpracuje klient, tady jen kvůli /help
for (const J of Object.values(REG.jobs)) regCommand(J.cmd, { desc: J.desc + " (" + payText(J) + ")", cat: "Jobs", src: "jobs." + J.id, run: (g, h) => g.startJob(h, J.id) }); // každá práce = vlastní příkaz automaticky
const LG_TEXT = { far: "A swimmer went too far out and is exhausted!", help: "Someone is waving and calling for help!", drown: "A swimmer is drowning!", child: "A child drifted away from the parents!", jump: "Someone jumped off the pier and can't swim back!", cramp: "A swimmer got a cramp and is going under!" };
const NICK = /^[A-Za-z0-9_\[\]().$@=]{3,24}$/;
// ---------- filtr nevhodných slov (chat a jména; CrazyGames vyžaduje moderaci chatu) ----------
const BAD = ["fuck", "fck", "fuk", "shit", "bitch", "cunt", "dick", "pussy", "asshole", "bastard", "whore", "slut", "nigg", "nigger", "faggot", "fag", "retard", "rape", "porn", "nazi", "hitler", "kys", "kurva", "kurvo", "píča", "pica", "picus", "čurák", "curak", "kokot", "debil", "zmrd", "mrdat", "mrdka", "hovno", "prdel", "šuk", "suka", "buzerant", "cigan", "negr"];
const badRe = new RegExp("(?<![a-z])(" + BAD.map((w) => fold(w)).join("|") + ")", "g"); // slovo musí začínat na začátku slova (ne „Scunthorpe“, „grape“)
function fold(t) { return String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[@4]/g, "a").replace(/3/g, "e").replace(/[1!|]/g, "i").replace(/0/g, "o").replace(/[$5]/g, "s"); }
function cleanText(t) { const f = fold(t), out = String(t).split(""); if (f.length !== out.length) return t.replace(new RegExp(badRe.source, "gi"), (w) => "*".repeat(w.length)); const re = new RegExp(badRe.source, "g"); let m; while ((m = re.exec(f))) for (let i = m.index + m[0].length - m[1].length; i < m.index + m[0].length; i++) out[i] = "*"; return out.join(""); }
const badName = (n) => { const parts = String(n).replace(/([a-z])([A-Z])/g, "$1 $2").split(/[^A-Za-z0-9@$!|]+/).map(fold); return parts.some((w) => BAD.some((b) => { const fb = fold(b); return w.startsWith(fb) || (fb.length >= 5 && w.includes(fb)); })); };
// ---------- úložiště v paměti (výchozí; server.js předá trvalé úložiště ze store.js) ----------
class MemStore { constructor() { this.m = new Map(); this.kind = "memory"; this.persistent = false; } async get(k) { const v = this.m.get(k); return v === undefined ? null : JSON.parse(v); } async set(k, v) { this.m.set(k, JSON.stringify(v)); } async del(k) { this.m.delete(k); } }
const rid = () => Array.from({ length: 32 }, () => ((Math.random() * 16) | 0).toString(16)).join("");
const ACCT_V = 2, SESS_MS = 30 * 864e5;
const ROADX = { "-72": "Park Ring", "-48": "West Rd", "-24": "Oak St", "0": "Main St", "24": "Pine St", "48": "East Rd", "72": "Harbor Ring" };
const ROADZ = { "-72": "North Ring", "-48": "North Ave", "-24": "Elm Ave", "0": "Center Ave", "24": "Park Ave", "48": "South Ave", "72": "Beach Ring" };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rnd = (n) => Math.floor(Math.random() * n);
const pickOne = (a) => a[rnd(a.length)];
const between = (a, b) => a + rnd(b - a + 1);
const r2 = (v) => Math.round(v * 100) / 100;
const fit = (p) => clampWorld(p); // hráč nemůže do moře
function spread(list, n, minD) { // náhodný výběr n míst, která jsou od sebe aspoň minD daleko (když to jde)
  const pool = [...list], out = [];
  while (out.length < n && pool.length) {
    let i = rnd(pool.length), tries = 0;
    while (tries++ < 30 && out.some((o) => dist(o, pool[i]) < minD)) i = rnd(pool.length);
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}

const now0 = () => Date.now();
const SPAWNS = [[6, 6], [6, 9], [9, 6], [-6, 6], [-6, -6], [-6, 9], [6.2, 10.5], [10.5, 6.2]]; // místo zrození: chodník u náměstí (dřív uprostřed křižovatky)
const spawnPt = () => { const s = SPAWNS[rnd(SPAWNS.length)]; return { x: s[0], z: s[1] }; };
const USE_CD = { eat: 5000, drink: 12000 }; /* pauza mezi jídly / mezi nápoji: pití nesmí dát nekonečný sprint */
class Game {
  constructor(opts = {}) {
    this.store = opts.store || new MemStore(); this.auth = opts.auth || null; // auth = hesla + CrazyGames token (server/auth.js)
    this.requirePassword = opts.requirePassword !== undefined ? opts.requirePassword : !!this.auth; this.fails = new Map();
    this.bus = new EventBus(); this.initStats(); for (const J of Object.values(REG.jobs)) this.bus.emit("job_registered", J);
    this.handles = new Set(); this.nextId = 1; this.nextVeh = 1; this.nextNpc = 1; this.nextDrop = 1; this.tickN = 0;
    this.drops = []; this.vehicles = new Map();
    this.buildSidewalks();
    this.buildZones();
    // rozmístění: méně chodců, ale rovnoměrně po celé mapě (centrum, velký park, zelený pás a východní park, pláž, průmysl)
    this.npcs = Array.from({ length: 15 }, () => this.mkNpc("city"));
    for (let i = 0; i < 7; i++) this.npcs.push(this.mkNpc("park")); // velký park: procházky, běh a lavičky
    for (let i = 0; i < 6; i++) this.npcs.push(this.mkNpc("belt")); // severní park, roh u pláže, chodník kolem okruhu
    for (let i = 0; i < 3; i++) this.npcs.push(this.mkNpc("east")); // východní parky (u nového stánku)
    for (let i = 0; i < 5; i++) this.npcs.push(this.mkNpc("beach")); // pláž: procházky, lehátka
    W2.TOWELS.slice(0, 4).forEach((sp) => this.npcs.push(this.mkNpc("sun", { spot: sp }))); // opalují se na osušce
    W2.TALK.forEach((pair, k) => pair.forEach((sp, j) => this.npcs.push(this.mkNpc("talk", { spot: sp, pair: k * 2 + j })))); // povídající si dvojice
    for (let i = 0; i < 4; i++) this.npcs.push(this.mkNpc("ind")); // dělníci v průmyslové zóně
    this.guard = this.mkNpc("guard"); this.npcs.push(this.guard); this.evInit(); // plavčík u pláže
    // KOUPAJÍCÍ SE NPC: rodič s dítětem u břehu, plavec do dálky, dva hrající si, plavec k bójkám / odpočinek na hladině
    const SW = [["wade", -21], ["kid", -19.5], ["far", -3], ["play", 9], ["play", 11.5], ["trip", 24]];
    this.swimmers = SW.map(([beh, x], i) => { const n = this.mkNpc("swim", { beh, x }); this.npcs.push(n); return n; });
    this.swimmers[1].parent = this.swimmers[0]; this.swimmers[3].partner = this.swimmers[4]; this.swimmers[4].partner = this.swimmers[3];
    this.lgEv = null; this.lgNext = 0; this.lgLast = "";
    for (const [t, a, b] of [["van", -14, -16], ["pickup", -8, -16], ["van", -2, -16]]) { const q = W2.P(a, b); this.mkVeh(t, q.x, q.z, 0); } // auta na dvoře
    // auta stojí na parkovištích v označených stáních (2 řady po 5 stáních, předek k uličce)
    const spots = [];
    for (const L of WORLD.LOTS) for (let i = 0; i < 4; i++) for (const row of [-1, 1]) spots.push({ x: L.x - 4.8 + i * 3.2, z: L.z + row * 4.8, yaw: row < 0 ? 0 : Math.PI });
    const types = Object.values(REG.vehicles).flatMap((v) => Array(Math.max(0, v.lot | 0)).fill(v.id)); // zaparkovaná auta: váhy "lot" v content.js
    for (let i = 0; i < 36 && spots.length; i++) { const s = spots.splice(rnd(spots.length), 1)[0]; this.mkVeh(pickOne(types), s.x, s.z, s.yaw); }
    // popelnice a adresy pro práce
    this.binSites = [];
    for (const a of WORLD.ROADS) for (const c of WORLD.CENTERS) for (const s of [-1, 1]) { this.binSites.push({ x: a + s * 4.7, z: c + 3 }, { x: c + 3, z: a + s * 4.7 }); } /* ne přímo u lampy uprostřed bloku */
    for (const hs of W2.EXTH) { let b = null; for (const sg of W2.SEGS) if (sg.ext) { const r = segNear(hs.x, hs.z, sg); if (!b || r[2] < b[2]) b = r; } const k = 5.6 / b[2]; this.binSites.push({ x: b[0] + (hs.x - b[0]) * k, z: b[1] + (hs.z - b[1]) * k }); } // popelnice v nové čtvrti: vždy u kraje silnice (dosažitelné autem)
    this.binSites = this.binSites.filter((b) => coastD(b.x, b.z) > 3); // vzdálenost od startu práce řeší minFromStart v content.js
    this.addresses = [];
    const lots = (bx, bz) => WORLD.LOTS.some((l) => l.x === bx && l.z === bz);
    for (const bx of WORLD.CENTERS) for (const bz of WORLD.CENTERS) {
      if (lots(bx, bz) || (bx === -60 && bz === 60) || (bx === 12 && bz === 12) || (bx === 12 && bz === -60) || (bx === 36 && bz === -12) || (bx === -36 && bz === 12)) continue;
      for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const rx = bx + nx * 12, rz = bz + nz * 12, p = { x: bx + nx * 7.4 + nz * 1.3, z: bz + nz * 7.4 + nx * 1.3 }; /* zákazník vedle lampy, ne v ní */
        if (nx && !(String(rx) in ROADX)) continue; // na kraji ostrova žádná ulice
        if (nz && !(String(rz) in ROADZ)) continue;
        const name = nx ? ROADX[String(rx)] : ROADZ[String(rz)], num = 10 + Math.abs(Math.round(nx ? bz : bx)) * 2 + (nx + nz > 0 ? 1 : 0);
        if (coastD(p.x, p.z) > 3) this.addresses.push({ x: p.x, z: p.z, label: num + " " + name });
      }
    }
    W2.EXTH.forEach((hs, i) => this.addresses.push({ x: hs.x + hs.dx * 3.4, z: hs.z + hs.dz * 3.4, label: 2 + i * 2 + " Harbor Heights" })); // adresy v nové čtvrti
  }
  // ----- chodci: chodí po chodnících, mají životy, někdo se brání, někdo utíká
  buildSidewalks() { // rohy křižovatek na chodníku + uzly na přechodech (silnice se přechází jen po zebře)
    const R = WORLD.ROADS, O = 5.15, CW = 5.2, /* osa chůze uprostřed chodníku: lampy, hydranty, lavičky a koše stojí u obrubníku (~4,5 m) */ idx = {}, key = (...a) => a.join(",");
    this.SW = [];
    const node = (k, x, z) => { const n = { x, z, nb: [], mate: null }; idx[k] = n; this.SW.push(n); return n; };
    const link = (a, b) => { a.nb.push(b); b.nb.push(a); };
    for (let i = 0; i < R.length; i++) for (let j = 0; j < R.length; j++) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const a = R[i], b = R[j], c = node(key("c", i, j, sx, sz), a + sx * O, b + sz * O);
      link(c, node(key("x", i, j, sx, sz), a + sx * O, b + sz * CW)); // před přechodem přes silnici "a"
      link(c, node(key("z", i, j, sx, sz), a + sx * CW, b + sz * O)); // před přechodem přes silnici "b"
    }
    for (let i = 0; i < R.length; i++) for (let j = 0; j < R.length; j++) for (const s of [-1, 1]) {
      const x1 = idx[key("x", i, j, -1, s)], x2 = idx[key("x", i, j, 1, s)]; link(x1, x2); x1.mate = x2; x2.mate = x1;
      const z1 = idx[key("z", i, j, s, -1)], z2 = idx[key("z", i, j, s, 1)]; link(z1, z2); z1.mate = z2; z2.mate = z1;
      for (const sx of [-1, 1]) if (j + 1 < R.length) link(idx[key("c", i, j, sx, 1)], idx[key("c", i, j + 1, sx, -1)]);
      for (const sz of [-1, 1]) if (i + 1 < R.length) link(idx[key("c", i, j, 1, sz)], idx[key("c", i + 1, j, -1, sz)]);
    }
    // vnější kraj města: chodník podél okružní silnice, přechody přes konce ulic, rohy
    const A = W2.RING.A, Oi = A - 4.3, Ci = A - 5.3, chain = [];
    for (const sb of [-1, 1]) for (const vert of [true, false]) { // sb: sever/jih (vert) nebo západ/východ
      const row = [];
      for (let i = 0; i < R.length; i++) for (const sx of [-1, 1]) {
        const a = R[i], P = (u, v) => (vert ? [u, v] : [v, u]);
        const c = node(key("r", vert, sb, i, sx), ...P(a + sx * O, sb * Oi)), x = node(key("rx", vert, sb, i, sx), ...P(a + sx * O, sb * Ci));
        link(c, x); row.push(c);
        link(x, idx[vert ? key("c", i, sb < 0 ? 0 : R.length - 1, sx, sb) : key("c", sb < 0 ? 0 : R.length - 1, i, sb, sx)]); // spojení s chodníkem u poslední křižovatky
      }
      for (let i = 0; i < R.length; i++) { const x1 = idx[key("rx", vert, sb, i, -1)], x2 = idx[key("rx", vert, sb, i, 1)]; link(x1, x2); x1.mate = x2; x2.mate = x1; }
      for (let k = 1; k < row.length - 1; k += 2) link(row[k], row[k + 1]);
      chain.push({ vert, sb, first: row[0], last: row[row.length - 1] });
    }
    const corner = (sx, sz) => node(key("rc", sx, sz), sx * (A - 5.55), sz * (A - 5.55)); // roh u zaoblené zatáčky okruhu (mezi budovou a silnicí)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const k = corner(sx, sz), v = chain.find((c) => c.vert && c.sb === sz), h = chain.find((c) => !c.vert && c.sb === sx);
      const vEnd = sx < 0 ? v.first : v.last, hEnd = sz < 0 ? h.first : h.last, mv = node(key("rcv", sx, sz), sx * (A - 9), vEnd.z), mh = node(key("rch", sx, sz), hEnd.x, sz * (A - 9)); // rovně podél okruhu až k zatáčce (dřív šikmo přes lampy a koše)
      link(vEnd, mv); link(mv, k); link(hEnd, mh); link(mh, k);
    }
  }
  nextSW(n, from, flee, zone) {
    if (flee) { const c = n.nb.filter((b) => b !== from); return (c.length ? c : n.nb).reduce((a, b) => (dist(b, flee) > dist(a, flee) ? b : a)); }
    let o = n.nb.filter((b) => b !== from && (!zone || b.zone === zone)); // chodec zůstává ve své oblasti (park / zelený pás / pláž)
    if (!o.length && zone) o = n.nb.filter((b) => b.zone === zone);
    if (!o.length || Math.random() < 0.06) { const bk = zone ? n.nb.filter((b) => b.zone === zone) : n.nb; o = bk.length ? bk : n.nb; } // občas se otočí a jde zpět (ve své zóně)
    const w = o.map((b) => (b.mate && !n.mate && b !== n.mate ? 0.55 : 1)); // na přechod chodí o něco méně často
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < o.length; i++) { r -= w[i]; if (r <= 0) return o[i]; }
    return o[o.length - 1];
  }
  buildZones() { // cesty pro chodce v parku a v průmyslové zóně
    const graph = (pts, edges) => { const n = pts.map(([x, z, f]) => ({ x, z, nb: [], mate: null, dock: f === "d" })); for (const [a, b] of edges) { n[a].nb.push(n[b]); n[b].nb.push(n[a]); } return n; };
    this.PG = graph(W2.PARKNET.pts.map(([x, z]) => [x, z]), W2.PARKNET.edges); // cestičky v parku, zelený pás, pláž
    this.PG.forEach((n, i) => (n.zone = W2.PARKNET.tag[i]));
    for (const [a, b] of W2.PARKNET.mates) { this.PG[a].mate = this.PG[b]; this.PG[b].mate = this.PG[a]; } // přechody přes silnice k mostu
    const P = W2.P, ip = [[-24.6, -33], [-12, -33], [0, -33], [12, -33], [24.6, -33], [24.6, -15, "d"], [24.6, 0, "d"], [24.6, 10, "d"], [24.6, 26], [36, 27], [0, 26], [-24.6, 26], [-24.6, 10, "d"], [-24.6, 0, "d"], [-24.6, -15, "d"], [0, 0]] /* dělníci chodí 1,4 m od palet u ramp (dřív skrz ně) */.map(([a, b, f]) => { const q = P(a, b); return [q.x, q.z, f]; });
    this.IG = graph(ip, [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [8, 10], [10, 11], [11, 12], [12, 13], [13, 14], [14, 0], [15, 13], [15, 6], [15, 2], [15, 10]]);
    this.benches = W2.BENCHES.concat(W2.LOUNGE).map((b) => ({ ...b, sx: b.x + (b.lie ? 0 : Math.sin(b.yaw) * 0.12), sz: b.z + (b.lie ? 0 : Math.cos(b.yaw) * 0.12), occ: 0 })); // lavičky + lehátka na pláži
  }
  freeSeat(n) { if (n.seat) { n.seat.occ = 0; n.seat = null; } }
  mkNpc(role = "city", opt = {}) { // k: 0 brání se, 1 utíká, 2 se nehne; pers = reakce na strčení / troubení; sm = kuřák, jg = běžec
    const zoned = role === "park" || role === "belt" || role === "east" || role === "beach", g = zoned || role === "talk" || role === "sun" ? this.PG : role === "ind" ? this.IG : this.SW;
    const n = pickOne(g.filter((s) => !s.mate && (!zoned || s.zone === role))), maxHp = 25 + rnd(21), r = Math.random(), jg = (role === "city" || role === "park" || role === "belt" || role === "east") && Math.random() < (role === "city" ? 1 / 15 : 0.2), now = Date.now();
    const pr = Math.random(), pers = pr < 0.3 ? "step" : pr < 0.5 ? "startle" : pr < 0.65 ? "flee" : pr < 0.85 ? "gesture" : "ignore";
    return { id: this.nextNpc++, x: n.x, z: n.z, from: n, to: this.nextSW(n, null), hp: maxHp, maxHp, k: r < 0.35 ? 0 : r < 0.7 ? 1 : 2, s: 0, a: jg ? 9 : 0, yaw: 0, pers, sm: !jg && Math.random() < 0.1, jg,
      spd: jg ? 2.8 + Math.random() * 1.2 : 1.1 + Math.random() * 0.65, tempo: 1, tempoT: now + 3000, lane: (Math.random() - 0.5) * 0.2, nextAtk: 0, until: 0, pauseUntil: 0, reactUntil: 0, idleUntil: 0, target: 0, respawnAt: 0, threat: null, waitN: 0,
      role, g, zone: zoned ? role : null, wk: role === "ind", carry: false,
      ...(role === "swim" ? (() => { const hm = this.beachHome(opt.x); return { x: hm.x, z: hm.z, home: hm, beh: opt.beh, kid: opt.beh === "kid", ss: "sand", until: now + 3000 + rnd(15000), s: 4, a: 0, yaw: 0, from: null, to: n, sm: false, jg: false, wk: false, maxHp: 999, hp: 999 }; })() : {}),
      ...(role === "guard" ? { x: W2.GPOST.x, z: W2.GPOST.z, yaw: 0, s: 4, a: 18, gs: "post", from: null, to: n, sm: false, jg: false, wk: false, maxHp: 999, hp: 999 } : {}),
      ...(role === "sun" ? { x: opt.spot.x, z: opt.spot.z, yaw: opt.spot.yaw, spot: opt.spot, s: 4, a: 15, idleUntil: now + 20000 + rnd(40000), from: null, to: n, sm: false, jg: false } : {}),
      ...(role === "talk" ? { x: opt.spot.x, z: opt.spot.z, yaw: opt.spot.yaw, spot: opt.spot, s: 4, a: 13, idleUntil: now + 8000 + rnd(15000), from: null, to: n, sm: false, jg: false } : {}) };
  }
  initStats() { // statistiky hráče: plní se z událostí (nová práce / předmět se počítá automaticky)
    const S = (h) => (h.p.stats = h.p.stats || { jobs: {}, bought: 0, used: 0 }), J = (h, id) => (S(h).jobs[id] = S(h).jobs[id] || { done: 0, earned: 0, failed: 0 });
    this.bus.on("job_registered", (job) => LOG("job registered: " + job.id + " (/" + job.cmd + ", type " + job.type + ")"));
    this.bus.on("job_completed", ({ h, job, earned }) => { const o = J(h, job.id); o.done++; o.earned += earned || 0; this.save(h.p); });
    this.bus.on("job_failed", ({ h, job }) => { if (job) { J(h, job.id).failed++; this.save(h.p); } });
    this.bus.on("item_bought", ({ h }) => { S(h).bought++; });
    this.bus.on("item_used", ({ h }) => { S(h).used++; });
    this.bus.on("job_completed", ({ h }) => h.send({ t: "happy" })); // klient: oslava (CrazyGames happytime)
    this.bus.on("event_completed", ({ h, kind, earned }) => { const e = (S(h).events = S(h).events || {}), o = (e[kind] = e[kind] || { done: 0, earned: 0 }); o.done++; o.earned += earned || 0; this.save(h.p); h.send({ t: "happy" }); });
  }
  snapNpc(n) {
    const same = (b) => WORLD.ROADS.every((r) => (Math.abs(n.x - r) < 4.4 || Math.sign(n.x - r) === Math.sign(b.x - r)) && (Math.abs(n.z - r) < 4.4 || Math.sign(n.z - r) === Math.sign(b.z - r)));
    let best = null, bd = 1e9;
    const g = n.g || this.SW;
    for (const b of g) { const d = dist(b, n); if (d < bd && (g !== this.SW || same(b))) { bd = d; best = b; } }
    n.from = null; n.to = best || g.reduce((a, b) => (dist(b, n) < dist(a, n) ? b : a));
  }
  hurtPlayer(h, dmg, now) {
    const p = h.p;
    p.hp -= dmg; p.lastHurt = now;
    if (p.hp > 0) return h.send({ t: "hp", hp: p.hp });
    const pct = 2 + Math.random() * 8, loss = p.money > 0 ? Math.min(p.money, Math.max(1, Math.floor((p.money * pct) / 100))) : 0; // ztráta 2-10 % peněz, inventář zůstává
    const dx = p.x, dz = p.z, wasIn = p.int; this.evDropFor(p);
    const E = this.lgEv; if (E && E.h === h && E.phase === "tow") { E.phase = "distress"; E.h = null; E.n.ss = "distress"; E.n.dx = E.n.x; E.n.dz = E.n.z; h.send({ t: "tow", on: 0 }); } // zachránce zemřel: tonoucí zůstává na místě
    const sp = spawnPt(); p.hp = 100; p.int = false; p.x = sp.x; p.z = sp.z; p.st = 100; p.swim = false; p.dive = false; p.drown = false;
    if (p.veh) { const v = this.vehicles.get(p.veh); p.veh = 0; if (v) { v.driver = 0; v.spd = 0; this.vinfo(v); } } // smrt v autě: hráč z auta vypadne (dřív zůstal „sedět“ v autě)
    if (p.job) this.failJob(h, "You died"); /* smrt během JAKÉKOLIV mise: mise skončí, vozidlo a značky zmizí, MISSION FAILED */
    for (const n of this.npcs) if (n.target === p.id) { n.s = 0; n.target = 0; this.snapNpc(n); }
    if (loss) { this.pay(h, -loss, ""); this.drops.push({ id: this.nextDrop++, x: dx, z: dz, amount: loss, t: now, noPick: { id: p.id, until: now + 6000 } }); }
    h.send({ t: "tp", x: p.x, z: p.z, door: wasIn ? 1 : 0 }); h.send({ t: "hp", hp: 100 }); h.send({ t: "died", lost: loss });
    h.send({ t: "msg", msg: "You were knocked out" + (loss ? " and lost $" + loss + " (dropped on the ground)" : "") + ". Your items are safe." });
  }
  killNpc(h, n, now) {
    this.freeSeat(n);
    n.hp = 0; n.s = 3; n.respawnAt = now + 12000;
    const amount = rnd(27); // z poraženého spadne 0 až 26 $
    if (amount > 0) this.drops.push({ id: this.nextDrop++, x: n.x + (Math.random() - 0.5), z: n.z + (Math.random() - 0.5), amount, t: now });
    else if (h) h.send({ t: "msg", msg: "Empty pockets." });
  }
  scareNpc(n, from, now, ms) {
    if (n.role === "guard" || n.role === "swim" || n.evCtl) return;
    this.freeSeat(n);
    n.s = 1; n.a = 1; n.cross = null; n.threat = { x: from.x, z: from.z }; n.until = now + ms; n.from = null;
    const G = n.g || this.SW, c = G.filter((s) => dist(s, n) < 14 && dist(s, from) > dist(n, from) && this.sameSide(n, s, G));
    n.to = c.length ? c.reduce((a, b) => (dist(b, n) < dist(a, n) ? b : a)) : this.evNode(n, G); // utíká jen po svém chodníku, ne přes silnici
  }
  // ---------- PLAVÁNÍ NPC ----------
  coastZ(x) { let z = 84; while (z < 140 && coastD(x, z) > 0) z += 0.5; return z; } // kde na pláži začíná voda (jih)
  beachHome(x) { const z = this.coastZ(x) - 3.2 - Math.random() * 1.5; return { x: x + (Math.random() - 0.5) * 2, z }; }
  waterPt(x, depth) { x = Math.max(W2.BAY.x0 + 2, Math.min(W2.BAY.x1 - 2, x)); let z = this.coastZ(x); while (z < 160 && coastD(x, z) > -depth) z += 0.5; return { x, z }; } // bod ve vodě v dané vzdálenosti od břehu
  swimOut(n, depth, spd, ev) { const p = this.waterPt(n.home.x + (Math.random() - 0.5) * 8, depth); n.tx = p.x; n.tz = p.z; n.spd = spd; n.ss = "out"; n.ev = ev || null; }
  swimTick(n, dt, now) {
    const wet = landDist(n.x, n.z) > 0.6;
    const move = (tx, tz, sp) => { const dx = tx - n.x, dz = tz - n.z, d = Math.hypot(dx, dz); if (d < 0.05) return 0; const st = Math.min(d, sp * dt); n.x += (dx / d) * st; n.z += (dz / d) * st; n.yaw = Math.atan2(dx, dz); return d - st; };
    const E = this.lgEv && this.lgEv.n === n ? this.lgEv : null;
    if (n.kid && n.parent && !E) { // dítě drží u rodiče (na písku i ve vodě)
      const P = n.parent, tx = P.x + 1.3, tz = P.z - 0.6, d = Math.hypot(tx - n.x, tz - n.z);
      if (d > 0.3) move(tx, tz, Math.min(2.2, 0.8 + d)); n.a = wet ? (d > 0.4 ? 17 : 19) : 0; n.ss = P.ss === "sand" ? "sand" : "follow"; return;
    }
    switch (n.ss) {
      case "sand": n.a = 0;
        if (move(n.home.x, n.home.z, 1.2) < 0.2 && now > n.until) { // jde se koupat
          if (n.beh === "wade") this.swimOut(n, 2 + Math.random() * 3, 0.9); else if (n.beh === "far") this.swimOut(n, 12 + Math.random() * 5, 1.4);
          else if (n.beh === "play") { if (!n.partner || n.partner.ss !== "sand" || n.id < n.partner.id) { const p = this.waterPt(n.home.x + 1, 4 + Math.random() * 2); for (const q of [n, n.partner]) if (q && (q === n || q.ss === "sand")) { q.tx = p.x + (q === n ? -0.8 : 0.8); q.tz = p.z; q.spd = 1.1; q.ss = "out"; q.play = p; } } }
          else this.swimOut(n, Math.random() < 0.5 ? 17 : 8, 1.5);
        } break;
      case "out": n.a = wet ? 17 : 0;
        if (move(n.tx, n.tz, wet ? n.spd : 1.3) < 0.3) { if (n.ev) return this.lgArrive(n, now); n.ss = "stay"; n.until = now + 15000 + rnd(30000); n.float = n.beh === "trip" && Math.random() < 0.6; } break;
      case "stay": // koupe se: šlape vodu, hraje si, leží na hladině
        if (n.beh === "play" && n.play) { const a = now / 1400 + (n.id % 2) * Math.PI; move(n.play.x + Math.cos(a) * 1.4, n.play.z + Math.sin(a) * 1.4, 1.2); n.a = 17; }
        else if (n.float) n.a = 20; else { n.a = 19; n.x += Math.sin(now / 1700 + n.id) * 0.15 * dt; }
        if (now > n.until) { if (Math.random() < 0.4 && n.beh !== "play") this.swimOut(n, n.beh === "far" ? 12 + Math.random() * 6 : n.beh === "trip" ? 17 : 2 + Math.random() * 3, n.spd || 1.2); else { n.ss = "in"; n.float = false; } }
        break;
      case "in": n.a = wet ? 17 : 0; // zpět na pláž
        if (move(n.home.x, n.home.z, wet ? 1.2 : 1.2) < 0.2) { n.ss = "sand"; n.until = now + 20000 + rnd(35000); } break;
      case "jumpwalk": n.a = 0; // jde na konec mola a skočí do vody
        if (move(n.tx, n.tz, 1.4) < 0.2) { const p = { x: n.x, z: n.z }; while (coastD(p.x, p.z) > -2.5) p.z += 0.5; n.x = p.x; n.z = p.z + 1; n.ss = "splash"; n.until = now + 4000; this.all({ t: "splash", x: r2(n.x), z: r2(n.z) }); } break;
      case "splash": n.a = 19; if (now > n.until) return this.lgArrive(n, now); break;
      case "distress": { // topí se: chaoticky se zmítá na místě, mává, potápí se
        const k = now / 600 + n.id; n.x = n.dx + Math.sin(k * 1.3) * 0.7; n.z = n.dz + Math.cos(k * 0.9) * 0.6; n.yaw += dt * 2; n.a = n.crit ? 20 : 21; break; }
      case "tow": n.a = 22; break; // táhne ho plavčík (poloha se řídí v lgTick)
      case "treat": n.a = 15; break;
      case "thank": n.a = 24; if (now > n.until) { n.ss = "in"; n.ev = null; } break;
      default: n.ss = "in";
    }
  }
  // ---------- PRÁCE PLAVČÍK: náhodné události na koupališti ----------
  lifeguards() { return [...this.handles].filter((h) => h.p.nick && this.isLg(h.p)); }
  startLgEvent(now) {
    const types = ["far", "help", "drown", "child", "jump", "cramp"].filter((t) => t !== this.lgLast), type = this.lgForce || types[rnd(types.length)]; // (lgForce jen pro testy)
    const adults = this.swimmers.filter((n) => !n.kid && n.ss !== "treat" && n.ss !== "thank"), n = type === "child" ? this.swimmers.find((q) => q.kid) : adults[rnd(adults.length)];
    if (!n) return;
    const E = { type, n, t0: now, phase: "pre" }; this.lgEv = E; this.lgLast = type;
    if (type === "child") { n.parentHold = n.parent; n.parent = null; this.swimOut(n, 12 + Math.random() * 3, 1.0, E); } // dítě odpluje od rodičů
    else if (type === "far") this.swimOut(n, 25 + Math.random() * 4, 1.6, E); // za bójky
    else if (type === "jump") { const ends = [W2.BEACHP[1], W2.BEACHP[2]].map((pl) => pl[pl.length - 1]), e = ends.reduce((a, b) => (Math.hypot(b[0] - n.x, b[1] - n.z) < Math.hypot(a[0] - n.x, a[1] - n.z) ? b : a)); n.tx = e[0]; n.tz = e[1]; n.ss = "jumpwalk"; n.ev = E; }
    else if (type === "cramp" && landDist(n.x, n.z) > 2) return this.lgArrive(n, now); // křeč přímo ve vodě
    else this.swimOut(n, type === "help" ? 10 + Math.random() * 4 : 7 + Math.random() * 5, 1.2, E);
  }
  lgArrive(n, now) { // NPC je v nesnázích: začíná časovač kritického stavu
    const E = this.lgEv; if (!E || E.n !== n) { n.ss = "stay"; n.until = now + 10000; return; }
    E.phase = "distress"; E.ds = now; n.ss = "distress"; n.dx = n.x; n.dz = n.z; n.crit = false; n.energy = 100;
    for (const h of this.lifeguards()) { h.send({ t: "lgalert", text: LG_TEXT[E.type] }); h.send({ t: "whistle", x: r2(this.guard.x), z: r2(this.guard.z) }); }
  }
  lgEnd(now, n) { this.lgEv = null; const c = LGJ(); this.lgNext = now + c.gap[0] + rnd(c.gap[1] - c.gap[0]); if (n && n.parentHold) { n.parent = n.parentHold; n.parentHold = null; } for (const h of this.lifeguards()) h.send({ t: "lgev", ev: null }); }
  lgTick(now) {
    const L = this.lifeguards(), c = LGJ(), E = this.lgEv;
    if (!c) return;
    if (!E) { if (!L.length) { this.lgNext = 0; return; } if (!this.lgNext) this.lgNext = now + c.first; if (now > this.lgNext) this.startLgEvent(now); return; }
    const n = E.n;
    if (!L.length && E.phase !== "treat") { n.ss = "in"; n.ev = null; n.crit = false; return this.lgEnd(now, n); } // nikdo nehlídá: událost se zruší
    if (E.phase === "pre" && now - E.t0 > 70000) this.lgArrive(n, now); // pojistka proti zaseknutí
    if (E.phase === "distress") {
      const el = now - E.ds; n.energy = Math.max(0, 100 - (el / c.crit) * 100); n.crit = n.energy <= 0;
      if (el > c.fail) { // pozdě: zachrání ho hlavní plavčík, bez odměny
        const R0 = W2.RESCUE; n.x = R0.x + 1.5; n.z = R0.z - 1; n.ss = "treat"; E.phase = "treat"; E.h = null; E.tEnd = now + 5000;
        for (const h of L) h.send({ t: "msg", msg: "Too late - the head lifeguard had to step in. No reward." });
      }
    }
    if (E.phase === "tow") { // NPC se drží u zachránce; po vynesení na břeh ošetření
      const h = E.h, p = h && h.p;
      if (!p || !this.isLg(p) || !this.handles.has(h)) { E.phase = "distress"; E.h = null; n.ss = "distress"; n.dx = n.x; n.dz = n.z; }
      else {
        const d = dist(n, p); if (d > 1.0) { n.x = p.x + ((n.x - p.x) / d) * 1.0; n.z = p.z + ((n.z - p.z) / d) * 1.0; } n.yaw = Math.atan2(p.x - n.x, p.z - n.z);
        if (!p.swim && landDist(p.x, p.z) < 0.65) { // stejná hranice jako v klientu (jinak by mohl záchranář na břehu „zaseknout“)
          let tx = p.x + 1.2, tz = p.z; if (landDist(tx, tz) > 0.2) { const b = landNear(p.x, p.z); tx = p.x + (b[0] - p.x) * 1.6; tz = p.z + (b[1] - p.z) * 1.6; if (landDist(tx, tz) > 0.2) { tx = p.x; tz = p.z; } } /* NPC položit na pevnou zem */ n.x = tx; n.z = tz; n.ss = "treat";
          E.phase = "treat"; E.tEnd = now + 6000; h.send({ t: "tow", on: 0 }); h.send({ t: "treat", ms: 6000, x: r2(n.x), z: r2(n.z) }); h.send({ t: "msg", msg: "Safe on the shore - give first aid!" });
        }
      }
    }
    if (E.phase === "treat" && now > E.tEnd) {
      const h = E.h; n.ss = "thank"; n.until = now + 3500; n.crit = false;
      if (h && this.isLg(h.p)) {
        const j = h.p.job, base = c.pay[0] + rnd(c.pay[1] - c.pay[0] + 1), crit = E.crit, fast = !crit && E.towT - E.ds < c.fastMs ? c.fast[0] + rnd(c.fast[1] - c.fast[0] + 1) : 0, amt = (crit ? Math.round(base * 0.5) : base) + fast;
        j.rescues++; j.earned += amt;
        this.pay(h, amt, "Rescue reward +$" + amt + (fast ? " (incl. fast bonus $" + fast + ")" : crit ? " (critical state: half reward)" : ""));
        h.send({ t: "msg", msg: (n.kid ? "Child" : "Swimmer") + ": Thank you so much, you saved my life!" }); this.sendJob(h);
      }
      return this.lgEnd(now, n);
    }
    if (this.tickN % 8 === 0) { const st = E.phase === "distress" ? Math.max(0, Math.ceil((c.crit - (now - E.ds)) / 1000)) : null; const ev = E.phase === "pre" ? null : { id: n.id, x: r2(n.x), z: r2(n.z), phase: E.phase, crit: n.crit ? 1 : 0, left: st, type: E.type }; for (const h of L) h.send({ t: "lgev", ev }); }
  }
  rescueNpc(h, id, now) {
    const p = h.p, E = this.lgEv, say = (msg) => h.send({ t: "msg", msg });
    if (!this.isLg(p)) return say("Only an on-duty lifeguard can do rescues (/" + ((LGJ() || {}).cmd || "lifeguard") + ").");
    if (!E || E.n.id !== id || E.phase !== "distress") return;
    if (dist(E.n, p) > 3.2) return say("Swim closer to the swimmer.");
    E.phase = "tow"; E.h = h; E.towT = now; E.crit = E.n.crit; E.n.ss = "tow";
    h.send({ t: "tow", on: 1 }); say("Got them! Bring the " + (E.n.kid ? "child" : "swimmer") + " back to the shore.");
  }
  guardTick(n, dt, now) { // PLAVČÍK: hlídá koupaliště, píská na plavce za bójkami a zachraňuje vyčerpané plavce
    const G = W2.GPOST, wet = landDist(n.x, n.z) > 0.6;
    const move = (tx, tz, sp) => { const dx = tx - n.x, dz = tz - n.z, d = Math.hypot(dx, dz); if (d < 0.05) return 0; const st = Math.min(d, sp * dt); n.x += (dx / d) * st; n.z += (dz / d) * st; n.yaw = Math.atan2(dx, dz); return d - st; };
    if (n.gs === "post") {
      if (move(G.x, G.z, 2.2) > 0.1) n.a = 0; else { n.a = 18; n.yaw = Math.sin(now / 3000) * 0.6; } // dívá se na moře
      if (now < (n.scan || 0)) return; n.scan = now + 700;
      let best = null, bd = 1e9;
      for (const h of this.handles) {
        const p = h.p; if (!p.nick || !p.swim || p.veh || p.int || !inBay(p.x, p.z) || dist(p, G) > 100) continue;
        if (beyondBuoys(p.x, p.z) && now > (p.warnAt || 0)) { p.warnAt = now + 15000; this.all({ t: "whistle", x: r2(n.x), z: r2(n.z) }); h.send({ t: "msg", msg: "Lifeguard: Swim back inside the buoys!" }); }
        const st = Number.isFinite(p.st) ? p.st : 100;
        if (st < 25 && dist(p, n) < bd) { bd = dist(p, n); best = h; }
      }
      if (best) { n.gs = "go"; n.tgt = best.p.id; n.goT = now; this.all({ t: "whistle", x: r2(n.x), z: r2(n.z) }); best.send({ t: "msg", msg: "Lifeguard: Hold on, I'm coming!" }); }
    } else if (n.gs === "go") {
      const h = [...this.handles].find((o) => o.p.id === n.tgt), p = h && h.p;
      if (!p || !p.swim || p.veh || now - n.goT > 60000) { n.gs = "back"; return; }
      n.a = wet ? 17 : 0; // na souši běží, ve vodě plave
      if (move(p.x, p.z, wet ? 3.9 : 6.2) > 1.6) return;
      const R0 = W2.RESCUE; // záchrana: vytáhne plavce na pláž k věži
      p.x = R0.x; p.z = R0.z; p.swim = false; p.mt = now;
      const st = Math.max(Number.isFinite(p.st) ? p.st : 0, 40); p.st = st;
      if (p.hp < 25) { p.hp = 25; h.send({ t: "hp", hp: p.hp }); }
      h.send({ t: "tp", x: R0.x, z: R0.z }); h.send({ t: "stset", v: st }); h.send({ t: "msg", msg: "The lifeguard pulled you out of the water. Take a rest!" }); h.send({ t: "rescued" });
      n.x = R0.x - 1.3; n.z = R0.z + 0.6; n.a = 0; n.gs = "back";
    } else { n.a = wet ? 17 : 0; if (move(G.x, G.z, wet ? 3.2 : 2.4) < 0.1) n.gs = "post"; }
  }
  hurtNpc(h, n, dmg, now) {
    if (n.role === "guard" || n.role === "swim") return; // plavčík a koupající se do rvaček nezapojují
    if ((n.ev || n.thief) && this.evHurt(h, n, now)) return; /* zloděj upadne a pustí kabelku */
    const p = h.p, d = dist(p, n) || 1;
    n.hp -= dmg; n.x += ((n.x - p.x) / d) * 0.5; n.z += ((n.z - p.z) / d) * 0.5;
    h.send({ t: "hitfx" });
    if (n.hp <= 0) this.killNpc(h, n, now);
    else if (n.k === 0) { this.freeSeat(n); n.s = 2; n.target = p.id; n.until = now + 9000; }
    else if (n.k === 1) this.scareNpc(n, p, now, 6000);
    else n.pauseUntil = now + 1500;
  }
  trafficNpc(now) { // auto srazí chodce; chodci uskakují před rozjetým autem
    for (const v of this.vehicles.values()) {
      const sp = Math.abs(v.spd);
      if (sp < 3 || !v.driver) continue;
      const [hw, hl] = HB[v.type], fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), dir = Math.sign(v.spd) || 1;
      for (const n of this.npcs) {
        if (n.s === 3 || n.role === "swim" || n.role === "guard") continue; /* plavci a plavčík: auto je nesrazí (po „obnovení“ ztratili nastavení -> pozice NaN, plavčík přestal fungovat) */
        const dx = n.x - v.x, dz = n.z - v.z, along = dx * fx + dz * fz, side = dx * fz - dz * fx;
        if (Math.abs(along) < hl + 0.35 && Math.abs(side) < hw + 0.35) {
          if (now < (n.hitCd || 0)) continue;
          if (n.thief) { if (n.evThief) { const ev = this.evs.get(n.ev); if (ev) this.thiefDown(ev, now, [...this.handles].find((o) => o.p.id === v.driver)); } n.hitCd = now + 700; continue; } /* zloděj sražený autem: upadne, nezemře */
          if (n.ev) { const ev = this.evs.get(n.ev); if (ev) this.evEnd(ev, ev.name + " was hit by a car and went to the hospital.", now, false); }
          n.hitCd = now + 700; n.hp -= Math.min(60, Math.round((sp - 2) * 4));
          n.x += fx * dir * 1.4; n.z += fz * dir * 1.4;
          const h = [...this.handles].find((o) => o.p.id === v.driver);
          if (h) h.send({ t: "hitfx" });
          if (n.hp <= 0) this.killNpc(h, n, now); else this.scareNpc(n, v, now, 5000);
        } else if ((n.s === 0 || n.s === 4 || n.s === 5) && !n.dodge && now > (n.dodgeCd || 0) && sp > 4) {
          const ahead = along * dir - hl; // vzdálenost přídě auta od chodce
          if (ahead > 0 && ahead / sp < 0.9 && Math.abs(side) < hw + 0.9) { // pokusí se uhnout jen o kousek, těsně před nárazem
            const sg = Math.sign(side) || (Math.random() < 0.5 ? 1 : -1), need = hw + 1.0 - Math.abs(side);
            n.dodge = { x: n.x + fz * sg * need, z: n.z - fx * sg * need, until: now + 450, src: { x: v.x, z: v.z }, keep: { to: n.to } }; n.dodgeCd = now + 2500;
          }
        }
      }
    }
  }
  react(n, src, now, kind) { // náhodná, ale pro každého chodce typická reakce
    if (n.role === "guard" || n.role === "swim" || n.evCtl) return;
    if (n.s === 3 || n.s === 2 || n.s === 1 || now < (n.reactCd || 0)) return;
    n.reactCd = now + 2500; n.cross = null; this.freeSeat(n); /* vstal z lavičky -> lavička je volná (dřív zůstala „obsazená“ navždy) */
    let p = n.pers;
    if (kind === "car" && p !== "ignore" && Math.random() < 0.3) p = "flee";
    if (kind === "push" && n.k === 0 && Math.random() < 0.12) { n.s = 2; n.target = src.id; n.until = now + 7000; n.a = 2; return; } // výjimečně se ohradí pěstmi
    const face = Math.atan2(src.x - n.x, src.z - n.z);
    if (p === "ignore") { if (kind === "push") n.yaw = face; return; }
    if (p === "flee") return this.scareNpc(n, src, now, 3500 + rnd(3000));
    if (p === "step") { const d = dist(n, src) || 1, k = 0.9 / d; n.dodge = { x: n.x + (n.x - src.x) * k, z: n.z + (n.z - src.z) * k, until: now + 450, keep: { to: n.to } }; return; }
    n.s = 5; n.a = p === "gesture" ? 5 : 6; n.yaw = face; n.reactUntil = now + (p === "gesture" ? 2000 + rnd(1800) : 800 + rnd(400));
    n.after = p === "startle" && Math.random() < 0.3 ? src : null; // po leknutí občas uteče
  }
  carNear(pt, r) { // jede po silnici auto, které by chodce na přechodu ohrozilo?
    for (const v of this.vehicles.values()) {
      const sp = Math.abs(v.spd); if (sp < 2) continue;
      const d = dist(v, pt); if (d > r) continue;
      const dir = Math.sign(v.spd) || 1; if (((pt.x - v.x) * Math.sin(v.yaw) + (pt.z - v.z) * Math.cos(v.yaw)) * dir > -2) return true;
    }
    return false;
  }
  npcTick(n, dt, now, lite) {
    if (n.evCtl) return this.evNpcTick(n, dt, now); /* postavy z událostí řídí evNpcTick */
    if (n.role === "guard") return this.guardTick(n, dt, now);
    if (n.role === "swim") return this.swimTick(n, dt, now); // lite = nikdo z hráčů není poblíž: jednodušší a řidší výpočet
    if (n.dodge) {
      if (now < n.dodge.until) { const dx = n.dodge.x - n.x, dz = n.dodge.z - n.z, d = Math.hypot(dx, dz), st = 8 * dt; if (d > st) { n.x += (dx / d) * st; n.z += (dz / d) * st; } else { n.x = n.dodge.x; n.z = n.dodge.z; } return; }
      const src = n.dodge.src, keep = n.dodge.keep; n.dodge = null; if (keep && keep.to) { n.from = null; n.to = keep.to; } else this.snapNpc(n);
      if (src && Math.random() < 0.75) { n.reactCd = 0; this.react(n, src, now, "car"); } // po uskočení: gesto, leknutí nebo útěk
    }
    if (n.pauseUntil > now) return;
    if ((n.role === "sun" || n.role === "talk") && n.spot && n.s !== 2 && !(n.s === 5 && now < n.reactUntil) && !(n.s === 1 && now < n.until)) { /* po vyrušení zpět na osušku / k partnerovi (dřív odešli navždy) */
      const d = dist(n, n.spot);
      if (d > 0.4) { const st = Math.min(d, 1.3 * dt); n.x += ((n.spot.x - n.x) / d) * st; n.z += ((n.spot.z - n.z) / d) * st; n.yaw = Math.atan2(n.spot.x - n.x, n.spot.z - n.z); n.s = 0; n.a = 0; n.from = null; return; }
      if (n.s !== 4) { n.x = n.spot.x; n.z = n.spot.z; n.yaw = n.spot.yaw; n.s = 4; n.a = n.role === "sun" ? 15 : 13; n.idleUntil = now + 4000 + rnd(6000); }
    }
    if (n.s === 5) { if (now < n.reactUntil) return; n.s = 0; n.a = n.jg ? 9 : 0; if (n.after) { this.scareNpc(n, n.after, now, 4000); n.after = null; } return; }
    if (n.s === 6) { // sedí na lavičce
      const b = n.seat;
      if (!b) { n.s = 0; return; }
      if (n.ph === 0) { const dx = b.sx - n.x, dz = b.sz - n.z, d = Math.hypot(dx, dz), st = n.spd * dt; if (d > st) { n.x += (dx / d) * st; n.z += (dz / d) * st; n.yaw = Math.atan2(dx, dz); n.a = 0; return; } n.x = b.sx; n.z = b.sz; n.yaw = b.yaw; n.a = b.lie ? 16 : 12; n.ph = 1; n.sitUntil = now + 12000 + rnd(20000); return; }
      if (now < n.sitUntil) return;
      this.freeSeat(n); n.s = 0; n.a = 0; this.snapNpc(n); return;
    }
    if (n.s === 4 && n.role === "sun" && n.spot) { // opaluje se; občas se posadí a protáhne
      if (now > n.idleUntil) { n.a = n.a === 15 ? 8 : 15; n.idleUntil = now + (n.a === 15 ? 25000 + rnd(40000) : 3000 + rnd(2000)); n.yaw = n.spot.yaw; }
      return;
    }
    if (n.s === 4 && n.role === "talk" && n.spot) { // povídá si (občas se rozhlédne)
      if (now > n.idleUntil) { n.a = n.a === 13 ? 10 : 13; n.idleUntil = now + (n.a === 13 ? 12000 + rnd(20000) : 2500 + rnd(3000)); n.yaw = n.spot.yaw; }
      return;
    }
    if (n.s === 4) { // stojí: kouří, protahuje se, rozhlíží se, telefonuje nebo čeká na přechodu
      if (now < n.idleUntil) return;
      if (n.cross) { if (this.carNear(n.cross.mid, 16) && n.waitN++ < 12) { n.idleUntil = now + 500; return; } n.to = n.cross.to; n.cross = null; n.waitN = 0; }
      n.s = 0; n.a = n.jg ? 9 : 0;
    }
    if (n.s === 2) {
      const h = [...this.handles].find((o) => o.p.id === n.target), p = h && h.p;
      if (!p || p.veh || p.int || p.swim || now > n.until || dist(p, n) > 30) { n.s = 0; n.target = 0; n.a = 0; this.snapNpc(n); }
      else {
        const d = dist(p, n); n.yaw = Math.atan2(p.x - n.x, p.z - n.z); n.a = 2;
        if (d > 1.4) { n.x += ((p.x - n.x) / d) * 3.2 * dt; n.z += ((p.z - n.z) / d) * 3.2 * dt; }
        else if (now >= n.nextAtk) { n.nextAtk = now + 1000; this.hurtPlayer(h, 4 + rnd(5), now); }
        return;
      }
    }
    if (n.s === 1 && now > n.until) { n.s = 0; n.a = n.jg ? 9 : 0; }
    // tempo: běžci zrychlují, zpomalují i zastavují; chodci mají vlastní rychlost
    if (n.jg && now > n.tempoT) {
      n.tempoT = now + 2500 + rnd(4500); const r = Math.random();
      if (r < 0.12 && n.s === 0) { n.s = 4; n.a = 8; n.idleUntil = now + 2000 + rnd(2500); n.tempo = 1; return; }
      n.tempo = r < 0.3 ? 0.45 : 0.8 + Math.random() * 0.4;
    }
    const fl = n.s === 1, sp = fl ? 4.4 : n.spd * (n.jg ? n.tempo : 1) * (n.to.mate && n.from && n.from.mate === n.to ? 1.3 : 1);
    if (!fl) n.a = n.jg && sp > 2 ? 9 : n.carry ? 14 : 0;
    else n.a = 1;
    // cíl s mírným odsazením (nechodí všichni po jedné čáře)
    const ln = n.from && !fl ? n.lane : 0, ex = n.from ? n.to.x - n.from.x : 0, ez = n.from ? n.to.z - n.from.z : 0, el = Math.hypot(ex, ez) || 1, tx = n.to.x + (ez / el) * ln, tz = n.to.z - (ex / el) * ln; // odsazení jen podle úseku (bez úseku by kroužil kolem cíle)
    let dx = tx - n.x, dz = tz - n.z, d = Math.hypot(dx, dz), st = sp * dt;
    // vyhýbání: chodci a hráči před ním
    let side = 0, slow = 1, blocked = false;
    if (d > 0.01 && !lite) for (const o of this.near || this.npcs) {
      if (o === n || o.s === 3 || (o.nick !== undefined && (!o.nick || o.veh || o.int))) continue;
      const ox = o.x - n.x, oz = o.z - n.z; if (ox * ox + oz * oz > 2.6) continue;
      const fwd = (ox * dx + oz * dz) / d, lat = (ox * dz - oz * dx) / d;
      if (fwd > 0 && fwd < 1.5 && Math.abs(lat) < 0.65) {
        if (!n.sideSign) n.sideSign = Math.random() < 0.5 ? -1 : 1;
        side += Math.abs(lat) < 0.2 ? n.sideSign : lat >= 0 ? -1 : 1; // stabilní strana obcházení (žádné cukání)
        slow = Math.min(slow, n.jg || fl ? 0.85 : 0.5);
        if (fwd < 0.95 && Math.abs(lat) < 0.5) blocked = true;
      }
    }
    if (blocked) { n.blockT = (n.blockT || 0) + dt; if (n.blockT > 2.5 && n.from) { const f = n.from; n.from = n.to; n.to = f; n.blockT = 0; n.sideSign = 0; } } // dlouho zablokovaný: otočí se
    else { n.blockT = 0; if (!side) n.sideSign = 0; }
    if (d <= Math.max(st, 0.05)) {
      n.x = tx; n.z = tz; const prev = n.to;
      let nx = this.nextSW(prev, n.from, fl ? n.threat : null, n.zone);
      n.from = prev;
      if (!fl && prev.mate && nx === prev.mate) { // přechod: nejdřív se rozhlédne, jestli nejede auto
        const mid = { x: (prev.x + nx.x) / 2, z: (prev.z + nx.z) / 2 };
        if (this.carNear(mid, 16)) { n.s = 4; n.a = 10; n.idleUntil = now + 500; n.cross = { to: nx, mid }; n.to = prev; return; }
      }
      n.to = nx;
      if (!fl && n.zone && !n.jg && Math.random() < (n.zone === "beach" ? 0.18 : 0.1)) { // v parku si sedne na volnou lavičku poblíž, na pláži si lehne na lehátko
        let best = null, bd = 9; for (const b of this.benches) { const d = dist(b, n); if (!b.occ && d < bd && !!b.lie === (n.zone === "beach")) { bd = d; best = b; } }
        if (best) { this.freeSeat(n); best.occ = n.id; n.seat = best; n.s = 6; n.ph = 0; return; }
      }
      if (!fl && n.wk && prev.dock) { n.carry = !n.carry; n.s = 4; n.a = 4; n.idleUntil = now + 1500 + rnd(2500); return; } // dělník u rampy nakládá/vykládá
      if (!fl && !prev.mate && Math.random() < (n.sm ? 0.3 : n.jg ? 0.08 : 0.1) * (n.zone ? 0.35 : 1)) { // náhodná zastávka
        n.s = 4; const r = Math.random();
        n.a = n.sm ? 7 : n.jg ? 8 : r < 0.5 ? 10 : r < 0.8 ? 11 : 4;
        n.idleUntil = now + (n.sm ? 4000 + rnd(6000) : 1500 + rnd(4000));
      }
    } else {
      const ux = dx / d, uz = dz / d; st *= slow;
      const mx = ux + uz * side * 0.9, mz = uz - ux * side * 0.9, ml = Math.hypot(mx, mz) || 1; // úkrok stranou, ale stejná rychlost
      n.x += (mx / ml) * st; n.z += (mz / ml) * st; n.yaw = Math.atan2(ux, uz);
    }
  }
  // ======================== UDÁLOSTI VE MĚSTĚ (Build 55): kapsář a ztracený pes ========================
  // Server řídí vše (pozice, fáze, odměny); klient jen kreslí. Nastavení v content.js -> events.
  evInit() { this.evs = new Map(); this.nextEv = 1; this.dogs = new Map(); this.nextDog = 1; }
  hById(id) { for (const h of this.handles) if (h.p.id === id) return h; return null; }
  posOf(p) { const v = p.veh && this.vehicles.get(p.veh); return v ? { x: v.x, z: v.z } : { x: p.x, z: p.z }; }
  evNearest(pt, maxD) { let best = null; for (const h of this.handles) { const p = h.p; if (!p.nick || p.int || p.hp <= 0) continue; const d = dist(this.posOf(p), pt); if (d < maxD && (!best || d < best.d)) best = { h, d }; } return best; }
  sameSide(pt, b, g) { // leží bod b na stejné straně silnice jako pt? (útěk ani cesta k uzlu nesmí vést přes silnici mimo přechod)
    if (g === this.SW || !g) return WORLD.ROADS.every((r) => (Math.abs(pt.x - r) < 4.4 || Math.sign(pt.x - r) === Math.sign(b.x - r)) && (Math.abs(pt.z - r) < 4.4 || Math.sign(pt.z - r) === Math.sign(b.z - r)));
    const a = W2.RING.sd(pt.x, pt.z), c = W2.RING.sd(b.x, b.z); return Math.abs(a) < 4.4 || Math.sign(a) === Math.sign(c); // park a okolí: přes okružní silnici
  }
  evNode(pt, g) { // nejbližší uzel chodníku na stejné straně silnice
    g = g || this.SW; let best = null, bd = 1e9; for (const b of g) { const d = dist(b, pt); if (d < bd && this.sameSide(pt, b, g)) { bd = d; best = b; } }
    return best || g.reduce((a, b) => (dist(b, pt) < dist(a, pt) ? b : a));
  }
  evStep(o, sp, dt, flee, g) { // pohyb po síti chodníků; flee = bod, před kterým utíká
    if (!o.to) { o.to = this.evNode(o, g); o.from = null; }
    const dx = o.to.x - o.x, dz = o.to.z - o.z, d = Math.hypot(dx, dz), st = sp * dt;
    if (d <= st) { o.x = o.to.x; o.z = o.to.z; const prev = o.to; o.to = flee ? this.nextSW(prev, o.from, flee, null) : pickOne(prev.nb.filter((b) => b !== o.from).concat(prev.nb.length < 2 ? prev.nb : [])); o.from = prev; return; }
    o.x += (dx / d) * st; o.z += (dz / d) * st; o.yaw = Math.atan2(dx, dz);
  }
  evGo(o, tx, tz, sp, dt, stop) { const dx = tx - o.x, dz = tz - o.z, d = Math.hypot(dx, dz), s0 = stop || 0; if (d <= s0 + 0.02) return 0; const st = Math.min(sp * dt, d - s0); o.x += (dx / d) * st; o.z += (dz / d) * st; o.yaw = Math.atan2(dx, dz); return Math.max(0, d - st - s0); } /* vrací zbývající vzdálenost k cíli (0 = dorazil) */
  npcSay(ev, n, text, r = 70, ms = 5500) { // bublina nad postavou (u kapsáře místo zprávy na obrazovce)
    if (!n || n.rm) return; for (const h of this.handles) { const p = h.p; if (p.nick && (ev.parts.has(p.id) || dist(this.posOf(p), n) < r)) h.send({ t: "npcsay", id: n.id, text, ms }); }
  }
  evSay(ev, msg, r = 90) { for (const h of this.handles) { const p = h.p; if (p.nick && (ev.parts.has(p.id) || dist(this.posOf(p), ev.c) < r)) h.send({ t: "msg", msg }); } }
  evNpc(at, extra) { // dočasný chodec události (po skončení odejde a zmizí)
    const n = this.mkNpc("city");
    Object.assign(n, { x: at.x, z: at.z, from: null, to: null, jg: false, sm: false, wk: false, carry: false, k: 2, hp: 999, maxHp: 999, s: 4, a: 10, evCtl: true, temp: true, g: this.SW, zone: null }, extra);
    this.npcs.push(n); return n;
  }
  evRelease(n, now, leave) { if (!n || n.rm) return; n.evCtl = false; n.ev = 0; n.s = 0; n.a = 0; n.down = false; if (n.temp) n.rmAt = now + (leave || 20000); if (n.hp > n.maxHp) n.hp = n.maxHp; this.snapNpc(n); }
  evSchedule(now) {
    const live = [...this.handles].filter((h) => h.p.nick && !h.p.int), kinds = Object.keys(EVCFG);
    if (!live.length || !kinds.length) return;
    const cap = 2 + Math.floor(live.length / 3), rr = (a) => 1000 * (a[0] + Math.random() * (a[1] - a[0]));
    for (const h of live) {
      const p = h.p;
      if (!p.evNext) { p.evKind = pickOne(kinds); p.evNext = now + rr(EVCFG[p.evKind].first); continue; }
      if (now < p.evNext) continue;
      const busy = this.evs.size >= cap || p.swim || p.hp <= 0 || p.lg || [...this.evs.values()].some((e) => dist(e.c, this.posOf(p)) < 130);
      if (busy) { p.evNext = now + 20000; continue; }
      const kind = EVCFG[p.evKind] ? p.evKind : pickOne(kinds), ev = this.startEvent(kind, h, now);
      if (!ev) { p.evNext = now + 15000; p.evKind = pickOne(kinds); continue; }
      for (const o of live) if (dist(this.posOf(o.p), ev.c) < 130) { o.p.evKind = pickOne(kinds); o.p.evNext = Math.max(o.p.evNext || 0, now + rr(EVCFG[o.p.evKind].every)); }
    }
  }
  startEvent(kind, h, now) {
    const C = EVCFG[kind]; if (!C) return null;
    const p = h.p, at = this.posOf(p), ev = { id: this.nextEv++, kind, type: C.type, ph: "", t0: now, parts: new Set(), name: pickOne(EV_NAMES), c: { x: at.x, z: at.z } };
    if (C.type === "thief") {
      const vs = this.npcs.filter((n) => n.role === "city" && !n.ev && !n.temp && !n.jg && !n.seat && (n.s === 0 || n.s === 4) && !n.cross && dist(n, at) >= C.near[0] && dist(n, at) <= C.near[1]);
      if (!vs.length) return null;
      const v = pickOne(vs), ns = this.SW.filter((s) => !s.mate && dist(s, v) > 8 && dist(s, v) < 18);
      const minP = (s) => Math.min(...[...this.handles].filter((o) => o.p.nick).map((o) => dist(this.posOf(o.p), s)));
      const sp = ns.length ? ns.reduce((a, b) => (minP(b) > minP(a) ? b : a)) : this.evNode(v);
      v.ev = ev.id; ev.vic = v;
      ev.thf = this.evNpc(sp, { ev: ev.id, thief: true, s: 0, a: 0 });
      ev.ph = "approach";
    } else if (C.type === "dog") {
      const pool = this.SW.filter((s) => !s.mate).concat(this.PG.filter((s) => s.zone && s.zone !== "beach"));
      const on = pool.filter((s) => dist(s, at) >= C.near[0] && dist(s, at) <= C.near[1] && landDist(s.x, s.z) <= 0.1);
      if (!on.length) return null;
      const os = pickOne(on), g = this.SW.includes(os) ? this.SW : this.PG;
      ev.own = this.evNpc(os, { ev: ev.id, owner: true, g, yaw: Math.atan2(at.x - os.x, at.z - os.z) });
      ev.dogName = pickOne(DOG_NAMES); ev.col = rnd(5); ev.ph = "lost"; ev.c = { x: os.x, z: os.z };
    }
    this.evs.set(ev.id, ev); LOG("event " + kind + " #" + ev.id + " near " + p.nick);
    return ev;
  }
  evEnd(ev, msg, now, ok) {
    if (msg && ev.type === "thief" && ev.vic && !ev.vic.rm) this.npcSay(ev, ev.vic, msg.replace(ev.name + ": ", ""), 120); // kapsář: mluví okradená postava
    else if (msg) this.evSay(ev, msg, 120);
    if (ev.type === "thief") {
      this.evRelease(ev.vic, now);
      const t = ev.thf; if (t && !t.rm) { t.evThief = false; if (!t.down) t.leave = t.leave || now; }
    } else if (ev.type === "dog") {
      const o = ev.own, d = ev.dog;
      if (o && !o.rm) { if (ok) { o.evCtl = true; o.ph = "happy"; o.happyT = now; } else this.evRelease(o, now, 15000); }
      if (d) { d.holder = 0; d.inVeh = false; if (ok && o) { d.st = "home"; d.ownRef = o; } else { d.st = "gone"; d.until = now + 25000; } }
    }
    ev.ph = "end"; this.evs.delete(ev.id);
  }
  evReward(h, ev, line) {
    const C = EVCFG[ev.kind], amt = C.reward[0] + rnd(C.reward[1] - C.reward[0] + 1);
    let extra = "", item = "";
    if (C.bonus.items.length && Math.random() < C.bonus.chance) { const it = pickOne(C.bonus.items); if (this.addItem(h.p, it, 1) === 0) { item = it; extra = " + " + ITEMS[it].name; this.sendInv(h); } }
    this.pay(h, amt, "Reward +$" + amt + extra);
    if (ev.type === "thief" && ev.vic) this.npcSay(ev, ev.vic, line, 40, 6500); else h.send({ t: "msg", msg: ev.name + ": " + line });
    h.send({ t: "evdone", k: ev.kind, amount: amt, item });
    this.bus.emit("event_completed", { h, kind: ev.kind, earned: amt });
  }
  evHurt(h, n, now) { // úder / výstřel do postavy z události; true = vyřízeno
    const ev = this.evs.get(n.ev);
    if (n.thief) { if (ev && ev.ph === "run") { this.thiefDown(ev, now, h); return true; } return !!n.down; }
    if (ev && (n === ev.vic || n === ev.own)) this.evEnd(ev, ev.type === "thief" ? "Aaah! Forget it, I'm out of here!" : ev.name + " got scared and ran off.", now, false);
    return false;
  }
  thiefDown(ev, now, h) {
    const t = ev.thf; if (!t || ev.ph !== "run") return;
    ev.ph = "bag"; ev.bagT = now; t.evThief = false; t.down = true; t.downUntil = now + 3500; t.s = 4; t.a = 15;
    ev.bag = { x: r2(t.x + Math.sin(t.yaw + 1.6) * 0.8), z: r2(t.z + Math.cos(t.yaw + 1.6) * 0.8), holder: 0 };
    if (h) { h.send({ t: "hitfx" }); ev.parts.add(h.p.id); }
    this.npcSay(ev, ev.vic, "He dropped my bag! Please, bring it back to me!", 90);
    this.all({ t: "evfx", k: "down", x: r2(t.x), z: r2(t.z) });
  }
  evNpcTick(n, dt, now) { // chodci z událostí (zloděj, okradená osoba, majitel psa)
    const ev = this.evs.get(n.ev);
    if (n.thief) {
      if (n.down) { if (now < n.downUntil) { n.s = 4; n.a = 15; return; } n.down = false; n.leave = now; n.to = null; }
      if (n.leave || !ev) { // uteče pryč a zmizí
        const ch = this.evNearest(n, 70); n.s = 1; n.a = 0; n.leave = n.leave || now;
        this.evStep(n, 5.2, dt, ch ? this.posOf(ch.h.p) : { x: n.x + 1, z: n.z }, this.SW);
        if (!ch || now - n.leave > 25000) n.rm = true;
        return;
      }
      const C = EVCFG[ev.kind];
      if (ev.ph === "approach") { // jde nenápadně k oběti
        const v = ev.vic; if (!v || v.s === 3 || v.rm) return this.evEnd(ev, "", now, false);
        n.s = 0; n.a = 0;
        if (this.evGo(n, v.x, v.z, 2.8, dt, 0.8) > 0.05) { if (now - ev.t0 > 30000) { n.x = v.x - 1.2; n.z = v.z; } return; }
        return this.evSnatch(ev, now);
      }
      if (ev.ph === "run") {
        const ch = this.evNearest(n, 1e9), tR = (now - ev.runT) / 1000, sp = tR < 4 ? C.burst : tR > C.tired ? C.tiredSpeed : C.speed;
        n.s = 1; n.a = 0;
        this.evStep(n, sp, dt, ch ? this.posOf(ch.h.p) : ev.vic, this.SW);
        ev.c = { x: n.x, z: n.z };
        if (!ch || ch.d > C.escape) ev.lostT = ev.lostT || now; else ev.lostT = 0;
        if ((ev.lostT && now - ev.lostT > C.lostFor * 1000) || tR > C.time) this.evEnd(ev, "Oh no... he got away with my bag.", now, false);
      }
      return;
    }
    if (n.ph === "happy" || n.ph === "thanks") { // poděkuje a zamává, pak odejde (majitel i se psem)
      n.s = 4; n.a = 24; if (now - n.happyT > 5000) { n.ph = ""; this.evRelease(n, now, 25000); }
      return;
    }
    if (!ev) return this.evRelease(n, now);
    n.s = 4;
    if (n === ev.vic) { // okradená: chvíli panika, pak telefonuje / čeká a rozhlíží se
      const hh = ev.bag && ev.bag.holder ? this.hById(ev.bag.holder) : null;
      if (now - (ev.runT || now) < 4500) { n.a = 1; return; }
      if (hh && dist(hh.p, n) < 25) { n.yaw = Math.atan2(hh.p.x - n.x, hh.p.z - n.z); n.a = 13; } else n.a = (now / 4000 | 0) % 3 ? 11 : 10;
      return;
    }
    if (n === ev.own) { // majitel psa: rozhlíží se, volá, telefonuje
      const ch = this.evNearest(n, 18);
      if (ev.ph === "lost" && ch && ch.d < 10) { const q = this.posOf(ch.h.p); n.yaw = Math.atan2(q.x - n.x, q.z - n.z); n.a = 5; } // mává na kolemjdoucí
      else n.a = (now / 3500 | 0) % 3 === 0 ? 11 : 10;
    }
  }
  evSnatch(ev, now) {
    const v = ev.vic, t = ev.thf; ev.ph = "run"; ev.runT = now; ev.c = { x: v.x, z: v.z };
    this.freeSeat(v); v.evCtl = true; v.dodge = null; v.s = 4; v.a = 1; v.yaw = Math.atan2(t.x - v.x, t.z - v.z);
    const ch = this.evNearest(v, 200); t.from = null; t.to = this.evFleeNode(t, ch ? this.posOf(ch.h.p) : v); t.evThief = true;
    for (const h of this.handles) { const p = h.p; if (p.nick && !p.int && dist(this.posOf(p), v) < 90) { ev.parts.add(p.id); h.send({ t: "evalert", k: "thief", x: r2(v.x), z: r2(v.z), text: "Thief! Catch him!" }); } }
    this.npcSay(ev, v, pickOne(["Help! Thief! He took my bag!", "Stop him! He stole my bag!", "Thief! Somebody stop him!"]), 90);
  }
  evAct(h, m, now) {
    const p = h.p, ev = this.evs.get(+m.id), say = (msg) => h.send({ t: "msg", msg });
    if (!ev || !p.nick || p.int || p.hp <= 0 || now - (p.lastEvAct || 0) < 250) return; p.lastEvAct = now;
    const C = EVCFG[ev.kind];
    if (m.a === "tackle" && ev.ph === "run" && !p.veh && dist(p, ev.thf) < 2.4) { ev.parts.add(p.id); this.all({ t: "act", id: p.id, k: "tackle" }); return this.thiefDown(ev, now, h); }
    if (m.a === "give") {
      if (ev.type === "thief" && ev.ph === "bag" && ev.bag && ev.bag.holder === p.id && !p.veh && dist(p, ev.vic) < 3.4) {
        this.evReward(h, ev, pickOne(THANKS)); this.all({ t: "act", id: p.id, k: "give" });
        const v = ev.vic; ev.bag = null; ev.vic = null; this.evEnd(ev, "", now, true);
        Object.assign(v, { evCtl: true, ev: 0, ph: "thanks", happyT: now, s: 4, a: 24, yaw: Math.atan2(p.x - v.x, p.z - v.z) }); return;
      }
      if (ev.type === "dog" && ev.ph === "leash" && ev.dog && ev.dog.holder === p.id && !p.veh && dist(p, ev.own) < 3.6) {
        this.evReward(h, ev, pickOne(DOG_THANKS).replace(/\{dog\}/g, ev.dogName)); this.all({ t: "act", id: p.id, k: "give" });
        return this.evEnd(ev, "", now, true);
      }
      return;
    }
    if (ev.type !== "dog") return;
    const d = ev.dog;
    if (m.a === "talk" && ev.ph === "lost" && !p.veh && dist(p, ev.own) < 3.4) return this.dogStart(ev, h, now);
    if (!d) return;
    if (m.a === "call" && ev.ph === "search" && !p.veh && dist(p, d) < 16) {
      ev.parts.add(p.id); this.all({ t: "evfx", k: "whistle", x: r2(p.x), z: r2(p.z) });
      if (d.st === "flee") return say(ev.dogName + " is too scared right now. Wait a moment.");
      if ((p.mvS || 0) > 6.2 && now - (p.mvST || 0) < 700) return say("Stand still or walk slowly when you call him.");
      d.st = "come"; d.caller = p.id; d.until = now + 12000; d.to = null; return;
    }
    if (m.a === "leash" && ev.ph === "search" && !p.veh && dist(p, d) < 2.4 && d.st !== "flee") {
      d.st = "follow"; d.holder = p.id; ev.ph = "leash"; ev.parts.add(p.id);
      return say(ev.dogName + " is on the leash. Walk him back to " + ev.name + " (green marker).");
    }
  }
  evFleeNode(o, threat, g) { // uzel v okolí co nejdál od hrozby (aby neběžel nejdřív proti hráči)
    g = g || this.SW; let best = null, bv = -1;
    for (const b of g) { const d = dist(b, o); if (d > 12 || b.mate) continue; const v = dist(b, threat) - d * 0.3; if (v > bv) { bv = v; best = b; } }
    return best || this.evNode(o, g);
  }
  dogStart(ev, h, now) { // majitel popíše psa, pes se objeví v hledané oblasti
    const C = EVCFG[ev.kind], o = ev.own, pool = this.SW.filter((s) => !s.mate).concat(this.PG.filter((s) => s.zone && s.zone !== "beach"));
    const far = pool.filter((s) => dist(s, o) >= C.far[0] && dist(s, o) <= C.far[1] && landDist(s.x, s.z) <= 0.1 && s.nb.length);
    if (!far.length) return h.send({ t: "msg", msg: ev.name + ": Oh, never mind - I think I hear him barking at home!" });
    const s = pickOne(far), g = this.SW.includes(s) ? this.SW : this.PG, a = Math.random() * 6.28, off = Math.random() * C.area * 0.55;
    const d = { id: this.nextDog++, ev: ev.id, x: s.x, z: s.z, yaw: Math.random() * 6.28, a: 3, st: "wander", g, to: null, from: null, until: now + 3000, holder: 0, inVeh: false, col: ev.col, home: { x: s.x, z: s.z } };
    this.dogs.set(d.id, d); ev.dog = d; ev.ph = "search"; ev.t1 = now; ev.parts.add(h.p.id);
    ev.area = { x: r2(s.x + Math.cos(a) * off), z: r2(s.z + Math.sin(a) * off), r: C.area };
    const where = ["near the park", "somewhere down the street", "around the corner", "a few blocks away"];
    h.send({ t: "msg", msg: ev.name + ": My dog " + ev.dogName + " ran away! " + pickOne(["He's friendly but very shy.", "He gets scared easily.", "He's a bit nervous around strangers."]) + " Please, bring him back!" });
    h.send({ t: "msg", msg: "Search the yellow circle on the map. Walk up slowly - running or cars scare him. Press E to call him, then E again for the leash." });
    o.yaw = Math.atan2(h.p.x - o.x, h.p.z - o.z);
  }
  dogTick(d, dt, now) {
    const ev = this.evs.get(d.ev), C = ev ? EVCFG[ev.kind] : null;
    if (d.st === "gone") { d.a = 2; this.evStep(d, 4, dt, null, d.g); if (now > d.until || !this.evNearest(d, 70)) this.dogs.delete(d.id); return; }
    if (d.st === "home") { // běží za majitelem
      const own = d.ownRef;
      if (!own || own.rm) { this.dogs.delete(d.id); return; }
      const dd = dist(d, own), r = this.evGo(d, own.x - Math.sin(own.yaw) * 0.9, own.z - Math.cos(own.yaw) * 0.9, Math.min(7, 1.5 + dd * 2), dt, 0.2);
      d.a = r > 0.3 ? (dd > 4 ? 2 : 1) : 5;
      if (own.rmAt && now > own.rmAt) this.dogs.delete(d.id);
      return;
    }
    if (!ev) { d.st = "gone"; d.until = now + 20000; return; }
    // co psa vyleká: auto poblíž, běžící hráč, troubení
    if (d.st === "wander" || d.st === "come" || d.st === "wait") {
      for (const h of this.handles) {
        const p = h.p; if (!p.nick || p.int || p.hp <= 0) continue;
        const v = p.veh && this.vehicles.get(p.veh), dd = dist(v || p, d), scary = v ? dd < 12 && Math.abs(v.spd) > 2.5 : dd < 7 && (p.mvS || 0) > 6.2 && now - (p.mvST || 0) < 700;
        if (scary || (now < (d.hornT || 0) && dd < 20)) {
          d.st = "flee"; d.until = now + 2600 + rnd(1600); d.threat = { x: (v || p).x, z: (v || p).z }; d.from = null; d.to = this.evFleeNode(d, d.threat, d.g); d.bark = now;
          this.all({ t: "evfx", k: "bark", x: r2(d.x), z: r2(d.z) });
          if (now > (p.dogWarn || 0)) { p.dogWarn = now + 25000; h.send({ t: "msg", msg: ev.dogName + " got scared and ran off! Walk slowly, or stop and call him (E)." }); }
          break;
        }
      }
    }
    if (d.st === "wander") {
      if (now < d.until) return;
      if (!d.to) {
        if (Math.random() < 0.5) { d.a = Math.random() < 0.55 ? 3 : 4; d.until = now + 1800 + rnd(4200); if (Math.random() < 0.15) this.all({ t: "evfx", k: "bark", x: r2(d.x), z: r2(d.z) }); return; }
        const nd = this.evNode(d, d.g), c = nd.nb.filter((b) => dist(b, d.home) < C.area * 0.8);
        d.to = c.length ? pickOne(c) : nd;
      }
      d.a = 1; if (this.evGo(d, d.to.x, d.to.z, 1.4, dt) <= 0.05) { d.to = null; d.until = now + 500 + rnd(2500); d.a = 0; }
      return;
    }
    if (d.st === "flee") {
      d.a = 2; this.evStep(d, 7, dt, d.threat, d.g);
      if (now > d.until) { d.st = "wander"; d.to = null; d.until = now + 1500; d.home = { x: d.x, z: d.z }; d.a = 0;
        const ar = ev.area; if (ar && dist(ar, d) > ar.r * 0.75) { const k = (dist(ar, d) - ar.r * 0.5) / dist(ar, d); ar.x = r2(ar.x + (d.x - ar.x) * k); ar.z = r2(ar.z + (d.z - ar.z) * k); } } // oblast hledání se posune za psem
      return;
    }
    if (d.st === "come" || d.st === "wait") {
      const h = this.hById(d.caller); if (!h || h.p.veh || now > d.until) { d.st = "wander"; d.to = null; d.until = now + 1000; d.home = { x: d.x, z: d.z }; return; }
      if (d.st === "come") { const r = this.evGo(d, h.p.x, h.p.z, 2.8, dt, 1.2); d.a = 1; if (r <= 0.05) { d.st = "wait"; d.until = now + 25000; } }
      else { d.a = 5; d.yaw = Math.atan2(h.p.x - d.x, h.p.z - d.z); if (dist(h.p, d) > 6) { d.st = "come"; d.until = now + 8000; } }
      return;
    }
    if (d.st === "follow") {
      const h = this.hById(d.holder);
      if (!h || h.p.hp <= 0 || h.p.int) { d.holder = 0; d.inVeh = false; d.st = "wander"; d.home = { x: d.x, z: d.z }; d.to = null; ev.ph = "search"; ev.area = { x: r2(d.x), z: r2(d.z), r: Math.round(C.area * 0.6) }; return; }
      const p = h.p, v = p.veh && this.vehicles.get(p.veh);
      if (v) { d.inVeh = true; d.x = v.x; d.z = v.z; d.yaw = v.yaw; d.a = 4; return; } // pes jede s tebou v autě
      if (d.inVeh) { d.inVeh = false; d.x = p.x + 0.8; d.z = p.z; }
      const dd = dist(p, d);
      if (p.swim || landDist(p.x, p.z) > 0.3) { // pes do moře nejde: počká na břehu, když plaveš moc daleko, vodítko pustíš
        d.a = 5; d.yaw = Math.atan2(p.x - d.x, p.z - d.z);
        if (dd > 14) { d.holder = 0; d.st = "wander"; d.home = { x: d.x, z: d.z }; d.to = null; ev.ph = "search"; ev.area = { x: r2(d.x), z: r2(d.z), r: Math.round(C.area * 0.5) }; h.send({ t: "msg", msg: ev.dogName + " won't swim - he stays on the beach. Come back and leash him again." }); }
        return;
      }
      if (dd > 25) { d.x = p.x - 1; d.z = p.z; }
      const sp = Math.min(8.6, Math.max(1.2, (dd - 1.2) * 3.2)), r = this.evGo(d, p.x, p.z, sp, dt, 1.25);
      d.a = r > 0.05 ? (sp > 3.6 ? 2 : 1) : 5;
    }
  }
  evTick(now, dt) {
    if (this.tickN % 15 === 0) this.evSchedule(now);
    for (const ev of [...this.evs.values()]) {
      const C = EVCFG[ev.kind], gone = (n) => !n || n.rm || n.s === 3;
      if ((ev.type === "thief" && ((ev.ph === "approach" || ev.ph === "run") && gone(ev.thf) || (ev.vic && gone(ev.vic)))) || (ev.type === "dog" && ev.own && gone(ev.own)) || now - ev.t0 > 15 * 60000) { this.evEnd(ev, "", now, false); continue; } /* pojistka: událost se nikdy nezasekne */
      if (ev.bag) { // kabelka na zemi / u hráče
        const b = ev.bag;
        if (b.holder) { const h = this.hById(b.holder); if (!h || !h.p.nick || h.p.hp <= 0) b.holder = 0; else { const q = this.posOf(h.p); b.x = r2(q.x); b.z = r2(q.z); } }
        else if (now - ev.bagT > 600) for (const h of this.handles) { const p = h.p; if (p.nick && !p.int && !p.veh && p.hp > 0 && dist(p, b) < 1.5) { /* chvíli leží na zemi (je vidět, že spadla) */ b.holder = p.id; ev.parts.add(p.id); h.send({ t: "msg", msg: "You got the bag back! Bring it to " + ev.name + " (green marker) and press E." }); h.send({ t: "evfx", k: "pick" }); break; } }
        if (now - ev.bagT > C.keep * 1000) { this.evEnd(ev, ev.type === "thief" ? "Never mind... I'll go to the police." : ev.name + " gave up waiting and went home.", now, false); continue; }
      }
      if (ev.type === "dog") {
        if (ev.ph === "lost" && now - ev.t0 > C.idle * 1000 && !this.evNearest(ev.own, 40)) { this.evEnd(ev, "", now, false); continue; }
        if ((ev.ph === "search" || ev.ph === "leash") && now - ev.t1 > C.time * 1000) { this.evEnd(ev, ev.name + ": " + ev.dogName + " found his way home on his own. Thanks for trying!", now, false); continue; }
        if (ev.dog) ev.c = { x: (ev.dog.x + ev.own.x) / 2, z: (ev.dog.z + ev.own.z) / 2 };
      }
      if (!this.evNearest(ev.c, 220)) { ev.empty = ev.empty || now; if (now - ev.empty > 60000) { this.evEnd(ev, "", now, false); continue; } } else ev.empty = 0;
    }
    for (const d of [...this.dogs.values()]) this.dogTick(d, dt, now);
  }
  evDropFor(p) { // hráč zemřel / odešel: kabelka spadne na zem, pes zůstane stát
    for (const ev of this.evs.values()) {
      if (ev.bag && ev.bag.holder === p.id) { const q = p.int ? WORLD.SHOP : this.posOf(p); ev.bag.holder = 0; /* v obchodě: kabelka zůstane u dveří (dřív v interiéru = nedosažitelná) */ ev.bag.x = r2(q.x + 0.5); ev.bag.z = r2(q.z); ev.bagT = Date.now(); }
      if (ev.dog && ev.dog.holder === p.id) { const d = ev.dog; d.holder = 0; d.inVeh = false; d.st = "wander"; d.to = null; d.home = { x: d.x, z: d.z }; ev.ph = "search"; ev.area = { x: r2(d.x), z: r2(d.z), r: Math.round(EVCFG[ev.kind].area * 0.6) }; }
    }
  }
  evPub() { // stav událostí pro klienty (pár položek, posílá se všem)
    const ev = [...this.evs.values()].map((e) => {
      const o = { id: e.id, k: e.type, ph: e.ph, nm: e.name };
      const who = e.vic || e.own; if (who) { o.o = who.id; o.ox = r2(who.x); o.oz = r2(who.z); }
      if (e.thf && e.ph === "run") { o.th = e.thf.id; o.tx = r2(e.thf.x); o.tz = r2(e.thf.z); }
      if (e.bag) o.b = [e.bag.x, e.bag.z, e.bag.holder];
      if (e.area && e.ph === "search") o.ar = [e.area.x, e.area.z, e.area.r];
      if (e.dog) { o.dg = e.dog.id; o.dn = e.dogName; o.dh = e.dog.holder; }
      return o;
    });
    const dogs = [...this.dogs.values()].map((d) => [d.id, r2(d.x), r2(d.z), r2(d.yaw), d.a, d.holder, d.inVeh ? 1 : 0, d.col]);
    return { ev, dogs };
  }
  // ----- vozidla (všechna jdou řídit)
  mkVeh(type, x, z, yaw, extra = {}) {
    const VD0 = VT[type] || VT.sedan, color = Number.isFinite(VD0.color) ? VD0.color : pickOne(VD0.palette);
    const v = { id: this.nextVeh++, type, x, z, yaw, spd: 0, color, plate: "LS-" + (1000 + rnd(9000)), hp: 100, driver: 0, owner: 0, job: false, home: { x, z, yaw }, idle: Date.now(), ...extra };
    this.vehicles.set(v.id, v);
    return v;
  }
  vpub(v) { return { id: v.id, type: v.type, x: r2(v.x), z: r2(v.z), yaw: r2(v.yaw), color: v.color, plate: v.plate, hp: Math.round(v.hp), driver: v.driver, owner: v.owner, fire: v.explodeAt ? 1 : 0, burnt: v.burnt ? 1 : 0 }; }
  fireCheck(v, now) { // těžce poškozené auto může začít hořet a za pár sekund vybuchnout
    if (v.burnt || v.explodeAt || v.rolled || v.hp > 10) return;
    v.rolled = true;
    if (Math.random() < 0.35) { v.explodeAt = now + 4000 + rnd(4000); this.vinfo(v); const h = [...this.handles].find((o) => o.p.id === v.driver); if (h) h.send({ t: "msg", msg: "Your vehicle is on fire! Get out!" }); }
  }
  explode(v, now) {
    v.explodeAt = 0; v.burnt = 1; v.hp = 0; v.spd = 0;
    const dh = [...this.handles].find((o) => o.p.id === v.driver);
    if (dh) this.exitVeh(dh, false, null);
    v.idle = now; this.all({ t: "boom", id: v.id, x: r2(v.x), z: r2(v.z) });
    for (const h of this.handles) { const p = h.p, d = dist(p, v); if (p.nick && !p.int && !p.veh && d < 7) this.hurtPlayer(h, Math.round(75 * (1 - d / 7)) + 5, now); }
    for (const n of this.npcs) if (n.s !== 3 && !n.evCtl && !n.thief && n.role !== "guard" && n.role !== "swim" && dist(n, v) < 7) this.killNpc(null, n, now); /* postavy událostí / plavčík / plavci výbuch přežijí (dřív se zasekla událost) */
    for (const o of this.vehicles.values()) if (o !== v && !o.burnt && dist(o, v) < 6) { o.hp = Math.max(0, o.hp - 45); this.vinfo(o); this.fireCheck(o, now); }
    if (this.vehicles.has(v.id)) this.vinfo(v); /* pracovní vůz už mohl být smazán (jinak „duch“ u klientů) */
  }
  all(o) { for (const h of this.handles) if (h.p.nick) h.send(o); }
  vinfo(v) { this.all({ t: "v", v: this.vpub(v) }); }
  pay(h, amount, msg) { const p = h.p; p.money += amount; this.save(p); h.send({ t: "money", money: p.money, msg }); }
  save(p) { // označí změnu; zápis proběhne do 3 s (víc změn najednou = 1 zápis)
    if (!p.loaded) return; p.dirty = true;
    if (!p.saveT) p.saveT = setTimeout(() => { p.saveT = null; this.flushSave(p); }, 3000);
  }
  flushSave(p) { // zápisy jednoho hráče jdou za sebou, nikdy přes sebe
    if (!p.loaded || !p.acct) return Promise.resolve();
    clearTimeout(p.saveT); p.saveT = null;
    p.saveP = (p.saveP || Promise.resolve()).then(() => this.writeAcct(p)).catch((e) => { ERR("save failed for " + p.acct + ": " + (e && e.message)); p.dirty = true; if (!p.saveT) p.saveT = setTimeout(() => { p.saveT = null; if ([...this.handles].some((o) => o.p !== p && o.p.acct === p.acct)) return; /* účet už má novou relaci: starý zápis by ji přepsal */ this.flushSave(p); }, 10000); });
    return p.saveP;
  }
  async writeAcct(p, force) {
    if (!p.dirty && !force) return; const rec = p.rec, now = Date.now();
    if (!Number.isFinite(p.money) || p.money < 0 || !p.inv || !Array.isArray(p.inv.slots)) { ERR("refusing to save broken data for " + p.acct); return; } // poškozená data nikdy nepřepíšou dobrý save
    p.dirty = false;
    if (rec.rev && (!rec.bakT || now - rec.bakT > 3600e3)) { await this.store.set("bak:" + p.acct, { ...rec, pw: undefined }); rec.bakT = now; } // záloha 1× za hodinu
    Object.assign(rec, { v: ACCT_V, money: Math.floor(p.money), inv: p.inv, stats: p.stats || null, pos: p.safePos || rec.pos || null, rev: (rec.rev || 0) + 1, updated: now });
    await this.store.set("acct:" + p.acct, rec);
  }
  async saveAll() { await Promise.all([...this.handles].map((h) => { if (h.p.loaded) h.p.dirty = true; return this.flushSave(h.p); })); } // před vypnutím serveru
  async login(h, m) { // přihlášení jednoho účtu běží vždy jen jednou naráz (jinak 2 okna najednou = dvojí postup / ztráta dat)
    try { return await this._login(h, m); } finally { if (h.loginRel) { h.loginRel(); h.loginRel = null; } }
  }
  async lockAcct(id, h) { if (!this.alocks) this.alocks = new Map(); const prev = this.alocks.get(id); let rel; const mine = new Promise((r) => (rel = r)); this.alocks.set(id, mine); const done = h.loginRel; h.loginRel = () => { if (done) done(); rel(); if (this.alocks.get(id) === mine) this.alocks.delete(id); }; if (prev) await prev; }
  async _login(h, m) {
    const p = h.p, now = Date.now(), A = this.auth, st = this.store, err = (msg, code) => h.send({ t: "error", msg, code });
    h.tries = (h.tries || []).filter((t) => now - t < 60000); if (h.tries.length >= 8) return err("Too many attempts. Wait a minute."); h.tries.push(now); // ochrana proti hádání hesla
    let id, kind, name, rec, sess = null;
    if (m.mode === "cg") { // CrazyGames účet: identita z ověřeného tokenu, žádné další přihlašování
      if (!A || !A.verifyCG) return err("CrazyGames login is not available on this server.");
      let pl; try { pl = await A.verifyCG(m.token); } catch (e) { return err("CrazyGames login failed (" + e.message + "). Please reload the game.", "cg"); }
      id = "cg:" + pl.userId; kind = "cg"; name = String(pl.username || "Player").replace(/[^A-Za-z0-9_\[\]().$@=]/g, "_").slice(0, 24); if (name.length < 3) name = (name + "___").slice(0, 3);
    } else if (m.mode === "session") { // automatické přihlášení po obnovení stránky
      const key = typeof m.sess === "string" && m.sess.length >= 16 ? "sess:" + (A ? A.sha(m.sess) : m.sess) : null, s0 = key && (await st.get(key));
      if (!s0 || s0.exp < now) return err("Please log in again.", "session");
      id = s0.id; kind = s0.kind; sess = m.sess; s0.exp = now + SESS_MS; await st.set(key, s0);
    } else if (m.mode === "guest") { // host: tajný klíč uložený v jeho prohlížeči / CrazyGames datech
      if (typeof m.gsec !== "string" || m.gsec.length < 16) return err("Guest login failed.");
      id = "g:" + (A ? A.sha(m.gsec) : m.gsec).slice(0, 24); kind = "guest";
    } else { // přezdívka + heslo
      if (typeof m.nick !== "string" || !NICK.test(m.nick)) return err("Nick: 3 to 24 characters: letters, digits and _ [ ] ( ) . $ @ =");
      if (badName(m.nick)) return err("Please choose a different nick.");
      id = "n:" + m.nick.toLowerCase(); kind = "pw"; name = m.nick;
      const f = this.fails.get(id); if (f && f.until > now) return err("Too many wrong passwords. Try again in a few minutes.");
    }
    await this.lockAcct(id, h); if (!this.handles.has(h)) return;
    rec = await st.get("acct:" + id); // chyba úložiště = výjimka -> hráč nic nepřepíše prázdným postupem
    const pwOk = (pw) => typeof pw === "string" && pw.length >= 4 && pw.length <= 64;
    if (kind === "pw" && !sess) { // (přihlášení relací heslo nepotřebuje)
      if (rec && rec.pw) {
        if (!A || !(A.checkPwA ? await A.checkPwA(m.pw || "", rec.pw) : A.checkPw(m.pw || "", rec.pw))) { const f = this.fails.get(id) || { n: 0, until: 0 }; f.n++; if (f.n >= 6) { f.until = now + 5 * 60000; f.n = 0; } this.fails.set(id, f); return err("Wrong password for this nick.", "pw"); }
        this.fails.delete(id);
      } else if (this.requirePassword) {
        if (!pwOk(m.pw)) return err(rec ? "This nick has no password yet - choose one (4-64 characters) to claim it." : "Choose a password (4-64 characters) to protect your progress.", "pwnew");
      }
    }
    if (!rec) {
      rec = { v: ACCT_V, id, kind, name: name || "Guest" + (1000 + rnd(9000)), created: now, money: 0, inv: null, stats: null, pos: null, rev: 0 };
      if (kind === "cg" && typeof m.gsec === "string" && m.gsec.length >= 16) { // první přihlášení přes CrazyGames: převzít postup hosta z tohoto zařízení
        const gid = "g:" + (A ? A.sha(m.gsec) : m.gsec).slice(0, 24); await this.lockAcct(gid, h);
        const og = [...this.handles].find((o) => o !== h && o.p.acct === gid); if (og) { og.send({ t: "error", msg: "You logged in with CrazyGames in another window.", code: "kicked" }); this.disconnect(og); og.close(); await og.p.saveP; } /* host musí nejdřív odejít a uložit, jinak by postup zdvojil */
        const g = await st.get("acct:" + gid);
        if (g) { Object.assign(rec, { money: g.money, inv: g.inv, stats: g.stats, pos: g.pos, migratedFrom: gid }); await st.del("acct:" + gid); LOG("guest progress moved to " + id); }
      }
    }
    if (sess && !rec.rev) return err("Please log in again.", "session"); // relace k účtu, který neexistuje
    if (!this.handles.has(h)) return; // mezitím odešel
    const old = [...this.handles].find((o) => o !== h && o.p.acct === id); // stejný účet v jiném okně / po výpadku
    if (old) { old.send({ t: "error", msg: "You logged in from another window.", code: "kicked" }); this.disconnect(old); old.close(); await old.p.saveP; rec = (await st.get("acct:" + id)) || rec; }
    if (!this.handles.has(h)) return;
    if (kind === "pw" && !sess && !rec.pw && A && pwOk(m.pw)) rec.pw = A.hashPwA ? await A.hashPwA(m.pw) : A.hashPw(m.pw); /* až po převzetí (dřív se nové heslo ztratilo) */
    if (kind === "cg") rec.name = name; // jméno z CrazyGames (může se změnit)
    let disp = rec.name; if ([...this.handles].some((o) => o !== h && o.p.nick && o.p.nick.toLowerCase() === disp.toLowerCase())) disp = disp.slice(0, 19) + "#" + (100 + rnd(900));
    p.acct = id; p.rec = rec; p.kind = kind; p.money = Number.isFinite(rec.money) && rec.money >= 0 ? rec.money : 0; if (rec.inv && Array.isArray(rec.inv.slots)) p.inv = rec.inv; if (rec.stats) p.stats = rec.stats; p.st = 100;
    p.inv.slots = p.inv.slots.map((x) => (x && !ITEMS[x.id] ? (ERR("player " + disp + ": removed unknown item '" + x.id + "' from inventory"), null) : x)); /* předmět odebraný z content.js nesmí rozbít inventář */
    const gear = new Set(Object.values(REG.jobs).map((J) => J.gear).filter(Boolean)); p.inv.slots = p.inv.slots.map((x) => (x && gear.has(x.id) ? null : x)); // výbava prací (např. bóje plavčíka) po odpojení nezůstává
    if (rec.pos && Number.isFinite(rec.pos.x) && Number.isFinite(rec.pos.z) && coastD(rec.pos.x, rec.pos.z) > 1.5) { p.x = rec.pos.x; p.z = rec.pos.z; fit(p); } // pokračuje tam, kde skončil
    p.safePos = { x: p.x, z: p.z }; p.int = false; p.loaded = true; p.nick = disp;
    if (kind !== "cg") { if (!sess) sess = A ? A.token() : rid(); await st.set("sess:" + (A ? A.sha(sess) : sess), { id, kind, exp: now + SESS_MS }); }
    p.dirty = true; await this.flushSave(p); // nový účet hned existuje; změněné jméno / heslo se uloží
    if (!this.handles.has(h)) return;
    h.send({ t: "joined", money: p.money, name: disp, kind, sess, isNew: !rec.rev || rec.rev <= 1 });
    h.send({ t: "hp", hp: p.hp }); h.send({ t: "tp", x: p.x, z: p.z }); this.sendInv(h);
    h.send({ t: "vehicles", list: [...this.vehicles.values()].map((v) => this.vpub(v)) });
    this.bus.emit("player_joined", { h, kind });
  }
  async logout(h, sess) { if (sess && typeof sess === "string") await this.store.del("sess:" + (this.auth ? this.auth.sha(sess) : sess)); }
  connect(send, raw, close) {
    const sp = spawnPt(), h = { send, raw: raw || ((s) => send(JSON.parse(s))), close: close || (() => {}), seen: Date.now(), p: { id: this.nextId++, x: sp.x, z: sp.z, nick: null, money: 0, veh: 0, job: null, hp: 100, inv: this.newInv(), int: false, lastShot: 0, lastChat: 0, lastHit: 0, lastHurt: 0, mt: 0, color: PCOL[this.nextId % PCOL.length] } };
    this.handles.add(h);
    send({ t: "hello", id: h.p.id }); send({ t: "content", c: publicContent() }); // klient si z obsahu postaví UI, mapu a nápovědu
    return h;
  }
  disconnect(h) { if (!this.handles.has(h)) return; this.evDropFor(h.p); if (h.p.job) this.endJob(h, ""); if (h.p.veh) this.exitVeh(h, true, null); this.handles.delete(h); if (h.p.loaded) { h.p.dirty = true; this.flushSave(h.p); } } // odchod = okamžité uložení
  exitVeh(h, quiet, pos) {
    const p = h.p, v = this.vehicles.get(p.veh);
    p.veh = 0;
    if (!v) return;
    if (pos && [pos.x, pos.z, pos.yaw].every(Number.isFinite) && Math.hypot(pos.x - v.x, pos.z - v.z) < 2.5 && inWorld(pos.x, pos.z, 3)) { v.x = pos.x; v.z = pos.z; v.yaw = pos.yaw; } // auto zůstane přesně tam, kde hráč vystoupil
    v.driver = 0; v.spd = 0; v.bl = 0; v.br = 0; v.idle = Date.now(); v.moved = true;
    const side = HB[v.type][0] + 0.9;
    p.x = v.x + Math.cos(v.yaw) * side; p.z = v.z - Math.sin(v.yaw) * side; fit(p); p.mt = 0;
    this.vinfo(v);
    if (!quiet) h.send({ t: "tp", x: p.x, z: p.z });
  }
  // ----- inventář (10 slotů, jedna věc v ruce) a zbraň
  newInv() { const slots = Array(SLOTS).fill(null); slots[0] = { id: "fist", n: 1 }; return { slots, hand: -1 }; }
  eq(p) { const s = p.inv.hand >= 0 && p.inv.slots[p.inv.hand]; return !!(s && ITEMS[s.id] && ITEMS[s.id].gun); }
  ammoTotal(p) { let n = 0; for (const s of p.inv.slots) if (s && s.id === "ammo") n += s.n; return n; }
  addItem(p, id, n) { // vrátí, kolik se nevešlo
    const def = ITEMS[id], sl = p.inv.slots;
    while (n > 0) {
      let i = sl.findIndex((s) => s && s.id === id && s.n < def.stack);
      if (i >= 0) { const t = Math.min(n, def.stack - sl[i].n); sl[i].n += t; n -= t; continue; }
      i = sl.findIndex((s) => !s);
      if (i < 0) break;
      const t = Math.min(n, def.stack); sl[i] = { id, n: t }; n -= t;
    }
    return n;
  }
  useAmmo(p) { for (let i = 0; i < SLOTS; i++) { const s = p.inv.slots[i]; if (s && s.id === "ammo") { if (--s.n <= 0) p.inv.slots[i] = null; return true; } } return false; }
  invPub(p) {
    const inv = p.inv;
    return { slots: inv.slots.map((s) => (s ? { id: s.id, n: s.n } : null)), hand: inv.hand, eq: this.eq(p), ammo: this.ammoTotal(p) };
  }
  sendInv(h) { h.send({ t: "inv", inv: this.invPub(h.p) }); }
  invOp(h, m, now) {
    const p = h.p, inv = p.inv, say = (msg) => h.send({ t: "msg", msg }), ok = (v) => Number.isInteger(v) && v >= 0 && v < SLOTS;
    if (m.t === "hold") {
      if (p.veh || !ok(m.slot)) return;
      const s = inv.slots[m.slot];
      if (!s) return say("Nothing in that slot.");
      const d = ITEMS[s.id];
      if (d.use) return this.useItem(h, m.slot); // jídlo / pití z hotbaru se rovnou použije
      if (d.melee) inv.hand = -1;
      else if (d.gun) inv.hand = inv.hand === m.slot ? -1 : m.slot; // jedna věc v ruce; druhé stisknutí zbraň schová
      else return say("You can't hold that.");
    } else if (m.t === "drop") {
      if (p.veh || !ok(m.slot)) return;
      if (this.drops.length > 300 || this.drops.filter((d) => d.by === p.id).length >= 12) return say("Too many of your things are lying around - pick some up first."); // limit na hráče
      const s = inv.slots[m.slot];
      if (!s || ITEMS[s.id].nodrop) return say("You can't drop that.");
      inv.slots[m.slot] = null; if (inv.hand === m.slot) inv.hand = -1;
      this.drops.push({ id: this.nextDrop++, x: p.x + (Math.random() - 0.5) * 1.2, z: p.z + (Math.random() - 0.5) * 1.2, amount: 0, item: { id: s.id, n: s.n }, t: now, by: p.id });
    } else if (m.t === "pickup") {
      const i = this.drops.findIndex((d) => d.id === m.id && d.item);
      if (p.veh || i < 0) return;
      const d = this.drops[i];
      if (dist(p, d) > 3) return say("Too far away.");
      const left = this.addItem(p, d.item.id, d.item.n);
      if (left === d.item.n) return say("Your inventory is full.");
      if (left > 0) d.item.n = left; else this.drops.splice(i, 1);
    } else if (m.t === "use") {
      if (!ok(m.slot) || !inv.slots[m.slot] || !ITEMS[inv.slots[m.slot].id].use) return;
      return this.useItem(h, m.slot);
    } else if (m.t === "swap") {
      if (!ok(m.a) || !ok(m.b) || m.a === m.b) return;
      [inv.slots[m.a], inv.slots[m.b]] = [inv.slots[m.b], inv.slots[m.a]];
      if (inv.hand === m.a) inv.hand = m.b; else if (inv.hand === m.b) inv.hand = m.a;
    }
    this.save(p); this.sendInv(h);
  }
  useItem(h, slot) { // jídlo doplní HP (max 100), pití doplní staminu (max 100); při plné hodnotě se nic nespotřebuje
    const p = h.p, s = p.inv.slots[slot], def = ITEMS[s.id], u = def.use, say = (msg) => h.send({ t: "msg", msg }), now = Date.now();
    if (now - (p.lastUse || 0) < 900) return; // jedno jídlo/pití naráz (žádné dvojí použití při rychlém klikání)
    if (!p.useCd) p.useCd = {};
    const kind = u.hp ? "eat" : "drink", cdMs = USE_CD[kind], wait = Math.ceil(((p.useCd[kind] || 0) + cdMs - now) / 1000);
    if (wait > 0) return say(kind === "eat" ? "You're still full - eat again in " + wait + " s." : "You just had a drink - drink again in " + wait + " s.");
    let gain = 0;
    if (u.hp) { if (p.hp >= 100) return say("Your health is already full."); gain = Math.min(100, p.hp + u.hp) - p.hp; p.hp += gain; h.send({ t: "hp", hp: p.hp }); }
    if (u.st) { const st = Number.isFinite(p.st) ? p.st : 100; if (st >= 99) return say("Your stamina is already full."); gain = Math.min(100, st + u.st) - st; p.st = st + gain; h.send({ t: "st", v: u.st }); }
    p.lastUse = now; p.useCd[kind] = now;
    if (--s.n <= 0) p.inv.slots[slot] = null;
    const k = u.hp ? "eat" : "drink";
    h.send({ t: "used", id: s.id, k }); this.bus.emit("item_used", { h, item: s.id }); this.all({ t: "act", id: p.id, k, item: s.id }); // animace jídla/pití vidí i ostatní
    say((u.hp ? "Ate " : "Drank ") + def.name + (u.hp ? " (+" + gain + " HP)" : " (+" + Math.round(gain) + " stamina)"));
    this.save(p); this.sendInv(h);
  }
  shopHere(p) { // obchody, ve kterých hráč právě stojí
    return Object.values(REG.shops).filter((sh) => (sh.where === "interior" ? p.int : !p.int && W2.STANDS.some((st) => dist(p, st) < 3.6)));
  }
  buy(h, item) { // nákup podle registru obchodů (content.js)
    const p = h.p, say = (msg) => h.send({ t: "msg", msg });
    const here = this.shopHere(p), e = here.map((sh) => sh.stock.find((x) => x.item === item)).find(Boolean);
    if (!e) {
      const where = Object.values(REG.shops).find((sh) => sh.stock.some((x) => x.item === item));
      if (where) return say(where.where === "interior" ? "Enter the " + where.name + " first." : "Go to a " + where.name.toLowerCase() + ".");
      return say(here.length ? here[0].name + ": " + here[0].stock.map((x) => (x.label || ITEMS[x.item].name) + " ($" + x.price + ")").join(", ") : "Unknown item. Shops: " + Object.values(REG.shops).map((sh) => sh.name).join(", ") + ".");
    }
    const name = e.label || ITEMS[item].name;
    p.lastBuy = p.lastBuy || {}; if (now0() - (p.lastBuy[item] || 0) < 200) return; // nechtěný dvojklik = jeden nákup
    if (p.money < e.price) return say(name + " costs $" + e.price + ".");
    if (e.once && p.inv.slots.some((x) => x && x.id === item)) return say("You already own a " + name.toLowerCase() + ".");
    if (e.cap && e.gives.some(([g, n]) => this.countItem(p, g) + n > e.cap)) return say("You can't carry more " + name.toLowerCase() + ".");
    const backup = JSON.stringify(p.inv.slots);
    for (const [g, n] of e.gives) if (this.addItem(p, g, n)) { p.inv.slots = JSON.parse(backup); return say("Your inventory is full."); } // všechno, nebo nic
    p.lastBuy[item] = now0();
    this.pay(h, -e.price, name + " bought -$" + e.price);
    this.bus.emit("item_bought", { h, item, price: e.price });
    this.save(p); this.sendInv(h);
  }
  countItem(p, id) { let n = 0; for (const x of p.inv.slots) if (x && x.id === id) n += x.n; return n; }
  enterShop(h) {
    const p = h.p;
    if (p.veh || p.int || dist(p, WORLD.SHOP) > 5) return;
    p.int = true; p.x = WORLD.SHOP_IN.x; p.z = WORLD.SHOP_IN.z + 3.6; p.mt = 0;
    h.send({ t: "tp", x: p.x, z: p.z, yaw: Math.PI, door: 1 });
  }
  leaveShop(h) {
    const p = h.p, D = WORLD.SHOP_IN.door;
    if (!p.int || dist(p, D) > 3.5) return;
    p.int = false; p.x = WORLD.SHOP.x; p.z = WORLD.SHOP.z + 2.2; p.mt = 0; /* +2,2 m: dřív přímo v lampě */
    h.send({ t: "tp", x: p.x, z: p.z, yaw: 0, door: 1 });
  }
  gunPanic(h, now, except) { // výstřel vyděsí okolí
    for (const n of this.npcs) {
      if (n === except || n.s === 3 || dist(h.p, n) > 25) continue;
      if (n.k === 0 && Math.random() < 0.5) continue; // odvážlivci občas zůstanou stát
      this.scareNpc(n, h.p, now, 8000);
    }
  }
  shoot(h, yaw, now) {
    for (const d of this.dogs.values()) if (dist(d, h.p) < 30) d.hornT = now + 400; /* výstřel vyleká psa */
    const p = h.p;
    if (p.veh || p.int || !this.eq(p) || !Number.isFinite(yaw) || now - p.lastShot < 350 || !this.useAmmo(p)) return;
    p.lastShot = now; this.save(p);
    const dx = Math.sin(yaw), dz = Math.cos(yaw), sx = p.x + dx * 0.5, sz = p.z + dz * 0.5;
    let best = null, bt = 30;
    for (const n of this.npcs) {
      if (n.s === 3) continue;
      const rx = n.x - sx, rz = n.z - sz, t = rx * dx + rz * dz, perp = Math.abs(rx * dz - rz * dx);
      if (t > 0 && t < bt && perp < 0.55) { bt = t; best = n; }
    }
    const len = best ? bt : 30;
    for (const o of this.handles) if (o.p.nick && dist(o.p, p) < 80) o.send({ t: "shot", x: sx, z: sz, dx, dz, len });
    this.sendInv(h);
    if (best) this.hurtNpc(h, best, 18 + rnd(9), now);
    this.gunPanic(h, now, best);
  }

  // ----- práce: popelář a rozvoz pizzy
  jobDef(p) { return p.job ? REG.jobs[p.job.kind] : null; }
  isLg(p) { const d = this.jobDef(p); return !!d && d.type === "lifeguard"; }
  jobPub(p) {
    const j = p.job, J = j && REG.jobs[j.kind];
    if (!J) return null;
    const base = { kind: J.id, type: J.type, name: J.name, color: J.color, marker: J.marker || "label" };
    if (J.type === "lifeguard") {
      const E = this.lgEv, left = Math.max(0, Math.ceil((j.end - Date.now()) / 1000)), c = J;
      const st = !E || E.phase === "pre" ? "Watching the beach" : E.phase === "distress" ? (E.n.crit ? "CRITICAL! Swimmer is unconscious" : LG_TEXT[E.type] + " " + Math.max(0, Math.ceil((c.crit - (Date.now() - E.ds)) / 1000)) + " s to critical") : E.phase === "tow" ? "Bring them to the shore" : "First aid...";
      return { ...base, text: J.name + " | rescues " + j.rescues + " | $" + j.earned + " | " + st + " | shift " + Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0"), targets: [] };
    }
    const total = j.targets.length;
    if (J.order === "any") return { ...base, text: fillT(J.text.progress, { done: j.done, total }), targets: j.targets.map((t) => ({ x: t.x, z: t.z, d: t.done ? 1 : 0, label: t.label })) };
    const t = j.targets[j.idx];
    return { ...base, text: fillT(J.text.progress, { label: t.label || "the next stop", n: j.idx + 1, total, done: j.done }), targets: [{ x: t.x, z: t.z, d: 0, label: t.label }] };
  }
  sendJob(h) { h.send({ t: "job", job: this.jobPub(h.p) }); }
  jobSites(J) { // zdroje zastávek pro práce typu "route"
    const raw = J.sites === "bins" ? this.binSites : J.sites === "addresses" ? this.addresses : J.sites.map(([x, z]) => ({ x, z }));
    return raw.filter((b) => dist(b, J) >= (J.minFromStart || 0));
  }
  startJob(h, kind) {
    const p = h.p, J = REG.jobs[kind], say = (msg) => h.send({ t: "msg", msg });
    if (!J) return say("Unknown job.");
    if (p.job) return say("You already have a job. Use /quitjob to cancel it.");
    if (p.veh) return say("Leave your vehicle first.");
    if (dist(p, J) > 6) return say("Go to the " + J.name + " spot ($ on the map) and try again.");
    const now = Date.now();
    if (J.type === "lifeguard") { // směna plavčíka: bez vozidla, s výbavou
      if (J.gear && !p.inv.slots.some((x) => !x)) return say("Your bag is full - free one slot for the rescue buoy first.");
      p.job = { kind, started: now, end: now + J.shift, rescues: 0, earned: 0, total: 0, paid: 0, targets: [] }; p.lg = 1;
      if (J.gear) this.addItem(p, J.gear, 1); this.sendInv(h); this.sendJob(h); this.bus.emit("job_started", { h, job: J });
      return say("You're on duty! Watch the beach. When someone gets in trouble, swim to them, press USE/E to rescue and bring them to the shore. Shift: " + Math.round(J.shift / 60000) + " minutes.");
    }
    const sites = this.jobSites(J); if (!sites.length) return say("No stops available for this job right now.");
    p.job = { kind, vid: 0, idx: 0, done: 0, hold: 0, cur: -1, started: now, total: between(J.pay[0], J.pay[1]), paid: 0, targets: spread(sites, J.stops, J.spread).map((b) => ({ x: b.x, z: b.z, label: b.label, done: false })) };
    if (J.vehicle) { const v = this.mkVeh(J.vehicle, J.spawn.x, J.spawn.z, J.spawn.yaw, { owner: p.id, job: true }); v.driver = p.id; p.veh = v.id; p.mt = 0; p.job.vid = v.id; this.vinfo(v); }
    this.sendJob(h); say(J.text.start); this.bus.emit("job_started", { h, job: J });
  }
  failJob(h, why) { const J = this.jobDef(h.p); this.endJob(h, ""); this.bus.emit("job_failed", { h, job: J, why }); h.send({ t: "mfail", why }); h.send({ t: "msg", msg: "MISSION FAILED: " + why + "." }); }
  endJob(h, msg) {
    const p = h.p, j = p.job, J = j && REG.jobs[j.kind], v = j && j.vid && this.vehicles.get(j.vid);
    if (J && J.type === "lifeguard") { // konec směny: výbava pryč, rozdělaná záchrana se vrátí do stavu topení
      p.lg = 0; if (J.gear) p.inv.slots = p.inv.slots.map((x) => (x && x.id === J.gear ? null : x)); this.sendInv(h);
      const E = this.lgEv; if (E && E.h === h && E.phase === "tow") { E.phase = "distress"; E.h = null; E.n.ss = "distress"; E.n.dx = E.n.x; E.n.dz = E.n.z; } h.send({ t: "tow", on: 0 }); h.send({ t: "lgev", ev: null });
    }
    p.job = null;
    if (v) {
      if (p.veh === v.id) { p.veh = 0; p.x = v.x + Math.cos(v.yaw) * 2.4; p.z = v.z - Math.sin(v.yaw) * 2.4; fit(p); p.mt = 0; h.send({ t: "tp", x: p.x, z: p.z }); }
      this.vehicles.delete(v.id); this.all({ t: "vdel", id: v.id });
    }
    h.send({ t: "job", job: null }); h.send({ t: "jobp", p: 0 });
    if (msg) h.send({ t: "msg", msg });
  }
  jobTick(h, dt) {
    const p = h.p, j = p.job, J = REG.jobs[j.kind], say = (msg) => h.send({ t: "msg", msg });
    if (!J) return this.endJob(h, "This job no longer exists.");
    if (J.type === "lifeguard") { // směna plavčíka: průběh, konec s bonusem
      const now = Date.now();
      const E = this.lgEv, busy = E && E.h === h && (E.phase === "tow" || E.phase === "treat"); // rozdělaná záchrana se dokončí a vyplatí (max. 2 min po konci)
      if (now > j.end && busy && now < j.end + 120000) { if (!j.overT) { j.overT = 1; say("Shift time is up - finish this rescue first, it still counts."); } }
      else if (now > j.end) { const b = j.rescues ? between(J.bonus[0], J.bonus[1]) : 0; if (b) { j.earned += b; this.pay(h, b, "Shift bonus +$" + b); } this.bus.emit("job_completed", { h, job: J, earned: j.earned, secs: Math.round((now - j.started) / 1000) }); return this.endJob(h, "Shift over: " + j.rescues + " rescue(s), earned $" + j.earned + "."); }
      if (this.tickN % 15 === 0) { this.sendJob(h); h.send({ t: "jobp", p: Math.min(1, (now - j.started) / J.shift) }); }
      return;
    }
    // --- typ "route": zastávky (libovolné pořadí nebo postupně), čekání na místě, výplata
    const v = j.vid ? this.vehicles.get(j.vid) : null;
    if (j.vid && (!v || v.hp <= 0)) return this.failJob(h, "Your vehicle was wrecked");
    const inV = !!v && p.veh === j.vid, pos = inV ? v : p, slow = !inV || Math.abs(v.spd) < J.slow;
    let near = -1;
    if (slow && (!J.inVehicle || inV)) {
      if (J.order === "any") { let bd = J.radius; j.targets.forEach((t, i) => { if (!t.done && dist(pos, t) < bd) { bd = dist(pos, t); near = i; } }); }
      else if (dist(pos, j.targets[j.idx]) < J.radius) near = j.idx;
    }
    if (near < 0) { if (j.hold > 0) { j.hold = 0; j.cur = -1; h.send({ t: "jobp", p: 0 }); } return; }
    if (j.cur !== near) { j.cur = near; j.hold = 0; }
    j.hold += dt;
    if (this.tickN % 4 === 0) h.send({ t: "jobp", p: Math.min(1, j.hold / J.hold) });
    if (j.hold < J.hold) return;
    j.hold = 0; j.cur = -1; h.send({ t: "jobp", p: 0 });
    const total = j.targets.length;
    if (J.order === "any") j.targets[near].done = true; else j.idx++;
    j.done++;
    if (J.payMode === "each") { const amt = j.done === total ? j.total - j.paid : Math.floor(j.total / total); j.paid += amt; this.pay(h, amt, fillT(J.text.paid, { amount: amt })); }
    if (j.done < total) { if (J.text.step) say(fillT(J.text.step, { done: j.done, total })); return this.sendJob(h); }
    if (J.payMode !== "each") { j.paid = j.total; this.pay(h, j.total, fillT(J.text.paid, { amount: j.total })); }
    const secs = Math.round((Date.now() - j.started) / 1000);
    this.bus.emit("job_completed", { h, job: J, earned: j.paid, secs });
    return this.endJob(h, fillT(J.text.finish, { secs, total: j.total, amount: j.paid }));
  }
  // ----- příkazy (registr COMMANDS), nápověda a statistiky
  help(h) { h.send({ t: "help", stats: h.p.stats || null }); } // klient otevře interaktivní nápovědu (obsah z registrů + statistiky hráče)
  showStats(h) {
    const st = h.p.stats || {}, jobs = Object.entries(st.jobs || {}).map(([id, o]) => ((REG.jobs[id] || {}).name || id) + ": " + o.done + "x done, $" + o.earned + (o.failed ? ", " + o.failed + "x failed" : ""));
    const evs = Object.entries(st.events || {}).map(([id, o]) => ((EVCFG[id] || {}).name || id) + ": " + o.done + "x, $" + o.earned);
    h.send({ t: "msg", msg: "Stats - " + (jobs.length ? jobs.join(" | ") : "no jobs done yet") + (evs.length ? " | " + evs.join(" | ") : "") + " | items bought: " + (st.bought || 0) + ", used: " + (st.used || 0) });
  }
  unstuck(h) { // záchrana při zaseknutí: přesun na nejbližší chodník
    const p = h.p, say = (msg) => h.send({ t: "msg", msg });
    if (p.veh || p.int || p.job) return say("You can't use /stuck now (leave the vehicle / finish the job first).");
    if (Date.now() - (p.stuckT || 0) < 30000) return say("Wait a moment before using /stuck again.");
    p.stuckT = Date.now(); let b = null, bd = 1e9; for (const n of this.SW.concat(this.PG)) { if (n.mate) continue; const d = dist(n, p); if (d < bd) { bd = d; b = n; } }
    if (!b) return; p.x = b.x; p.z = b.z; p.swim = false; p.mt = 0; h.send({ t: "tp", x: p.x, z: p.z }); say("Moved to the nearest sidewalk.");
  }
  cmd(h, text) {
    const parts = text.slice(1).trim().split(/\s+/), c = (parts[0] || "").toLowerCase(), C = COMMANDS.get(c);
    if (!C) return h.send({ t: "msg", msg: "Unknown command /" + c + ". Try /help." });
    C.run(this, h, parts.slice(1));
  }

  msg(h, m) {
    const p = h.p, now = Date.now();
    if (!m || typeof m !== "object") return;
    h.seen = now;
    if (m.t === "join") { // přihlášení je asynchronní (načtení uloženého postupu)
      if (p.nick || h.joining) return; h.joining = true;
      this.login(h, m).catch((e) => { ERR("login failed: " + (e && e.stack || e)); h.send({ t: "error", msg: "Login failed - the save server is not responding. Please try again in a moment." }); }).finally(() => { h.joining = false; });
      return;
    }
    if (!p.nick) return;
    if (m.t === "logout") { this.logout(h, m.sess).catch(() => {}); return; }
    if (m.t === "move") {
      if (p.veh || !Number.isFinite(m.x) || !Number.isFinite(m.z)) return;
      const dt = Math.min(1, (now - (p.mt || now - 66)) / 1000), d = Math.hypot(m.x - p.x, m.z - p.z);
      p.mt = now;
      if (d > 12 * dt + 2.5) return h.send({ t: "tp", x: p.x, z: p.z }); // příliš rychlý pohyb nebo teleport
      { const bt = Math.min(1.5, (now - (p.mvBt || now - 1000)) / 1000); p.mvBt = now; p.mvB = Math.min(9, (p.mvB ?? 9) + 11 * bt); /* rozpočet vzdálenosti: doplňuje se časem (11 m/s, max 9 m) -> spam zpráv nezrychlí (dřív +2,5 m za každou zprávu = až 225 m/s) */
        if (d > p.mvB + 0.6) return h.send({ t: "tp", x: p.x, z: p.z }); p.mvB -= d; }
      const ld = p.int ? 0 : landDist(m.x, m.z);
      if (ld > W2.SWIM + 4) return h.send({ t: "tp", x: p.x, z: p.z }); // za bariérou ve vodě
      p.swim = ld > 0.3 && !!m.sw; // plave
      p.dive = p.swim && !!m.dv; p.air = Number.isFinite(m.air) ? m.air : 100; // potápění a vzduch
      p.mv = d / Math.max(dt, 0.03); p.mvT = now; // rychlost hráče (pro strčení do chodce)
      if (!p.mvRef || p.mvRef.int !== p.int) p.mvRef = { x: m.x, z: m.z, t: now, int: p.int }; /* vyhlazená rychlost za >= 0,3 s: kolísání sítě (dvě zprávy těsně po sobě) nevypadá jako sprint */
      else if (now - p.mvRef.t >= 300) { const sv = Math.hypot(m.x - p.mvRef.x, m.z - p.mvRef.z) / ((now - p.mvRef.t) / 1000); if (sv < 12) { p.mvS = sv; p.mvST = now; } p.mvRef = { x: m.x, z: m.z, t: now, int: p.int }; } /* > 12 m/s = teleport (respawn, /stuck), ne běh */
      p.x = m.x; p.z = m.z;
      if (Number.isFinite(m.st)) p.st = Math.max(0, Math.min(100, m.st)); // stamina hráče (kvůli kontrole „plná stamina“ u pití)
      if (p.int) { const R = WORLD.SHOP_IN; p.x = Math.max(R.x - R.hw, Math.min(R.x + R.hw, p.x)); p.z = Math.max(R.z - R.hd, Math.min(R.z + R.hd, p.z)); } else clampSwim(p); // pěšky i plaváním (bariéra až W2.SWIM m od břehu)
    } else if (m.t === "drive") {
      const v = this.vehicles.get(p.veh);
      if (!v || v.driver !== p.id || ![m.x, m.z, m.yaw, m.spd].every(Number.isFinite)) return;
      const dt = Math.max(0.066, Math.min(0.5, (now - (v.t || now - 66)) / 1000)), t = VT[v.type], d = Math.hypot(m.x - v.x, m.z - v.z), ds = Math.abs(m.spd); /* od posledního přijatého paketu, min. 66 ms (dva pakety těsně po sobě = výpadek sítě, ne podvod) */
      const fix = () => { v.spd = 0; return h.send({ t: "fix", id: v.id, x: v.x, z: v.z, yaw: v.yaw }); }; /* klient po korekci stojí -> server taky (jinak další paket = „náraz“ a zranění) */
      if (d > t.max * 1.6 * dt + 1.5 || ds > t.max * 1.15 || !inWorld(m.x, m.z, 3)) return fix();
      { const bt = Math.min(1.5, (now - (v.dvBt || now - 1000)) / 1000); v.dvBt = now; v.dvB = Math.min(t.max * 1.2, (v.dvB ?? t.max) + t.max * 1.18 * bt); /* rozpočet jako u chůze: auto nejede rychleji, než umí */
        if (d > v.dvB + 1) return fix(); v.dvB -= d; }
      v.t = now;
      if (v.hp <= 0 && ds > Math.abs(v.spd) + 0.5) return;
      const drop = Math.abs(v.spd) - ds;
      if (drop > 1.5 && Math.abs(v.spd) > 7 && now > (v.skidCd || 0)) { // smyk / prudké brzdění vyleká lidi kolem
        v.skidCd = now + 1200;
        for (const n of this.npcs) if (dist(n, v) < 12) this.react(n, v, now, "skid");
        for (const o of this.handles) if (o !== h && o.p.nick && dist(o.p, v) < 50) o.send({ t: "skid", x: r2(v.x), z: r2(v.z) });
      }
      if (drop > 4) { v.hp = Math.max(0, v.hp - (drop - 4) * 2); this.vinfo(v); this.fireCheck(v, now); } // náraz poškodí auto
      if (drop > 9 && now > (p.crashHurt || 0)) { p.crashHurt = now + 800; h.send({ t: "msg", msg: "Crash! You got hurt." }); this.hurtPlayer(h, Math.round((drop - 9) * 3), now); if (!p.veh) return; } // tvrdý náraz zraní i řidiče
      Object.assign(v, { x: m.x, z: m.z, yaw: m.yaw, spd: m.spd, moved: true, bl: [0, 1, 2, 3].includes(m.bl) ? m.bl : 0, br: m.br ? 1 : 0 }); // bl = blinkr, br = brzda
      p.x = v.x; p.z = v.z;
    } else if (m.t === "hit") {
      if (p.veh || p.int || this.eq(p) || now - p.lastHit < 400) return;
      p.lastHit = now;
      let best = null, bd = 2.3;
      for (const n of this.npcs) if (n.s !== 3 && dist(p, n) < bd) { best = n; bd = dist(p, n); }
      if (best) this.hurtNpc(h, best, 7 + rnd(6), now);
    } else if (m.t === "enter") {
      const v = this.vehicles.get(m.id);
      if (!v || p.veh || v.driver || dist(p, v) > 6.5) return;
      if (v.owner && v.owner !== p.id) return h.send({ t: "msg", msg: "That vehicle belongs to someone on a job." });
      if (p.job && v.id !== p.job.vid) return h.send({ t: "msg", msg: "Finish your job first (or /quitjob)." });
      v.driver = p.id; v.spd = 0; p.veh = v.id; v.t = now; v.dvB = 0; v.dvBt = now; this.vinfo(v); /* čerstvý čas = žádný skok na první zprávě */
    } else if (m.t === "hold" || m.t === "drop" || m.t === "pickup" || m.t === "swap" || m.t === "use") {
      this.invOp(h, m, now);
    } else if (m.t === "evact") {
      this.evAct(h, m, now);
    } else if (m.t === "rescue") {
      this.rescueNpc(h, +m.id, now);
    } else if (m.t === "buy") {
      this.buy(h, String(m.item));
    } else if (m.t === "shopin") {
      this.enterShop(h);
    } else if (m.t === "shopout") {
      this.leaveShop(h);
    } else if (m.t === "shoot") {
      this.shoot(h, m.yaw, now);
    } else if (m.t === "horn") { // troubení: lidé před autem zareagují, ostatní hráči ho slyší
      const v = this.vehicles.get(p.veh);
      if (!v || now - (p.lastHorn || 0) < 350) return;
      p.lastHorn = now;
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      for (const n of this.npcs) { const dx = n.x - v.x, dz = n.z - v.z, d = Math.hypot(dx, dz); if (d < 7 || (d < 16 && (dx * fx + dz * fz) / d > 0.3)) this.react(n, v, now, "horn"); }
      for (const d of this.dogs.values()) if (dist(d, v) < 20) d.hornT = now + 400; /* troubení vyleká psa */
      for (const o of this.handles) if (o !== h && o.p.nick && dist(o.p, v) < 70) o.send({ t: "horn", x: r2(v.x), z: r2(v.z) });
    } else if (m.t === "exit") {
      if (p.veh) this.exitVeh(h, false, m);
    } else if (m.t === "chat" && typeof m.text === "string" && now - p.lastChat > 700) {
      const text = m.text.trim().slice(0, 120);
      p.lastChat = now;
      if (text.startsWith("/")) this.cmd(h, text);
      else if (text) this.all({ t: "chat", nick: p.nick, text: cleanText(text) }); // filtr nevhodných slov
    }
  }

  trackPos(h) { const p = h.p; if (!p.loaded || p.veh || p.job || p.int || p.swim || p.hp <= 0) return; const sp = p.safePos; if (!sp || Math.abs(sp.x - p.x) + Math.abs(sp.z - p.z) > 2) { p.safePos = { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10 }; p.posDirty = true; } }
  tick() {
    if (this.tickN % 15 === 0) for (const h of this.handles) this.trackPos(h);
    if (this.tickN % 450 === 0) for (const h of this.handles) if (h.p.posDirty) { h.p.posDirty = false; this.save(h.p); } // pozice se ukládá každých 30 s
    const dt = 0.066, now = Date.now();
    this.tickN++;
    this.trafficNpc(now);
    for (const v of [...this.vehicles.values()]) if (v.explodeAt && now >= v.explodeAt) this.explode(v, now);
    // AI podle vzdálenosti: chodci daleko od všech hráčů se počítají jen každý 4. tik a bez vyhýbání (šetří CPU serveru)
    const live = [...this.handles].filter((h) => h.p.nick && !h.p.int).map((h) => h.p);
    this.near = this.npcs.concat(live); // seznam pro vyhýbání se tvoří jednou za tik (dřív pro každého chodce znovu)
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (n.s === 3) { if (now > n.respawnAt) { if (n.temp) n.rm = true; else if (n.role === "swim" || n.role === "guard") { n.s = 0; n.hp = n.maxHp; } else this.npcs[i] = this.mkNpc(n.role, { spot: n.spot }); } continue; } /* plavec / plavčík se nikdy nevytváří znovu (ztratil by nastavení) */
      if (n.temp && n.rmAt && now > n.rmAt && (!this.evNearest(n, 45) || now > n.rmAt + 60000)) { n.rm = true; continue; } /* dočasná postava z události odešla */
      let far = true; for (const p of live) if (Math.abs(p.x - n.x) < 95 && Math.abs(p.z - n.z) < 95) { far = false; break; }
      if (!far) this.npcTick(n, dt, now, false);
      else if ((this.tickN + n.id) % 4 === 0) this.npcTick(n, dt * 4, now, true);
    }
    this.lgTick(now); // události na koupališti (jen když je někdo ve službě plavčíka)
    this.evTick(now, dt); /* kapsář, ztracený pes */
    if (this.npcs.some((n) => n.rm)) this.npcs = this.npcs.filter((n) => !n.rm);
    for (const h of [...this.handles]) {
      const p = h.p, v = p.nick && p.veh && this.vehicles.get(p.veh);
      if (!p.nick) continue;
      if (p.job) this.jobTick(h, dt);
      if (v && p.veh) { if (this.tickN % 15 === 0) h.send({ t: "vs", id: v.id, hp: Math.round(v.hp) }); }
      else {
        if (this.eq(p) && this.tickN % 15 === 0) for (const n of this.npcs) if (n.s !== 3 && n.s !== 1 && n.k !== 0 && dist(p, n) < 7) this.scareNpc(n, p, now, 3000); // vytažená zbraň straší okolí
        if (!p.int) for (const n of this.npcs) { // strčení: chodec se odsune a zareaguje
          if (n.s === 3 || n.role === "swim" || n.role === "guard") continue;
          const dx = n.x - p.x, dz = n.z - p.z, d = Math.hypot(dx, dz);
          if (d < 0.72 && d > 0.001) { const k = (0.72 - d) / d; n.x += dx * k; n.z += dz * k; if ((n.s === 0 || n.s === 4) && p.mv > 1.5 && now - p.mvT < 300) { if (n.s === 4) { n.s = 0; n.a = n.jg ? 9 : 0; } this.react(n, p, now, "push"); } }
        }
        for (let i = this.drops.length - 1; i >= 0; i--) { const d = this.drops[i]; if (!d.item && dist(p, d) < 1.5 && !(d.noPick && d.noPick.id === p.id && now < d.noPick.until)) { this.drops.splice(i, 1); this.pay(h, d.amount, "+$" + d.amount); } }
        // žízeň a samovolné doplňování HP byly zrušeny: HP doplňuje jen jídlo
        if (p.swim && !p.veh && ((Number.isFinite(p.st) ? p.st : 100) <= 0.5 || (p.dive && p.air <= 0))) { // topení: bez staminy nebo bez vzduchu pod vodou ubývá HP
          if (!p.drown) { p.drown = true; h.send({ t: "msg", msg: p.dive && p.air <= 0 ? "Out of air! Surface now (Space)." : "You are drowning! Swim to the shore." }); }
          if (this.tickN % 30 === 0) this.hurtPlayer(h, 6, now);
        } else p.drown = false;
      }
    }
    this.drops = this.drops.filter((d) => now - d.t < (d.item ? 300000 : 60000));
    if (this.tickN % 60 === 0) for (const v of this.vehicles.values()) { // opuštěné auto se po 10 minutách vrátí na své místo (jen když u něj ani u parkoviště nikdo není a místo je volné)
      if (v.driver || v.job || v.hp <= 0 || v.explodeAt || now - v.idle < 600000 || dist(v, v.home) < 3) continue;
      const near = (pt) => [...this.handles].some((o) => o.p.nick && dist(this.posOf(o.p), pt) < 100), busy = [...this.vehicles.values()].some((o) => o !== v && dist(o, v.home) < 3.5);
      if (!near(v) && !near(v.home) && !busy) { Object.assign(v, { x: v.home.x, z: v.home.z, yaw: v.home.yaw, spd: 0, moved: true }); this.vinfo(v); }
    }
    if (this.tickN % 60 === 0) for (const v of this.vehicles.values()) // vraky se po minutě vrátí na parkoviště
      if (!v.driver && !v.job && v.hp <= 0 && !v.explodeAt && now - v.idle > 60000 && ![...this.vehicles.values()].some((o) => o !== v && dist(o, v.home) < 3.5)) { Object.assign(v, { x: v.home.x, z: v.home.z, yaw: v.home.yaw, spd: 0, hp: 100, moved: true, burnt: 0, rolled: false }); this.vinfo(v); }
    const vd = [];
    for (const v of this.vehicles.values()) if (v.moved) { vd.push([v.id, r2(v.x), r2(v.z), Math.round(v.yaw * 1000) / 1000, Math.round(v.spd * 10) / 10, v.bl || 0, v.br || 0]); v.moved = false; }
    // stav světa: chodci se posílají jen v okolí hráče (spawn/despawn podle vzdálenosti = méně dat a méně práce v klientu)
    /* zájmová oblast: plné údaje jen o hráčích a věcech na zemi do 160 m (dřív všichni všem = při 100 hráčích 186 KB/s na hráče);
       vzdálení hráči 1× za sekundu jen jako tečka na mapě (zpráva "far") */
    const liveH = [...this.handles].filter((h) => h.p.nick), NEAR = 160, farTick = this.tickN % 15 === 0, r1 = (v) => Math.round(v * 10) / 10;
    const pl = liveH.map(({ p }) => { const q = this.posOf(p), fl = (this.eq(p) ? 1 : 0) | (p.int ? 2 : 0) | (p.swim ? 4 : 0) | (p.dive ? 8 : 0) | (p.lg ? 16 : 0); /* hráč poprvé celý (jméno, barva), pak jen kompaktní pole = ~5× méně dat */
      return [q.x, q.z, JSON.stringify({ id: p.id, x: r2(p.x), z: r2(p.z), nick: p.nick, color: p.color, v: p.veh, w: fl & 1, i: fl & 2 ? 1 : 0, sw: fl & 4 ? 1 : 0, dv: fl & 8 ? 1 : 0, lg: fl & 16 ? 1 : 0 }), p, JSON.stringify([p.id, r1(p.x), r1(p.z), p.veh || 0, fl])]; });
    const dr = this.drops.map((d) => [d.x, d.z, JSON.stringify(d.item ? [d.id, r2(d.x), r2(d.z), 0, d.item.id, d.item.n] : [d.id, r2(d.x), r2(d.z), d.amount])]);
    const rest = JSON.stringify({ vd, ...this.evPub() }).slice(1, -1);
    // chodci: kompaktní pole [id, x, z, stav, hp%, animace, směr, příznaky] = zhruba poloviční datový tok (mobilní data)
    const ns = this.npcs.map((n) => [n.x, n.z, JSON.stringify([n.id, r1(n.x), r1(n.z), n.s, Math.round((n.hp / n.maxHp) * 100), n.a, r2(n.yaw), (n.sm ? 1 : 0) | (n.jg ? 2 : 0) | (n.wk ? 4 : 0) | (n.role === "guard" ? 8 : 0) | (n.kid ? 16 : 0) | (n.ss === "distress" ? 32 : 0) | (n.crit ? 64 : 0) | (n.thief ? 128 : 0) | (n.owner ? 256 : 0)])]);
    for (const h of this.handles) {
      const p = h.p; if (!p.nick) continue;
      const v = p.veh && this.vehicles.get(p.veh), px = v ? v.x : p.x, pz = v ? v.z : p.z, out = [];
      if (!p.int) for (const a of ns) if (Math.abs(a[0] - px) < 115 && Math.abs(a[1] - pz) < 115) out.push(a[2]);
      const nearP = [], farP = [], nearD = [];
      if (!h.knownP) h.knownP = new Set();
      for (const a of pl) { if (a[3] === p || (Math.abs(a[0] - px) < NEAR && Math.abs(a[1] - pz) < NEAR)) { if (h.knownP.has(a[3].id) && this.tickN % 45) nearP.push(a[4]); else { nearP.push(a[2]); h.knownP.add(a[3].id); } } else if (farTick) farP.push([a[3].id, Math.round(a[0]), Math.round(a[1]), a[3].nick, a[3].int ? 1 : 0]); }
      for (const a of dr) if (Math.abs(a[0] - px) < 120 && Math.abs(a[1] - pz) < 120) nearD.push(a[2]);
      h.raw('{"t":"state","on":' + liveH.length + ',"players":[' + nearP.join(",") + '],"drops":[' + nearD.join(",") + "]," + rest + ',"npcs":[' + out.join(",") + "]}");
      if (farTick) h.send({ t: "far", list: farP });
    }
  }
}
if (typeof module !== "undefined") module.exports = { Game, WORLD, VT, JOBCFG, ITEMS, REG, COMMANDS, buildRegistry, publicContent, regCommand, landDist };
