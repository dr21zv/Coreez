// Hospital layout: the floor plan, furniture and story markers ("pins").
// The default below is the original hospital. The editor (editor.html) changes a copy of it and
// saves layout/hospital.json; the game loads that file when it exists.
// Story code never uses raw coordinates: it asks for a furniture piece by id, a pin, or a door,
// so moving things in the editor moves the interactions with them.

// ---------- floor / room types ----------
export const FLOOR = {o: '#e6d3b3', c: '#e3dccd', a: '#d9ccb4', l: '#d6e8e6', r: '#efe4d1', p: '#e2deee', s: '#ecd6c4', h: '#e3dccd', w: '#dcd5c4', k: '#e9e4da',
  q: '#e4eef0', u: '#f0e2e2', v: '#e8f0dc', x: '#f1e4ee', e: '#efe4d1', '1': '#d9ccb4', '2': '#e2deee', '3': '#e3dccd', '4': '#e3dccd', '5': '#e3dccd', '6': '#e3dccd',
  '7': '#dcd5c4', '8': '#e3dccd', '9': '#e9e4da',
  // more room types for new floors
  g: '#dfe3e8', b: '#f3e6c8', m: '#d3e9e4', n: '#e9d6d6', y: '#ece4d8', t: '#dce9ef', f: '#d8d2c6', i: '#e6e0f0',
  C: '#dde6ee', M: '#c9cfd4', D: '#7a5a5a', N: '#f6e9ef', I: '#e2f0e6', A: '#a9adb0', T: '#cfd6dd', R: '#eadcc4', B: '#b9b2a6', E: '#cbc7bd', W: '#d6d0c0', F: '#f0dfc6', j: '#ddd6c8'};
export const ROOMS = {o: 'Աշխատասենյակ', c: 'Միջանցք', a: 'Արխիվ (մութ)', l: 'Լաբորատորիա', r: 'Ընդունարան', p: 'Դեղատուն', s: 'Հանգստի սենյակ', h: 'Ներքևի միջանցք',
  w: 'Պահեստ', k: 'Կաբինետների միջանցք', q: 'Սրտաբանի կաբինետ', u: 'Սոնոգրաֆիայի կաբինետ', v: 'Մանկաբույժի կաբինետ', x: 'Գինեկոլոգի կաբինետ',
  g: 'Ռենտգեն', b: 'Մանկական բաժանմունք', m: 'Վիրահատարան', n: 'Վերակենդանացում', y: 'Հիվանդասենյակ (պալատ)', t: 'Զուգարան', f: 'Աստիճաններ / վերելակ', i: 'Ինտենսիվ թերապիա',
  C: 'ՀՏ (տոմոգրաֆիա)', M: 'ՄՌՏ (վերանորոգվում է)', D: 'Մութ սենյակ', N: 'Նորածինների սենյակ', I: 'Մեկուսարան', A: 'Կապարե պաշտպանված սենյակ', T: 'Տեսահսկում',
  R: 'Կոնֆերանս դահլիճ', B: 'Պատշգամբ', E: 'Սերվերային / էլեկտրավահանակ', W: 'Բժշկական թափոններ', F: 'Բուֆետ', j: 'Հավաքարարի սենյակ'};
// door characters: story doors are locked or opened by the levels
export const DOORS = {'5': 'Սովորական դուռ', '9': 'Կաբինետի դուռ (կանաչ լամպով)', '3': 'Աշխատասենյակի դուռ', '1': 'Արխիվի դուռ (կոդով)', '4': 'Լաբորատորիայի դուռ',
  '2': 'Դեղատան դուռ', '7': 'Պահեստի դուռ', e: 'Գլխավոր մուտք (ապակե)'};
export const STORY_DOORS = ['1', '2', '3', '4', '7', 'e'];
export const isDoor = ch => /[1-9e]/.test(ch);

