// Fotos liegen auf dem Gerät (IndexedDB); sync.js gleicht sie mit dem privaten Speicher ab.
"use strict";
(()=>{
let db=null;
const offen=()=>db??=new Promise((ok,fehler)=>{const r=indexedDB.open("planer-fotos",1);r.onupgradeneeded=()=>r.result.createObjectStore("f");r.onsuccess=()=>ok(r.result);r.onerror=()=>fehler(r.error)});
async function tue(modus,aktion){
  const t=(await offen()).transaction("f",modus),r=aktion(t.objectStore("f"));
  return new Promise((ok,fehler)=>{t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>fehler(t.error)});
}
const urls=new Map();
const hole=id=>tue("readonly",s=>s.get(id));
window.fotos={
  hole,
  speichere:(id,blob)=>tue("readwrite",s=>s.put(blob,id)),
  async loesche(id){const u=urls.get(id);if(u){URL.revokeObjectURL(u);urls.delete(id)}await tue("readwrite",s=>s.delete(id))},
  leere:()=>tue("readwrite",s=>s.clear()),
  async url(id){
    if(urls.has(id))return urls.get(id);
    let b=await hole(id);
    if(!b)b=await window.ladeFoto?.(id).catch(()=>null);
    if(!b)return null;
    if(!urls.has(id))urls.set(id,URL.createObjectURL(b));
    return urls.get(id);
  }
};
})();
