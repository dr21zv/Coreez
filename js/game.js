// Game logic: levels, dialogs, inventory, input, multiplayer flow.
// Drawing is done by render3d.js.
import {CH,MAP,MW,MH,GATE,LV,CAP,furn,SIG_OK,SIG_BAD,ICOL,DOCS,CASES,AMBL,STAFFL,NPC,TRI,INJ} from './data.js';
import {iconURL} from './icons.js';
import {netBC,netPeer,ERR} from './net.js';
import {createRenderer} from './render3d.js';
import {loadModels,modelKeys,loadFurniture,ensureModel} from './models.js';
import {createStaff} from './staff.js';
import {createAmbulance} from './ambulance.js';
import {loadVoice,speak,stop as stopVoice,isMuted,setMuted} from './voice.js';
import {loadLayout,front,seat,pin,furnById,footprint,doorTiles,doorOutside,roomBox,roomAt,floorSpots,FLOOR_NO,KINDS} from './layout.js';
await loadLayout();   // the floor plan (layout/hospital.json if present) must be known before anything is built
const staff=createStaff((fx,fy,tx,ty)=>findPathFrom(fx,fy,tx,ty),()=>S,(x,y)=>solidAt(x,y));
const ambu=createAmbulance((fx,fy,tx,ty)=>findPathFrom(fx,fy,tx,ty),(x,y)=>solidAt(x,y),()=>S);

const $=id=>document.getElementById(id);
// ---------- map collision ----------
function doorOpen(ch){if(ch==='e')return false;if(GATE[S.lvl]===ch&&!S.f.key)return false;if(ch==='7')return S.lvl>2;if(ch==='1')return S.lvl>4||!!S.f.door1;if(ch==='2')return S.lvl>5||!!S.f.door2;return true}
let solidF=new Set(),solidSrc=null;
function solidAt(tx,ty){if(tx<0||ty<0||tx>=MW||ty>=MH)return true;const ch=MAP[ty][tx];if(ch==='#')return true;if(/[1-9e]/.test(ch)&&!doorOpen(ch))return true;return solidF.has(tx+','+ty)}
function blocked(x,y){const r=.26;for(const [px,py] of [[x-r,y-.28],[x+r,y-.28],[x-r,y],[x+r,y]])if(solidAt(Math.floor(px),Math.floor(py)))return true;return false}

// ---------- state ----------
let ik=0;
const WORLD=l=>{if(FLOOR_NO===2)return [];const w=[['Գիրք',...pin('it_book')],['Ջերմաչափ',...pin('it_thermo')],['Ձեռնոցներ',...pin('it_gloves')],['Բաժակ',...pin('it_cup')],['Թղթապանակ «Հաշվետվություն»',...pin('it_folder')]];if(l===4)w.push(['Լապտեր',...pin('it_torch')]);if(l===8)w.push(['Վիրակապ',...pin('it_bandage')]);return w.map(([n,x,y])=>({k:'w'+(ik++)+Math.random().toString(36).slice(2,6),n,x,y,h:null}))};
const fresh=l=>({lvl:l,f:{},items:WORLD(l),t:LV[l].time||null,done:false,fail:false,run:Math.random()});
let S=fresh(1),mode='solo',net=null,myId='me',inGame=false,lastRun=null,started=false;
const me={c:0,x:13.5,y:9,dir:1,mv:false,an:0,n:''};
let P={};
// things anyone can pick up and put down; the first to go when the bag is full
const JUNK=new Set(['Գիրք','Ջերմաչափ','Ձեռնոցներ','Բաժակ','Թղթապանակ «Հաշվետվություն»','Սուրճ']);
// a free floor spot at or next to (x, y): items never land inside furniture
function floorNear(x,y){const tx=Math.floor(x),ty=Math.floor(y);if(!solidAt(tx,ty))return [x,y];
  for(const [dx,dy] of [[0,1],[1,0],[-1,0],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]])if(!solidAt(tx+dx,ty+dy))return [tx+dx+.5,ty+dy+.5];return [x,y]}
function apply(p){
  if(p.reset){S=JSON.parse(JSON.stringify(p.reset));return}
  if(p.f)Object.assign(S.f,p.f);
  const by=p.by,cnt=id=>S.items.filter(i=>i.h===id).length,at=floorNear(...(p.at||[13,9]));
  if(p.rem)p.rem.forEach(n=>{const i=S.items.findIndex(i=>i.n===n&&i.h===by);if(i>=0)S.items.splice(i,1)});
  // what the story hands you always goes into the bag; if it is full, the least useful thing you carry goes on the floor
  if(p.add)p.add.forEach(n=>{if(cnt(by)>=CAP){const mineNow=S.items.filter(i=>i.h===by),out=mineNow.find(i=>JUNK.has(i.n))||mineNow[0];out.h=null;out.x=at[0];out.y=at[1]+.15;if(by===myId)toast('Պայուսակը լիքն էր. «'+out.n+'»-ը դրեցիր գետնին, որ «'+n+'»-ը տեղավորվի')}
    S.items.push({k:'q'+Math.random().toString(36).slice(2,9),n,x:at[0],y:at[1]+.2,h:by})});
  if(p.take){const i=S.items.find(i=>i.k===p.take);if(i&&i.h==null&&cnt(by)<CAP)i.h=by}
  if(p.drop){const i=S.items.find(i=>i.k===p.drop);if(i&&i.h===by){i.h=null;i.x=at[0];i.y=at[1]+.15}}
  if(p.give){const i=S.items.find(i=>i.k===p.give.k);if(i&&i.h===by){if(cnt(p.give.to)<CAP)i.h=p.give.to;else{i.h=null;i.x=at[0];i.y=at[1]+.15}}}
  if(p.dt&&S.t!=null)S.t=Math.max(1,S.t+p.dt);
  if(p.done)S.done=true;
  if(p.fail)S.fail=true;
}
function patch(p){p.by=myId;p.at=[+me.x.toFixed(2),+me.y.toFixed(2)];apply(p);if(mode==='client')net.send({k:'patch',p});else if(mode==='host')net.bcast({k:'state',S});afterState()}
const mine=()=>S.items.filter(i=>i.h===myId),has=x=>S.items.some(i=>i.h===myId&&i.n===x);

// ---------- dialogs ----------
// Dialogs: a speaker badge, the text, and either numbered choices or "tap anywhere to continue".
// Plain descriptions of things use note(): a caption that does not stop the game.
let dlgOpen=false,dlgNext=null;const dlg=$('dlg');
const spkColor=w=>{let h=0;for(const c of w)h=(h*31+c.charCodeAt(0))%360;return `hsl(${h} 38% 38%)`};
// Two looks, so a glance tells them apart: a person speaking (speech bubble, portrait, name and role)
// or the game commenting (dark case-file card with an icon: what you see, results, hints, choices).
const PEOPLE=new Set(['Տիգրան','Այցելու','Աշխատակից','Հիվանդ','Մայրիկ']);
const NARR_TEXT=new Set();               // person-named dialogs whose text is the narrator's (triage descriptions)
TRI.forEach(p=>NARR_TEXT.add(p[0]));
function kindOf(who){const b=who.split(/[,·]/)[0].trim();return !NARR_TEXT.has(who)&&(PEOPLE.has(b)||/^Դոկտոր /.test(b)||/, \d+ տ\./.test(who))?'say':'narr'}
const ICO={look:'<circle cx="10" cy="10" r="6"/><path d="M14.5 14.5 20 20"/>',
  lab:'<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/><path d="M7.5 15h9"/>',
  hint:'<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z"/>',
  med:'<path d="M6 3v6a5 5 0 0 0 10 0V3"/><circle cx="18" cy="15" r="2.5"/><path d="M11 14v2a5 5 0 0 0 7 1.5"/>',
  lock:'<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>'};
