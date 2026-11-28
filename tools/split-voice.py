#!/usr/bin/env python3
"""Cut one long recording into numbered line files.

Usage: python3 tools/split-voice.py recording.mp3 110 144   (a range)
       python3 tools/split-voice.py recording.mp3 018,019,021   (a list)
       python3 tools/split-voice.py anahit.mp3 anahit   (a file listed in voice/REST-FILES.json)
Reads the lines in order; the recording must say them in that order with a pause between.
Cuts go at pauses where each piece's length best fits its text length (longer pauses preferred).
Writes voice/110.mp3 ... voice/144.mp3 and marks them in voice/lines.json.
"""
import json, re, subprocess, sys, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = sys.argv[1]
if len(sys.argv) > 3:                                   # a range: 110 144
    ids = [f'{i:03d}' for i in range(int(sys.argv[2]), int(sys.argv[3]) + 1)]
elif ',' in sys.argv[2]:                                # a list: 018,019,021
    ids = [f'{int(x):03d}' for x in sys.argv[2].split(',')]
else:                                                   # a file name from voice/REST-FILES.json: anahit
    ids = json.load(open(os.path.join(ROOT, 'voice', 'REST-FILES.json'), encoding='utf-8'))[sys.argv[2]]['ids']
n = len(ids)

dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src]).decode())
log = subprocess.run(['ffmpeg', '-hide_banner', '-i', src, '-af', 'silencedetect=noise=-38dB:d=0.25', '-f', 'null', '-'],
                     capture_output=True, text=True).stderr
starts = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', log)]
ends = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', log)]
gaps = [(e - s, s, e) for s, e in zip(starts, ends) if s > 0.05 and e < dur - 0.05]   # inner pauses only
if len(gaps) < n - 1:
    sys.exit(f'Only {len(gaps) + 1} pieces found for {n} lines: the pauses between lines are too short.')
# Choose the n-1 cuts among the pauses so that each piece's length matches its text length
# (speech time grows with the number of letters), preferring longer pauses.
lines_path = os.path.join(ROOT, 'voice', 'lines.json')
lines = json.load(open(lines_path, encoding='utf-8'))
# how long a line takes to say: Armenian syllables (vowels), numbers and symbols read out as words,
# and a breath at each sentence end
VOW = set('աեէըիոօ')
def speech_units(t):
    t = t.replace('ու', 'ո').replace('եվ', 'ե')
    u = sum(1 for ch in t.lower() if ch in VOW)
    u += sum(2.2 * len(d) for d in re.findall(r'\d+', t))                 # digits are read as words
    u += 2.5 * len(re.findall(r'[×⁹/–+%°]', t))                            # "բազմապատկած", "նորմա", ...
    u += 2.0 * len(re.findall(r'\b[A-Z]{2,}\b', t))                       # CRP, ECG
    u += 1.8 * len(re.findall(r'[։?՞…!]', t))                               # pause at sentence ends
    return u + 1.5
chars = [speech_units(re.sub(r'[«»]', '', lines[i]['text'])) for i in ids]
total = sum(chars)
sp0 = ends[0] if starts and starts[0] <= 0.05 else 0.0
sp1 = starts[-1] if ends and ends[-1] >= dur - 0.05 else dur
expect, acc = [], 0
for c in chars[:-1]:
    acc += c; expect.append(sp0 + (sp1 - sp0) * acc / total)
mids = [((s + e) / 2, g) for g, s, e in gaps]
M, K, INF = len(mids), n - 1, float('inf')
sigma = max(1.0, (sp1 - sp0) / n * 0.35)
def cost(k, m):
    t, g = mids[m]
    return ((t - expect[k]) / sigma) ** 2 - 8.0 * g
best = [[INF] * M for _ in range(K)]; back = [[-1] * M for _ in range(K)]
for m in range(M): best[0][m] = cost(0, m)
for k in range(1, K):
    run, arg = INF, -1
    for m in range(M):
        if m - 1 >= 0 and best[k - 1][m - 1] < run: run, arg = best[k - 1][m - 1], m - 1
        if arg >= 0: best[k][m] = run + cost(k, m); back[k][m] = arg
m = min(range(M), key=lambda j: best[K - 1][j]); pick = []
for k in range(K - 1, -1, -1): pick.append(m); m = back[k][m]
pick.reverse()
cuts = [gaps[j] for j in pick]
worst = max(abs((cuts[k][1] + cuts[k][2]) / 2 - expect[k]) for k in range(K))
print('cuts at pauses of %.2f-%.2fs; largest drift from the expected place: %.1fs' % (min(c[0] for c in cuts), max(c[0] for c in cuts), worst))
bounds = [0.0] + [(s + e) / 2 for _, s, e in cuts] + [dur]
for k, i in enumerate(ids):
    a, b = bounds[k], bounds[k + 1]
    out = os.path.join(ROOT, 'voice', i + '.mp3')
    # trim leading/trailing silence of each piece, keep a short natural tail
    subprocess.run(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-ss', f'{a:.3f}', '-to', f'{b:.3f}', '-i', src,
                    '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,apad=pad_dur=0.15,areverse',
                    '-ac', '1', '-b:a', '64k', '-map_metadata', '-1', out], check=True)
    if i in lines:
        lines[i]['file'] = i + '.mp3'
    print(i, '%.1f-%.1fs (%4.1fs, %4.1f units, %.2fs/unit)' % (a, b, b - a, chars[k], (b - a) / chars[k]), (lines.get(i, {}).get('text', '?'))[:50])
json.dump(lines, open(lines_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