// ---------- furniture catalogue (used by the editor) ----------
export const KINDS = {
  desk: 'Գրասեղան', cdesk: 'Բժշկի գրասեղան', table: 'Սեղան', counter: 'Ընդունարանի սեղան', dchair: 'Բժշկի աթոռ', pchair: 'Աթոռ', chairs: 'Աթոռների շարք',
  bench: 'Նստարան', sofa: 'Բազմոց', bed: 'Մահճակալ', couch: 'Զննման մահճակալ', ward: 'Զգեստապահարան', cab: 'Արխիվային պահարան', bookcase: 'Գրապահարան',
  shelf: 'Դեղերի դարակ', shelfL: 'Լաբորատոր դարակ', stshelf: 'Պահեստի դարակ', medcab: 'Դեղերի պահարան', safe: 'Սեյֆ', lockers: 'Պահարանիկներ', fridge: 'Սառնարան',
  ana: 'Անալիզատոր', micro: 'Մանրադիտակ', sink: 'Լվացարան', kitchen: 'Սրճեփ', cooler: 'Ջրի ապարատ', vend: 'Ավտոմատ', board: 'Տախտակ', poster: 'Պաստառ',
  ultra: 'Ուլտրաձայնային սարք', vitals: 'Կենսական ցուցանիշների մոնիտոր', drawer: 'Դարակներով սայլակ', plant: 'Ծաղկաման', coat: 'Կախիչ', bin: 'Աղբաման', ext: 'Կրակմարիչ', crates: 'Արկղեր', wheel: 'Սայլակ', tank: 'Թթվածնի բալոն',
  // for new floors
  xray: 'Ռենտգենի ապարատ', ct: 'ՀՏ ապարատ', mri: 'ՄՌՏ ապարատ', lightbox: 'Լուսային վահանակ', incub: 'Կուվեզ', crib: 'Մանկական մահճակալ', scale: 'Մանկական կշեռք',
  toys: 'Խաղալիքների դարակ', rug: 'Գորգ', screens: 'Էկրանների պատ', conf: 'Կոնֆերանս սեղան', redlamp: 'Կարմիր լամպ', server: 'Սերվերի դարակ', panel: 'Էլեկտրավահանակ',
  waste: 'Թափոնների տարաներ', gown: 'Պաշտպանիչ հագուստ'};
export const SEATS_PER_TILE = {chairs: 2};
export const SEAT_KINDS = {bench: 0, sofa: 0, chairs: 0, dchair: 0, pchair: Math.PI};   // kind -> facing at rotation 0

// ---------- default hospital ----------
const MAP0 = [
  '############################',
  '#oooooo#cccccccccccc#aaaaaa#',
  '#oooooo#cccccccccccc#aaaaaa#',
  '#oooooo3cccccccccccc1aaaaaa#',
  '#oooooo#cccccccccccc#aaaaaa#',
  '##########cccccccc##########',
  '#llllll#rrrrrrrrrrrr#pppppp#',
  '#llllll#rrrrrrrrrrrr#pppppp#',
  '#llllll4rrrrrrrrrrrr2pppppp#',
  '#llllll#rrrrrrrrrrrr#pppppp#',
  '#llllll#rrrrrrrrrrrr#pppppp#',
  '#llllll#rrrrrrrrrrrr#pppppp#',
  '##########e##5##############',
  '#ssssssss#hhhhhhhh#wwwwwwww#',
  '#ssssssss#hhhhhhhh#wwwwwwww#',
  '#ssssssss6hhhhhhhh7wwwwwwww#',
  '#ssssssss#hhhhhhhh#wwwwwwww#',
  '#ssssssss#hhhhhhhh#wwwwwwww#',
  '#############8##############',
  '#kkkkkkkkkkkkkkkkkkkkkkkkkk#',
  '#kkkkkkkkkkkkkkkkkkkkkkkkkk#',
  '####9######9######9#####9###',
  '#qqqqqq#uuuuuu#vvvvvv#xxxxx#',
  '#qqqqqq#uuuuuu#vvvvvv#xxxxx#',
  '#qqqqqq#uuuuuu#vvvvvv#xxxxx#',
  '############################'];
