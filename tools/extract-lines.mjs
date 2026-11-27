// Collects the game's spoken/read lines into voice/lines.json (keeps recordings already listed there)
// and writes voice/SCRIPT.md, a numbered script grouped by speaker for recording.
// Usage: node tools/extract-lines.mjs
import fs from 'fs';
import path from 'path';
import {fileURLToPath, pathToFileURL} from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const ARM = /[Ա-֏]/;
const lines = [];   // {who, text}
const add = (who, text) => {
  if (typeof text !== 'string') return;
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length < 8 || !ARM.test(t) || /^[«]?[^ ]+[»]?$/.test(t)) return;
  if (!lines.some(l => l.text === t)) lines.push({who, text: t});
};

// ---- a tiny JS scanner: string literals and call arguments ----
function strings(src) {           // plain '...' and "..." literals (template strings are skipped)
  const out = [];
  for (let i = 0; i < src.length; i++) {
    const q = src[i];
    if (q === '`') { i++; while (i < src.length && src[i] !== '`') { if (src[i] === '\\') i++; i++; } continue; }
    if (q !== "'" && q !== '"') continue;
    let s = '', j = i + 1;
    for (; j < src.length && src[j] !== q; j++) { if (src[j] === '\\') { j++; s += src[j] === 'n' ? '\n' : src[j]; } else s += src[j]; }
    out.push({s, start: i, end: j}); i = j;
  }
  return out;
}
function callArgs(src, at) {     // src[at] is '(' -> array of argument source strings
  const args = []; let depth = 0, cur = '', i = at + 1;
  for (; i < src.length; i++) {
    const c = src[i];
    if (c === "'" || c === '"' || c === '`') { let j = i + 1; while (j < src.length && src[j] !== c) { if (src[j] === '\\') j++; j++; } cur += src.slice(i, j + 1); i = j; continue; }
    if ('([{'.includes(c)) depth++;
    if (')]}'.includes(c)) { if (depth === 0) break; depth--; }
    if (c === ',' && depth === 0) { args.push(cur); cur = ''; continue; }
    cur += c;
  }
  args.push(cur);
  return args.map(a => a.trim());
}
const lit = a => { const m = a.match(/^'([^']*)'$|^"([^"]*)"$/); return m ? (m[1] ?? m[2]) : null; };
function speakerOf(a) {
  const l = lit(a); if (l) return l;
  if (/d\.n/.test(a)) return 'Բժիշկ';
  if (/\b(pt|p\[0\]|cs\.pt|c\.pt)\b|\bn\b/.test(a)) return 'Հիվանդ';
  return 'Պատմող';
}
function scanCalls(src, fn, cb) {
  const re = new RegExp('\\b' + fn + '\\(', 'g');
  let m;
  while ((m = re.exec(src))) { if (/[\w.]/.test(src[m.index - 1] || '')) continue; cb(callArgs(src, m.index + fn.length)); }
}

// ---- game.js ----
const game = read('js/game.js');
for (const fn of ['say', 'note', 'ask']) scanCalls(game, fn, a => { if (a.length < 2) return; const who = speakerOf(a[0]); for (const s of strings(a[1])) add(who, s.s); });
scanCalls(game, 'flav', a => { if (a.length < 5) return; const name = lit(a[3]) || 'Առարկա'; for (const s of strings(a[4])) add('Պատմող · ' + name, s.s); });

// ---- data.js, staff.js ----
const data = await import(pathToFileURL(path.join(root, 'js/data.js')).href);
data.LV.forEach((l, i) => { if (l) { add('Պատմող', l.intro); add('Պատմող', l.clue); } });
for (const c of Object.values(data.CASES)) { add(c.pt, c.cc); add(c.pt, c.ok); }
data.TRI.forEach(t => add(t[0], t[1]));
data.AMBL.forEach(t => add('Այցելու', t));
data.STAFFL.forEach(t => add('Աշխատակից', t));
const staff = read('js/staff.js');
for (const s of strings(staff)) if (/[։…՞!?]/.test(s.s)) add('Աշխատակից', s.s);   // sentences only, not names

