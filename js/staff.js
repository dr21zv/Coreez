// Background hospital staff: doctors and nurses (3D models with "role": "doctor" / "nurse" / "staff"
// in models/models.json) who go about their day: sit and rest, work at equipment, chat in pairs,
// stroll around, and (nurses) sometimes run. Purely decorative; simulated on each device.
import {modelKeys, modelCan} from './models.js';

const N = Math.PI, E = Math.PI / 2, W = -Math.PI / 2, S = 0;   // facing: S = toward the camera
// seats (sit), work spots (stand facing equipment), chat pairs (two people facing each other)
const SEATS = [[1.5, 13.6], [3.5, 13.6], [10.5, 1.6], [11.5, 1.6], [11.5, 13.6], [12.5, 13.6], [6.5, 19.6], [7.5, 19.6], [20.5, 19.6], [21.5, 19.6], [15.5, 6.55]]
  .map(([x, y]) => ({x, y, f: S}));
const WORK = {
  doctor: [[3, 7.85, 'Անալիզների արդյունքներն եմ նայում։'], [5.5, 7.85, 'Մանրադիտակով քսուք եմ նայում։'], [9.5, 7.85, 'Տախտակին հերթապահությունն եմ ստուգում։'],
    [6.5, 23.05, 'Ձեռքերս եմ լվանում։ Կարևոր է։'], [13.5, 23.05, 'Ձեռքերս եմ լվանում։ Կարևոր է։'], [20.5, 23.05, 'Ձեռքերս եմ լվանում։ Կարևոր է։'], [23.5, 2.85, 'Հին հիվանդության պատմություն եմ փնտրում։']],
  nurse: [[23, 7.85, 'Դեղերն եմ հաշվում։'], [25.3, 7.85, 'Դեղատան պաշարն եմ ստուգում։'], [24, 14.85, 'Վիրակապեր եմ վերցնում պահեստից։'], [5.6, 14.8, 'Սուրճ եմ պատրաստում, կուզե՞ս։'],
    [14.6, 7.35, 'Հիվանդների հերթն եմ գրանցում։'], [20.3, 14.85, 'Արկղերն եմ դասավորում։'], [3, 7.85, 'Նմուշներն եմ տանում լաբորատորիա։']],
};
const CHATS = [[[15.1, 3.3, E], [16.0, 3.3, W]], [[9.4, 20.3, E], [10.3, 20.3, W]], [[13.2, 15.6, E], [14.1, 15.6, W]], [[20.6, 20.3, E], [21.5, 20.3, W]]];
const WALK = [[9.5, 10.8], [16.5, 8.4], [12.4, 14.3], [15.2, 14.6], [4.5, 20.3], [11.5, 20.2], [18.5, 20.3], [23.5, 20.2], [13.5, 3], [4, 3.2], [18.5, 2.8], [14, 16.5]];
const LINES = {
  doctor: ['Բարև, գործընկեր։ Ծանր հերթափոխ է։', 'Պրոֆեսոր Մելքոնյանը երեկ ինչ-որ բան էր փնտրում արխիվում։', 'Վերջերս հակաբիոտիկները կարծես չեն աշխատում…', 'Մի մոռացիր ձեռքերդ լվանալ։'],
  nurse: ['Բարև։ Եթե ինչ-որ բան պետք լինի, ասա։', 'Դեղատանը ինչ-որ բան այն չէ, պաշարը չի համընկնում մատյանի հետ։', 'Գիշերը ծառայողական մուտքի մոտ մեքենա էր կանգնած։', 'Այսօր շատ հիվանդներ կան, վազում եմ։'],
};
const NAMES = {doctor: ['Դոկտոր Ավետիսյան', 'Դոկտոր Սահակյան', 'Դոկտոր Վարդանյան'], nurse: ['Բուժքույր Գայանե', 'Բուժքույր Սիրանուշ', 'Բուժքույր Աստղիկ', 'Բուժքույր Ռիմա']};
const START = [[13.5, 2.7], [4.5, 20.3], [22.5, 20.3], [12.5, 15.5], [15.5, 9.5], [2.5, 16.5], [24.5, 16.5]];

export function createStaff(findPath) {
  let agents = [];
  const taken = new Set();
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  function init() {
    agents = []; taken.clear();
    const roster = [];
    for (const role of ['doctor', 'nurse']) {
      const keys = modelKeys(role);
      if (keys.length) for (let i = 0; i < (role === 'doctor' ? 3 : 4); i++) roster.push({role, key: keys[i % keys.length], name: NAMES[role][i]});
    }
    modelKeys('staff').forEach((key, i) => roster.push({role: 'nurse', key, name: 'Աշխատակից ' + (i + 1)}));
    roster.forEach((r, i) => {
      const [x, y] = START[i % START.length];
      agents.push({...r, id: 'staff' + i, x: x + (i >= START.length ? .4 : 0), y, path: null, anim: 'idle', face: null,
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
        const list = WORK[a.role].map(([x, y, say]) => ({x, y, say})).filter(free); if (!list.length) continue;
        const spot = pick(list);
        if (goTo(a, spot.x, spot.y)) { claim(spot); a.task = {k: 'work', spot, f: N, dur: rnd(8, 16)}; a.line = spot.say; return; }
      } else if (r < .72) {                                    // chat with a colleague who is just strolling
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
