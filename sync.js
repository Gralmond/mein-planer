// Speichert alles auf dem Gerät und gleicht es mit Supabase ab, sobald Internet da ist.
"use strict";
(()=>{
const URL_="https://zwmikonwwfiegtniukpf.supabase.co";
const KEY="sb_publishable_vipsumLmEkJUz2qxLTY05w_eemJVy8B"; // öffentlich; die Daten schützt Row Level Security
const lies=(k,s)=>{try{return JSON.parse(localStorage.getItem(k))??s}catch{return s}};
const merke=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
let docs=lies("planer.docs",{}),session=lies("planer.session",null),cursor=lies("planer.cursor",null);
let hoerer=null,laeuft=null,nochmal=false,timer=0,stand="";
const $=id=>document.getElementById(id);
const zeit=s=>Date.parse(s)||0;
function emit(){hoerer&&hoerer({docs:Object.entries(docs).filter(([,d])=>!d.geloescht).map(([id,d])=>({id,data:()=>structuredClone(d.data)}))})}
function speichere(id,data,geloescht){
  const vorher=docs[id];
  const neu={data,geloescht,geaendert_am:new Date(Math.max(Date.now(),zeit(vorher?.geaendert_am)+1)).toISOString(),dirty:true};
  const naechste={...docs,[id]:neu};merke("planer.docs",naechste);docs=naechste;
  emit();zeige();clearTimeout(timer);timer=setTimeout(sync,1000);
}
const col={
  doc:id=>({
    set:async v=>speichere(id,v,false),
    update:async v=>speichere(id,{...docs[id]?.data,...v},false),
    delete:async()=>speichere(id,{},true)
  }),
  onSnapshot:f=>{hoerer=f;emit()}
};
window.claude={use:async n=>n==="db"?{collection:()=>col}:{id:async()=>"lokal"}};

async function api(pfad,opt={},token){
  const r=await fetch(URL_+pfad,{...opt,headers:{apikey:KEY,"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{}),...opt.headers}});
  const text=await r.text(),body=text?JSON.parse(text):null;
  if(!r.ok){const e=new Error(body?.msg||body?.message||body?.error_description||r.status);e.status=r.status;throw e}
  return body;
}
function setzeSession(s){
  session=s&&{access:s.access_token,refresh:s.refresh_token,bis:Date.now()+s.expires_in*1000,uid:s.user.id,mail:s.user.email};
  merke("planer.session",session);
}
async function token(){
  if(session.bis-Date.now()>60000)return session.access;
  try{setzeSession(await api("/auth/v1/token?grant_type=refresh_token",{method:"POST",body:JSON.stringify({refresh_token:session.refresh})}))}
  catch(e){if(e.status===400||e.status===401){setzeSession(null)}throw e}
  return session.access;
}
const fotoPfad=id=>URL_+"/storage/v1/object/fotos/"+session.uid+"/"+id;
async function fotoAnfrage(id,opt={}){
  const t=await token();
  const res=await fetch(fotoPfad(id),{...opt,headers:{apikey:KEY,Authorization:"Bearer "+t,...opt.headers}});
  if(!res.ok&&!(opt.method==="DELETE"&&(res.status===400||res.status===404))){const e=new Error("Foto "+res.status);e.status=res.status;throw e}
  return res;
}
window.ladeFoto=async id=>{
  if(!session||!navigator.onLine)return null;
  const b=await(await fotoAnfrage(id)).blob();await fotos.speichere(id,b);return b;
};
async function hole(){
  // Eine Minute Überlappung, damit gleichzeitig gespeicherte Änderungen nicht verloren gehen.
  let ab=cursor?new Date(zeit(cursor)-60000).toISOString():"1970-01-01T00:00:00Z",neu=false;
  for(let seite=0;;seite++){
    const rows=await api("/rest/v1/eintraege?select=id,data,geloescht,geaendert_am,server_am&order=server_am.asc,id.asc&limit=500&offset="+seite*500+"&server_am=gte."+encodeURIComponent(ab),{},await token());
    for(const z of rows){
      const l=docs[z.id];
      if(!l||zeit(z.geaendert_am)>zeit(l.geaendert_am)){docs[z.id]={data:z.data,geloescht:z.geloescht,geaendert_am:z.geaendert_am,dirty:false};neu=true}
      if(zeit(z.server_am)>zeit(cursor))cursor=z.server_am;
    }
    if(rows.length<500)break;
  }
  merke("planer.docs",docs);merke("planer.cursor",cursor);
  if(neu)emit();
}
async function sende(){
  const offen=Object.entries(docs).filter(([,d])=>d.dirty);
  // Erst die Fotodateien, dann die Einträge dazu.
  for(const[id,d]of offen.filter(([id])=>id.startsWith("foto-"))){
    if(d.geloescht){await fotoAnfrage(id,{method:"DELETE"});continue}
    const b=await fotos.hole(id);
    if(b)await fotoAnfrage(id,{method:"POST",headers:{"Content-Type":"image/jpeg","x-upsert":"true"},body:b});
  }
  for(let i=0;i<offen.length;i+=200){
    const teil=offen.slice(i,i+200);
    await api("/rest/v1/eintraege?on_conflict=user_id,id",{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=minimal"},
      body:JSON.stringify(teil.map(([id,d])=>({user_id:session.uid,id,data:d.data,geloescht:d.geloescht,geaendert_am:d.geaendert_am})))},await token());
    for(const[id,d]of teil)if(docs[id].geaendert_am===d.geaendert_am)docs[id].dirty=false;
    merke("planer.docs",docs);
  }
}
function sync(){
  if(!session||!navigator.onLine){zeige();return Promise.resolve()}
  if(laeuft){nochmal=true;return laeuft}
  laeuft=(async()=>{
    try{stand="Wird abgeglichen …";zeige();await hole();await sende();await hole();
      // Neue Fotos gleich mitladen, damit sie auch offline da sind.
      for(const[id,d]of Object.entries(docs))if(id.startsWith("foto-")&&!d.geloescht&&!await fotos.hole(id))await window.ladeFoto(id).catch(()=>null);
      stand=""}
    catch(e){stand=e instanceof TypeError?"Keine Verbindung. Änderungen bleiben gespeichert.":"Abgleich fehlgeschlagen: "+e.message}
  })().finally(()=>{laeuft=null;zeige();if(nochmal){nochmal=false;sync()}});
  return laeuft;
}
function zeige(){
  if(!$("sync"))return;
  const offen=Object.values(docs).filter(d=>d.dirty).length;
  $("sync").textContent=!session?"Nur auf diesem Gerät · Anmelden":!navigator.onLine?"Offline"+(offen?" · "+offen+" nicht abgeglichen":""):stand||(offen?offen+" werden gleich abgeglichen":"Abgeglichen");
  $("anmelden").hidden=!!session;$("angemeldet").hidden=!session;
  $("wer").textContent=session?"Angemeldet als "+session.mail:"";
  $("syncinfo").textContent=stand;
}
// Sicherung: alle Einträge als Text, und wieder einlesen.
const sicherung=()=>JSON.stringify({planer:1,docs:Object.entries(docs).filter(([,d])=>!d.geloescht).map(([id,d])=>({...d.data,id}))});
function einlesen(text){
  const s=JSON.parse(text);if(s.planer!==1||!Array.isArray(s.docs))throw new Error("format");
  let n=0;for(const{id,...data}of s.docs)if(typeof id==="string"&&!docs[id]){speichere(id,data,false);n++}
  return n;
}
addEventListener("DOMContentLoaded",()=>{
  $("sync").onclick=()=>{zeige();$("kdlg").showModal()};
  $("kzu").onclick=()=>$("kdlg").close();
  $("login").onsubmit=async ev=>{
    ev.preventDefault();$("kfehler").textContent="";
    try{
      const s=await api("/auth/v1/token?grant_type=password",{method:"POST",body:JSON.stringify({email:$("mail").value.trim(),password:$("pw").value})});
      const besitzer=lies("planer.besitzer",null);
      if(besitzer&&besitzer!==s.user.id&&Object.values(docs).some(d=>d.dirty)){$("kfehler").textContent="Auf diesem Gerät gibt es noch nicht abgeglichene Einträge des anderen Kontos. Melde dich zuerst dort an.";return}
      if(besitzer&&besitzer!==s.user.id){await fotos.leere();docs={};merke("planer.docs",docs);emit()}
      merke("planer.besitzer",s.user.id);cursor=null;merke("planer.cursor",null);
      setzeSession(s);$("pw").value="";stand="";await sync();
    }catch(e){$("kfehler").textContent=e instanceof TypeError?"Zum Anmelden brauchst du Internet.":"Anmelden fehlgeschlagen. Prüfe E-Mail und Passwort."}
  };
  $("jetzt").onclick=()=>sync();
  $("logout").onclick=()=>{setzeSession(null);stand="";zeige()};
  $("kopieren").onclick=async()=>{
    $("daten").value=sicherung();$("daten").select();
    try{await navigator.clipboard.writeText($("daten").value);$("kfehler").textContent="Sicherung kopiert."}
    catch{$("kfehler").textContent="Bitte den markierten Text selbst kopieren."}
  };
  $("einlesen").onclick=()=>{
    try{const n=einlesen($("daten").value.trim());$("daten").value="";$("kfehler").textContent=n+" Einträge übernommen."}
    catch{$("kfehler").textContent="Das ist keine gültige Sicherung."}
  };
  zeige();sync();
});
addEventListener("online",sync);addEventListener("offline",zeige);
addEventListener("visibilitychange",()=>{if(!document.hidden)sync()});
addEventListener("storage",ev=>{if(ev.key==="planer.docs"){docs=lies("planer.docs",{});emit();zeige()}if(ev.key==="planer.session"){session=lies("planer.session",null);zeige()}});
setInterval(()=>{if(!document.hidden)sync()},60000);
if("serviceWorker"in navigator)navigator.serviceWorker.register("sw.js");
})();