// ---- group for recording: characters each get a group, patients share one, everything else is the narrator ----
const CHARS = {'Անահիտ, բուժքույր': 'Բուժքույր Անահիտ', 'Արամ, սանիտար': 'Սանիտար Արամ', 'Հրաչյա, պահակ': 'Պահակ Հրաչյա', 'Տիգրան, 19 տ.': 'Տիգրան (հիվանդ, 19 տ.)',
  'Տիգրան': 'Տիգրան (հիվանդ, 19 տ.)', 'Լիլիթ, բուժքույր': 'Բուժքույր Լիլիթ', 'Բժիշկ': 'Բժիշկներ', 'Այցելու': 'Այցելուներ', 'Աշխատակից': 'Բժիշկներ և բուժքույրեր (ֆոնային)'};
for (const l of lines) {
  if (CHARS[l.who]) l.group = CHARS[l.who];
  else if (/\d+ տ\.$/.test(l.who) || l.who === 'Հիվանդ') { l.group = 'Հիվանդներ'; l.sub = l.who; }
  else if (l.who === 'Պատմող') l.group = 'Պատմող · մակարդակներ';
  else { l.group = 'Պատմող · առարկաներ և արդյունքներ'; l.sub = l.who.replace(/^Պատմող · /, ''); }
}
const ORDER = ['Պատմող · մակարդակներ', 'Բուժքույր Անահիտ', 'Սանիտար Արամ', 'Պահակ Հրաչյա', 'Տիգրան (հիվանդ, 19 տ.)', 'Բժիշկներ', 'Հիվանդներ', 'Բուժքույր Լիլիթ', 'Այցելուներ',
  'Բժիշկներ և բուժքույրեր (ֆոնային)', 'Պատմող · առարկաներ և արդյունքներ'];
const order = ORDER.filter(g => lines.some(l => l.group === g));
const groupOf = l => l.group;
const sorted = order.flatMap(g => lines.filter(l => groupOf(l) === g));
const file = path.join(root, 'voice/lines.json');
let old = {};
try { old = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { /* first run */ }
const oldByText = new Map(Object.entries(old).map(([id, l]) => [l.text, {id, ...l}]));
let next = Math.max(0, ...Object.keys(old).map(Number).filter(n => !isNaN(n))) + 1;
const out = {...old};
for (const l of sorted) {
  if (oldByText.has(l.text)) continue;
  const id = String(next++).padStart(3, '0');
  out[id] = {who: l.who, group: l.group, ...(l.sub ? {sub: l.sub} : {}), text: l.text};
}
fs.mkdirSync(path.join(root, 'voice'), {recursive: true});
fs.writeFileSync(file, JSON.stringify(out, null, 1) + '\n');

// ---- the script for recording ----
const ids = Object.keys(out).sort();
const groups = {};
for (const g of ORDER) for (const id of ids) if (out[id].group === g) (groups[g] = groups[g] || []).push(id);
for (const id of ids) if (!ORDER.includes(out[id].group)) (groups['Այլ'] = groups['Այլ'] || []).push(id);
let md = `# Մասնաշենք 5 · Ձայնագրության տեքստեր\n\nԸնդամենը **${ids.length} տող**, խմբավորված ըստ խոսողի։\n\n` +
  `**Ինչպես ձայնագրել.** ամեն տողը առանձին ֆայլ, անունը՝ տողի համարը (օրինակ՝ \`001.mp3\`, \`002.m4a\`)։ ` +
  `Ձևաչափը՝ mp3, m4a, wav կամ ogg։ Ուղարկեք ZIP-ով, կարելի է մաս-մաս։ Եթե տողում կան «չակերտներ», դրանք չեն կարդացվում։\n\n` +
  `Նշված ✅ տողերն արդեն ձայնագրված են։\n`;
for (const [g, list] of Object.entries(groups)) {
  md += `\n## ${g} (${list.length})\n\n`;
  for (const id of list) {
    const l = out[id], who = l.sub ? ` *(${l.sub})*` : '';
    md += `- **${id}**${l.file ? ' ✅' : ''}${who} ${l.text.replace(/\n/g, ' ')}\n`;
  }
}
fs.writeFileSync(path.join(root, 'voice/SCRIPT.md'), md);
console.log(ids.length, 'lines;', Object.keys(groups).length, 'speakers');