const cabinet = (i, x0) => {
  const wide = x0 !== 22, p = 'doc' + i + '_';
  return [
    {id: p + 'shelf', x: x0, y: 22, w: 1, k: 'bookcase'}, {id: p + 'chair', x: x0 + 1, y: 22, w: 1, k: 'dchair'}, {id: p + 'desk', x: x0, y: 23, w: 2, k: 'cdesk'},
    {id: p + 'pchair', x: x0 + 1, y: 24, w: 1, k: 'pchair'}, {id: p + 'med', x: x0, y: 24, w: 1, k: 'medcab'}, {id: p + 'couch', x: x0 + 4, y: 22, w: 1, d: 2, k: 'couch'},
    // the cardiologist has the ultrasound where the others have a sink
    // top-right corner: ultrasound (cabinet 2), patient monitor (cabinet 1), sink (cabinet 3)
    ...(wide ? [{id: p + {0: 'vitals', 1: 'ultra', 2: 'sink'}[i], x: x0 + 5, y: 22, w: 1, k: {0: 'vitals', 1: 'ultra', 2: 'sink'}[i]}] : []),
    // corner piece: ultrasound for the gynaecologist, a plant for the cardiologist, a drawer cart for the others
    {id: p + 'corner', x: x0 + (wide ? 5 : 4), y: 24, w: 1, k: {1: 'plant', 3: 'ultra', 0: 'drawer', 2: 'drawer'}[i]},
    ...(i === 1 ? [{id: p + 'cart', x: x0 + 4, y: 24, w: 1, k: 'drawer'}] : [])];
};
export const DEFAULT_LAYOUT = {
  v: 1,
  map: MAP0,
  // [text, x, y] = room name painted on the floor; [text, x, y, size, 'c'] = a centred floor sign
  // (the cabinet names sit on the corridor floor in front of each door, where nothing covers them)
  labels: [['Աշխատասենյակ', 1.2, 4.45], ['Միջանցք', 9.2, 4.45], ['Արխիվ', 21.2, 4.45], ['Լաբորատորիա', 1.2, 10.75], ['Ընդունարան', 9.8, 11.45], ['Դեղատուն', 23.2, 10.75],
    ['Հանգստի սենյակ', 1.2, 17.45], ['Ներքևի միջանցք', 10.2, 17.45], ['Պահեստ', 20.3, 17.45], ['Կաբինետների միջանցք', 8.3, 19.75],
    ['Սրտաբան', 4.5, 20.55, 1.25, 'c'], ['Սոնոգրաֆիա', 11.5, 20.55, 1.25, 'c'], ['Մանկաբույժ', 18.5, 20.55, 1.25, 'c'], ['Գինեկոլոգ', 25.5, 20.55, 1.25, 'c']],
  furn: [
    {id: 'desk', x: 2, y: 1, w: 2, d: 2, k: 'desk'}, {id: 'ward', x: 5, y: 1, w: 1, k: 'ward'}, {id: 'plantA', x: 8, y: 1, w: 1, k: 'plant'}, {id: 'plantB', x: 19, y: 1, w: 1, k: 'plant'},
    {id: 'cab22', x: 22, y: 1, w: 1, k: 'cab'}, {id: 'cab23', x: 23, y: 1, w: 1, k: 'cab'}, {id: 'cab25', x: 25, y: 1, w: 1, k: 'cab'}, {id: 'cab26', x: 26, y: 1, w: 1, k: 'cab'},
    {id: 'ana', x: 2, y: 6, w: 2, k: 'ana'}, {id: 'labCart', x: 6, y: 10, w: 1, k: 'drawer'}, {id: 'micro', x: 5, y: 6, w: 1, k: 'micro'}, {id: 'shelfL', x: 1, y: 11, w: 2, k: 'shelfL'},
    {id: 'counter', x: 11, y: 6, w: 4, k: 'counter'}, {id: 'board', x: 9, y: 6, w: 1, k: 'board'}, {id: 'bed', x: 17, y: 10, w: 2, k: 'bed'}, {id: 'vitals1', x: 19, y: 9, w: 1, k: 'vitals'}, {id: 'plantC', x: 8, y: 11, w: 1, k: 'plant'},
    {id: 'sh22', x: 22, y: 6, w: 1, k: 'shelf'}, {id: 'sh24', x: 24, y: 6, w: 1, k: 'shelf'}, {id: 'sh26', x: 26, y: 6, w: 1, k: 'shelf'}, {id: 'safe', x: 26, y: 9, w: 1, k: 'safe'},
    {id: 'coat', x: 1, y: 1, w: 1, k: 'coat'}, {id: 'bin', x: 6, y: 4, w: 1, k: 'bin'}, {id: 'bench', x: 10, y: 1, w: 2, k: 'chairs'}, {id: 'poster', x: 16, y: 1, w: 1, k: 'poster'},
    {id: 'ext', x: 17, y: 1, w: 1, k: 'ext'}, {id: 'fridge', x: 6, y: 6, w: 1, k: 'fridge'}, {id: 'chairs', x: 15, y: 6, w: 2, k: 'chairs'}, {id: 'cooler', x: 19, y: 6, w: 1, k: 'cooler'},
    {id: 'crates', x: 21, y: 11, w: 2, k: 'crates'},
    {id: 'sofa', x: 1, y: 13, w: 3, k: 'sofa'}, {id: 'kitchen', x: 5, y: 13, w: 2, k: 'kitchen'}, {id: 'lockers', x: 7, y: 13, w: 2, k: 'lockers'}, {id: 'table', x: 3, y: 15, w: 2, k: 'table'},
    {id: 'plantD', x: 8, y: 17, w: 1, k: 'plant'}, {id: 'bench2', x: 11, y: 13, w: 2, k: 'chairs'}, {id: 'vend', x: 14, y: 13, w: 1, k: 'vend'}, {id: 'wheel', x: 16, y: 17, w: 1, k: 'wheel'},
    {id: 'cratesW', x: 19, y: 13, w: 2, k: 'crates'}, {id: 'stshelf', x: 22, y: 13, w: 3, k: 'stshelf'}, {id: 'tank', x: 26, y: 13, w: 1, k: 'tank'}, {id: 'cratesE', x: 25, y: 17, w: 2, k: 'crates'},
    {id: 'wheelW', x: 19, y: 17, w: 1, k: 'wheel'},
    ...[1, 8, 15, 22].flatMap((x0, i) => cabinet(i, x0)),
    // waiting seats along the cabinet corridor
    {id: 'benchK1', x: 6, y: 19, w: 2, k: 'chairs'}, {id: 'benchK2', x: 20, y: 19, w: 2, k: 'chairs'}, {id: 'benchK3', x: 1, y: 19, w: 2, k: 'chairs'},
    {id: 'benchK4', x: 15, y: 19, w: 2, k: 'chairs'}, {id: 'benchK5', x: 24, y: 19, w: 2, k: 'chairs'}],
  pins: {
    spawn: [12.2, 9.2], anahit: [11.4, 7.3], aram: [14.5, 2.7], guard: [18.5, 7.5],
    tri0: [9.4, 8.4], tri1: [11, 10.7], tri2: [12.4, 8.6], tri3: [14.3, 10.7], tri4: [15.6, 8.4], tri5: [16.4, 10.7], tri6: [18.5, 8.8], tri7: [9.6, 10.8],
    inj0: [9.5, 8.4], inj1: [11.4, 10.7], inj2: [13.6, 8.5], inj3: [15.4, 10.7], inj4: [16.7, 8.4], inj5: [19.1, 10.7],
    it_book: [2.5, 16.6], it_thermo: [4.5, 9.3], it_gloves: [1.6, 8.5], it_cup: [12.4, 16.6], it_folder: [23.6, 3.6], it_torch: [24.5, 16.5], it_bandage: [21.5, 16.6],
  },
};

