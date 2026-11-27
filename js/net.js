// Networking: PeerJS (online) or BroadcastChannel (same-browser tabs, #bc).
/* global Peer */
export function netBC(code,isHost,onMsg,onStatus){
  const ch=new BroadcastChannel('k5-'+code),id=isHost?'host':'c'+Math.random().toString(36).slice(2,7);
  ch.onmessage=e=>{const d=e.data;if(isHost&&d.to==='host')onMsg(d.m,d.from);if(!isHost&&d.to==='all')onMsg(d.m,'host')};
  setTimeout(()=>{onStatus('open',id);if(!isHost)ch.postMessage({to:'host',from:id,m:{k:'join'}})},60);
  addEventListener('beforeunload',()=>{if(!isHost)ch.postMessage({to:'host',from:id,m:{k:'leave'}})});
  return {send:m=>ch.postMessage({to:'host',from:id,m}),bcast:m=>ch.postMessage({to:'all',m}),close:()=>{if(!isHost)ch.postMessage({to:'host',from:id,m:{k:'leave'}});ch.close()}};
}
export function netPeer(code,isHost,onMsg,onStatus){
  const pid='korpus5-g532-'+code.toLowerCase();
  if(isHost){
    const peer=new Peer(pid),conns=new Map();
    peer.on('open',()=>onStatus('open','host'));
    peer.on('connection',c=>{c.on('open',()=>{conns.set(c.peer,c);onMsg({k:'join'},c.peer)});c.on('data',d=>onMsg(d,c.peer));c.on('close',()=>{conns.delete(c.peer);onMsg({k:'leave'},c.peer)})});
    peer.on('error',e=>onStatus('err',e.type));
    return {send:()=>{},bcast:m=>conns.forEach(c=>{if(c.open)c.send(m)}),close:()=>peer.destroy()};
  }
  const peer=new Peer();let conn=null;
  peer.on('open',id=>{conn=peer.connect(pid,{reliable:true});conn.on('open',()=>onStatus('open',id));conn.on('data',d=>onMsg(d,'host'));conn.on('close',()=>onStatus('closed'))});
  peer.on('error',e=>onStatus('err',e.type));
  return {send:m=>{if(conn&&conn.open)conn.send(m)},bcast:()=>{},close:()=>peer.destroy()};
}
export const ERR={'unavailable-id':'Այս կոդով սենյակ արդեն կա, փորձիր նորից։','peer-unavailable':'Այս կոդով սենյակ չգտնվեց։ Ստուգիր կոդը։','network':'Ինտերնետի խնդիր կա։','server-error':'Սերվերը չի պատասխանում, փորձիր մի փոքր ուշ։','browser-incompatible':'Այս բրաուզերը չի աջակցում օնլայն խաղը։'};