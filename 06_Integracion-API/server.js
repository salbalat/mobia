/*
 * Mediterra IA — Proxy de datos
 * Guarda el token de Inmovilla en el servidor y expone JSON limpio al front.
 * Modo mock por defecto (datos simulados de Valencia); modo real con Inmovilla
 * cuando hay INMOVILLA_TOKEN y MOCK_MODE !== "true".
 */
const express = require("express");
const inmovilla = require("./inmovilla");

const app = express();
app.use(express.json());

// CORS para que el prototipo (file:// o localhost) pueda llamar al proxy.
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Headers", "Content-Type");
  next();
});

const MOCK = process.env.MOCK_MODE === "true" || !process.env.INMOVILLA_TOKEN;

/* ---------------- datos simulados (seeded) ---------------- */
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
let rnd = mulberry32(20260626);
const pick=a=>a[Math.floor(rnd()*a.length)], ri=(a,b)=>Math.floor(rnd()*(b-a+1))+a;
const BARRIOS=[["Russafa",3200],["El Carmen",3400],["El Cabanyal",2900],["Benimaclet",2600],["Mestalla / Pla del Real",3300],["Gran Vía / Extramurs",3100],["Patraix",2300],["Campanar",2800],["Algirós",2500],["Quatre Carreres",2400],["Jesús",2200],["Poblats Marítims",2700],["L'Eixample",3300],["Benimàmet",1900]];
const barrioM2=n=>(BARRIOS.find(b=>b[0]===n)||[,2500])[1];
const NAMES=["María","José","Carmen","Antonio","Vicente","Pilar","Rafael","Amparo","Salvador","Teresa","Lucía","Empar","Ximo","Andreu"];
const APE=["García","Martínez","López","Ferrer","Gimeno","Soler","Marí","Llopis","Esteve","Roig","Català","Server"];
const ESTADOS=[["A reformar",.82],["Buen estado",1.0],["Reformado / nuevo",1.12]];
const PLANTAS=[["Bajo",.94],["Intermedia",1.0],["Ático",1.10]];
const SIGNALS=[["Valoración online reciente",30],["Herencia / sucesión",26],["Cliente histórico",22],["Fin de alquiler de larga duración",18],["Mudanza / traslado",17],["Anuncio decae en portal",16]];

function valuation({barrio,m2,estadoF=1,plantaF=1,asc="Sí",ext="Exterior",planta="Intermedia"}){
  const base=barrioM2(barrio); let v=m2*base*estadoF*plantaF;
  if(asc==="No"&&planta!=="Bajo") v*=0.90;
  if(ext==="Interior") v*=0.93;
  return { value:Math.round(v), min:Math.round(v*0.93), max:Math.round(v*1.07), ppm:Math.round(v/m2), base };
}

function mockOpportunities(){
  rnd=mulberry32(20260626); const out=[];
  for(let i=0;i<46;i++){
    const [b]=pick(BARRIOS), m2=ri(58,165), hab=ri(1,4)+1;
    const [estN,estF]=pick(ESTADOS), [plN,plF]=pick(PLANTAS);
    const asc=rnd()>0.25?"Sí":"No", ext=rnd()>0.3?"Exterior":"Interior";
    const sigs=[]; const pool=[...SIGNALS]; const ns=ri(1,3);
    for(let k=0;k<ns;k++) sigs.push(pool.splice(Math.floor(rnd()*pool.length),1)[0]);
    let raw=sigs.reduce((a,s)=>a+s[1],0)+ri(-6,10); raw+=({Russafa:6,"El Cabanyal":5})[b]||0;
    const score=Math.max(38,Math.min(97,Math.round(raw)));
    const val=valuation({barrio:b,m2,estadoF:estF,plantaF:plF,asc,ext,planta:plN}).value;
    out.push({id:i,owner:pick(NAMES)+" "+pick(APE),barrio:b,m2,hab,estN,plN,asc,score,val,
      sigs:sigs.map(s=>({t:s[0],w:s[1]})),phone:"6"+ri(10,79)+" "+ri(100,899)+" "+ri(100,899)});
  }
  return out.sort((a,b)=>b.score-a.score);
}
function mockCartera(){
  rnd=mulberry32(99); const out=[];
  for(let i=0;i<9;i++){ const [b]=pick(BARRIOS), m2=ri(60,150), [,estF]=pick(ESTADOS), [plN,plF]=pick(PLANTAS);
    out.push({ref:"CM-"+ri(1000,9999),b,tipo:pick(["Piso","Ático","Dúplex","Estudio"]),
      price:Math.round(valuation({barrio:b,m2,estadoF:estF,plantaF:plF,planta:plN}).value/1000)*1000,m2,estado:"pub"}); }
  return out;
}
function mockLeads(){
  rnd=mulberry32(7); const cart=mockCartera(); const CAN=["Idealista","Fotocasa","Habitaclia","Web propia"]; const out=[];
  for(let i=0;i<11;i++){ const c=pick(cart); const first=pick(NAMES);
    out.push({id:i,name:first+" "+pick(APE),first,canal:pick(CAN),inm:c,
      budget:Math.round(c.price*(0.88+rnd()*0.26)/1000)*1000,tier:pick(["A","B","C"]),
      minsAgo:ri(1,55),responded:rnd()>0.2,phone:"6"+ri(10,79)+" "+ri(100,899)+" "+ri(100,899)}); }
  return out;
}

/* ---------------- rutas ---------------- */
const wrap=(realFn,mockFn)=>async(req,res)=>{
  try { res.json({ source: MOCK?"mock":"inmovilla", data: MOCK?mockFn():await realFn() }); }
  catch(e){ res.status(502).json({ error:e.message, hint:"Revisa INMOVILLA_TOKEN / endpoints en inmovilla.js" }); }
};

app.get("/api/health", (req,res)=>res.json({ ok:true, mode:MOCK?"mock":"inmovilla" }));
app.get("/api/opportunities", wrap(inmovilla.getOpportunities, mockOpportunities));
app.get("/api/cartera",       wrap(inmovilla.getCartera,       mockCartera));
app.get("/api/leads",         wrap(inmovilla.getLeads,         mockLeads));
app.post("/api/valuation", (req,res)=>{
  const p=req.body||{};
  const estadoF=(ESTADOS.find(e=>e[0]===p.estado)||[,1])[1];
  const plantaF=(PLANTAS.find(x=>x[0]===p.planta)||[,1])[1];
  res.json({ source:"avm", data: valuation({barrio:p.barrio||"Russafa",m2:+p.m2||90,estadoF,plantaF,asc:p.asc,ext:p.ext,planta:p.planta}) });
});

const PORT=process.env.PORT||4137;
app.listen(PORT,()=>console.log(`Mediterra IA proxy en http://localhost:${PORT}  [modo ${MOCK?"mock":"inmovilla"}]`));