// what the story needs, with a name the editor shows
export const STORY_FURN = {desk: 'Պրոֆեսորի գրասեղան', ward: 'Ծանր պահարան (տակը ձայնագրիչ)', board: 'Պալատների տախտակ', ana: 'Անալիզատոր', bed: 'Տիգրանի մահճակալ',
  cab22: 'Արխիվի պահարան 1', cab23: 'Արխիվի պահարան 2', cab25: 'Արխիվի պահարան (թղթապանակը)', cab26: 'Արխիվի պահարան 4',
  sh22: 'Դեղատան դարակ (ցավազրկող)', sh24: 'Դեղատան դարակ (մատյան, վիրակապ)', sh26: 'Դեղատան դարակ 3', safe: 'Դեղերի սեյֆ', plantB: 'Ծաղկաման (Արամի հեռախոսը)',
  kitchen: 'Սրճեփ', chairs: 'Սպասասրահի աթոռներ', sofa: 'Հանգստի բազմոց', bin: 'Աղբաման (հուշում)', coat: 'Պրոֆեսորի վերարկու', crates: 'Դեղերի արկղեր',
  ...Object.fromEntries([0, 1, 2, 3].flatMap(i => [['doc' + i + '_chair', `Բժիշկ ${i + 1}-ի աթոռ`], ['doc' + i + '_desk', `Բժիշկ ${i + 1}-ի գրասեղան`], ['doc' + i + '_pchair', `Բժիշկ ${i + 1}-ի հիվանդի աթոռ`]]))};
