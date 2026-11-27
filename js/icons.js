// Inventory / item icons drawn on 2D canvases.
export function ikind(n){if(n.startsWith('Նմուշ')||n.endsWith('նմուշ'))return 'tube';if(n.startsWith('Արդյունք'))return 'result';if(n.startsWith('Օրագրի'))return 'page';if(n.startsWith('Թղթապանակ'))return 'folder';
  return {'Ձայնագրիչ':'dict','Բանալի-քարտ':'card','Հեռախոս':'phone','Հակաբիոտիկ':'bottle','Հաբեր':'blister','Ցավազրկող':'painbox','Վիրակապ':'bandage','Մատյան':'log','Գիրք':'book','Լապտեր':'torch','Սուրճ':'coffee','Բաժակ':'cup','Ջերմաչափ':'thermo','Ձեռնոցներ':'gloves'}[n]||'box'}
export function drawIcon(c,n){
  const k=ikind(n);c.lineWidth=3;c.strokeStyle='#2b1f17';c.lineJoin='round';
  const R=(x,y,w,h,f)=>{c.fillStyle=f;c.beginPath();if(c.roundRect)c.roundRect(x,y,w,h,5);else c.rect(x,y,w,h);c.fill();c.stroke()};
  const C=(x,y,r,f)=>{c.fillStyle=f;c.beginPath();c.arc(x,y,r,0,7);c.fill();c.stroke()};
  switch(k){
  case 'dict':R(14,8,36,48,'#3d3d3d');c.fillStyle='#8a8a8a';for(let i=0;i<4;i++)c.fillRect(20,14+i*6,24,3);C(32,45,6,'#d8322e');break;
  case 'card':R(6,16,52,34,'#2c6fd0');c.fillStyle='#f2c14e';c.fillRect(13,24,13,10);c.fillStyle='#fff';c.fillRect(13,40,38,3);break;
  case 'tube':c.save();c.translate(32,32);c.rotate(.5);R(-8,-24,16,50,'#f4f8fa');c.fillStyle='#c0262b';c.fillRect(-6,2,12,21);R(-10,-30,20,9,'#5f9ae8');c.restore();break;
  case 'result':R(12,6,40,52,'#fff');c.strokeStyle='#2f8a6e';c.beginPath();c.moveTo(18,42);c.lineTo(26,30);c.lineTo(34,36);c.lineTo(46,16);c.stroke();c.strokeStyle='#2b1f17';break;
  case 'page':R(12,6,40,52,'#f6e7b8');c.strokeStyle='#b39b6a';c.lineWidth=2;for(let i=0;i<5;i++){c.beginPath();c.moveTo(18,17+i*8);c.lineTo(46,17+i*8);c.stroke()}c.strokeStyle='#2b1f17';c.lineWidth=3;break;
  case 'folder':R(6,10,22,10,'#d9a85a');R(6,16,52,40,'#efc77c');c.fillStyle='#fff';c.fillRect(16,28,28,4);break;
  case 'phone':R(18,4,28,56,'#222');c.fillStyle='#7fb0e8';c.fillRect(22,10,20,38);break;
  case 'bottle':R(18,20,28,38,'#fff');R(20,8,24,13,'#d8322e');c.fillStyle='#5f9a8e';c.fillRect(22,33,20,12);break;
  case 'blister':R(10,12,44,40,'#dfe6e8');for(let i=0;i<3;i++)for(let j=0;j<2;j++)C(20+i*12,24+j*16,5,'#fff');break;
  case 'painbox':R(8,14,48,36,'#fff');c.fillStyle='#d8322e';c.fillRect(28,20,8,24);c.fillRect(20,28,24,8);break;
  case 'bandage':R(34,44,24,11,'#fff');C(30,30,22,'#fff');C(30,30,8,'#e8e2d4');break;
  case 'log':R(10,6,44,52,'#6a4127');c.fillStyle='#e8d9be';c.fillRect(18,16,28,12);c.fillStyle='#4a2c1a';c.fillRect(14,6,4,52);break;
  case 'book':R(12,8,40,48,'#b84a3a');c.fillStyle='#f3e8d6';c.fillRect(45,12,4,40);break;
  case 'torch':c.fillStyle='#fff3a0aa';c.beginPath();c.moveTo(44,22);c.lineTo(63,6);c.lineTo(63,44);c.closePath();c.fill();R(22,24,24,16,'#f2c14e');R(6,26,18,12,'#555');break;
  case 'coffee':R(12,22,32,34,'#fff');c.fillStyle='#6b3d22';c.fillRect(16,26,24,6);c.beginPath();c.arc(46,38,8,-1.4,1.4);c.stroke();c.strokeStyle='#9aa4a8';c.beginPath();c.moveTo(22,17);c.quadraticCurveTo(27,10,22,3);c.moveTo(33,17);c.quadraticCurveTo(38,10,33,3);c.stroke();c.strokeStyle='#2b1f17';break;
  case 'cup':R(18,18,28,38,'#ffffff');c.fillStyle='#dbe9f2';c.fillRect(21,22,22,6);break;
  case 'thermo':c.save();c.translate(32,32);c.rotate(.7);R(-5,-27,10,44,'#f4f8fa');c.fillStyle='#d8322e';c.fillRect(-2,-8,4,24);C(0,20,7,'#d8322e');c.restore();break;
  case 'gloves':R(14,28,30,28,'#7fb0e8');for(let i=0;i<4;i++)R(14+i*7.5,8,7,24,'#7fb0e8');R(40,30,16,9,'#7fb0e8');break;
  default:R(12,12,40,40,'#e8a93c');
  }
  const m=n.match(/\d+/);if(m&&k!=='folder'){C(51,51,11,'#e8a93c');c.fillStyle='#2b1f17';c.font='900 15px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText(m[0],51,52)}
}
const IC={};export function iconC(n){if(!IC[n]){const k=document.createElement('canvas');k.width=k.height=128;const c=k.getContext('2d');c.scale(2,2);drawIcon(c,n);IC[n]=k}return IC[n]}
const IU={};export const iconURL=n=>IU[n]||(IU[n]=iconC(n).toDataURL());