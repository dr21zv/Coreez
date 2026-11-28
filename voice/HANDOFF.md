# Ձայներ · հաջորդ քայլերը (նոր սեսիայի համար)

## Կարգավիճակ (2026-11-28)
- `voice/lines.json`՝ 178 տող (`who`, `group`, `text`, ձայնագրվածների մոտ՝ `file`)։ Ձայնագրված է 78-ը.
  002, 003, 023, 029, 039–043 (առանձին ֆայլեր՝ ճիշտ են) և 110–178 (պատմող, կտրված երկու երկար ֆայլից)։
- **Խնդիր.** 110–178-ի մի մասը սխալ է կտրված (օգտատերը հաստատել է՝ օր. անալիզատորի և պրոֆեսորի աշխատասենյակի տողերը)։
  Կտրված էր առանց խոսքի ճանաչման՝ դադարներով և տեքստի երկարությամբ (`tools/split-voice.py`)։
- Բնօրինակները՝ `voice/src/narrator_110-144.mp3`, `voice/src/narrator_145-178.mp3` (տողերը հերթով են, առանց համարների),
  և առանձին ձայնագրությունները `voice/src/0xx.mp3` (128 kbps)։
- ElevenLabs բանալին՝ միջավայրի փոփոխական `ELEVENLABS_API_KEY` (Coreez միջավայր, հոսթը՝ api.elevenlabs.io)։ Օգտատերի պլանը՝ Free.

## Անելիք 1. ճշգրիտ կտրել 110–178-ը — ✅ արված (2026-11-28)
Կտրված է `tools/align-voice.py`-ով (STT-ի պատասխանը պահված է `voice/src/*.stt.json`)։ Կրկնակի STT ստուգման
տարբերությունները՝ `voice/src/verify-110-178.txt` (միայն թվերի/նշանների արտասանություն և ճանաչման մանր սխալներ.
159-ում և 171-ում «Կ»-ն ձայնագրության մեջ թույլ է հնչում)։

1. `POST https://api.elevenlabs.io/v1/speech-to-text` (header `xi-api-key`), multipart՝ `file`, `model_id=scribe_v1`,
   `language_code=hye`, `timestamps_granularity=word`։ Պատասխանում `words[]`՝ `text`, `start`, `end`։
2. Բառերը համադրել `lines.json`-ի 110–144 / 145–178 տեքստերի հետ (ճանաչումը կատարյալ չի լինի. համադրել fuzzy, օր.՝
   տառերի հաջորդականությամբ/DTW), գտնել ամեն տողի առաջին և վերջին բառը, կտրել դրանց միջև եղած դադարի մեջտեղում։
3. Կտրել ffmpeg-ով (ինչպես `tools/split-voice.py`-ում՝ silenceremove երկու կողմից, 64 kbps մոնո), գրել `voice/<id>.mp3`։
4. Ստուգել. յուրաքանչյուր կտորը կրկին ուղարկել STT և համեմատել տեքստի հետ. տարբերությունները ցույց տալ օգտատիրոջը։
5. `node tools/extract-lines.mjs` (թարմացնում է `voice/SCRIPT.md`-ի ✅-երը), commit, push։

## Անելիք 2 — կերպարների 79 տողը ✅ գեներացված (`tools/tts-voice.py`, eleven_v3, ձայները՝ սկրիպտում).
Պատմողի 23 տողը (narrator_levels + triage) ✅ գեներացված George-ով (Gaby-ն library ձայն է, Free պլանով API-ով արգելված է՝ 402)։ Բոլոր 180 տողն ունեն ձայն։

### Նախնական պլանը. մնացած 102 տողը (179–180-ը՝ բժշկի բանալու նոր տողերը, ավելացվել են extract-lines-ով, REST-FILES.json-ում դեռ չկան)
- Խմբերը և տողերի համարները՝ `voice/REST-FILES.json` (anahit, aram, hrachya, tigran, doctors, patients_women, patients_men,
  triage, lilit, visitors, staff, narrator_levels)։
- `GET /v1/voices`՝ ցույց տալ օգտատիրոջ ձայները, հարցնել, թե որ կերպարին որ ձայնը (պատմողի, բժիշկների ձայները արդեն
  օգտագործված են. կարելի է գտնել ըստ անվան կամ հարցնել)։
- Գեներացնել ամեն տողը առանձին՝ `POST /v1/text-to-speech/{voice_id}?output_format=mp3_44100_64`,
  `{"text": ..., "model_id": "eleven_v3"}` (v3-ը հայերեն գիտի)։ Տեքստից հանել «» չակերտները։ Թվերը, եթե սխալ կարդա,
  գրել բառերով միայն ձայնի համար։ Free պլանը ունի ամսական նիշերի սահման. նախ ստուգել `GET /v1/user/subscription`։
- Ավելացնել `"file"` lines.json-ում, `node tools/extract-lines.mjs`, ստուգել խաղում, commit, push։

## Ինչպես ստուգել խաղը
```bash
python3 -m http.server 8765        # ռեպոյի արմատից, ֆոնային
node tools/tests/playthrough.js     # բոլոր 8 մակարդակները (Playwright)
node tools/tests/reach-cabinets.js  # կաբինետների հասանելիություն (~10 րոպե)
```
`voice/check.html?from=110&to=144`՝ օգտատիրոջ համար լսելու էջ (GitHub Pages-ը դեռ միացված չէ, բացել ֆայլով)։