export const PIN_NAMES = {spawn: 'Խաղացողների սկիզբը', anahit: 'Բուժքույր Անահիտ', aram: 'Սանիտար Արամ', guard: 'Պահակ Հրաչյա',
  ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map(i => ['tri' + i, `Տեսակավորման հիվանդ ${i + 1} (մակ. 2)`])),
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map(i => ['inj' + i, `Տուժած ${i + 1} (մակ. 8)`])),
  it_book: 'Առարկա՝ գիրք', it_thermo: 'Առարկա՝ ջերմաչափ', it_gloves: 'Առարկա՝ ձեռնոցներ', it_cup: 'Առարկա՝ բաժակ', it_folder: 'Առարկա՝ թղթապանակ',
  it_torch: 'Լապտեր (մակ. 4)', it_bandage: 'Վիրակապ (մակ. 8)'};

// ---------- current layout (live bindings: importers always see the applied one) ----------
export let MAP = MAP0, MW = MAP0[0].length, MH = MAP0.length, LABELS = DEFAULT_LAYOUT.labels;
let FURN = DEFAULT_LAYOUT.furn, PINS = DEFAULT_LAYOUT.pins;

const clone = o => JSON.parse(JSON.stringify(o));

// Check a layout against what the story needs; returns {ok, problems[], fixed} where `fixed` has
// every missing piece of furniture and pin put back from the default.
export function checkLayout(L) {
  const problems = [];
  if (!L || !Array.isArray(L.map) || !L.map.length) return {ok: false, problems: ['Քարտեզը դատարկ է'], fixed: clone(DEFAULT_LAYOUT)};
  const fixed = clone(L);
  fixed.labels = fixed.labels || [];
  fixed.furn = (fixed.furn || []).filter(o => o && KINDS[o.k]);
  fixed.pins = fixed.pins || {};
  const w = Math.max(...fixed.map.map(r => r.length));
  fixed.map = fixed.map.map(r => r.padEnd(w, '#'));
  const all = fixed.map.join('');
  for (const d of STORY_DOORS) if (!all.includes(d)) problems.push('Չկա՝ ' + DOORS[d]);
  for (const id of Object.keys(STORY_FURN)) if (!fixed.furn.some(o => o.id === id)) {
    problems.push('Չկա՝ ' + STORY_FURN[id]);
    fixed.furn.push(clone(DEFAULT_LAYOUT.furn.find(o => o.id === id)));
  }
  for (const id of Object.keys(DEFAULT_LAYOUT.pins)) if (!fixed.pins[id]) { problems.push('Չկա նշիչ՝ ' + PIN_NAMES[id]); fixed.pins[id] = DEFAULT_LAYOUT.pins[id]; }
  const doorsOk = STORY_DOORS.every(d => all.includes(d));
  return {ok: !problems.length, doorsOk, problems, fixed};
}

