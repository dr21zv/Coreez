#!/usr/bin/env python3
"""Cut a long recording into line files using ElevenLabs speech-to-text word timestamps.

Usage: ELEVENLABS_API_KEY=... python3 tools/align-voice.py voice/src/narrator_110-144.mp3 110 144
The recording says the lines in order. Words from STT are aligned to the line texts letter by letter
(global alignment), each cut goes at the longest pause between one line's last word and the next line's first.
Writes voice/<id>.mp3 (64 kbps mono, silence trimmed). STT result is cached next to the source as .stt.json.
"""
import json, os, re, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src, a, b = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
ids = [f'{i:03d}' for i in range(a, b + 1)]
L = json.load(open(os.path.join(ROOT, 'voice', 'lines.json'), encoding='utf-8'))
cache = os.path.splitext(src)[0] + '.stt.json'
if not os.path.exists(cache):
    subprocess.run(['curl', '-sS', '-f', '-X', 'POST', 'https://api.elevenlabs.io/v1/speech-to-text',
                    '-H', 'xi-api-key: ' + os.environ['ELEVENLABS_API_KEY'], '-F', 'file=@' + src,
                    '-F', 'model_id=scribe_v1', '-F', 'language_code=hye', '-F', 'timestamps_granularity=word',
                    '-o', cache], check=True)
def norm(s): return re.sub(r'[^ա-ֆ]','',s.lower().replace('և','եվ'))
words=[w for w in json.load(open(cache))['words'] if w['type']=='word']
sc=[];sw=[]
for k,w in enumerate(words):
    for c in norm(w["text"]): sc.append(c); sw.append(k)
tgt=[];tl=[]
for k,i in enumerate(ids):
    for c in norm(L[i]['text']): tgt.append(c); tl.append(k)
n,m=len(tgt),len(sc)
G=-1
# DP global alignment, score match 2 mismatch -1 gap -1; store back pointers
prev=[j*G for j in range(m+1)]; back=[]
for i in range(1,n+1):
    cur=[i*G]+[0]*m; bk=bytearray(m+1); bk[0]=1; ti=tgt[i-1]
    for j in range(1,m+1):
        d=prev[j-1]+(2 if ti==sc[j-1] else -1); u=prev[j]+G; l=cur[j-1]+G
        if d>=u and d>=l: cur[j]=d
        elif u>=l: cur[j]=u; bk[j]=1
        else: cur[j]=l; bk[j]=2
    back.append(bk); prev=cur
# traceback: map each tgt char -> src index (or None)
i,j=n,m; amap=[None]*n
while i>0 and j>0:
    k=back[i-1][j]
    if k==0: amap[i-1]=j-1; i-=1; j-=1
    elif k==1: i-=1
    else: j-=1
first={};last={}
for t,s in enumerate(amap):
    if s is None: continue
    k=tl[t]; first.setdefault(k,sw[s]); last[k]=sw[s]
out=[]
for k,i in enumerate(ids):
    out.append({'id':i,'w0':first.get(k),'w1':last.get(k)})
bad=False
for k in range(len(ids)-1):
    e=out[k]['w1']; s=out[k+1]['w0']
    if e is None or s is None or s<=e: print('PROBLEM',ids[k],ids[k+1],e,s); bad=True
# boundary: longest pause between consecutive words from line k's last aligned word to line k+1's first
for k in range(len(out)-1):
    e=out[k]['w1']; s_=out[k+1]['w0']
    best=max(range(e,s_), key=lambda q: words[q+1]['start']-words[q]['end'])
    out[k]['w1']=best; out[k+1]['w0']=best+1
for o in out:
    o['text']=' '.join(w['text'] for w in words[o['w0']:o['w1']+1]); o['t0']=words[o['w0']]['start']; o['t1']=words[o['w1']]['end']
# cut points: midpoint of gap between line k end and k+1 start
for k in range(len(out)-1):
    c=(out[k]['t1']+out[k+1]['t0'])/2; out[k]['cut_after']=c; out[k]['gap']=out[k+1]['t0']-out[k]['t1']
for o in out:
    print(o['id'], '%.2f-%.2f' % (o['t0'], o['t1']), '|', o['text'])
dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src]))
bounds = [0.0] + [c['cut_after'] for c in out[:-1]] + [dur]
for k, c in enumerate(out):
    subprocess.run(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-ss', f'{bounds[k]:.3f}', '-to', f'{bounds[k+1]:.3f}', '-i', src,
        '-af', 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.12,apad=pad_dur=0.1,areverse',
        '-ac', '1', '-b:a', '64k', '-map_metadata', '-1', os.path.join(ROOT, 'voice', c['id'] + '.mp3')], check=True)
