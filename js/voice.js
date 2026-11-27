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

// find the recording for a text shown on screen: exact, or the longest recorded line inside it
// (dialogs often wrap a line, e.g. a patient's name above their complaint)
function find(text) {
  if (!text || !list.length) return null;
  const t = text.replace(/[«»]/g, '').trim();
  let hit = byText.get(text) || byText.get(t);
  if (hit) return hit;
  for (const l of list) if (l.text.length > 12 && t.includes(l.text.replace(/[«»]/g, '')) && (!hit || l.text.length > hit.text.length)) hit = l;
  return hit;
}

export function speak(text, onEnd) {
  stop();
  const l = muted ? null : find(text);
  if (!l) return false;
  cur = new Audio('voice/' + l.file);
  cur.onended = () => { cur = null; onEnd && onEnd(); };
  cur.play().catch(() => { cur = null; });
  return true;
}
export function stop() { if (cur) { cur.pause(); cur = null; } }
export const isMuted = () => muted;
export function setMuted(m) { muted = m; if (m) stop(); try { localStorage.setItem('k5_mute', m ? '1' : '0'); } catch (e) { /* no storage */ } }
export const hasVoice = () => list.length > 0;