// Make a layout current. Missing story pieces are restored; a plan without the story doors
// falls back to the default hospital (the levels could not be played otherwise).
export let FLOOR_NO = 1;          // 1: the first part's hospital; 2: the second floor (part2.json)
export function applyLayout(L) {
  let use = DEFAULT_LAYOUT;
  if (L && L.plan === 'part2') {   // a new floor: no story checks; players start at the first lift
    const pins = {...(L.pins || {})};
    if (!pins.spawn) { const f = L.map.findIndex(r => r.includes('f')); pins.spawn = f >= 0 ? [L.map[f].indexOf('f') + 1.4, f + .7] : [1.5, 1.7]; }
    MAP = L.map; MH = MAP.length; MW = MAP[0].length; LABELS = L.labels || []; FURN = L.furn || []; PINS = pins; FLOOR_NO = 2;
    return;
  }
  if (L) {
    const c = checkLayout(L);
    if (c.doorsOk) use = c.fixed;
    if (c.problems.length) console.warn('Layout problems:', c.problems, c.doorsOk ? '(fixed)' : '(using the default hospital)');
  }
  MAP = use.map; MH = MAP.length; MW = MAP[0].length; LABELS = use.labels; FURN = use.furn; PINS = use.pins;
}

// Load the layout for the game: ?layout=local (editor preview) > layout/hospital.json > default
export async function loadLayout() {
  let L = null;
  // ?floor=2: the second floor (layout/part2.json), opened from the admin panel
  if (new URLSearchParams(location.search).get('floor') === '2') {
    try { const r = await fetch('layout/part2.json', {cache: 'no-cache'}); if (r.ok) L = await r.json(); } catch (e) { /* no file */ }
    if (L) { L.plan = 'part2'; return applyLayout(L); }
  }
  try {
    if (new URLSearchParams(location.search).get('layout') === 'local') L = JSON.parse(localStorage.getItem('k5_layout') || 'null');
  } catch (e) { /* no storage */ }
  if (!L) {
    try { const r = await fetch('layout/hospital.json', {cache: 'no-cache'}); if (r.ok) L = await r.json(); } catch (e) { /* no file */ }
  }
  applyLayout(L);
}

// ---------- geometry helpers ----------
export const footprint = o => (o.r || 0) % 2 ? {W: o.d || 1, D: o.w} : {W: o.w, D: o.d || 1};
export const facing = o => ((SEAT_KINDS[o.k] || 0) + (o.r || 0) * Math.PI / 2) % (Math.PI * 2);

// furniture for the current level state (the heavy wardrobe has been pushed aside after level 1)
// (the same array comes back until something changes, so callers can skip rebuilding)
let furnCache = {src: null, moved: null, list: null};
export function furn(S) {
  const moved = !!(S.lvl > 1 || S.f.moved);
  if (furnCache.src !== FURN || furnCache.moved !== moved)
    furnCache = {src: FURN, moved, list: FURN.map(o => o.id === 'ward' && moved ? {...o, x: o.x + 1} : o)};
  return furnCache.list;
}
export const furnById = (S, id) => furn(S).find(o => o.id === id) || null;
export const pin = id => PINS[id] || DEFAULT_LAYOUT.pins[id];
const wallAt = (x, y) => y < 0 || x < 0 || y >= MH || x >= MW || MAP[y][x] === '#';

