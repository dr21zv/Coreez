// The ambulance: every so often it drives up the street outside the top wall, stops at the
// emergency door, two paramedics wheel a patient on a stretcher into the reception, leave them
// there and drive away. The patient gets up, sits a while, then leaves. Decorative, on each device.
import {ambulanceBay, floorSpots, allSeats, roomAt, MW} from './layout.js';

const MEDIC = {c: '#c62828', h: '#2a1b12', medic: 1}, MEDIC2 = {c: '#c62828', h: '#5b3a22', medic: 1};   // red jackets, ՇԲՕ on the back
const PAT = [{c: '#9cc3df', h: '#2a1b12'}, {c: '#e8c39e', h: '#5b3a22'}, {c: '#c9b6de', h: '#1c1512'}, {c: '#a9d1c2', h: '#8a8a8a'}];
const MEDIC_LINES = ['Ճանապարհ տվեք, հիվանդ ենք բերում։', 'Ավտովթար է եղել, բայց վիճակը կայուն է։', 'Ընդունարան, մեր հիվանդին ընդունեք, խնդրում եմ։', 'Ճնշումը նորմալ է, գիտակցությունը պարզ։'];
const PAT_LINES = ['Գլուխս դեռ պտտվում է…', 'Ձեռքս ցավում է, բայց կապրեմ։', 'Ե՞րբ կզննի բժիշկը։'];
const ROAD = -5.9, PARK = -4.0, SPEED = 4.2;   // street lanes (y) beyond the top wall; the low camera sees past y ≈ -4
const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];

