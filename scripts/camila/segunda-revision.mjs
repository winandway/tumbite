// Node 24. Se ejecuta desde la copia de Divoox de Gerencia. Sin direcciones ni secretos en argumentos.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { bandeja, encolar } from '../../apps/servidor/src/consultaRevision.ts';
async function api(accion, cuerpo = {}) {
  const llave = process.env.YADOMINIOS_LLAVE;
  if (!llave) throw new Error('Falta la llave del sitio Divoox');
  const r = await fetch('https://yapanel.yadominios.com/api/sitio/v1/' + accion, {
    method: 'POST',
    redirect: 'error',
    headers: { authorization: 'Bearer ' + llave, 'content-type': 'application/json' },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(30000),
  });
  const datos = await r.json();
  if (!r.ok || !datos.ok)
    throw new Error('Falló ' + accion + ' en Divoox. Verifica el estado antes de repetir.');
  return datos.resultado;
}
const sitio = await api('estado_del_sitio');
if (
  sitio.nombre !== 'tumbite' ||
  sitio.repositorio !== 'https://github.com/winandway/tumbite' ||
  !sitio.dominios.includes('divoox.com')
)
  throw new Error('Sitio incorrecto');
const {
  servidor: { commit },
} = await (await fetch('https://divoox.com/datos/version', { redirect: 'error' })).json();
if (!/^[a-f0-9]{7,40}$/.test(commit)) throw new Error('Versión desconocida');
const consultar = (sql, params = []) => api('consultar_base', { sql, params });
const { results: casos } = await consultar(bandeja);
if (process.argv[2] === 'listar') {
  const { results: estado } = await consultar(
    `SELECT estado,count(*) cantidad FROM revision_gerencia WHERE creado_en>=datetime('now','-1 day') GROUP BY estado`,
  );
  const { results: abiertos } = await consultar(
    "SELECT motivo,count(*) cantidad FROM camila_casos WHERE estado='abierto' GROUP BY motivo",
  );
  console.log(JSON.stringify({ commit, estado, abiertos, casos }));
} else if (process.argv[2] === 'responder') {
  const d = JSON.parse(readFileSync(0, 'utf8'));
  const caso = casos.find(
    (x) =>
      x.caso === d.caso &&
      x.ultimo === d.ultimo &&
      x.pregunta_id === d.pregunta_id &&
      x.persona === d.persona &&
      x.cuenta === d.cuenta &&
      x.datos === d.datos,
  );
  if (!caso || commit !== d.commit) throw new Error('El caso o el código cambió. Revisa de nuevo.');
  if (!/^((apps|packages)\/[\w./-]+\.tsx?)$/.test(d.archivo) || d.archivo.includes('..'))
    throw new Error('Indica el archivo revisado');
  execFileSync('git', ['cat-file', '-e', commit + ':' + d.archivo]);
  if (
    typeof d.evidencia !== 'string' ||
    d.evidencia.trim().length < 12 ||
    d.evidencia.length > 200 ||
    typeof d.respuesta !== 'string' ||
    d.respuesta.trim().length < 12 ||
    d.respuesta.length > 3000 ||
    /@|https?:|www\.|\b\d{7,}\b|[^\S\n\t ]/i.test(d.respuesta + d.evidencia)
  )
    throw new Error(
      'Revisa la evidencia y el texto. Sin contactos, enlaces ni identificadores privados.',
    );
  const r = await consultar(encolar, [
    d.respuesta.trim(),
    commit + ':' + d.archivo,
    d.evidencia.trim(),
    caso.caso,
    caso.pregunta_id,
    caso.ultimo,
    caso.persona,
    caso.cuenta,
  ]);
  if (!r.rowsWritten) throw new Error('El caso ya no admite una respuesta');
  console.log('En cola de Gerencia. Falta confirmar el envío.');
} else throw new Error('Usa listar o responder');
