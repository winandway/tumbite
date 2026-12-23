import {connect} from 'node:http2';
// El único destino de este transporte es la D1 de Global mediante su Worker específico.
import { createHash } from 'node:crypto';
const hash = (v) => createHash('sha256').update(String(v)).digest('hex');
import { simulador } from '../simulador.mjs';
const nombre = 'divoox-preview-f13-global';
const origen = 'https://divoox-preview-f13-global.divoox-global.workers.dev';
export function validar(c, ahora = Date.now()) {
  if (
    !(process.env.F13_DESTINO
      ? hash(c?.cuenta) === '8910f67483d903aad711ea3032d83e7e5d3a71a6ed2cc6f2a42f74af5d5dba21' &&
        hash(c?.base) === '78a82b257b94f0050fde0ac7cdce1cd936e57a2031496f45c0aa1071500e1ea7'
      : c?.cuenta === '00000000000000000000000000000013' &&
        c.base === '00000000-0000-4000-8000-000000000013') ||
    c.plan !== 'Free'
  )
    throw Error('Destino o plan distinto');
  const fecha = Date.parse(c.consulta);
  if (
    !Number.isFinite(fecha) ||
    fecha > ahora ||
    ahora - fecha > 300000 ||
    Math.floor(fecha / 86400000) !== Math.floor(ahora / 86400000)
  )
    throw Error('Actualizar consumo de Global');
  for (const [usado, limite] of [
    [c.solicitudes, 10000],
    [c.lecturas, 500000],
    [c.escrituras, 10000],
  ]) {
    if (!Number.isSafeInteger(usado) || usado < 0 || usado > limite)
      throw Error('Margen insuficiente o desconocido');
  }
}
export function evaluar(r) {
  const a = r.nuevo,
    b = r.viejo;
  return (
    r.conectados === 500 &&
    r.viejos === 25 &&
    r.minutos === 5 &&
    a.aperturas === 475 &&
    b.aperturas === 25 &&
    [a, b].every(
      (g) =>
        g.iniciosPrimerMinuto === g.aperturas &&
        g.erroresApertura === 0 &&
        g.peticiones > 0 &&
        g.saturaciones === 0 &&
        g.otros5xx === 0 &&
        g.agotadas === 0 &&
        g.fallosHttp === 0 &&
        g.datosEnPantalla.bien === 40 * g.aperturas &&
        g.datosEnPantalla.mal === 0,
    ) &&
    a.esencialesMedidos === 475 &&
    a.esencialMs.p95 > 0 &&
    a.esencialMs.p95 <= 1500
  );
}
export async function medir(c, clave) {
  validar(c);
  if (!clave || clave.length < 32) throw Error('Falta la llave exclusiva del ensayo');
  const control = await fetch(origen + '/f13/comprobar', {
    headers: { 'x-carga-sondeo': clave },
    cache: 'no-store', redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (!control.ok) throw Error('Control bloqueado ' + control.status);
  const marca = await control.json();
  if (marca.destino !== nombre || marca.modo !== 'sintetico' || !marca.huella?.endsWith(':pruebas'))
    throw Error('Marca incorrecta');
  // Un generador de carga. Cada petición conserva sus cabeceras, plazo y reloj.
  // Abrir otra conexión antes de agotar los streams, sin cola ni reintentos.
  const canales = [];
  const enviarH2 = (ruta, init) => new Promise((resolve,reject) => {
    let canal = canales.find(c => !c.fin && !c.s.closed && !c.s.destroyed && c.n < c.tope && c.usos < 7500);
    if (!canal) {
      const s = connect(origen);
      canal = {s,n:0,tope:80,fin:false,usos:0};
      canales.push(canal);
      s.on('remoteSettings', cfg=>{canal.tope=Math.min(80,cfg.maxConcurrentStreams)});
      s.on('goaway',()=>{canal.fin=true});
      s.on('error',e=>{canal.fin=true;reject(e)});
    }
    const stream = canal.s.request({':method':init.method,':path':ruta,...init.headers},{signal:init.signal});
    canal.n++;
    // Retirar el canal antes de 10.000 respuestas. Cada stream se envía una sola vez.
    canal.usos++;
    const trozos=[];
    let cab;
    stream.once('response',h=>{cab=h});
    stream.on('data',b=>trozos.push(b));
    stream.once('error',reject);
    stream.once('aborted',()=>reject(Error('Corte HTTP/2')));
    stream.once('close',()=>{canal.n--;if(!canal.n && canal.usos>=7500)canal.s.close();if(!stream.readableEnded)reject(Error('Cierre HTTP/2'))});
    stream.once('end',()=>{
      try {
        const status=cab[':status'];
        const headers=new Headers();
        for(const k of ['retry-after','content-type','x-f13-d1','x-f13-fallo'])
          if(cab[k]!=null)headers.set(k,String(cab[k]));
        resolve(new Response(status===204||status===304?null:Buffer.concat(trozos),{status,headers}));
      } catch(e){reject(e)}
    });
    stream.end(init.body);
  });
  const lotesD1 = [0,0,0,0];
  let enviados = 1,
    activas = 0,
    parada = '';
  const inicio = Date.now();
  const cancelar = (razon) => {
    parada = razon;
    throw Error(razon);
  };
  const transportar = async (ruta, init) => {
    if (parada) throw Error(parada);
    if (enviados >= 67000 || Date.now() - inicio > 330000) cancelar('Tope del ensayo');
    if (!ruta.startsWith('/datos/') || new URL(origen + ruta).origin !== origen)
      cancelar('Destino incorrecto');
    enviados++;
    try {
      const res = process.env.F13_DESTINO ? await enviarH2(ruta, init) : await fetch(origen + ruta, { ...init, cache: 'no-store', redirect: 'error' });
      const cifras = res.headers.get('x-f13-d1');
      if (cifras && /^\d+,\d+,\d+,\d+$/.test(cifras)) cifras.split(',').forEach((v,i)=>{lotesD1[i]+=Number(v)});
      if (!res.ok) {
        if (!parada && process.env.F13_DESTINO) console.log('Categoria F13', res.headers.get('x-f13-fallo') || (res.headers.get('content-type')?.includes('json') ? 'app' : 'infraestructura'));
        parada ||= 'HTTP ' + res.status + ' ' + ruta.split('?')[0];
        return res;
      }
      if (ruta.includes('pregunta-corta')) {
        if ((await res.clone().json()).activa !== true) cancelar('Sondeo inactivo');
        activas++;
      }
      if (ruta.startsWith('/datos/conductor/arranque?')) {
        const { rutas } = await res.clone().json();
        if (!rutas || Object.values(rutas).some((r) => r.estado >= 500))
          parada ||= 'Fallo interno de apertura';
      }
      return res;
    } catch (e) {
      parada = parada || 'Fallo de transporte';
      throw e;
    }
  };
  const { fondo } = simulador(undefined, transportar, clave, () => Boolean(parada));
  const r = await fondo(500, 5, 0.05).finally(()=>canales.forEach(c=>c.s.close()));
  return {
    aprobado: !parada && Date.now()-inicio>=300000 && activas > 0 && evaluar(r),
    enviados, lotesD1, conexionesH2:canales.length, porCanal:canales.map(c=>c.usos),
    activas,
    parada,
    medicionCompleta: !parada && Date.now() - inicio >= 300000,
    duracionRealMs: Date.now() - inicio,
    resultado: r,
  };
}
