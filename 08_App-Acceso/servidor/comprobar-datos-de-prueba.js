// Compara la base del servidor con los datos de prueba de src/seed.js. Solo lee; nunca imprime datos personales.
// Uso (desde 08_App-Acceso): node servidor/comprobar-datos-de-prueba.js
const {DatabaseSync}=require('node:sqlite');
const db=new DatabaseSync(process.env.HOME+'/datos/casasdelmediterraneo/mediterra.db',{readOnly:true});
const {buildDataset}=require(process.cwd()+'/src/seed');
const ds=buildDataset();
const rows=c=>db.prepare('SELECT id,data FROM docs WHERE col=?').all(c).map(r=>JSON.parse(r.data));
const cmp=(col,semilla,claves)=>{
  const srv=rows(col); const firma=o=>claves.map(k=>String(o[k]??'')).join('|');
  const set=new Set(semilla.map(firma));
  const iguales=srv.filter(o=>set.has(firma(o)));
  const distintos=srv.filter(o=>!set.has(firma(o)));
  console.log(`${col.padEnd(14)} en servidor ${srv.length} · iguales a los de prueba ${iguales.length} · distintos ${distintos.length}`+(distintos.length?` · ids distintos: ${distintos.map(d=>d.id).join(',')}`:''));
  return distintos;
};
const dOpp=cmp('opportunities',ds.opportunities,['owner','calle','num','m2']);
const dLead=cmp('leads',ds.leads,['name','phone']);
const dProp=cmp('properties',ds.properties,['ref','barrio','m2']);
// Campos que difieren en los distintos (solo NOMBRES de campos, nunca valores)
const diff=(col,dist,semilla,clave)=>dist.forEach(o=>{const s=semilla.find(x=>x[clave]===o[clave]);console.log(`  ${col} ${o.id}: ${s?'mismo '+clave+', cambian: '+Object.keys(o).filter(k=>JSON.stringify(o[k])!==JSON.stringify(s[k])&&!['created_at','id','ascensor','asc'].includes(k)).join(','):'no está en los de prueba'}`)});
diff('opportunities',dOpp,ds.opportunities,'owner');diff('leads',dLead,ds.leads,'name');diff('properties',dProp,ds.properties,'ref');
const t={};rows('activities').forEach(a=>t[a.type]=(t[a.type]||0)+1);console.log('actividades por tipo:',JSON.stringify(t));
