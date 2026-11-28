// Voice-over: voice/lines.json lists every recorded line ({id: {who, text, file}}).
// When a dialog or caption shows a text that has a recording, it is played.
// Lines without "file" are not recorded yet and stay silent.
let byText = new Map(), list = [], cur = null;
let muted = false;
try { muted = localStorage.getItem('k5_mute') === '1'; } catch (e) { /* no storage */ }

export async function loadVoice() {
  try {
    const r = await fetch('voice/lines.json', {cache: 'no-cache'});
    if (!r.ok) return;
    const all = await r.json();
    list = Object.values(all).filter(l => l && l.file && l.text);
    byText = new Map(list.map(l => [l.text, l]));
  } catch (e) { /* no voice */ }
}

// the recordings for a text shown on screen, in reading order: the whole text if it was recorded as
// one line, otherwise every recorded line found inside it (a dialog can join several lines)
const clean = t => t.replace(/[«»]/g, '').replace(/\s+/g, ' ').trim();
function find(text) {
  if (!text || !list.length) return [];
  const t = clean(text);
  const whole = byText.get(text) || list.find(l => clean(l.text) === t);
  if (whole) return [whole];
  const hits = [];
  for (const l of list) {
    const lt = clean(l.text);
    if (lt.length < 8) continue;
    const at = t.indexOf(lt);
    if (at >= 0) hits.push({l, at, end: at + lt.length});
  }
  hits.sort((a, b) => a.at - b.at || b.end - a.end);
  const out = []; let pos = -1;
  for (const h of hits) if (h.at >= pos) { out.push(h.l); pos = h.end; }   // no overlaps
  return out;
}

export function speak(text, onEnd) {
  stop();
  const queue = muted ? [] : find(text);
  if (!queue.length) return false;
  const token = {};
  cur = token;
  const playNext = () => {
    if (cur !== token) return;                                  // stopped or replaced
    const l = queue.shift();
    if (!l) { cur = null; onEnd && onEnd(); return; }
    token.audio = new Audio('voice/' + l.file);
    token.audio.onended = playNext;
    token.audio.play().catch(() => { if (cur === token) cur = null; });
  };
  playNext();
  return true;
}
export function stop() { if (cur) { if (cur.audio) cur.audio.pause(); cur = null; } }
export const isMuted = () => muted;
export function setMuted(m) { muted = m; if (m) stop(); try { localStorage.setItem('k5_mute', m ? '1' : '0'); } catch (e) { /* no storage */ } }
export const hasVoice = () => list.length > 0;