export function createAmbulance(findPath, solid, getS) {
  let bay = null, st = null, van = null, crew = [], gur = null, pat = null, drop = null;
  let trail = [], trailLen = 0, leader = null, n = 0;

  function reset() {
    bay = ambulanceBay(); crew = []; gur = null; pat = null; trail = [];
    van = null; st = {k: 'wait', t: rnd(4, 9)};
  }
  // the people walk one behind another along the leader's track
  function pushTrail(x, y) {
    const l = trail[trail.length - 1];
    const d = l ? Math.hypot(x - l.x, y - l.y) : 0;
    if (l && d < .02) return;
    trailLen += d; trail.push({x, y, s: trailLen});
    while (trail.length > 2 && trail[1].s < trailLen - 3) trail.shift();
  }
  function along(back) {
    const s = trailLen - back;
    for (let i = trail.length - 1; i > 0; i--) if (trail[i - 1].s <= s) {
      const a = trail[i - 1], b = trail[i], k = (s - a.s) / ((b.s - a.s) || 1);
      return {x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, rot: Math.atan2(b.x - a.x, b.y - a.y)};
    }
    return trail[0] ? {...trail[0], rot: 0} : null;
  }
  function walkTo(a, pts) { a.path = pts.slice(); }
  function stepWalker(a, dt, sp) {
    if (!a.path || !a.path.length) return true;
    const [px, py] = a.path[0], dx = px - a.x, dy = py - a.y, d = Math.hypot(dx, dy), s = sp * dt;
    if (d <= s) { a.x = px; a.y = py; a.path.shift(); } else { a.x += dx / d * s; a.y += dy / d * s; }
    return !a.path.length;
  }
  function pickDrop() {
    const S = getS(), doorX = bay.x + .5;
    const spots = floorSpots('r').filter(([x, y]) => !solid(Math.floor(x), Math.floor(y)) && !solid(Math.floor(x), Math.floor(y) - 1))
      .sort((a, b) => Math.hypot(a[0] - doorX, a[1] - 7) - Math.hypot(b[0] - doorX, b[1] - 7));
    return spots.length ? pick(spots.slice(0, 5)) : null;
  }
  function pathFrom(fx, fy, tx, ty) { const p = findPath(fx, fy, tx, ty); if (p) p.push([tx, ty]); return p; }

  function step(dt) {
    if (!bay) return;
    st.t -= dt;
    const bx = bay.x + .5;
    if (pat && st.k !== 'carry') stepPatient(dt);
    switch (st.k) {
      case 'wait':
        if (st.t > 0) return;
        drop = pickDrop();
        if (!drop) { st = {k: 'wait', t: 20}; return; }
        n++;
        van = {x: MW + 7, y: ROAD, rot: -Math.PI / 2, lights: true, doors: 0};
        st = {k: 'arrive', t: 0}; return;
      case 'arrive': {                                    // up the street, then pull in to the kerb
        const tx = bx + 1.6;                              // a little past the door, so its sign does not cover the van's lettering
        const dx = van.x - tx;
        const sp = Math.max(1.2, Math.min(SPEED, dx * 1.3));
        van.x = Math.max(tx, van.x - sp * dt);
        van.y = ROAD + (PARK - ROAD) * Math.max(0, Math.min(1, 1 - (van.x - tx) / 4));
        if (van.x <= tx + .001) { van.y = PARK; st = {k: 'open', t: .9}; }
        return;
      }
      case 'open':
        van.doors = Math.min(1, van.doors + dt * 2);
        if (st.t > 0) return;
        crew = [{id: 'medic1', look: MEDIC, x: bx - .35, y: -3.3}, {id: 'medic2', look: MEDIC2, x: bx + .35, y: -3.3}];
        pat = {id: 'apat' + n, look: {...pick(PAT), hurt: 1}, x: bx, y: -3.3, mode: 'lie'};
        gur = {x: bx, y: -3.3, rot: 0};
        crew.forEach(c => c.line = pick(MEDIC_LINES)); pat.line = pick(PAT_LINES);
        leader = {x: bx, y: -2.4};
        trail = []; trailLen = 0; pushTrail(bx + 1.2, -3.4); pushTrail(bx, -3.3); pushTrail(leader.x, leader.y);
        walkTo(leader, [[bx, -.2], [bx, .6], [bx, 1.6], ...(pathFrom(bx, 1.6, drop[0], drop[1]) || [])]);
        st = {k: 'carry', t: 60}; return;
      case 'carry': {                                     // push the stretcher in
        const done = stepWalker(leader, dt, 1.25);
        pushTrail(leader.x, leader.y);
        const a = along(.05), g = along(.95), b = along(1.85);
        crew[0].x = a.x; crew[0].y = a.y; crew[0].rot = a.rot;
        gur.x = g.x; gur.y = g.y; gur.rot = g.rot; pat.x = g.x; pat.y = g.y; pat.rot = g.rot;
        crew[1].x = b.x; crew[1].y = b.y; crew[1].rot = a.rot;
        if (done || st.t < 0) st = {k: 'handover', t: 3.5};
        return;
      }
      case 'handover':                                    // the patient gets off the stretcher
        if (st.t > 0) return;
      {
        pat.mode = 'walk'; pat.x = gur.x + .55; pat.y = gur.y + .1;
        const seats = allSeats(getS()).filter(q => 'rc'.includes(roomAt(q.x, q.y)) && !(/^(chairs|sofa)$/.test(q.fid) && q.i === 1));
        const s = seats.length ? pick(seats) : null;
        pat.path = s ? pathFrom(pat.x, pat.y, s.x, s.y) : null; pat.seat = s; pat.t = rnd(35, 60);
        // the paramedics take the empty stretcher back the way they came
        leader = {x: crew[1].x, y: crew[1].y};
        walkTo(leader, [...(pathFrom(leader.x, leader.y, bx, 1.6) || []), [bx, .6], [bx, -.2], [bx, -3.2]]);
        trail = []; trailLen = 0; pushTrail(crew[0].x, crew[0].y); pushTrail(gur.x, gur.y); pushTrail(leader.x, leader.y);
        st = {k: 'back', t: 60}; return;
      }
      case 'back': {
        const done = stepWalker(leader, dt, 1.45);
        pushTrail(leader.x, leader.y);
        const a = along(.05), g = along(.95), b = along(1.85);
        crew[1].x = a.x; crew[1].y = a.y; crew[1].rot = a.rot;
        gur.x = g.x; gur.y = g.y; gur.rot = g.rot;
        crew[0].x = b.x; crew[0].y = b.y; crew[0].rot = a.rot;
        if (done || st.t < 0) { crew = []; gur = null; st = {k: 'close', t: .8}; }
        return;
      }
      case 'close':
        van.doors = Math.max(0, van.doors - dt * 2);
        if (st.t <= 0) { van.lights = false; st = {k: 'leave', t: 0}; }
        return;
      case 'leave':                                       // away down the street
        van.y = Math.max(ROAD, van.y - dt * .9);
        van.x -= Math.min(SPEED, 1 + (bx - van.x + 1) * 1.2) * dt;
        if (van.x < -8) { van = null; st = {k: 'wait', t: rnd(35, 70)}; }
        return;
    }
  }
  function stepPatient(dt) {
    if (pat.mode === 'walk') {
      if (stepWalker(pat, dt, 1.0)) { pat.mode = pat.seat ? 'sit' : 'stand'; }
    } else if (pat.mode === 'sit' || pat.mode === 'stand') {
      pat.t -= dt;
      if (pat.t < 0) {                                    // seen by a doctor: off to a cabinet, out of sight
        const out = floorSpots('k');
        const to = out.length ? pick(out) : null;
        pat.path = to ? pathFrom(pat.x, pat.y, to[0], to[1]) : null; pat.mode = 'gone';
        if (!pat.path) pat = null;
      }
    } else if (pat.mode === 'gone') { if (stepWalker(pat, dt, 1.0)) pat = null; }
  }

  // people as world entities (they can be talked to); the van and the stretcher go to the renderer
  function ents() {
    const out = crew.map(c => ({id: c.id, x: c.x, y: c.y, look: c.look, name: 'Բուժակ', line: c.line, face: c.rot}));
    if (pat && pat.mode !== 'lie') out.push({id: pat.id, x: pat.x, y: pat.y, look: {...pat.look, sit: pat.mode === 'sit' ? 1 : 0, faceA: pat.mode === 'sit' && pat.seat ? pat.seat.f : undefined}, name: 'Հիվանդ', line: pat.line});
    return out;
  }
  const view = () => bay && {bay, van, gur: gur && {...gur, pat: pat && pat.mode === 'lie' ? pat.look : null}, open: crew.some(c => Math.abs(c.x - bay.x - .5) < 1.3 && c.y < 1.6) || (pat && pat.mode === 'lie' && pat.y < 1.6 && pat.y > -1)};
  return {reset, step, ents, view, get state() { return st; }};
}
