// Liest den Monats-Dienstplan (ALEX-PDF) direkt auf dem Gerät. Die Datei wird nirgends hochgeladen.
"use strict";
(()=>{
const MONATE=["Januar","Februar","März","April","Mai","Juni","Juli","August","September","Oktober","November","Dezember"];
const DIENSTE={
  ND:["Nachtdienst","21:00","09:00",12],S:["Spätdienst","14:30","21:30",7],S3:["Spätdienst","14:30","20:00",5.5],
  "S3*":["Spätdienst","14:30","19:00",4.5],SF:["Spätdienst","12:30","21:30",9],S1F:["Spätdienst","12:30","20:00",7.5],
  WS:["Wochenendschluss","09:30","21:30",12],WF:["Wochenende Früh","08:30","20:00",11.5],WFD:["Wochenende","07:00","19:30",12.5],
  FD:["Frühdienst","06:00","09:00",3],F1:["Frühdienst","07:00","09:00",2],F2:["Frühdienst","07:00","11:00",4],
  T:["Team","09:30","12:30",3],TB:["Tagesbetreuung","09:00","13:00",4],SV:["SV","10:50","12:30",1.67],DB:["DB","09:00","13:00",4],
  X:["Frei","08:00","18:00",0],Ug:["Urlaub","","",0],ZAg:["Zeitausgleich","","",0],ZAb:["Zeitausgleich beantragt","","",0]
};
let pdfjs=null;
async function lade(){
  if(!pdfjs){pdfjs=await import("./vendor/pdf.min.mjs");pdfjs.GlobalWorkerOptions.workerSrc="./vendor/pdf.worker.min.mjs"}
  return pdfjs;
}
// Ergebnis: Monat und für jede Person ihre Zellen je Tag.
async function lies(datei){
  const lib=await lade(),doc=await lib.getDocument({data:await datei.arrayBuffer()}).promise,personen=[];
  let monat="";
  for(let p=1;p<=doc.numPages;p++){
    const seite=await doc.getPage(p),vp=seite.getViewport({scale:3});
    const texte=(await seite.getTextContent()).items.filter(i=>i.str.trim()).map(i=>{
      const[x,y]=vp.convertToViewportPoint(i.transform[4],i.transform[5]);
      return{s:i.str.trim(),x,y,w:i.width*3};
    });
    for(const t of texte){const m=t.s.match(new RegExp("("+MONATE.join("|")+")\\s+(\\d{4})"));if(m)monat=m[2]+"-"+String(MONATE.indexOf(m[1])+1).padStart(2,"0")}
    const kopf=texte.find(t=>t.s==="Datum");if(!kopf)continue;
    const tage=texte.filter(t=>/^(0[1-9]|[12]\d|3[01])$/.test(t.s)&&t.x>kopf.x&&t.y>kopf.y&&t.y<kopf.y+160).map(t=>({tag:Number(t.s),x:t.x+t.w/2})).sort((a,b)=>a.x-b.x);
    if(tage.length<28)continue;
    const breite=(tage.at(-1).x-tage[0].x)/(tage.length-1),links=tage[0].x-breite/2,rechts=tage.at(-1).x+breite/2;
    const stunden=texte.filter(t=>t.x<links&&/^\d{1,2},\d{2}$/.test(t.s)).sort((a,b)=>a.y-b.y);
    if(!stunden.length)continue;
    const hoehe=stunden.length>1?Math.min(...stunden.slice(1).map((t,i)=>t.y-stunden[i].y)):120;
    const canvas=document.createElement("canvas");canvas.width=vp.width;canvas.height=vp.height;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    await seite.render({canvasContext:ctx,canvas,viewport:vp}).promise;
    const bild=ctx.getImageData(0,0,canvas.width,canvas.height);
    const rot=(x,y)=>{for(let d=-4;d<=4;d++){const i=(Math.round(y)*bild.width+Math.round(x+d))*4,c=bild.data;if(c[i]>200&&c[i+1]<80&&c[i+2]<80)return true}return false};
    for(const h of stunden){
      const linksText=y=>texte.filter(t=>t.x<h.x&&Math.abs(t.y-y)<hoehe*.15).sort((a,b)=>a.x-b.x).map(t=>t.s).join(" ");
      const vorname=texte.filter(t=>t.x<links&&t.x<links-(links*.5)&&t.y>h.y+hoehe*.2&&t.y<h.y+hoehe*.65).sort((a,b)=>a.x-b.x)[0];
      const name=(linksText(h.y)+" "+(vorname?vorname.s:"")).trim();
      // Die Zeile reicht über die Namenszeile (Nachname) und die Vornamenszeile.
      const mitte=vorname?(h.y+vorname.y)/2-hoehe*.1:h.y+hoehe*.1,oben=mitte-hoehe/2,zellen={};
      for(const t of texte.filter(t=>t.y>oben&&t.y<oben+hoehe&&t.x+t.w/2>links&&t.x+t.w/2<rechts)){
        // Eng stehende Nachbarzellen können in einem Textstück landen.
        const teile=DIENSTE[t.s]?[t.s]:t.s.match(/ZAg|ZAb|Ug|WFD|WF|WS|ND|SV|SF|S1F|S3\*|S3|S|FD|F1|F2|TB|DB|T|X|\S+/g);
        teile.forEach((code,n)=>{
          const x=t.x+t.w*(n+.5)/teile.length,d=tage.reduce((a,b)=>Math.abs(b.x-x)<Math.abs(a.x-x)?b:a);
          (zellen[d.tag]??={codes:[]}).codes.push({code,y:t.y,x});
        });
      }
      for(const[tag,z]of Object.entries(zellen)){
        const x=tage.find(d=>d.tag===Number(tag)).x;
        z.codes.sort((a,b)=>a.y-b.y||a.x-b.x);z.codes=z.codes.map(c=>c.code);
        z.gestrichen=!z.codes.some(c=>/^W|ZA/.test(c))&&[.15,.85].every(f=>rot(x-breite/2+breite*f,oben+hoehe*f));
      }
      personen.push({name,zellen});
    }
  }
  if(!monat||!personen.length)throw new Error("format");
  return{monat,personen};
}
// Aus den Zellen werden Kalendereinträge. Nachtdienste erscheinen an beiden Tagen.
function eintraege(monat,zellen){
  const liste=[],unbekannt=[];
  const plus=(s,n)=>{const d=new Date(s+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
  for(const[t,z]of Object.entries(zellen).sort((a,b)=>a[0]-b[0])){
    const tag=monat+"-"+t.padStart(2,"0");
    z.codes.forEach((code,n)=>{
      const d=DIENSTE[code];if(!d){unbekannt.push(Number(t)+".: "+code);return}
      const[titel,von,bis,stunden]=d,nacht=bis&&bis<von,id="dp-"+monat+"-"+t+"-"+n;
      const basis={art:"termin",kat:code==="X"?"privat":"arbeit",wdh:"",quelle:"dienstplan",monat};
      const hinweis=["Dienstplan: "+code,nacht?"bis "+bis+" am nächsten Tag":"",z.gestrichen?"im Plan rot durchgestrichen":""].filter(Boolean).join(" · ");
      liste.push({id,code,titel,tag,zeit:von,ende:nacht?"23:59":bis,stunden,notiz:hinweis,gestrichen:z.gestrichen,...basis,
        folge:nacht?{id:id+"b",titel:titel+" (Ende)",tag:plus(tag,1),zeit:"00:00",ende:bis,stunden:0,notiz:"Dienstplan: "+code+" vom Vortag",...basis}:null});
    });
  }
  return{liste,unbekannt};
}
window.dienstplan={lies,eintraege};
})();
