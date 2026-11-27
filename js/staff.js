// Background hospital staff: doctors and nurses (3D models with "role": "doctor" / "nurse" / "staff"
// in models/models.json) who go about their day: sit and rest, work at equipment, chat in pairs,
// stroll around, and (nurses) sometimes run. Purely decorative; simulated on each device.
import {modelKeys, modelCan} from './models.js';
import {furn, front, facing, footprint, allSeats, floorSpots, MAP, MW, MH} from './layout.js';

const N = Math.PI, E = Math.PI / 2, W = -Math.PI / 2, S = 0;   // facing: S = toward the camera
// Where staff can go is worked out from the floor plan, so it follows whatever the editor makes:
// seats = benches/sofas/chair rows; work spots = in front of equipment; chat pairs = two free
// corridor tiles side by side; strolling = any corridor/reception tile.
const WORK_KINDS = {
  doctor: {ana: 'Անալիզների արդյունքներն եմ նայում։', micro: 'Մանրադիտակով քսուք եմ նայում։', board: 'Տախտակին հերթապահությունն եմ ստուգում։', sink: 'Ձեռքերս եմ լվանում։ Կարևոր է։',
    cab: 'Հին հիվանդության պատմություն եմ փնտրում։', bookcase: 'Տեղեկատու եմ փնտրում։', shelfL: 'Ռեակտիվներն եմ ստուգում։'},
  nurse: {shelf: 'Դեղերն եմ հաշվում։', stshelf: 'Վիրակապեր եմ վերցնում պահեստից։', kitchen: 'Սուրճ եմ պատրաստում, կուզե՞ս։', counter: 'Հիվանդների հերթն եմ գրանցում։',
    crates: 'Արկղերն եմ դասավորում։', medcab: 'Դեղերի պահարանն եմ լրացնում։', fridge: 'Նմուշներն եմ դնում սառնարան։'},
};
const LINES = {
  doctor: ['Բարև, գործընկեր։ Ծանր հերթափոխ է։', 'Պրոֆեսոր Մելքոնյանը երեկ ինչ-որ բան էր փնտրում արխիվում։', 'Վերջերս հակաբիոտիկները կարծես չեն աշխատում…', 'Մի մոռացիր ձեռքերդ լվանալ։'],
  nurse: ['Բարև։ Եթե ինչ-որ բան պետք լինի, ասա։', 'Դեղատանը ինչ-որ բան այն չէ, պաշարը չի համընկնում մատյանի հետ։', 'Գիշերը ծառայողական մուտքի մոտ մեքենա էր կանգնած։', 'Այսօր շատ հիվանդներ կան, վազում եմ։'],
};
const NAMES = {doctor: ['Դոկտոր Ավետիսյան', 'Դոկտոր Սահակյան', 'Դոկտոր Վարդանյան'], nurse: ['Բուժքույր Գայանե', 'Բուժքույր Սիրանուշ', 'Բուժքույր Աստղիկ', 'Բուժքույր Ռիմա']};
export function createStaff(findPath, getS, solid) {
  const reserved = new Set(['chairs:1', 'sofa:1']);   // story people sit there
  let SEATS = [], WORK = {doctor: [], nurse: []}, CHATS = [], WALK = [];
  function survey() {
    const S = getS();
    SEATS = allSeats(S).filter(s => !reserved.has(s.fid + ':' + s.i)).map(s => ({x: s.x, y: s.y, f: s.f}));
    for (const role of ['doctor', 'nurse']) WORK[role] = furn(S).filter(o => WORK_KINDS[role][o.k]).map(o => {
      const a = front(S, o); return a && {x: a.x, y: a.y, f: facing(o) + Math.PI, say: WORK_KINDS[role][o.k]};
    }).filter(a => a && !solid(Math.floor(a.x), Math.floor(a.y)));
    CHATS = [];
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW - 1; x++)
      if ('ckhr'.includes(MAP[y][x]) && MAP[y][x] === MAP[y][x + 1] && !solid(x, y) && !solid(x + 1, y) && (x + y) % 5 === 0)
        CHATS.push([[x + .6, y + .7, E], [x + 1.4, y + .7, W]]);
    WALK = floorSpots('crhks').filter(([x, y]) => !solid(Math.floor(x), Math.floor(y)));
  }

  let agents = [];
  const taken = new Set();
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  function init() {
    agents = []; taken.clear(); survey();
    const roster = [];
    for (const role of ['doctor', 'nurse']) {
      const keys = modelKeys(role);
      if (keys.length) for (let i = 0; i < (role === 'doctor' ? 3 : 4); i++) roster.push({role, key: keys[i % keys.length], name: NAMES[role][i]});
    }
    modelKeys('staff').forEach((key, i) => roster.push({role: 'nurse', key, name: 'Աշխատակից ' + (i + 1)}));
    roster.forEach((r, i) => {
      const [x, y] = WALK.length ? WALK[(i * 7919) % WALK.length] : [13.5, 2.7];
      agents.push({...r, id: 'staff' + i, x, y, path: null, anim: 'idle', face: null,
        task: null, t: rnd(.5, 3), line: pick(LINES[r.role]), run: modelCan(r.key, 'run')});
    });
  }

  const free = s => !taken.has(s.x + ',' + s.y);
  const claim = s => taken.add(s.x + ',' + s.y), release = s => s && taken.delete(s.x + ',' + s.y);

  function goTo(a, x, y, run) {
    const p = findPath(a.x, a.y, x, y);
    if (!p) return false;
    p.push([x, y]);                    // finish exactly on the spot (seats are on furniture tiles)
    a.path = p; a.speed = run ? 3.3 : 1.35; a.anim = run ? 'run' : 'walk'; a.face = null;
    return true;
  }

  function nextTask(a) {
    release(a.task && a.task.spot);
    a.task = null; a.line = pick(LINES[a.role]);
    for (let tries = 0; tries < 6; tries++) {
      const r = Math.random();
      if (r < .25) {                                           // sit down for a while
        const s = SEATS.filter(free); if (!s.length) continue;
        const spot = pick(s);
        if (goTo(a, spot.x, spot.y)) { claim(spot); a.task = {k: 'sit', spot, f: spot.f, dur: rnd(12, 25)}; return; }
      } else if (r < .55) {                                    // work at a station
        const list = WORK[a.role].filter(free); if (!list.length) continue;
        const spot = pick(list);
        if (goTo(a, spot.x, spot.y)) { claim(spot); a.task = {k: 'work', spot, f: spot.f, dur: rnd(8, 16)}; a.line = spot.say; return; }
      } else if (r < .72) {                                    // chat with a colleague who is just strolling
        if (!CHATS.length) continue;
        const pair = pick(CHATS);
        const [A, B] = pair.map(([x, y, f]) => ({x, y, f}));
        const mate = agents.find(o => o !== a && (!o.task || o.task.k === 'stroll') && !o.sitting);
        if (!mate || !free(A) || !free(B)) continue;
        if (goTo(a, A.x, A.y) && goTo(mate, B.x, B.y)) {
          release(mate.task && mate.task.spot);
          claim(A); claim(B);
          const dur = rnd(10, 18);
          a.task = {k: 'chat', spot: A, f: A.f, dur}; mate.task = {k: 'chat', spot: B, f: B.f, dur};
          a.line = mate.line = 'Մի րոպե, զրուցում ենք դեպքի մասին։'; return;
        }
      } else {                                                 // stroll (nurses sometimes hurry)
        if (!WALK.length) continue;
        const [x, y] = pick(WALK);
        const run = a.run && Math.random() < .3;
        if (goTo(a, x, y, run)) { a.task = {k: 'stroll', dur: rnd(1.5, 4)}; if (run) a.line = 'Շտապում եմ, հիվանդի վիճակը վատացել է։'; return; }
      }
    }
    a.anim = 'idle'; a.t = 2;                                  // nothing reachable right now: wait
  }

  function step(dt) {
    for (const a of agents) {
      if (a.path && a.path.length) {
        const [px, py] = a.path[0], dx = px - a.x, dy = py - a.y, d = Math.hypot(dx, dy), s = a.speed * dt;
        if (d <= s) { a.x = px; a.y = py; a.path.shift(); } else { a.x += dx / d * s; a.y += dy / d * s; }
        if (!a.path.length) {                                  // arrived
          a.path = null;
          const tk = a.task;
          a.face = tk && tk.f != null ? tk.f : null;
          a.anim = !tk ? 'idle' : tk.k === 'sit' ? 'sit' : tk.k === 'chat' ? 'talk' : 'idle';
          a.sitting = tk && tk.k === 'sit';
          a.t = tk ? tk.dur : 2;
        }
        continue;
      }
      a.t -= dt;
      if (a.t > 0) continue;
      if (a.sitting) { a.sitting = false; a.anim = 'idle'; a.t = modelCan(a.key, 'standup') ? 2.4 : .3; continue; }  // get up first
      nextTask(a);
    }
  }

  // entities for the game: background people never block the real interactions (bg flag)
  const ents = () => agents.map(a => ({id: a.id, x: a.x, y: a.y, look: {model: a.key}, anim: a.anim, face: a.face, bg: true,
    name: a.name, line: a.task && a.task.k === 'work' ? a.line : a.line}));

  return {init, step, ents};
}