// where a player stands to use a piece of furniture: just in front of it (or on it if it is against a wall)
export function front(S, id) {
  const o = typeof id === 'string' ? furnById(S, id) : id;
  if (!o) return null;
  const {W, D} = footprint(o), f = facing(o) + (SEAT_KINDS[o.k] === Math.PI ? Math.PI : 0);
  const dx = Math.round(Math.sin(f)), dz = Math.round(Math.cos(f));
  const cx = o.x + W / 2, cy = o.y + D / 2;
  const half = dz ? D / 2 : W / 2;
  let x = cx + dx * (half + .15), y = cy + dz * (half + .15);
  if (wallAt(Math.floor(x), Math.floor(y))) { x = cx + dx * (half - .3); y = cy + dz * (half - .3); }
  return {x, y, hx: cx, hy: cy};
}
// a seat on seating furniture: i-th tile, with the facing a sitter should have
export function seat(S, id, i = 0) {
  const o = typeof id === 'string' ? furnById(S, id) : id;
  if (!o) return null;
  const {W, D} = footprint(o), f = facing(o);
  const per = SEATS_PER_TILE[o.k] || 1, n = Math.max(W, D) * per, k = Math.min(i, n - 1), along = (k + .5) / per;
  return W >= D ? {x: o.x + along, y: o.y + .5, f} : {x: o.x + .5, y: o.y + along, f};
}
export const allSeats = S => furn(S).filter(o => o.k in SEAT_KINDS && !/^doc\d_/.test(o.id)).flatMap(o => {
  const {W, D} = footprint(o); return Array.from({length: Math.max(W, D) * (SEATS_PER_TILE[o.k] || 1)}, (_, i) => ({...seat(S, o, i), fid: o.id, i}));
});
export function doorTiles(ch) {
  const out = [];
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (MAP[y][x] === ch) out.push([x, y]);
  return out;
}
// the floor tile next to a door on the corridor side (where you stand to knock)
const OPEN_ROOMS = 'crhkse';
export function doorOutside(ch, prefer = '') {
  const [x, y] = doorTiles(ch)[0] || [0, 0];
  const n = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].filter(([a, b]) => !wallAt(a, b) && !isDoor(MAP[b][a]));
  const best = (prefer && n.find(([a, b]) => prefer.includes(MAP[b][a]))) || n.find(([a, b]) => OPEN_ROOMS.includes(MAP[b][a])) || n[0] || [x, y];
  return {x: best[0] + .5 + (x - best[0]) * .1, y: best[1] + .7, door: [x, y]};
}
export function roomBox(ch) {
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (MAP[y][x] === ch) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return x1 < 0 ? null : {x0, y0, x1: x1 + 1, y1: y1 + 1};
}
export const roomAt = (x, y) => { const r = MAP[Math.floor(y)]; return r ? r[Math.floor(x)] : '#'; };
// floor tiles of the given room types, for people to wander to
export function floorSpots(types) {
  const out = [];
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (types.includes(MAP[y][x])) out.push([x + .5, y + .7]);
  return out;
}

// The ambulance bay: an opening in the top outer wall, above the open floor nearest the reception,
// with the street outside. Purely a scene piece; the tile stays a wall for walking.
export function ambulanceBay() {
  const b = roomBox('r');
  if (!b) return null;
  const cx = (b.x0 + b.x1) / 2, open = (x, y) => y >= 0 && y < MH && x >= 0 && x < MW && OPEN_ROOMS.includes(MAP[y][x]);
  let best = null;
  for (let x = 2; x < MW - 2; x++)
    if (MAP[0][x] === '#' && MAP[0][x - 1] === '#' && MAP[0][x + 1] === '#' && open(x, 1) && open(x - 1, 1) && open(x + 1, 1))
      if (!best || Math.abs(x + .5 - cx) < Math.abs(best + .5 - cx)) best = x;
  return best == null ? null : {x: best, y: 0};
}
