// Projektübersicht: Termin, Ort, Kosten, Aufgaben und Fotos je Projekt.
"use strict";
let pid=null,pbearb=null,kid=null;
const pDocs=typ=>alleDocs.filter(d=>d.typ===typ);
const pKinder=id=>alleDocs.filter(d=>d.projekt===id);
const summeCent=l=>l.reduce((a,x)=>a+x.cents,0);
const feld=c=>(c/100).toFixed(2).replace(".",",");
const lang=s=>fmt(s,{day:"numeric",month:"long",year:"numeric"});
function bis(datum){
  const t=Math.round((parse(datum)-parse(heute))/864e5);
  return t===0?"heute":t===1?"morgen":t>1?"in "+t+" Tagen":"vor "+(-t)+(t===-1?" Tag":" Tagen");
}
function balken(wert,max){const b=el("div","pbalken"+(wert>max?" zuviel":"")),i=el("i");i.style.width=Math.min(100,max?wert/max*100:0)+"%";b.append(i);return b}
function fotoBild(f){
  const img=el("img");img.alt=f.name||"Projektfoto";
  fotos.url(f.id).then(u=>{if(u)img.src=u;else img.alt="Foto wird bei Internet geladen"});
  return img;
}
function zeigeProjekte(){
  const p=pDocs("projekt").find(x=>x.id===pid);
  if(!p)pid=null;
  $("pliste").hidden=!!p;$("pdetail").hidden=!p;
  if(!p){
    const z=$("pkacheln");z.textContent="";
    const liste=pDocs("projekt").sort((a,b)=>(a.datum||"9").localeCompare(b.datum||"9")||a.name.localeCompare(b.name));
    for(const x of liste){
      const k=pKinder(x.id),aus=summeCent(k.filter(d=>d.typ==="pkosten")),offen=k.filter(d=>d.typ==="ptodo"&&!d.fertig).length,n=k.filter(d=>d.typ==="foto").length;
      const b=el("button","pkarte");b.type="button";b.onclick=()=>{pid=x.id;formsLeer();zeichne()};
      b.append(el("b","",x.name),el("span","",x.datum?lang(x.datum)+" · "+bis(x.datum):"Noch kein Datum"),el("span","",x.ort||"Noch kein Ort"),
        el("span","",x.budget?euro(aus)+" von "+euro(x.budget):"Ausgaben: "+euro(aus)));
      if(x.budget)b.append(balken(aus,x.budget));
      b.append(el("span","",offen+" offene To-dos · "+n+" Fotos"));z.append(b);
    }
    if(!liste.length)z.append(el("p","empty","Noch keine Projekte. Lege oben dein erstes an."));
    return;
  }
  const k=pKinder(p.id),kosten=k.filter(d=>d.typ==="pkosten").sort((a,b)=>b.tag.localeCompare(a.tag)),todos=k.filter(d=>d.typ==="ptodo").sort((a,b)=>a.fertig-b.fertig||a.id.localeCompare(b.id)),bilder=k.filter(d=>d.typ==="foto").sort((a,b)=>a.id.localeCompare(b.id));
  const aus=summeCent(kosten),kopf=$("pkopf");kopf.textContent="";
  kopf.append(el("h2","",p.name),el("p","sub",(p.datum?"Voraussichtlich "+lang(p.datum)+" ("+bis(p.datum)+")":"Noch kein Datum")+" · "+(p.ort||"Noch kein Ort")));
  if(p.notiz)kopf.append(el("p","",p.notiz));
  const karten=el("div","karten");
  karten.append(karte("Budget",p.budget||null,p.budget?"":"Noch nicht gesetzt"),karte("Ausgaben",aus,kosten.length+" Posten"),karte(p.budget&&aus>p.budget?"Über dem Budget":"Noch verfügbar",p.budget?p.budget-aus:null,""));
  $("pzahlen").textContent="";$("pzahlen").append(karten);if(p.budget)$("pzahlen").append(balken(aus,p.budget));
  const weg=(d,titel)=>{const x=loeschKnopf("✕","Löschen?",()=>{if(kid===d.id)formsLeer();schreibe(col.doc(d.id).delete())});x.setAttribute("aria-label",titel+" löschen");return x};
  const kl=$("pkosten");kl.textContent="";
  for(const d of kosten){
    const row=el("div","item");farbe(row,"finanzen");
    const b=el("button","txt");b.type="button";b.append(el("b","",d.text),el("small","",fmt(d.tag)));
    b.onclick=()=>{kid=d.id;$("ktext").value=d.text;$("kbetrag").value=feld(d.cents);$("kadd").textContent="Ändern";$("kbetrag").focus()};
    row.append(b,el("span","betrag",euro(d.cents)),weg(d,d.text));kl.append(row);
  }
  if(!kosten.length)kl.append(el("p","empty","Noch keine Ausgaben."));
  const tl=$("ptodos");tl.textContent="";
  for(const d of todos){
    const row=el("div","item"+(d.fertig?" done":""));farbe(row,"privat");
    const c=el("input");c.type="checkbox";c.checked=!!d.fertig;c.setAttribute("aria-label",d.text+" erledigt");c.onchange=()=>schreibe(col.doc(d.id).update({fertig:c.checked}));
    const t=el("span","txt");t.append(el("b","",d.text));row.append(c,t,weg(d,d.text));tl.append(row);
  }
  if(!todos.length)tl.append(el("p","empty","Noch keine To-dos."));
  const fl=$("pfotos");fl.textContent="";
  const plus=el("button","kachel plus","+");plus.type="button";plus.setAttribute("aria-label","Fotos hinzufügen");plus.onclick=()=>$("pdatei").click();fl.append(plus);
  for(const f of bilder){
    const b=el("button","pfoto");b.type="button";b.append(fotoBild(f));
    b.onclick=()=>{const g=$("fdlg"),alt=$("fbild");alt.textContent="";alt.append(fotoBild(f));
      $("fweg").textContent="";const x=loeschKnopf("Foto löschen","Wirklich löschen?",()=>{g.close();schreibe(col.doc(f.id).delete()).then(()=>fotos.loesche(f.id))});$("fweg").append(x);g.showModal()};
    fl.append(b);
  }
}
function formsLeer(){kid=null;for(const f of["kform2","ptform"])$(f).reset();$("kadd").textContent="Hinzufügen";$("pinfo").textContent=""}
function oeffneProjekt(p){
  if(!col)return;pbearb=p?p.id:null;
  $("pname").value=p?.name||"";$("pdatum").value=p?.datum||"";$("port").value=p?.ort||"";$("pbudget").value=p?.budget?feld(p.budget):"";$("pnotiz").value=p?.notiz||"";
  $("pfehler").textContent="";$("pdlg").showModal();
}
$("pneu").onclick=()=>oeffneProjekt();
$("pzurueck").onclick=()=>{pid=null;formsLeer();zeichne()};
$("pedit").onclick=()=>oeffneProjekt(pDocs("projekt").find(x=>x.id===pid));
$("pab").onclick=()=>$("pdlg").close();
$("pform").onsubmit=async ev=>{
  ev.preventDefault();
  const name=$("pname").value.trim(),roh=$("pbudget").value.trim(),budget=roh?cent(roh):0;
  if(!name){$("pfehler").textContent="Bitte gib dem Projekt einen Namen.";return}
  if(budget==null||budget<0){$("pfehler").textContent="Bitte gib das Budget als Zahl ein, z. B. 1500.";return}
  const id=pbearb||neueId();
  if(await schreibe(col.doc(id).set({typ:"projekt",name,datum:$("pdatum").value,ort:$("port").value.trim(),budget,notiz:$("pnotiz").value.trim()}))){$("pdlg").close();pid=id;zeichne()}
  else $("pfehler").textContent="Nicht gespeichert.";
};
const loeschProjekt=loeschKnopf("Projekt löschen","Alles zu diesem Projekt löschen?",async()=>{
  const id=pid;pid=null;
  for(const d of pKinder(id)){await schreibe(col.doc(d.id).delete());if(d.typ==="foto")await fotos.loesche(d.id)}
  await schreibe(col.doc(id).delete());zeichne();
});
$("ploesch").append(loeschProjekt);
$("kform2").onsubmit=async ev=>{
  ev.preventDefault();const text=$("ktext").value.trim(),c=cent($("kbetrag").value);
  if(!text||!(c>0)){$("pinfo").textContent="Bitte Beschreibung und Betrag (größer als 0) eingeben.";return}
  const id=kid||neueId(),alt=alleDocs.find(d=>d.id===id),d={typ:"pkosten",projekt:pid,text,cents:c,tag:alt?.tag||heute};
  formsLeer();await schreibe(col.doc(id).set(d));
};
$("ptform").onsubmit=async ev=>{
  ev.preventDefault();const text=$("pttext").value.trim();if(!text)return;
  formsLeer();await schreibe(col.doc(neueId()).set({typ:"ptodo",projekt:pid,text,fertig:false}));
};
// Fotos werden vor dem Speichern verkleinert, damit sie wenig Platz brauchen.
async function verkleinere(datei){
  const url=URL.createObjectURL(datei);
  try{
    const img=new Image();img.src=url;await img.decode();
    const f=Math.min(1,1600/Math.max(img.width,img.height)),c=document.createElement("canvas");
    c.width=Math.round(img.width*f);c.height=Math.round(img.height*f);
    const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
    return await new Promise((ok,fehler)=>c.toBlob(b=>b?ok(b):fehler(new Error("bild")),"image/jpeg",.82));
  }finally{URL.revokeObjectURL(url)}
}
$("pdatei").onchange=async()=>{
  const ziel=pid,dateien=[...$("pdatei").files];$("pdatei").value="";let fehlt=0;
  for(const d of dateien){
    $("pinfo").textContent="Foto wird gespeichert …";
    try{const id="foto-"+neueId();await fotos.speichere(id,await verkleinere(d));await schreibe(col.doc(id).set({typ:"foto",projekt:ziel,name:d.name}))}
    catch(e){console.error(e);fehlt++}
  }
  $("pinfo").textContent=fehlt?fehlt+" Foto(s) konnten nicht gespeichert werden.":"";
};
$("fzu").onclick=()=>$("fdlg").close();
