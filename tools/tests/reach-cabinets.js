// Walks to every cabinet doctor/patient and the sitting visitors; prints FAIL for unreachable ones. Needs the same local server.
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1100,height:700}});
pg.on('pageerror',e=>console.log('ERR',e.message));
await pg.goto('http://localhost:8765/index.html');await pg.evaluate(()=>localStorage.setItem('k5_unl','8'));await pg.reload();await pg.click('#introGo');await pg.waitForFunction(()=>document.getElementById('loading').hidden,null,{timeout:60000});
for(const [lvl,ids] of [[1,['doc0','cpat0','chair0','doc1','doc2','doc3']],[2,['doc3','cpat3']],[3,['cpat2']],[5,['cpat1','wait1','rest1']]]){
 await pg.evaluate(l=>{document.querySelectorAll('#lvls button')[l-1].click()},lvl);await pg.click('#soloB');await pg.waitForTimeout(200);await pg.evaluate(()=>document.getElementById('dMore').click());
 for(const id of ids){
  await pg.evaluate(()=>{K5.me.x=13.5;K5.me.y=19.8;K5.me.path=null});await pg.waitForTimeout(100);
  await pg.evaluate(id=>K5.tapWorld(0,0,id),id);
  const ok=await pg.waitForFunction(()=>K5.dlg,null,{timeout:120000}).then(()=>true,()=>false);
  console.log('L'+lvl,id,ok?'OK':'FAIL',await pg.evaluate(()=>document.getElementById('dWho').textContent+' | '+document.getElementById('toast').textContent));
  await pg.evaluate(()=>{const b=[...document.querySelectorAll('#dlg button')].find(b=>/Շարունակել|Ոչ հիմա|Փակել/.test(b.textContent));b&&b.click()});await pg.waitForTimeout(100);
 }
 await pg.evaluate(()=>{document.getElementById('menuB').click();[...document.querySelectorAll('#dlg button')].find(b=>b.textContent.includes('Գլխավոր')).click()});
}
await b.close()})();
