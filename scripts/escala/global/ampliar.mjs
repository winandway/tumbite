// Únicamente los perfiles sintéticos 301-500. Sin SQL, identidades ni plazos del cliente.
import { createHash } from 'node:crypto';
const serie = 'WITH RECURSIVE n(i) AS (SELECT 301 UNION ALL SELECT i+1 FROM n WHERE i<500) ';
export function altas() {
  const sql = [
    serie + `INSERT INTO usuarios(id,correo,nombre,rol,clave_hash,creado_en)
      SELECT 'carga-arr-'||i,'carga-arr'||i||'@carga.invalid','Carga '||i,'repartidor','x',datetime('now') FROM n`,
    serie + `INSERT INTO repartidores(usuario_id,conectado,lat,lng,ubicacion_en,zona_id)
      SELECT 'carga-arr-'||i,1,8.60+(i%50)/1000.0,-71.65-(i%40)/1000.0,datetime('now'),'VE-MER-ELVIGIA' FROM n`
  ];
  for (let i=301;i<=500;i+=25) {
    const filas = Array.from({length:25},(_,k)=>{
      const id = createHash('sha256').update('carga-arranque-'+String(i+k).padStart(6,'0')).digest('hex');
      return `('${id}','carga-arr-${i+k}',datetime('now','+8 hours'),'repartidor')`;
    });
    sql.push('INSERT INTO sesiones(id,usuario_id,expira_en,papel) VALUES '+filas.join(','));
  }
  return sql;
}
export function temporal(ahora) {
  return `import app from './entrada.mjs';
  export default {async fetch(req,env,ctx){
    const u=new URL(req.url);
    if (u.pathname!=='/f13/alta500') return app.fetch(req,env,ctx);
    const cerrado=()=>new Response(null,{status:403});
    if(req.method!=='POST'||req.headers.get('transfer-encoding')||Number(req.headers.get('content-length')??0)!==0||u.search||Date.now()>${ahora+150000})return cerrado();
    if(req.body && !(await req.body.getReader().read()).done)return cerrado();
    u.pathname='/f13/comprobar';
    const control=await app.fetch(new Request(u,{headers:req.headers}),env,ctx);
    if(control.status!==200)return cerrado();
    const marca=await control.json();
    if(marca.modo!=='sintetico'||marca.destino!=='divoox-preview-f13-global')return cerrado();
    const db=env.DB;
    const q=await db.prepare("SELECT COUNT(*) n, SUM(rol='repartidor' AND id LIKE 'carga-arr-%' AND correo LIKE '%@carga.invalid') s FROM usuarios").first();
    if(q.n!==300||q.s!==300)return cerrado();
    const r=await db.batch(${JSON.stringify(altas())}.map(s=>db.prepare(s)));
    return new Response(null,{status:r.every(x=>x.success)?204:500});
  }}`;
}