function narrIcon(who){const k=/Հուշում/.test(who)?'hint':/Արդյունք|Անալիզատոր/.test(who)?'lab':/Ախտորոշում|Բուժում/.test(who)?'med':/կողպեք|Կողպված|պահարան|Պահարան/.test(who)?'lock':who==='Մենյու'?'menu':'look';
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICO[k]}</svg>`}
function setSpeaker(root,av,whoEl,roleEl,who){
  const kind=kindOf(who),[name,...rest]=who.split(/,\s*/);
  root.classList.toggle('say',kind==='say');root.classList.toggle('narr',kind==='narr');
  if(kind==='say'){whoEl.textContent=name;roleEl.textContent=rest.join(', ');const col=spkColor(name.trim());
    av.textContent=(name.trim()[0]||'?').toUpperCase();av.style.background=col;root.style.setProperty('--spk',col)}
  else{whoEl.textContent=who;roleEl.textContent='';av.innerHTML=narrIcon(who);av.style.background='';root.style.removeProperty('--spk')}
  return kind;
}
function openD(who,text,opts,extra,onNext){
  hideCap();
  dlgOpen=true;dlg.hidden=false;
  const kind=setSpeaker(dlg,$('dAv'),$('dWho'),$('dRole'),who);
  $('dTag').textContent=kind==='say'?'Խոսում է':'Խաղի մեկնաբանություն';
  $('dTxt').textContent=kind==='say'?text.replace(/^«([\s\S]*)»$/,'$1'):text;
  const X=$('dX');X.innerHTML='';if(extra)extra(X);
  const O=$('dOpts');O.innerHTML='';
  opts.forEach((o,i)=>{const b=document.createElement('button');if(o.pri)b.className='pri';const n=document.createElement('span');n.className='num';n.textContent=i+1;b.append(n,o.t);b.onclick=o.fn;O.appendChild(b)});
  dlgNext=onNext||null;dlg.classList.toggle('tap',!!onNext);$('dMore').hidden=!onNext;
  speak(text);
  setTimeout(()=>{const f=dlg.querySelector('input')||(onNext?$('dMore'):dlg.querySelector('#dOpts button'));f&&f.focus()},30);
}
function closeD(){dlgOpen=false;dlg.hidden=true;dlgNext=null;stopVoice()}
function say(who,text,then){openD(who,text,[],null,()=>{closeD();then&&then()})}
function ask(who,text,opts,cb){openD(who,text,opts.map((t,i)=>({t,fn:()=>{closeD();cb(i)}})))}
const next=()=>{if(dlgNext)dlgNext()};
$('dMore').onclick=next;
dlg.addEventListener('click',e=>{if(dlgNext&&!e.target.closest('button,input'))next()});
// captions: who + what, fades by itself (or when the recording ends); tap to dismiss
let capT;
function note(who,text){
  const kind=setSpeaker($('cap'),$('cAv'),$('cWho'),$('cRole'),who);
  $('cTxt').textContent=kind==='say'?text.replace(/^«([\s\S]*)»$/,'$1'):text;$('cap').classList.add('on');clearTimeout(capT);
  const t=Math.max(3500,text.length*70);
  capT=setTimeout(hideCap,speak(text,()=>{clearTimeout(capT);capT=setTimeout(hideCap,900)})?t*3:t);
}
function hideCap(){clearTimeout(capT);$('cap').classList.remove('on')}
$('cap').onclick=hideCap;
function multi(who,text,opts,ok,cb){
  const sel=new Set();
  openD(who,text,[{t:'Անցկացնել',pri:1,fn:()=>{closeD();cb(sel.size===ok.length&&ok.every(i=>sel.has(i)))}},{t:'Փակել',fn:closeD}],X=>{
    opts.forEach((t,i)=>{const b=document.createElement('button');b.className='ck';b.textContent=t;b.setAttribute('aria-pressed','false');b.onclick=()=>{sel.has(i)?sel.delete(i):sel.add(i);b.setAttribute('aria-pressed',sel.has(i))};X.appendChild(b)});
  });
}
function keypad(who,text,code,cb){
  let inp;const go=()=>{const v=inp.value.trim();closeD();cb(v===code)};
  openD(who,text,[{t:'Բացել',pri:1,fn:go},{t:'Փակել',fn:closeD}],X=>{inp=document.createElement('input');inp.inputMode='numeric';inp.maxLength=4;inp.setAttribute('aria-label','Կոդ');inp.onkeydown=e=>{if(e.key==='Enter')go()};X.appendChild(inp)});
}
const svgSig=(d,r)=>`<svg viewBox="0 0 110 50" aria-hidden="true"><path d="${d}" transform="rotate(${r} 55 25)" fill="none" stroke="#1f2f6b" stroke-width="2.6" stroke-linecap="round"/></svg>`;
function sigPuzzle(cb){
  const rows=[['12.03',SIG_OK,-3],['14.03',SIG_BAD,2],['19.03',SIG_OK,4],['21.03',SIG_BAD,-2],['26.03',SIG_OK,1]],bad=[1,3],sel=new Set();
  openD('Ստորագրություններ','Վերևում դեղագործի իսկական ստորագրությունն է։ Նշիր մատյանի այն գրառումները, որոնց ստորագրությունը չի համընկնում։',
   [{t:'Ստուգել',pri:1,fn:()=>{closeD();cb(sel.size===2&&bad.every(i=>sel.has(i)))}},{t:'Փակել',fn:closeD}],X=>{
    X.insertAdjacentHTML('beforeend',`<div class="ref">Դեղագործի նմուշը${svgSig(SIG_OK,0)}</div><div class="sigs"></div>`);
    const G=X.querySelector('.sigs');
    rows.forEach(([d,p,r],i)=>{const b=document.createElement('button');b.className='ck';b.setAttribute('aria-pressed','false');b.innerHTML=`<span>Խմբաքանակ ${d}</span>${svgSig(p,r)}`;b.onclick=()=>{sel.has(i)?sel.delete(i):sel.add(i);b.setAttribute('aria-pressed',sel.has(i))};G.appendChild(b)});
  });
}
let toastT;function toast(t){const e=$('toast');e.textContent=t;e.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('on'),2600)}

// ---------- level content ----------
// the player sits in the doctor's chair while seeing the patient, and stands up when the dialogs end
function sitDoc(di){const c=seat(S,'doc'+di+'_chair');me.seat={x:c.x,y:c.y+.05,f:c.f,di};me.path=null;me.goal=null;me.dir=1}
// get up next to the chair, on the first free tile
function standUp(){const o=furnById(S,'doc'+me.seat.di+'_chair'),tx=o?o.x:Math.floor(me.x),ty=o?o.y:Math.floor(me.y);me.seat=null;
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]])if(!solidAt(tx+dx,ty+dy)){me.x=tx+dx+.5;me.y=ty+dy+.7;return}}
function consult(c,onOk){
  const seen=[],ord=c.dx.map((_,i)=>i).sort(()=>Math.random()-.5);
  const show=()=>{let txt=c.pt+'\n«'+c.cc+'»';seen.forEach(i=>txt+='\n• '+c.inv[i][0]+'՝ '+c.inv[i][1]);
    openD('Ընդունելություն · '+DOCS[c.doc].role,txt,[...c.inv.map((v,i)=>({t:v[0],fn:()=>{seen.push(i);show()},i})).filter(o=>!seen.includes(o.i)),{t:'Դնել ախտորոշում',pri:1,fn:diag},{t:'Վեր կենալ',fn:closeD}])};
  const diag=()=>ask('Ախտորոշում',c.pt+'\nԻ՞նչ ախտորոշում ես դնում։',ord.map(i=>c.dx[i]),k=>{if(ord[k]===0)say(c.pt.split(',')[0],c.ok,onOk);else{toast('Հիվանդը կասկածով է նայում… Ուշադիր նայիր տվյալներին');if(S.t!=null)patch({dt:-10});show()}});
  show();
}
let AMB=[],AMBSP=[];
// background people: visitors (simple figures, or 3D models with "role":"visitor")
// and hospital staff (3D models with "role":"staff" in models/models.json)
// background visitors (simple figures, or 3D models with "role":"visitor"); staff live in staff.js
function ambInit(){
  const vm=modelKeys('visitor');
  const ent=FLOOR_NO===2?(([x,y])=>({x,y}))(pin('spawn')):doorOutside('e','r');AMBSP=floorSpots(FLOOR_NO===2?'cs':'crhk');
  AMB=[0,1,2,3,4].map(i=>({id:'amb'+i,x:ent.x,y:ent.y,name:'Այցելու',lines:AMBL,
    look:vm.length?{model:vm[i%vm.length]}:{c:['#9cc3df','#e8c39e','#c9b6de','#a9d1c2','#f2b5a6'][i],h:['#2a1b12','#5b3a22','#1c1512','#8a8a8a','#3a2416'][i],long:i%2},
    path:null,wait:i*2.2+.5,line:AMBL[i]}));
  staff.init();ambu.reset();
}
function ambStep(dt){AMB.forEach(a=>{
  if(a.wait>0){a.wait-=dt;return}
  if(!a.path){const sp=AMBSP[Math.floor(Math.random()*AMBSP.length)];a.path=findPathFrom(a.x,a.y,sp[0],sp[1]);if(!a.path||!a.path.length){a.path=null;a.wait=1;return}}
  const [px,py]=a.path[0],dx=px-a.x,dy=py-a.y,d=Math.hypot(dx,dy),s=1.5*dt;
  if(d<s){a.x=px;a.y=py;a.path.shift();if(!a.path.length){a.path=null;a.wait=2+Math.random()*5;a.line=a.lines[Math.floor(Math.random()*a.lines.length)]}}else{a.x+=dx/d*s;a.y+=dy/d*s}
})}
function goal(){
  const f=S.f;switch(S.lvl){
  case 1:return 'Պարզիր, թե ինչ է պատահել պրոֆեսորին';
  case 2:{const n=TRI.filter((_,i)=>f['p'+i]).length;return n<8?`Տեսակավորիր հիվանդներին՝ ${n}/8`:'Բոլորը տեսակավորված են։ Իսկ հետո՞'}
  case 3:return 'Օգնիր Տիգրանին';
  case 4:return 'Մտիր արխիվ և գտիր, թե ինչ է թողել պրոֆեսորը';
  case 5:return 'Բուժիր պահակ Հրաչյային';
  case 6:return 'Պարզիր, թե ինչու հաբերը չեն օգնում';
  case 7:return 'Պարզիր, թե ով է ստորագրել կեղծ դեղերը';
  case 8:{const h=INJ.filter((_,i)=>f['h'+i]).length;return `Օգնիր տուժածներին՝ ${h}/6`} case 9:return 'Ազատ քայլիր 2-րդ հարկում և զննիր սարքերը';
  }return '';
}
function objective(){
  const f=S.f;
  if(GATE[S.lvl]&&!f.key){const d=DOCS[CASES[S.lvl].doc];return !f.cons?`Պետք եղած դուռը կողպված է։ Բանալին ${d.role.toLowerCase()}ի մոտ է (կաբինետներ՝ ամենաներքևում)։ Նստիր նրա տեղը և ախտորոշիր հիվանդին`:'Բանալին ձեռքիդ՝ բաց կողպված դուռը'}
  switch(S.lvl){
  case 1:return !f.moved?'Պրոֆեսորի աշխատասենյակում ինչ-որ բան թաքցված է ծանր պահարանի հետևում':'Վերցրու պահարանի հետևում թաքցված առարկան';
  case 2:{const n=TRI.filter((_,i)=>f['p'+i]).length;return n<8?`Տեսակավորիր հիվանդներին՝ ${n}/8`:'Վերցրու բանալի-քարտը բուժքույր Անահիտից'}
  case 3:return !f.ex?'Զննիր Տիգրանին (մահճակալի մոտ՝ աջ կողմում)':!f.lab?'Նմուշը ում պայուսակում է, նա թող տանի լաբորատորիա (ձախ սենյակ)':!f.dx?'Վերադարձիր Տիգրանի մոտ և ախտորոշիր':'Ընտրիր Տիգրանի բուժումը';
  case 4:return !f.door1?'Կոդի հուշումը պրոֆեսորի գրասեղանին է, պալատները՝ ընդունարանի տախտակին':!has('Լապտեր')?'Արխիվում մութ է։ Լապտեր կա պահեստում (ներքևում՝ աջ)':'Լապտերը ձեռքիդ՝ փնտրիր արխիվի պահարաններում';
  case 5:return !f.g1?'Խոսիր պահակ Հրաչյայի հետ':!f.g2?'Արյան նմուշը տար լաբորատորիա':!f.g3?'Ախտորոշիր Հրաչյային':!f.ask?'Պահարանի կոդը գիտի սանիտար Արամը (միջանցքում)':!f.phone?'Արամի հեռախոսը միջանցքի ծաղկամաններից մեկում է':!f.code?'Վերադարձրու հեռախոսը Արամին':!f.med?'Վերցրու հակաբիոտիկը դեղատան պահարանից':'Տուր հակաբիոտիկը Հրաչյային';
  case 6:return !f.pill?'Խոսիր Հրաչյայի հետ':!f.res?'Հաբերը ստուգիր լաբորատորիայում':'Պատմիր Անահիտին';
  case 7:return !f.log?'Գտիր դեղերի մատյանը դեղատան դարակներում':'Համեմատիր ստորագրությունները արխիվում';
  case 8:{const h=INJ.filter((_,i)=>f['h'+i]).length;return `Օգնիր տուժածներին՝ ${h}/6`} case 9:return 'Ռենտգեն, ՈՒՁՀ, մանկական բաժանմունք․ զննիր ամեն ինչ';
  }return '';
}
// ---------- the second floor (preview: walk around, look at the machines) ----------
const F2_LOOK={xray:'Ռենտգենի ապարատ։ Վահանակին գրված է՝ «Մի՛ մոտեցեք նկարահանման ժամանակ»։',ct:'Համակարգչային տոմոգրաֆ։ Մատյանում գիշերային միացումներ կան՝ առանց հիվանդի անվան…',
  mri:'ՄՌՏ ապարատ՝ ծածկված թաղանթով։ «Վերանորոգվում է»։ Իսկ ինչու՞ է կողքի վարդակը տաք…',lightbox:'Լուսային վահանակ։ Այստեղ կարդում են ռենտգենյան նկարները։',
  incub:'Կուվեզ։ Ջերմաստիճանը՝ 36,8 °C։ Նորածինը քնած է։',crib:'Մանկական մահճակալ։ Բարձին նկարված են արջուկներ։',scale:'Մանկական կշեռք։ Վերջին կշռումը՝ 12,4 կգ։',
  toys:'Խաղալիքների դարակ։ Մի քանի տառով խորանարդ պակասում է…',rug:'Գունավոր գորգ։ Վրան թափված են մատիտներ։',screens:'Տեսախցիկների էկրանները։ Ուրբաթվա 23:00-ի գրառումը բացակայում է…',
  conf:'Կոնֆերանս սեղան։ Վրան մնացել է օրակարգը՝ «Դեղերի մատակարարում»։',redlamp:'Կարմիր լամպ։ Մութ սենյակում ժապավեններ են մշակում։',server:'Սերվերի դարակ։ Լույսերը թարթում են։',
  panel:'Էլեկտրավահանակ։ Մի անջատիչ կպչուն ժապավենով է ամրացված՝ «ՉԱՆՋԱՏԵԼ»։',waste:'Թափոնների տարաներ։ Վրան գրված է՝ «Վտանգավոր թափոն»։ Բայց ինչու՞ են այսքան ծանր…',
  gown:'Պաշտպանիչ հագուստ և կապարե գոգնոց։',safe:'Սեյֆ։ Կողպված է։',medcab:'Դեղերի պահարան։ Ամպուլաներ, ներարկիչներ։',vitals:'Կենսական ցուցանիշների մոնիտոր։'};
function floor2Ents(E,st){
  furn(S).forEach(o=>{const t=F2_LOOK[o.k];if(t)st('f2'+o.id,o.id,0,KINDS[o.k],'Զննել',()=>note(KINDS[o.k],t))});
  AMB.forEach(a=>E.push({id:a.id,x:a.x,y:a.y,ty:'npc',look:a.look,name:a.name,verb:'Խոսել',mark:false,act:()=>note(a.name,'«'+a.line+'»')}));
  staff.ents().forEach(s=>E.push({...s,ty:'npc',verb:'Խոսել',mark:false,act:()=>note(s.name,'«'+s.line+'»')}));
}
function ents(){
  const f=S.f,l=S.lvl,E=[];
  const npc=(id,x,y,look,name,verb,act,mark)=>E.push({id,x,y,ty:'npc',look,name,verb,act,mark:!!mark});
  const item=(id,x,y,col,name,act)=>E.push({id,x,y,ty:'item',col,name,verb:'Վերցնել',act,mark:true});
  // st(id, x, y, …) or st(id, 'furnitureId', 0, …): the second form stands in front of that furniture
  const st=(id,x,y,name,verb,act,mark)=>{let hx,hy;if(typeof x==='string'){const a=front(S,x);if(!a)return;({x,y,hx,hy}=a)}E.push({id,x,y,hx,hy,ty:'st',name,verb,act,mark:!!mark})};
  const done=S.done;
  if(FLOOR_NO===2){floor2Ents(E,st);E.forEach(e=>{if(e.ty==='npc'&&e.name)PEOPLE.add(e.name)});return E}
  // Anahit always present
  const anaMark=(l===2&&TRI.every((_,i)=>f['p'+i])&&!f.card)||(l===6&&f.res&&!f.rep);
  npc('anahit',...pin('anahit'),NPC.nurse,'Անահիտ','Խոսել',()=>{
    if(has('Սուրճ')&&!S.done)return say('Անահիտ, բուժքույր','Սո՞ւրճ ինձ համար։ Ա՜խ, շնորհակալ եմ… Լավ, մի գաղտնիք ասեմ․ պրոֆեսորն ու Սարոյանը վերջերս շատ էին վիճում։',()=>patch({rem:['Սուրճ']}));
    if(l===2&&TRI.every((_,i)=>f['p'+i])&&!f.card)return say('Անահիտ, բուժքույր','Հիանալի տեսակավորում։ Ահա բանալի-քարտը, այն պետք կգա։',()=>patch({f:{card:1},add:['Բանալի-քարտ'],done:1}));
    if(l===6&&f.res&&!f.rep)return say('Անահիտ, բուժքույր','Կավի՞ճ… Ուրեմն հիվանդանոցում կեղծ դեղեր կան։ Պետք է պարզել՝ ով է դրանք բերում։',()=>patch({f:{rep:1},done:1}));
    say('Անահիտ, բուժքույր',done?'Լավ աշխատեցիք։':['Ես այստեղ եմ, բայց հերթը շատ է։ Փնտրեք, զննեք ամեն ինչ։','Պրոֆեսորը միշտ ասում էր՝ բժիշկը նախ նայում է, հետո մտածում։','Եթե խրվեք, մենյուի կողքին «Հուշում» կա։'][S.lvl%3]);
  },anaMark&&!done);
  // Aram always in corridor
  npc('aram',...pin('aram'),NPC.aram,'Արամ','Խոսել',()=>{
    if(l===5&&f.g3&&!f.ask)return say('Արամ, սանիտար','Պահարանի կոդը գիտեմ, բայց այն գրված էր հեռախոսիս մեջ, իսկ հեռախոսս կորել է։ Առավոտյան ծաղիկներ էի ջրում, հետո՝ չկա…',()=>patch({f:{ask:1}}));
    if(l===5&&has('Հեռախոս'))return say('Արամ, սանիտար','Իմ հեռախոսը։ Շնորհակալ եմ։ Պահարանի կոդը՝ 731։',()=>patch({f:{code:1},rem:['Հեռախոս']}));
    if(l===5&&f.code)return say('Արամ, սանիտար','Կոդը՝ 731։');
    say('Արամ, սանիտար',['Ես միշտ ինչ-որ բան եմ կորցնում…','Գիշերը միջանցքում քայլեր եմ լսել։ Վախենալու է։','Պրոֆեսորը լավ մարդ է։ Հուսով եմ՝ նրան ոչինչ չի պատահել։'][l%3]);
  },l===5&&((f.g3&&!f.ask)||(f.phone&&!f.code)));
  st('desk','desk',0,'Գրասեղան','Զննել',()=>say('Գրասեղան',l===4?'Պրոֆեսորի նոթատետրում գրված է՝ «Արխիվի կոդը՝ կարմիրների պալատները, աճման կարգով»։':l===1?'Թղթեր և սառած սուրճ։ Օրացույցում երեկվա օրը շրջանակի մեջ է առնված, կողքին գրված է «Ս.»։':'Թղթեր, դեղատոմսեր, սառած սուրճի բաժակ։'));
  st('board','board',0,'Տախտակ','Կարդալ',()=>say('Պալատների տախտակ',l<2||(l===2&&!f.card)?'Կարմիր հիվանդների պալատները կնշվեն այստեղ։':'Կարմիր հիվանդները տեղափոխվել են 2, 5 և 8 պալատներ։'),l===4&&!f.door1);
  if(l===1){
    if(!f.moved)st('ward','ward',0,'Պահարան','Հրել',()=>{
      if(f.moved)return;
      const tot=Object.keys(P).length,near=Object.values(P).filter(p=>Math.hypot(p.x-5.5,p.y-2.2)<1.9).length;
      if(mode==='solo'||tot<2||near>=2)say('Պահարան',tot>=2?'Միասին հրեցիք, և պահարանը տեղաշարժվեց։ Հետևում ինչ-որ բան կա…':'Ամբողջ ուժով հրեցիր, և պահարանը տեղաշարժվեց։ Հետևում ինչ-որ բան կա…',()=>patch({f:{moved:1}}));
      else toast('Պահարանը շատ ծանր է։ Կանչիր ընկերոջդ և հրեք միասին');
    },!f.moved);
    if(f.moved&&!f.dict)item('dict',...(w=>[w.x-.5,w.y+.7])(furnById(S,'ward')),'#3d3d3d','Ձայնագրիչ',()=>say('Ձայնագրիչ','Սեղմում ես կոճակը․\n«…Եթե ես անհետացել եմ, փնտրեք արխիվում։ Եվ մի՛ վստահեք Ս.-ին…»',()=>patch({f:{dict:1},add:['Ձայնագրիչ'],done:1})));
  }
  if(l===2)TRI.forEach((p,i)=>{if(f['p'+i])return;npc('p'+i,...pin('tri'+i),{c:NPC.pat[i%4],h:['#2a1b12','#5b3a22','#1c1512','#8a8a8a'][i%4]},p[0].split(',')[0],'Տեսակավորել',()=>
    ask(p[0],p[1]+'\nԻ՞նչ գույն ես տալիս։',['Կարմիր','Դեղին','Կանաչ'],k=>{
      if(k===p[2]){patch({f:{['p'+i]:1}});toast(p[2]===0?`${p[0].split(',')[0]}-ին տեղափոխում են ${p[3]} պալատ`:'Ճիշտ է')}
      else{patch({dt:-10});toast('Սխալ գույն է, −10 վայրկյան')}}),true)});
  if(l===3){
    npc('tig',...(b=>b?[b.x+.6,b.y+.3]:[17.6,10.3])(furnById(S,'bed')),{c:NPC.pat[0],h:'#2a1b12',lie:1},'Տիգրան','Զննել',()=>{
      if(!f.ex)return say('Տիգրան, 19 տ.','«Շատ ծարավ եմ, անընդհատ զուգարան եմ գնում…»\nՇնչում է խոր ու աղմկոտ, բերանից ացետոնի հոտ է գալիս։ Արյան և մեզի նմուշ վերցրիր։',()=>patch({f:{ex:1},add:['Տիգրանի նմուշ']}));
      if(!f.lab)return toast('Տիգրանը սպասում է։ Առանց անալիզների պատասխանը պարզ չէ');
      if(!f.dx)return ask('Ախտորոշում','Գլյուկոզ՝ 28 մմոլ/լ, մեզում կետոններ +++, ծարավ, ացետոնի հոտ, խոր շնչառություն։ Ի՞նչ ախտորոշում ես դնում։',['Դիաբետիկ կետոացիդոզ','Հիպոգլիկեմիա','Թոքաբորբ','Սննդային թունավորում'],k=>{if(k===0){patch({f:{dx:1}});toast('Ճիշտ է։ Հիմա ընտրիր բուժումը')}else{patch({dt:-10});toast('Ոչ։ Նայիր գլյուկոզին և կետոններին, −10 վ')}});
      if(!f.tx)return ask('Բուժում','Ի՞նչ ես անում առաջինը։',['Կաթիլային 0,9% NaCl և ինսուլին','Գլյուկոզ 40% ներերակային','Հակաբիոտիկ','Ցավազրկող'],k=>{if(k===0)say('Տիգրան','Մի քանի ժամից Տիգրանի վիճակը լավանում է։ Իսկ մահճակալի տակ ընկած է պրոֆեսորի օրագրի մի էջ…',()=>patch({f:{tx:1},add:['Օրագրի էջ 1'],done:1}));else{patch({dt:-15});toast(k===1?'Վտանգավոր է․ գլյուկոզն արդեն շատ բարձր է, −15 վ':'Սա չի օգնի, −15 վ')}});
    },!f.ex||(f.lab&&!f.tx));
  }
  if(l===4){
    if(!f.door1)st('kpad',doorOutside('1').x,doorOutside('1').y,'Արխիվի կողպեք','Մուտքագրել կոդը',()=>keypad('Արխիվի կողպեք','Թվային կողպեք։ Մուտքագրիր 3 թվանշան։','258',ok=>{if(ok){patch({f:{door1:1}});toast('Դուռը բացվեց')}else toast('Սխալ կոդ է')}),true);
    else [[22,'Հին ռենտգենյան նկարներ։'],[23,'2019 թվականի հաշվետվություններ։'],[25,null],[26,'Դատարկ է, միայն փոշի։']].forEach(([x,t])=>st('cab'+x,'cab'+x,0,'Պահարան','Փնտրել',()=>{
      if(!has('Լապտեր'))return say('Պահարան','Արխիվում մութ է, լույսը չի վառվում։ Ոչինչ չի երևում…');
      if(t)return say('Պահարան',t);
      if(!f.folder)say('Պահարան','Գտար պրոֆեսորի թղթապանակը։ Ներսում ցուցակ է՝ «Չլավացող հիվանդներ», 11 անուն, և նշում՝ «դեղերը չեն աշխատում»։',()=>patch({f:{folder:1},add:['Թղթապանակ'],done:1}));
    },!f.folder));
  }
  if(l===5||l===6){
    npc('guard',...pin('guard'),NPC.guard,'Հրաչյա','Խոսել',()=>{
      if(l===6){if(!f.pill)return say('Հրաչյա, պահակ','Մի օր է՝ խմում եմ ձեր հակաբիոտիկը, բայց ավելի վատ եմ։ Ահա հաբերը, նայեք, ինչ-որ բան այն չէ։',()=>patch({f:{pill:1},add:['Հաբեր']}));return say('Հրաչյա, պահակ','Խը՛, խը՛… Գտա՞ք, ինչն է պատճառը։')}
      if(!f.g1)return say('Հրաչյա, պահակ','Խը՛, խը՛… Երեք օր է հազում եմ, ջերմությունս 39 է, շնչելիս կողքս ցավում է։ Արյան նմուշ վերցրիր։',()=>patch({f:{g1:1},add:['Հրաչյայի նմուշ']}));
      if(!f.g2)return toast('Պետք է իմանալ, թե ինչ ցույց կտա արյունը');
      if(!f.g3)return ask('Ախտորոշում','Լեյկոցիտներ՝ 15×10⁹/լ, CRP՝ 96 մգ/լ, ջերմություն, հազ, շնչելիս կողքի ցավ։',['Թոքաբորբ','Գրիպ','Սրտամկանի ինֆարկտ','Գաստրիտ'],k=>{if(k===0)say('Հրաչյա, պահակ','Թոքաբո՞րբ… Լավ։ Ահա դեղատան բանալին։ Բայց հակաբիոտիկները կողպված պահարանում են, կոդը գիտի սանիտար Արամը։',()=>patch({f:{g3:1,door2:1}}));else toast('Ոչ։ Նայիր լեյկոցիտներին և CRP-ին')});
      if(has('Հակաբիոտիկ'))return say('Հրաչյա, պահակ','Շնորհակալություն, բժիշկներ։ Ի դեպ, գիշերները ծառայողական մուտքի մոտ մեքենաներ են կանգնում։ Տարօրինակ է…',()=>patch({rem:['Հակաբիոտիկ'],done:1}));
      toast('Խը՛, խը՛…');
    },l===5?(!f.g1||(f.g2&&!f.g3)||has('Հակաբիոտիկ')):!f.pill);
  }
  if(l===5){
    if(f.door2)st('safe','safe',0,'Պահարան','Մուտքագրել կոդը',()=>{if(f.med)return toast('Պահարանը դատարկ է');keypad('Դեղերի պահարան','Մուտքագրիր 3 թվանշանով կոդը։','731',ok=>{if(ok){patch({f:{med:1},add:['Հակաբիոտիկ']});toast('Վերցրիր հակաբիոտիկը')}else toast('Սխալ կոդ է')})},f.code&&!f.med);
  }
  if(l===7){
    [[22,'Վիրակապեր և բինտեր։'],[24,null],[26,'Վիտամինների տուփեր։']].forEach(([x,t])=>st('sh'+x,'sh'+x,0,'Դարակ','Փնտրել',()=>{if(t)return say('Դարակ',t);if(!f.log)say('Դարակ','Գտար դեղերի տրման մատյանը։',()=>patch({f:{log:1},add:['Մատյան']}))},!f.log));
    st('sigs','cab23',0,'Ստորագրությունների արխիվ','Համեմատել',()=>{
      if(!has('Մատյան'))return say('Արխիվ',f.log?'Համեմատելու համար մատյանը պետք է քո ձեռքում լինի։':'Այստեղ աշխատակիցների ստորագրությունների նմուշներն են։ Համեմատելու համար նախ գտիր մատյանը։');
      if(!f.sig)sigPuzzle(ok=>{if(ok)say('Հետք','Կեղծ խմբաքանակները ստորագրված են «Ս.»-ով, ոչ թե դեղագործի կողմից։ Մատյանի մեջ դրված էր պրոֆեսորի օրագրի 2-րդ էջը։',()=>patch({f:{sig:1},add:['Օրագրի էջ 2'],done:1}));else toast('Ոչ ճիշտ։ Համեմատիր ստորագրությունների ձևը')});
    },f.log&&!f.sig);
  }
  if(l===8){
    INJ.forEach(([n,need],i)=>{if(f['h'+i])return;const lab=need==='lab';
      npc('i'+i,...pin('inj'+i),{c:NPC.pat[(i+1)%4],h:['#1c1512','#5b3a22','#2a1b12'][i%3],hurt:1},n,f['s'+i]?'Օգնել':'Զննել',()=>{
        if(!f['s'+i])return say(n,lab?'Շատ արյուն եմ կորցրել։ Պետք է որոշել արյան խումբը։ Վերցրու նմուշս։':`Ինձ շտապ պետք է ${need==='Ցավազրկող'?'ցավազրկող':'վիրակապ'}։`,()=>patch({f:{['s'+i]:1},add:lab?['Նմուշ '+(i+1)]:[]}));
        const want=lab?'Արդյունք '+(i+1):need;
        if(has(want)){const h=INJ.filter((_,j)=>f['h'+j]).length+1;patch({rem:[want],f:{['h'+i]:1},done:h>=6?1:0});toast(lab?'Արյան խումբը որոշված է, փոխներարկումը սկսվեց':'Օգնեցիր '+n+'-ին')}
        else toast(lab?'Նմուշը տար լաբորատորիա':`Բեր ${need.toLowerCase()} դեղատնից`);
      },!f['s'+i]||has(lab?'Արդյունք '+(i+1):need));});
    [[22,'Ցավազրկող'],[24,'Վիրակապ']].forEach(([x,t])=>st('sh'+x,'sh'+x,0,'Դարակ՝ '+t.toLowerCase(),'Վերցնել',()=>{patch({add:[t]});toast('Վերցրիր՝ '+t.toLowerCase())}));
  }
  const flav=(id,x,y,name,txt)=>st(id,x,y,name,'Զննել',()=>note(name,txt));
  flav('coat','coat',0,'Վերարկու','Պրոֆեսորի վերարկուն է։ Ուրեմն նա շենքից դուրս չի եկել… Գրպանում՝ թուղթ «Ս. — ուրբաթ, 23:00»։');
  flav('bin','bin',0,'Աղբաման',l===1&&!f.moved?'Աղբամանում ճմրթված թուղթ կա՝ պրոֆեսորի ձեռագրով․ «Կարևորը թաքցրել եմ ծանր պահարանի հետևում»։':'Ճմրթված թղթեր և սուրճի բաժակներ։');
  flav('bench','bench',0,'Նստարան','Նստարան։ Տակին ինչ-որ մեկը մաստակ է կպցրել։');
  flav('poster','poster',0,'Պաստառ','Պաստառ՝ «Լվացե՛ք ձեռքերը»։ Անկյունում մատիտով գրված է՝ «7 3 …», մնացածը ջնջված է։');
  flav('ext','ext',0,'Կրակմարիչ','Կրակմարիչ։ Վերջին ստուգումը՝ 2025 թվական։');
  flav('plantA','plantA',0,'Ծաղկաման','Ծաղկաման։ Հողը թաց է, վերջերս ջրել են։');
  if(l===5&&f.ask&&!f.phone)st('plantB','plantB',0,'Ծաղկաման','Զննել',()=>say('Ծաղկաման','Տերևների մեջ ինչ-որ բան է փայլում… Արամի հեռախոսն է։',()=>patch({f:{phone:1},add:['Հեռախոս']})));
  else flav('plantB','plantB',0,'Ծաղկաման','Ծաղկաման։ Տերևների արանքում փոշի է։');
  flav('plantC','plantC',0,'Ծաղկաման','Արհեստական ծաղիկ է։');
  flav('fridge','fridge',0,'Սառնարան','Նմուշների սառնարան՝ +4 °C։ Ներսում արյան նմուշներ են՝ անուններով։');
  flav('micro','micro',0,'Մանրադիտակ','Մանրադիտակ։ Ապակու վրա արյան քսուք է, էրիթրոցիտները նորմալ են։');
  flav('shelfL','shelfL',0,'Լաբորատոր դարակ','Ռեակտիվներ, փորձանոթներ, ձեռնոցներ։');
  flav('chairs','chairs',0,'Աթոռներ','Սպասասրահի աթոռներ։ Մեկի վրա մոռացված թերթ կա։');
  flav('cooler','cooler',0,'Ջրի ապարատ','Ջրի ապարատ։ Բաժակները վերջացել են։');
  flav('counter','counter',0,'Ընդունարանի գրասեղան','Համակարգչում հիվանդների հերթն է։ Կողքին գրիչ կա՝ «Ս.» տառերով։');
  flav('crates','crates',0,'Արկղեր',S.lvl>=6?'Արկղերի վրա գրված է՝ «Ամոքսիցիլին, խմբաքանակ 14.03»։ Ամսաթիվը ինչ-որ տեղ արդեն տեսել ես…':'Դեղերի փակ արկղեր։');
  if(l!==3)flav('bed','bed',0,'Մահճակալ','Մաքուր մահճակալ։ Սավանը նոր է փոխված։');
  if(l!==4&&l!==7)[22,23,25,26].forEach(x=>flav('cab'+x,'cab'+x,0,'Արխիվային պահարան',S.lvl<4?'Կողպված է։':'Հին հիվանդության պատմություններ։'));
  if(l===7)[22,25,26].forEach(x=>flav('cab'+x,'cab'+x,0,'Արխիվային պահարան','Հին հիվանդության պատմություններ։'));
  if(l!==7&&l!==8)[22,24,26].forEach(x=>flav('sh'+x,'sh'+x,0,'Դարակ',S.lvl<6?'Դեղատան դարակ։':'Դեղերի տուփեր, վիրակապեր, վիտամիններ։'));
  if(l!==5)flav('safe','safe',0,'Պահարան','Կողպված պահարան։');
  S.items.forEach(i=>{if(i.h==null)item('it'+i.k,i.x,i.y,ICOL[i.n]||'#e8a93c',i.n,()=>{if(mine().length>=CAP)return toast('Պայուսակը լիքն է։ Մի բան դիր գետնին');patch({take:i.k});toast('Վերցրիր՝ '+i.n)})});
  flav('sofa','sofa',0,'Բազմոց','Փափուկ բազմոց։ Բարձի տակ կոնֆետի թղթեր են։');
  st('kitchen','kitchen',0,'Սրճեփ','Սուրճ պատրաստել',()=>{patch({add:['Սուրճ']});toast('Պատրաստեցիր սուրճ')});
  flav('lockers','lockers',0,'Պահարանիկներ','Աշխատակիցների պահարանիկներ։ Մեկի վրա գրված է «Ս. Սարոյան», այն կողպված է։ Մյուսում Արամի գլխարկն է։');
  flav('table','table',0,'Սեղան','Սեղանին օրաթերթ է՝ «Կեղծ դեղերի գործ հարևան հիվանդանոցում»։');
  flav('bench2','bench2',0,'Նստարան','Նստարան։ Ինչ-որ մեկը այստեղ գիշերել է՝ վերմակը դեռ այստեղ է։');
  flav('vend','vend',0,'Ավտոմատ','Շոկոլադի ավտոմատ։ Մետաղադրամ չունես։');
  flav('wheel','wheel',0,'Սայլակ','Հաշմանդամի սայլակ։ Անիվը ճռռում է։');
  if(!doorOpen('7')&&GATE[l]!=='7')flav('door7',doorOutside('7').x,doorOutside('7').y-.2,'Պահեստի դուռ','Կողպված է։ Վրան գրված է՝ «Մուտքը՝ բանալի-քարտով»։');
  flav('cratesW','cratesW',0,'Արկղեր','Հին սարքավորումներ, կոտրված լամպեր։');
  flav('stshelf','stshelf',0,'Պահեստի դարակներ','Բինտեր, ներարկիչներ, լամպեր։');
  flav('tank','tank',0,'Թթվածնի բալոն','Թթվածնի բալոն։ Լիքն է։');
  flav('cratesE','cratesE',0,'Արկղեր',S.lvl>=6?'Դատարկ արկղեր «Ամոքսիցիլին» գրությամբ։ Ինչու՞ են դատարկ…':'Փակ արկղեր։');
  flav('wheelW','wheelW',0,'Սայլակ','Կոտրված սայլակ։');
  flav('plantD','plantD',0,'Ծաղկաման','Ծաղկաման։ Տակը փոքրիկ բանալի է… ոչ, պարզապես մետաղադրամ է։');
  // doctors' cabinets
  const cs=CASES[l];
  DOCS.forEach((d,di)=>{
    const duty=cs&&cs.doc===di&&!f.cons;
    const go=()=>{
      if(cs&&cs.doc===di&&f.cons&&GATE[l]&&!f.key&&!has('Բանալի')){       // the key went missing: give it again
        const lying=S.items.find(i=>i.n==='Բանալի'&&i.h==null);
        return say(d.n+', '+d.role.toLowerCase(),lying?'Բանալին ընկել էր գետնին։ Ահա, վերցրու։':'Բանալին կորցրի՞ր։ Ահա պահեստայինը։',()=>{if(lying)S.items.splice(S.items.indexOf(lying),1);patch({add:['Բանալի']});toast('Ստացար բանալին')})}
      if(!duty)return say(d.n+', '+d.role.toLowerCase(),cs&&cs.doc===di?'Շնորհակալ եմ օգնության համար, գործընկեր։':['Այսօր իմ հերթապահությունը չէ։','Ընդունելությունս ավարտվել է, իսկ հերթապահ կաբինետի վրա կանաչ լույս է վառվում։','Հերթապահ բժշկի դռան վերևում կանաչ լամպ կա։'][di%3]);
      ask(d.n+', '+d.role.toLowerCase(),'Հիվանդը սպասում է, իսկ ես պետք է շտապ գնամ վիրահատարան։ Կնստե՞ս իմ տեղը և կընդունես նրան։ '+(GATE[l]?'Եթե ճիշտ ախտորոշես, քեզ մի բանալի կտամ։':'Եթե ճիշտ ախտորոշես, ժամանակ կշահես։'),['Նստել բժշկի տեղը','Ոչ հիմա'],k=>{if(k===0){sitDoc(di);consult(cs,()=>{if(GATE[l]){patch({f:{cons:1},add:['Բանալի']});toast('Ստացար բանալին')}else{patch({f:{cons:1},dt:30});toast('+30 վայրկյան')}})}})};
    const away=me.seat&&me.seat.di===di;   // the player took this doctor's chair
    const ch=seat(S,'doc'+di+'_chair'),pc=seat(S,'doc'+di+'_pchair'),dk=furnById(S,'doc'+di+'_desk');
    if(ch)npc('doc'+di,ch.x+(away?1:0),ch.y-(away?.2:0),away?d.look:{...d.look,sit:1,faceA:ch.f},d.n,'Խոսել',go);
    if(dk){const fp=footprint(dk);st('chair'+di,dk.x+fp.W-.4,dk.y+fp.D-.45,'Բժշկի գրասեղան','Նստել',go)}
    if(duty&&pc)npc('cpat'+di,pc.x,pc.y,{c:NPC.pat[(di+l)%4],h:['#2a1b12','#5b3a22','#8a8a8a','#1c1512'][di],sit:1,faceA:pc.f},cs.pt.split(',')[0],'Խոսել',()=>say(cs.pt,'«'+cs.cc+'»'));
  });
  const DS=GATE[l]&&doorTiles(GATE[l]).length?doorOutside(GATE[l]):null;
  if(DS&&!f.key)E.push({id:'gate',x:DS.x,y:DS.y,hx:DS.door[0]+.5,hy:DS.door[1]+.3,ty:'st',name:'Կողպված դուռ',verb:'Բացել',act:()=>{if(has('Բանալի')){patch({f:{key:1},rem:['Բանալի']});toast('Դուռը բացվեց')}else say('Կողպված դուռ','Կողպված է։ Ասում են՝ բանալին այսօրվա հերթապահ բժշկի մոտ է։')}});
  flav('entr',doorOutside('e','r').x,doorOutside('e','r').y-.1,'Մուտք','Հիվանդանոցի մուտքը։ Դրսում անձրև է գալիս, իսկ հիվանդները գալիս ու գնում են։');
  (c=>c&&npc('wait1',c.x,c.y,{c:'#e8c39e',h:'#3a2416',long:1,sit:1,faceA:c.f},'Այցելու','Խոսել',()=>note('Այցելու','«Արդեն մեկ ժամ է՝ սպասում եմ։ Գոնե աթոռները հարմար են…»')))(seat(S,'chairs',1));
  (c=>c&&npc('rest1',c.x,c.y,{c:NPC.nurse.c,h:'#5b3a22',cap:'nurse',long:1,sit:1,faceA:c.f},'Լիլիթ','Խոսել',()=>note('Լիլիթ, բուժքույր',['Գիշերային հերթափոխից հետո մի քիչ նստել եմ։','Սուրճ կուզե՞ս։ Սրճեփը այստեղ է՝ աջ կողմում։','Պրոֆեսորը միշտ ասում էր՝ հանգստացած բժիշկը ավելի քիչ է սխալվում։'][l%3])))(seat(S,'sofa',1));
  AMB.forEach(a=>npc(a.id,a.x,a.y,a.look,a.name,'Խոսել',()=>note(a.name,'«'+a.line+'»')));
  staff.ents().forEach(s=>E.push({...s,ty:'npc',verb:'Խոսել',mark:false,act:()=>note(s.name,'«'+s.line+'»')}));
  // lab analyzer
  st('ana',3,7.15,'Անալիզատոր','Անալիզ անել',()=>{
    if(l===3){if(!f.ex)return say('Անալիզատոր','Նմուշ չկա։ Նախ զննիր հիվանդին։');if(!f.lab&&!has('Տիգրանի նմուշ'))return say('Անալիզատոր','Քո պայուսակում նմուշ չկա։ Ո՞ւմ մոտ է այն։');if(f.lab)return say('Արդյունք','Գլյուկոզ՝ 28 մմոլ/լ (նորմա՝ 3,9–5,5)։ Կետոններ մեզում՝ +++։');
      return multi('Անալիզատոր','Ընտրիր 2 անալիզ, որոնք պետք են Տիգրանին։',['Արյան գլյուկոզ','Մեզի կետոններ','Կոագուլոգրամա','Լիպիդոգրամա'],[0,1],ok=>{if(ok)say('Արդյունք','Գլյուկոզ՝ 28 մմոլ/լ (նորմա՝ 3,9–5,5)։ Կետոններ մեզում՝ +++։',()=>patch({f:{lab:1},rem:['Տիգրանի նմուշ']}));else{patch({dt:-10});toast('Այս անալիզները չեն օգնի, −10 վ')}})}
    if(l===5){if(!f.g1)return say('Անալիզատոր','Նմուշ չկա։');if(!f.g2&&!has('Հրաչյայի նմուշ'))return say('Անալիզատոր','Քո պայուսակում նմուշ չկա։ Ո՞ւմ մոտ է այն։');if(f.g2)return say('Արդյունք','Լեյկոցիտներ՝ 15×10⁹/լ (նորմա՝ 4–9)։ CRP՝ 96 մգ/լ (նորմա՝ <5)։');
      return multi('Անալիզատոր','Ընտրիր 2 անալիզ, որոնք պետք են Հրաչյային։',['Արյան ընդհանուր անալիզ','C-ռեակտիվ սպիտակուց (CRP)','Արյան գլյուկոզ','Մեզի կետոններ'],[0,1],ok=>{if(ok)say('Արդյունք','Լեյկոցիտներ՝ 15×10⁹/լ (նորմա՝ 4–9)։ CRP՝ 96 մգ/լ (նորմա՝ <5)։',()=>patch({f:{g2:1},rem:['Հրաչյայի նմուշ']}));else toast('Այս անալիզները չեն պատասխանում հարցին')})}
    if(l===6){if(!f.pill)return say('Անալիզատոր','Նմուշ չկա։');if(!f.res&&!has('Հաբեր'))return say('Անալիզատոր','Քո պայուսակում հաբեր չկան։ Ո՞ւմ մոտ են։');if(f.res)return say('Արդյունք','Ազդող նյութ՝ 0 մգ։ Կազմը՝ կավիճ և շաքար։');
      return ask('Անալիզատոր','Ի՞նչ հետազոտություն ես անում հաբի համար։',['Քիմիական կազմի անալիզ','Արյան գլյուկոզ','Մեզի ընդհանուր անալիզ'],k=>{if(k===0)say('Արդյունք','Ազդող նյութ՝ 0 մգ։ Կազմը՝ կավիճ (կալցիումի կարբոնատ) և շաքար։ Սա կեղծ դեղ է։',()=>patch({f:{res:1},rem:['Հաբեր']}));else toast('Սա հաբի համար չէ')})}
    if(l===8){const sm=mine().map(i=>i.n).filter(x=>x.startsWith('Նմուշ'));if(!sm.length)return toast('Նմուշ չկա');patch({rem:sm,add:sm.map(x=>x.replace('Նմուշ','Արդյունք'))});return toast('Արյան խումբը որոշված է։ Արդյունքը տար հիվանդին')}
    say('Անալիզատոր','Անալիզատորը պատրաստ է աշխատանքի։');
  },(l===3&&f.ex&&!f.lab)||(l===5&&f.g1&&!f.g2)||(l===6&&f.pill&&!f.res)||false);
  ambu.ents().forEach(a=>E.push({id:a.id,x:a.x,y:a.y,ty:'npc',look:a.look,name:a.name,verb:'Խոսել',mark:false,bg:true,face:a.face,act:()=>note(a.name,'«'+a.line+'»')}));
  E.forEach(e=>{if(e.ty==='npc'&&e.name)PEOPLE.add(e.name)});
  return E;
}

// ---------- rendering ----------
const cv=$('cv');
const R=createRenderer(cv);
// ---------- input ----------
const keys=new Set();
// keys in dialogs: Space/Enter/E continue, 1–9 pick a choice
addEventListener('keydown',e=>{if(!dlgOpen||e.target.tagName==='INPUT')return;
  if(dlgNext&&(e.key===' '||e.key==='Enter'||e.key==='e'||e.key==='E')){e.preventDefault();e.stopImmediatePropagation();next();return}
  const n=+e.key;if(n>=1&&n<=9){const b=dlg.querySelectorAll('#dOpts button')[n-1];if(b){e.preventDefault();e.stopImmediatePropagation();b.click()}}});
addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')return;if(inGame&&(e.key==='+'||e.key==='='))R.zoom(1/1.15);if(inGame&&(e.key==='-'||e.key==='_'))R.zoom(1.15);keys.add(e.key.toLowerCase());if((e.key==='e'||e.key==='E'||e.key===' '||e.key==='Enter')&&inGame&&!dlgOpen&&$('end').hidden){e.preventDefault();act()}});
addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
let joy=null,press=null,tapFx=null;const joyE=$('joy');
const pts=new Map();let pinch=null;
cv.addEventListener('wheel',e=>{if(!inGame)return;e.preventDefault();R.zoom(e.deltaY>0?1.1:1/1.1)},{passive:false});
cv.addEventListener('pointerdown',e=>{if(dlgOpen&&dlgNext){next();return}pts.set(e.pointerId,[e.clientX,e.clientY]);if(pts.size===2&&inGame){const [a,b]=[...pts.values()];pinch=Math.hypot(a[0]-b[0],a[1]-b[1]);press=null;joy=null;joyE.hidden=true;return}if(!inGame||dlgOpen||!$('end').hidden)return;if(bagSel)closeBag();press={id:e.pointerId,x0:e.clientX,y0:e.clientY,t:performance.now()};cv.setPointerCapture(e.pointerId)});
cv.addEventListener('pointermove',e=>{if(pts.has(e.pointerId))pts.set(e.pointerId,[e.clientX,e.clientY]);if(pinch&&pts.size===2){const [a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(d>0){R.zoom(pinch/d);pinch=d}return}if(!press||e.pointerId!==press.id)return;let dx=e.clientX-press.x0,dy=e.clientY-press.y0;
  // third-person view: dragging with the mouse (or a finger on the right half of the screen) looks around
  if(R.third&&(e.pointerType==='mouse'||press.x0>innerWidth/2)){if(press.look||Math.hypot(dx,dy)>4){press.look=true;R.look(e.clientX-(press.lx??press.x0),e.clientY-(press.ly??press.y0));press.lx=e.clientX;press.ly=e.clientY}return}
  if(!joy&&Math.hypot(dx,dy)>14){joy={dx:0,dy:0};me.path=null;me.goal=null;joyE.hidden=false;joyE.style.left=press.x0+'px';joyE.style.top=press.y0+'px';$('hint').hidden=true}
  if(joy){const l=Math.hypot(dx,dy),m=50;if(l>m){dx*=m/l;dy*=m/l}joy.dx=dx/m;joy.dy=dy/m;joyE.firstChild.style.transform=`translate(${dx}px,${dy}px)`}});
const endP=e=>{pts.delete(e.pointerId);if(pts.size<2)pinch=null;if(press&&!joy&&!press.look&&e.type==='pointerup'&&performance.now()-press.t<700){const h=R.pick(e.clientX,e.clientY);tapWorld(h.wx,h.wy,h.eid)}press=null;joy=null;joyE.hidden=true};
cv.addEventListener('pointerup',endP);cv.addEventListener('pointercancel',endP);
let nearE=null;
function act(){if(nearE&&!dlgOpen&&!S.done&&!S.fail)nearE.act()}
const reach=e=>Math.hypot(e.x-me.x,(e.y-me.y)*1.2)<1.3;
function pickAt(wx,wy){let best=null,bd=9;ents().forEach(e=>{const cx=e.hx??e.x,cy=e.hy??(e.ty==='st'?e.y-.45:e.y),r=e.ty==='st'?.7:.6,d=Math.hypot(wx-cx,wy-cy)+(e.bg?.3:0);if(d<r&&d<bd){bd=d;best=e}});return best}
const findPath=(tx,ty)=>findPathFrom(me.x,me.y,tx,ty);
function findPathFrom(fx,fy,tx,ty){
  const ok=(x,y)=>!solidAt(x,y),sx=Math.floor(fx),sy=Math.floor(fy-.1);let gx=Math.floor(tx),gy=Math.floor(ty);
  if(!ok(gx,gy)){let best=null,bd=1e9;for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0],[1,1],[-1,1],[1,-1],[-1,-1],[0,2]]){const x=gx+dx,y=gy+dy;if(ok(x,y)){const d=Math.hypot(x+.5-tx,y+.5-ty)*10+Math.hypot(x+.5-fx,y+.5-fy)*.01;if(d<bd){bd=d;best=[x,y]}}}if(!best)return null;gx=best[0];gy=best[1]}
  const key=(x,y)=>x+','+y,prev=new Map([[key(sx,sy),null]]),q=[[sx,sy]];
  while(q.length){const [x,y]=q.shift();if(x===gx&&y===gy)break;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy,k=key(nx,ny);if(!prev.has(k)&&ok(nx,ny)){prev.set(k,[x,y]);q.push([nx,ny])}}}
  if(!prev.has(key(gx,gy)))return null;
  const path=[];let c=[gx,gy];while(c){path.unshift(c);c=prev.get(key(c[0],c[1]))}
  const pts=path.slice(1).map(([x,y])=>[x+.5,y+.7]);
  // stop on the side of the last tile nearest the target, so the player ends up within reach
  if(pts.length){const cl=(v,a,b)=>Math.max(a,Math.min(b,v));pts[pts.length-1]=[cl(tx,gx+.3,gx+.7),cl(ty,gy+.32,gy+.95)]}
  return pts;
}
function tapWorld(wx,wy,eid){
  if(!inGame||dlgOpen||S.done||S.fail)return;$('hint').hidden=true;
  const e=(eid&&ents().find(x=>x.id===eid))||pickAt(wx,wy);tapFx={x:e?e.x:wx,y:e?e.y:wy,t:performance.now()};
  if(e&&reach(e)){me.path=null;me.goal=null;return e.act()}
  const p=findPath(e?e.x:wx,e?e.y:wy);
  if(!p){if(e)toast('Այնտեղ չես կարող հասնել');return}
  me.path=p;me.goal=e?e.id:null;me.stuck=0;
}

// ---------- game flow ----------
// the green lamp shines over the cabinet door nearest to the doctor on duty
function lampFor(di){const c=seat(S,'doc'+di+'_chair');if(!c)return null;let best=null,bd=1e9;for(const [x,y] of doorTiles('9')){const d=Math.hypot(x+.5-c.x,y+.5-c.y);if(d<bd){bd=d;best=[x,y]}}return best}
function spawn(){const ids=Object.keys(P).sort(),i=Math.max(0,ids.indexOf(myId));const [sx,sy]=pin('spawn');me.x=sx+(i%4)*.8;me.y=sy+Math.floor(i/4)*.8;me.dir=1}
function hud(){
  $('lvlT').textContent=S.lvl>8?`Գլուխ 2 · ${LV[S.lvl].t}`:`Մակարդակ ${S.lvl}/8 · ${LV[S.lvl].t}`;$('objT').textContent=S.done?'Մակարդակն անցած է':goal();
  const I=$('slots'),my=mine(),sig=my.map(i=>i.k).join()+'|';
  if(I.dataset.sig!==sig){I.dataset.sig=sig;I.innerHTML='';
    for(let s=0;s<CAP;s++){const it=my[s],b=document.createElement('button');
      if(it){b.innerHTML=`<img alt="">`;b.firstChild.src=iconURL(it.n);b.setAttribute('aria-label',it.n);b.title=it.n;b.setAttribute('aria-pressed',bagSel===it.k);b.onclick=()=>itemMenu(it.k)}
      else{b.className='empty';b.setAttribute('aria-label','Դատարկ տեղ');b.disabled=true}
      I.appendChild(b)}
    if(bagSel&&!my.some(i=>i.k===bagSel))closeBag()}
  const tm=$('timer');if(S.t!=null){tm.hidden=false;tm.textContent=`${Math.floor(S.t/60)}:${String(S.t%60).padStart(2,'0')}`;tm.classList.toggle('low',S.t<=30)}else tm.hidden=true;
}
let unl=1;try{unl=+localStorage.getItem('k5_unl')||1}catch(e){}
function afterState(){
  if(!inGame)return;
  if(S.run!==lastRun){lastRun=S.run;spawn();ambInit();closeD();$('end').hidden=true;say('Մակարդակ '+S.lvl+' · '+LV[S.lvl].t,LV[S.lvl].intro)}
  hud();
  const E=$('end');
  if(S.done&&E.hidden){closeD();E.hidden=false;$('eT').textContent=S.lvl<8?'Մակարդակն անցած է':'Գլուխ 1-ն ավարտված է';
    $('eP').innerHTML='';const c=document.createElement('div');c.className='clue';c.textContent=LV[S.lvl].clue;speak(LV[S.lvl].clue);$('eP').appendChild(c);
    const B=$('eB');B.innerHTML='';
    if(S.lvl<8)btn(B,'Հաջորդ մակարդակ',1,()=>patch({reset:fresh(S.lvl+1)}));
    btn(B,'Գլխավոր էջ',0,goHome);
    if(mode==='solo'&&S.lvl+1>unl){unl=Math.min(8,S.lvl+1);try{localStorage.setItem('k5_unl',unl)}catch(e){}}
  }else if(S.fail&&E.hidden){closeD();E.hidden=false;$('eT').textContent='Ժամանակը սպառվեց';$('eP').textContent='Հիվանդները քեզ են սպասում։ Փորձիր նորից։';const B=$('eB');B.innerHTML='';btn(B,'Կրկին փորձել',1,()=>patch({reset:fresh(S.lvl)}));btn(B,'Գլխավոր էջ',0,goHome)}
  else if(!S.done&&!S.fail)E.hidden=true;
}
let bagSel=null;
function closeBag(){bagSel=null;$('bagMenu').hidden=true;$('slots').dataset.sig='';hud()}
function itemMenu(k){
  if(bagSel===k)return closeBag();
  const it=S.items.find(i=>i.k===k&&i.h===myId);if(!it)return;
  bagSel=k;const M=$('bagMenu');M.innerHTML='';M.hidden=false;
  const b=document.createElement('b');b.textContent=it.n;M.appendChild(b);
  btn(M,'Քցել գետնին',1,()=>{patch({drop:k});closeBag()});
  Object.entries(P).forEach(([id,p])=>{if(id!==myId&&Math.hypot(p.x-me.x,p.y-me.y)<1.8)btn(M,'Տալ '+CH[p.c].n+'-ին',0,()=>{patch({give:{k,to:id}});toast('Տվեցիր '+CH[p.c].n+'-ին');closeBag()})});
  $('slots').dataset.sig='';hud();
}
function btn(par,t,pri,fn){const b=document.createElement('button');b.textContent=t;if(pri)b.className='pri';b.onclick=fn;par.appendChild(b)}
setInterval(()=>{if(!inGame||mode==='client'||S.t==null||S.done||S.fail)return;S.t--;if(S.t<=0){S.t=0;S.fail=true}if(mode==='host')net.bcast({k:'state',S});afterState()},1000);
function enterGame(){inGame=true;$('admin').hidden=true;menuBg(false);chatPlace(mode==='solo'?'off':'game');R.snap();$('zoom').hidden=false;['home','lobby'].forEach(i=>$(i).hidden=true);$('hud').hidden=false;$('bag').hidden=false;$('hint').hidden=false;lastRun=null;P[myId]=me;afterState();setTimeout(()=>$('hint').hidden=true,7000)}
function goHome(){
  if(FLOOR_NO===2){location.href='index.html#home';return}
  inGame=false;stopVoice();$('actB').hidden=true;$('actB').dataset.l='';hideCap();closeD();$('end').hidden=true;$('hud').hidden=true;$('zoom').hidden=true;$('bag').hidden=true;bagSel=null;$('bagMenu').hidden=true;$('hint').hidden=true;
  if(net){try{net.close()}catch(e){}net=null}mode='solo';myId='me';P={};started=false;
  $('lobby').hidden=true;$('home').hidden=false;menuBg(true);renderLvls();chatPlace('off');
}
$('hintB').onclick=()=>{if(S.done||S.fail)return;if(S.t!=null)ask('Հուշում','Հուշումը կխլի 20 վայրկյան։ Վերցնե՞լ։',['Այո, պետք է','Ոչ, ինքներս կգտնենք'],k=>{if(k===0){patch({dt:-20});say('Հուշում',objective())}});else say('Հուշում',objective())};
$('menuB').onclick=()=>openD('Մենյու',mode==='solo'?'Խաղը դադարեցված չէ, ժամաչափը շարունակում է աշխատել։':'Սենյակի կոդը՝ '+room,[
  {t:isMuted()?'🔇 Միացնել ձայնը':'🔊 Անջատել ձայնը',fn:()=>{setMuted(!isMuted());closeD()}},
  {t:'Շարունակել',pri:1,fn:closeD},{t:'Սկսել մակարդակը նորից',fn:()=>{closeD();patch({reset:fresh(S.lvl)})}},{t:'Գլխավոր էջ',fn:goHome}]);
$('actB').onclick=()=>act();
$('zIn').onclick=()=>R.zoom(1/1.2);$('zOut').onclick=()=>R.zoom(1.2);

let last=performance.now();
function loop(now){
  const dt=Math.min((now-last)/1000,.05);last=now;
  if(inGame){
    let vx=0,vy=0;
    if(!dlgOpen&&$('end').hidden){
      if(keys.has('a')||keys.has('arrowleft'))vx--;if(keys.has('d')||keys.has('arrowright'))vx++;
      if(keys.has('w')||keys.has('arrowup'))vy--;if(keys.has('s')||keys.has('arrowdown'))vy++;
      if(joy){vx=joy.dx;vy=joy.dy}
      // third-person view (second floor trial): A/D or the stick's sides turn, W/S or up/down go forward/back
      if(R.third&&(vx||vy)){R.turn(vx*dt*2.4);const fw=-vy;vx=Math.sin(R.yaw)*fw;vy=-Math.cos(R.yaw)*fw}
      if(vx||vy){me.path=null;me.goal=null}
      else if(me.path&&me.path.length){const [px,py]=me.path[0],dx=px-me.x,dy=py-me.y,d=Math.hypot(dx,dy);
        if(d<.12){me.path.shift();if(!me.path.length)me.path=null}else{vx=dx/d;vy=dy/d}}
    }
    if(me.seat){if(!dlgOpen)standUp();else{me.x=me.seat.x;me.y=me.seat.y;vx=vy=0}}
    const l=Math.hypot(vx,vy);if(l>1){vx/=l;vy/=l}
    me.mv=l>.15;
    {const fl=furn(S);if(fl!==solidSrc){solidSrc=fl;solidF=new Set();fl.forEach(o=>{const {W,D}=footprint(o);for(let i=0;i<W;i++)for(let j=0;j<D;j++)solidF.add((o.x+i)+','+(o.y+j))})}}
    if(me.mv){const sp=3.4*dt,ox=me.x,oy=me.y;
      const nx=me.x+vx*sp;if(!blocked(nx,me.y))me.x=nx;const ny=me.y+vy*sp;if(!blocked(me.x,ny))me.y=ny;
      if(me.path&&Math.hypot(me.x-ox,me.y-oy)<sp*.2){me.stuck=(me.stuck||0)+dt;if(me.stuck>.6){me.path=null;me.stuck=0}}else me.stuck=0;
      if(Math.abs(vx)>.1)me.dir=vx>0?1:-1;me.an+=dt}
    Object.values(P).forEach(p=>{if(p!==me&&p.tx!=null){p.x+=(p.tx-p.x)*.3;p.y+=(p.ty-p.y)*.3;p.an=(p.an||0)+dt}});
    if(!dlgOpen){ambStep(dt);staff.step(dt);ambu.step(dt)}
    const E=ents();nearE=null;let bd=1.3;
    E.forEach(e=>{const d=Math.hypot(e.x-me.x,(e.y-me.y)*1.2)+(e.bg?.5:0);if(d<bd){bd=d;nearE=e}});
    if(me.goal&&!dlgOpen){const g=E.find(e=>e.id===me.goal);if(!g){me.goal=null}else if(reach(g)){me.path=null;me.goal=null;if(!S.done&&!S.fail)g.act()}else if(!me.path){me.goal=null;toast('Այնտեղ չես կարող հասնել')}}
    {const b=$('actB'),show=nearE&&!dlgOpen&&$('end').hidden&&!S.done&&!S.fail,label=show?nearE.verb+' · '+nearE.name:'';
      if(b.dataset.l!==label){b.dataset.l=label;b.textContent=label;b.hidden=!show}}
    const cs=CASES[S.lvl],many=Object.keys(P).length>1;
    R.frame({E,near:nearE&&!dlgOpen?nearE:null,me,S,dlgOpen,tapFx,doorOpen,furn:furn(S),
      players:Object.entries(P).map(([id,p])=>({id,p,name:many?CH[p.c].n:'',say:many?sayOf(id):'',talk:id===myId&&dlgOpen,sit:id===myId?!!me.seat:!!p.sit,sitF:id===myId&&me.seat?me.seat.f:0})),
      darkArchive:S.lvl===4&&!Object.entries(P).some(([id,p])=>roomAt(p.x,p.y)==='a'&&S.items.some(i=>i.h===id&&i.n==='Լապտեր'))?roomBox('a'):null,
      dutyLamp:cs&&!S.f.cons?lampFor(cs.doc):null,amb:ambu.view(),autoYaw:!!(me.path&&me.path.length)},dt);
    if(tapFx&&performance.now()-tapFx.t>450)tapFx=null;
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
setInterval(()=>{if(!net||(mode==='client'&&!inGame))return;const p={c:me.c,x:+me.x.toFixed(2),y:+me.y.toFixed(2),dir:me.dir,mv:me.mv,sit:!!me.seat};
  if(mode==='client')net.send({k:'me',p});else{const out={};Object.entries(P).forEach(([id,q])=>out[id]={c:q.c,x:q===me?p.x:q.tx??q.x,y:q===me?p.y:q.ty??q.y,dir:q.dir,mv:q.mv,sit:q===me?p.sit:q.sit});net.bcast({k:'pl',P:out})}},100);

// ---------- admin: jump to any level or part ----------
// A light lock so players don't wander in by chance (the code is in the source, so it is not security).
const ADMIN_CODE='admin5';
const isAdmin=()=>{try{return localStorage.getItem('k5_admin')==='1'}catch(e){return false}};
function openAdmin(){
  if(!isAdmin()){const c=prompt('Ադմինի կոդը');if(c==null)return;if(c.trim()!==ADMIN_CODE)return alert('Սխալ կոդ է');try{localStorage.setItem('k5_admin','1')}catch(e){}}
  const A=$('admL1');A.innerHTML='';
  for(let i=1;i<=8;i++){const b=document.createElement('button');b.textContent=i+'. '+LV[i].t;b.onclick=()=>{$('admin').hidden=true;soloL=i;mode='solo';myId='me';P={};S=fresh(i);enterGame()};A.appendChild(b)}
  $('home').hidden=true;$('intro').hidden=true;$('admin').hidden=false;
}
$('adminB').onclick=openAdmin;
$('adminBack').onclick=()=>{$('admin').hidden=true;$('home').hidden=false};
$('adminLock').onclick=()=>{try{localStorage.removeItem('k5_admin')}catch(e){}$('admin').hidden=true;$('home').hidden=false};
$('admF2').onclick=()=>{location.href='index.html?floor=2'};
$('admUnlock').onclick=()=>{unl=8;try{localStorage.setItem('k5_unl','8')}catch(e){}renderLvls();alert('Բոլոր 8 մակարդակները բաց են։')};
$('admReset').onclick=()=>{if(!confirm('Զրոյացնե՞լ առաջընթացը (միայն այս բրաուզերում)։'))return;unl=1;soloL=1;try{localStorage.setItem('k5_unl','1')}catch(e){}renderLvls()};

// ---------- chat (online rooms) ----------
// Messages go to the host, which numbers nothing and simply passes each one on to everybody.
// The panel lives in the lobby while waiting and over the game while playing; recent lines also
// show as a bubble above the player who wrote them.
const CHAT_Q=['Արի՛ այստեղ','Գտա՛','Օգնի՛ր','Սպասի՛ր','Ո՞ւր ես','Լավ 👍'];
let chatLog=[],chatOpen=false,unread=0;const said={};
const chatEl=$('chat'),chatLogEl=$('chatLog'),chatI=$('chatI');
CHAT_Q.forEach(t=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=()=>sendChat(t);$('chatQ').appendChild(b)});
function chatLine(m){
  const d=document.createElement('div');d.className='msg'+(m.from===myId?' mine':'');
  const n=document.createElement('b');n.textContent=m.from===myId?'Դու':(CH[m.c]||CH[0]).n;n.style.color=spkColor((CH[m.c]||CH[0]).n).replace('38%)','62%)');
  const t=document.createElement('span');t.textContent=m.t;d.append(n,t);return d;
}
function chatAdd(m){
  chatLog.push(m);if(chatLog.length>80)chatLog.shift();said[m.from]={t:m.t,at:performance.now()};
  const d=chatLine(m);chatLogEl.appendChild(d);while(chatLogEl.children.length>80)chatLogEl.firstChild.remove();
  chatLogEl.scrollTop=chatLogEl.scrollHeight;
  if(!chatOpen&&inGame){d.classList.add('fresh');setTimeout(()=>d.classList.remove('fresh'),7000);if(m.from!==myId){unread++;$('chatN').textContent=unread;$('chatN').hidden=false}}
}
function sendChat(t){
  t=String(t).trim().slice(0,140);if(!t||!net)return;
  const m={from:myId,c:me.c,t};
  if(mode==='host'){chatAdd(m);net.bcast({k:'chat',m})}else net.send({k:'chat',m});
}
$('chatF').onsubmit=e=>{e.preventDefault();sendChat(chatI.value);chatI.value='';if(inGame&&matchMedia('(pointer: coarse)').matches)setChat(false)};
function setChat(on){chatOpen=on;chatEl.classList.toggle('open',on);if(on){unread=0;$('chatN').hidden=true;chatLogEl.scrollTop=chatLogEl.scrollHeight;chatI.focus()}else chatI.blur()}
$('chatB').onclick=()=>setChat(!chatOpen);
chatI.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();setChat(false)}});
// Enter opens the chat during an online game (Space / E still use things)
addEventListener('keydown',e=>{if(e.target.tagName==='INPUT'||!inGame||mode==='solo'||dlgOpen||e.key!=='Enter')return;e.preventDefault();e.stopImmediatePropagation();setChat(true)},true);
// where the panel sits: inside the lobby page while waiting, over the game while playing
function chatPlace(where){
  if(where==='off'){chatEl.hidden=true;$('chatB').hidden=true;setChat(false);return}
  chatEl.hidden=false;
  if(where==='lobby'){$('lobby').querySelector('.wrap').appendChild(chatEl);chatEl.className='lobby open';chatOpen=true;$('chatB').hidden=true}
  else{$('app').appendChild(chatEl);chatEl.className='game';chatOpen=false;$('chatB').hidden=false}
}
const sayOf=id=>{const s=said[id];return s&&performance.now()-s.at<6000?s.t:''};

// ---------- network ----------
let room='';
const ALPH='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',mkCode=()=>Array.from({length:4},()=>ALPH[Math.floor(Math.random()*ALPH.length)]).join('');
const useBC=location.hash==='#bc';
function openNet(isHost,code){
  if(!useBC&&typeof Peer==='undefined'){$('netNote').textContent='Օնլայն խաղը այստեղ չի աշխատում։ Տեղադրիր խաղը GitHub Pages-ում և բաց արա այնտեղից։';return}
  room=code;mode=isHost?'host':'client';P={};started=false;chatLog=[];chatLogEl.innerHTML='';unread=0;Object.keys(said).forEach(k=>delete said[k]);chatPlace('lobby');
  $('home').hidden=true;$('lobby').hidden=false;$('codeT').textContent=code;$('startB').hidden=!isHost;$('lobMsg').textContent='Միանում ենք…';$('plist').innerHTML='';
  const tm=setTimeout(()=>{if(!$('lobby').hidden&&$('lobMsg').textContent==='Միանում ենք…')$('lobMsg').textContent='Միացումը երկար է տևում։ Ստուգիր ինտերնետը և կոդը։'},12000);
  net=(useBC?netBC:netPeer)(code,isHost,isHost?hostMsg:clientMsg,(st,x)=>{
    if(st==='open'){clearTimeout(tm);myId=x;P[myId]=me;$('lobMsg').textContent=isHost?'Ուղարկիր այս կոդը ընկերներիդ։ Երբ բոլորը միանան, սեղմիր «Սկսել»։':'Միացար։ Սպասում ենք, որ սենյակի տերը սկսի խաղը։';lobbyList()}
    if(st==='err'){clearTimeout(tm);$('lobMsg').textContent=ERR[x]||('Սխալ՝ '+x)}
    if(st==='closed'){toast('Կապը սենյակի հետ կտրվեց');goHome()}
  });
}
function lobbyList(){const L=$('plist');L.innerHTML='';Object.entries(P).forEach(([id,p])=>{const li=document.createElement('li');li.textContent=CH[p.c].n+(id===myId?' (դու)':'')+(id==='host'?' · սենյակի տեր':'');L.appendChild(li)})}
function hostMsg(d,from){
  if(d.k==='chat'){const m={from,c:P[from]?P[from].c:(d.m.c|0),t:String(d.m.t||'').slice(0,140)};if(m.t.trim()){chatAdd(m);net.bcast({k:'chat',m})}}
  if(d.k==='join'){P[from]=P[from]||{c:0,x:13,y:9,dir:1,mv:false,tx:13,ty:9};if(started)net.bcast({k:'start',S});lobbyList()}
  if(d.k==='me'){const q=P[from]||(P[from]={x:d.p.x,y:d.p.y});q.c=d.p.c;q.tx=d.p.x;q.ty=d.p.y;q.dir=d.p.dir;q.mv=d.p.mv;q.sit=d.p.sit;if(!inGame)lobbyList()}
  if(d.k==='patch'){apply(d.p);net.bcast({k:'state',S});afterState()}
  if(d.k==='leave'){const q=P[from];S.items.forEach(i=>{if(i.h===from){i.h=null;i.x=q?q.x:13;i.y=q?q.y:9}});net.bcast({k:'state',S});delete P[from];lobbyList();if(inGame)toast('Խաղացողը դուրս եկավ')}
}
function clientMsg(d){
  if(d.k==='chat'&&d.m)chatAdd(d.m);
  if(d.k==='start'){S=d.S;if(inGame)afterState();else enterGame()}
  if(d.k==='state'){S=d.S;afterState()}
  if(d.k==='pl'){Object.keys(P).forEach(id=>{if(id!==myId&&!d.P[id])delete P[id]});
    Object.entries(d.P).forEach(([id,q])=>{if(id===myId)return;const p=P[id]||(P[id]={x:q.x,y:q.y});p.c=q.c;p.tx=q.x;p.ty=q.y;p.dir=q.dir;p.mv=q.mv;p.sit=q.sit});if(!inGame)lobbyList()}
}
// clients announce their character while in the lobby too
setInterval(()=>{if(net&&mode==='client'&&!inGame)net.send({k:'me',p:{c:me.c,x:me.x,y:me.y,dir:1,mv:false}})},500);
$('startB').onclick=()=>{started=true;S=fresh(1);net.bcast({k:'start',S});enterGame()};
$('leaveB').onclick=goHome;
$('hostB').onclick=()=>openNet(true,mkCode());
$('joinB').onclick=()=>{const c=$('codeI').value.trim().toUpperCase();if(c.length!==4){$('netNote').textContent='Կոդը 4 նիշ է։';return}openNet(false,c)};
$('codeI').onkeydown=e=>{if(e.key==='Enter')$('joinB').click()};

// ---------- home ----------
let soloL=1;
const pick=$('pick');
pick.innerHTML=CH.map((c,i)=>`<button data-i="${i}" aria-pressed="${i===me.c}"><span class="ph" data-c="${c.id}"></span>${c.n}</button>`).join('');
pick.querySelectorAll('.ph').forEach((p,i)=>p.style.backgroundImage=`url(assets/chars/${CH[i].id}/stand.webp)`);
pick.onclick=e=>{const b=e.target.closest('button');if(!b)return;me.c=+b.dataset.i;ensureModel(CH[me.c].id);try{localStorage.setItem('k5_c',me.c)}catch(err){}pick.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b))};
try{const c=localStorage.getItem('k5_c');if(c!=null){me.c=+c;pick.querySelectorAll('button').forEach((x,i)=>x.setAttribute('aria-pressed',i===me.c))}}catch(e){}
function renderLvls(){const L=$('lvls');L.innerHTML='';for(let i=1;i<=8;i++){const b=document.createElement('button');b.textContent=i;b.disabled=i>unl;b.setAttribute('aria-pressed',i===soloL);b.setAttribute('aria-label','Մակարդակ '+i);b.onclick=()=>{soloL=i;renderLvls()};L.appendChild(b)}}
soloL=unl;renderLvls();
$('soloB').onclick=()=>{mode='solo';myId='me';P={};S=fresh(soloL);enterGame()};
if(/claude/.test(location.hostname)&&!useBC)$('netNote').textContent='Օնլայն խաղը կաշխատի, երբ խաղը տեղադրես GitHub Pages-ում։ Այստեղ կարող ես խաղալ միայնակ։';
window.K5={staff,ambu,CASES,DOCS,mine,tapWorld,get S(){return S},me,P,ents,patch,act,get near(){return nearE},get mode(){return mode},get dlg(){return dlgOpen}};
// ---------- boot: load optional 3D character models ----------
Promise.all([loadVoice(),loadModels((d,n)=>{$('loading').textContent=`Բեռնվում է… ${d}/${n}`},[CH[me.c].id]),loadFurniture()]).finally(()=>{$('loading').hidden=true;$('introGo').disabled=false;
  if(FLOOR_NO===2){$('intro').hidden=true;mode='solo';myId='me';P={};S=fresh(9);enterGame()}            // the admin's floor-2 preview starts straight away
  else if(location.hash==='#home'){$('intro').hidden=true;$('home').hidden=false;history.replaceState(null,'',location.pathname)}});
// intro page over the gameplay footage; the footage plays behind the menus and stops in the game
const bgv=$('bgv');
function menuBg(on){$('bg').hidden=!on;if(on){const p=bgv.play();p&&p.catch(()=>{})}else bgv.pause()}
menuBg(true);
$('introGo').onclick=()=>{$('intro').hidden=true;$('home').hidden=false};
$('aboutB').onclick=()=>{$('home').hidden=true;$('intro').hidden=false};
