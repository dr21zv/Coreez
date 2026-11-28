// Plays all 8 levels through (teleporting to each interaction). Run: python3 -m http.server 8765 (repo root), then node tools/tests/playthrough.js
const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1000,height:700}});
const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text())});
await pg.goto('http://localhost:8765/index.html');
await pg.evaluate(()=>localStorage.setItem('k5_unl','8'));await pg.reload();await pg.click('#introGo');await pg.waitForTimeout(500);
const I=(id)=>pg.evaluate(id=>{const K=window.K5;const e=K.ents().find(e=>e.id===id);if(!e)return 'NOENT '+id;K.me.x=e.x;K.me.y=e.y+.3;e.act();return 'ok'},id);
const click=async t=>{const r=await pg.evaluate(t=>{const bs=[...document.querySelectorAll('#dlg button,#end button')].filter(b=>b.offsetParent);const b=bs.find(b=>b.textContent.includes(t));if(!b)return 'NOBTN '+t+' :: '+bs.map(b=>b.textContent).join('|')+' :: '+document.getElementById('dTxt').textContent.slice(0,80);b.click();return 'ok'},t);if(r!=='ok')console.log(r);await pg.waitForTimeout(40)};
const typeCode=async c=>{await pg.fill('#dX input',c);await click('Բացել')};
const st=()=>pg.evaluate(()=>({done:K5.S.done,f:JSON.stringify(K5.S.f),inv:K5.mine().map(i=>i.n).join(','),obj:document.getElementById('objT').textContent}));
const start=async l=>{await pg.evaluate(l=>{document.querySelectorAll('#lvls button')[l-1].click()},l);await pg.click('#soloB');await pg.waitForTimeout(100);await click('Շարունակել')};
const goHome=async()=>{await pg.evaluate(()=>{const b=[...document.querySelectorAll('#end button')].find(b=>b.textContent.includes('Գլխավոր'));b&&b.click()})};
const consult=async(l)=>{const c=await pg.evaluate(l=>{const c=K5.CASES[l];return {doc:c.doc,dx:c.dx[0]}},l);await I('doc'+c.doc);await click('Նստել');await click('Դնել');await click(c.dx);await click('Շարունակել')};
const report=async l=>{const s=await st();console.log('L'+l,s.done?'DONE':'NOT DONE',s.f,s.inv,s.obj);await goHome()};
// L1
await start(1);await I('ward');await click('Շարունակել');await I('dict');await click('Շարունակել');await report(1);
// L2
await start(2);await consult(2);await I('gate');
const tri=[0,1,2,0,1,2,0,1];for(let i=0;i<8;i++){await I('p'+i);await click(['Կարմիր','Դեղին','Կանաչ'][tri[i]])}await I('anahit');await click('Շարունակել');await report(2);
// L3
await start(3);await consult(3);await I('gate');await I('tig');await click('Շարունակել');await I('ana');await click('Արյան գլյուկոզ');await click('Մեզի կետոններ');await click('Անցկացնել');await click('Շարունակել');await I('tig');await click('Դիաբետիկ');await I('tig');await click('Կաթիլային');await click('Շարունակել');await report(3);
// L4
await start(4);await consult(4);await I('gate');await I('kpad');await typeCode('258');
await pg.evaluate(()=>{const it=K5.S.items.find(i=>i.n==='Լապտեր');console.log(it.x,it.y)});
await I(await pg.evaluate(()=>'it'+K5.S.items.find(i=>i.n==='Լապտեր').k));await I('cab25');await click('Շարունակել');await report(4);
// L5
await start(5);await consult(5);await I('gate');await I('guard');await click('Շարունակել');await I('ana');await click('Արյան ընդհանուր');await click('C-ռեակտիվ');await click('Անցկացնել');await click('Շարունակել');await I('guard');await click('Թոքաբորբ');await click('Շարունակել');
await I('aram');await click('Շարունակել');await I('plantB');await click('Շարունակել');await I('aram');await click('Շարունակել');await I('safe');await typeCode('731');await I('guard');await click('Շարունակել');await report(5);
// L6
await start(6);await consult(6);await I('gate');await I('guard');await click('Շարունակել');await I('ana');await click('Քիմիական');await click('Շարունակել');await I('anahit');await click('Շարունակել');await report(6);
// L7
await start(7);await consult(7);await I('gate');await I('sh24');await click('Շարունակել');await I('sigs');
await pg.evaluate(()=>{const bs=[...document.querySelectorAll('.sigs button')];bs[1].click();bs[3].click()});await click('Ստուգել');await click('Շարունակել');await report(7);
// L8
await start(8);await consult(8);
for(let i=0;i<6;i++){await I('i'+i);await click('Շարունակել')}
console.log(await st());
await I('ana');
for(let i=0;i<6;i++){const need=[,'Ցավազրկող','Վիրակապ'];const n=['Ցավազրկող','Վիրակապ','lab','Ցավազրկող','lab','Վիրակապ'][i];if(n!=='lab'){await I(n==='Ցավազրկող'?'sh22':'sh24')}await I('i'+i)}
await report(8);
console.log('ERRORS',errs);
await b.close()})();
