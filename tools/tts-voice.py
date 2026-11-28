#!/usr/bin/env python3
"""Generate voice lines with ElevenLabs text-to-speech.

Usage: ELEVENLABS_API_KEY=... python3 tools/tts-voice.py [group ...|id ...]   (default: every group in voice/REST-FILES.json)
Voices per group are below; a list alternates per speaker (the line's "who"). voice/tts-text.json holds the text to
speak where it differs from the shown text (numbers written as words). «» quotes are dropped.
Writes voice/<id>.mp3 and marks it in voice/lines.json. Existing files are skipped unless --force.
"""
import json, os, re, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V = {'Gaby': 'yqTu7PvIL2rV3ubtjNlx', 'Bella': 'hpp4J3VqNfWAUOO0d1Us', 'Sarah': 'EXAVITQu4vr4xnSDxMaL',
     'Chris': 'iP95p4xoKVk53GoZ742B', 'Bill': 'pqHfZKP75CvOlQylNhV4', 'Liam': 'TX3LPaxmHKxFdv7VOQHJ',
     'Brian': 'nPczCjzI2devNBz1zQrb', 'Lily': 'pFZP5JQG7iQjIQuC4Bku', 'Alice': 'Xb7hH8MSUJpSbSDYk0k2',
     'Roger': 'CwhRBWXzGAHq8TQ4Fs17', 'George': 'JBFqnCBsd6RMkjVDRZzb', 'Laura': 'FGY2WhTYpPnrIDTdsKH5',
     'Callum': 'N2lVS1w4EtoT3dr4eOWO', 'Eric': 'cjVigY5qzO86Huf0OWal', 'Matilda': 'XrExE9yKIg1WjnnlVkGX'}
GROUP_VOICES = {'narrator_levels': ['George'], 'triage': ['George'], 'anahit': ['Bella'], 'lilit': ['Sarah'],
                'aram': ['Chris'], 'hrachya': ['Bill'], 'tigran': ['Liam'], 'doctors': ['Brian'],
                'patients_women': ['Lily', 'Alice'], 'patients_men': ['Roger', 'George'],
                'visitors': ['Laura', 'Callum'], 'staff': ['Eric', 'Matilda']}
args = [a for a in sys.argv[1:] if a != '--force']; force = '--force' in sys.argv
R = json.load(open(os.path.join(ROOT, 'voice', 'REST-FILES.json'), encoding='utf-8'))
lines_path = os.path.join(ROOT, 'voice', 'lines.json')
L = json.load(open(lines_path, encoding='utf-8'))
spoken = json.load(open(os.path.join(ROOT, 'voice', 'tts-text.json'), encoding='utf-8'))
jobs = []                                                     # (id, voice name)
for g, v in R.items():
    names = GROUP_VOICES[g]; who = []
    for i in v['ids']:
        w = L[i].get('sub') or L[i]['who']
        if g in ('visitors', 'staff'): w = i                  # anonymous: alternate line by line
        if w not in who: who.append(w)
        jobs.append((i, names[who.index(w) % len(names)], g))
if args: jobs = [j for j in jobs if j[0] in args or j[2] in args]
for i, name, g in jobs:
    out = os.path.join(ROOT, 'voice', i + '.mp3')
    if os.path.exists(out) and not force: continue
    text = re.sub(r'[«»]', '', spoken.get(i, L[i]['text']))
    body = json.dumps({'text': text, 'model_id': 'eleven_v3'}, ensure_ascii=False)
    r = subprocess.run(['curl', '-sS', '-f', '-X', 'POST', f'https://api.elevenlabs.io/v1/text-to-speech/{V[name]}?output_format=mp3_44100_64',
                    '-H', 'xi-api-key: ' + os.environ['ELEVENLABS_API_KEY'], '-H', 'Content-Type: application/json',
                    '--data-binary', '@-', '-o', out], input=body.encode())
    if r.returncode:                                          # don't print the command: it holds the key
        if os.path.exists(out): os.remove(out)
        sys.exit(f'{i}: request failed (voice {name})')
    L[i]['file'] = i + '.mp3'
    json.dump(L, open(lines_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(i, g, name, text[:60], flush=True)
