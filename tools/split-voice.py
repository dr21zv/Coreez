#!/usr/bin/env python3
"""Cut one long recording into numbered line files.

Usage: python3 tools/split-voice.py recording.mp3 110 144
Reads lines 110..144 in order; the recording must say them in that order with a pause between.
The N-1 longest pauses become the cut points, so short pauses inside a sentence are kept.
Writes voice/110.mp3 ... voice/144.mp3 and marks them in voice/lines.json.
"""
import json, re, subprocess, sys, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src, first, last = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
ids = [f'{i:03d}' for i in range(first, last + 1)]
n = len(ids)

dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src]).decode())
log = subprocess.run(['ffmpeg', '-hide_banner', '-i', src, '-af', 'silencedetect=noise=-38dB:d=0.25', '-f', 'null', '-'],
                     capture_output=True, text=True).stderr
starts = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', log)]
ends = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', log)]
gaps = [(e - s, s, e) for s, e in zip(starts, ends) if s > 0.05 and e < dur - 0.05]   # inner pauses only
if len(gaps) < n - 1:
    sys.exit(f'Only {len(gaps) + 1} pieces found for {n} lines: the pauses between lines are too short.')
cuts = sorted(gaps, reverse=True)[:n - 1]
cuts.sort(key=lambda g: g[1])
print('shortest pause used as a cut: %.2fs; longest pause not cut: %.2fs' %
      (min(c[0] for c in cuts), max([g[0] for g in gaps if g not in cuts] or [0])))

bounds = [0.0] + [(s + e) / 2 for _, s, e in cuts] + [dur]
lines_path = os.path.join(ROOT, 'voice', 'lines.json')
lines = json.load(open(lines_path, encoding='utf-8'))
for k, i in enumerate(ids):
    a, b = bounds[k], bounds[k + 1]
    out = os.path.join(ROOT, 'voice', i + '.mp3')
    # trim leading/trailing silence of each piece, keep a short natural tail
    subprocess.run(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-ss', f'{a:.3f}', '-to', f'{b:.3f}', '-i', src,
                    '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,apad=pad_dur=0.15,areverse',
                    '-ac', '1', '-b:a', '96k', out], check=True)
    if i in lines:
        lines[i]['file'] = i + '.mp3'
    print(i, '%.1f-%.1fs' % (a, b), (lines.get(i, {}).get('text', '?'))[:50])
json.dump(lines, open(lines_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
