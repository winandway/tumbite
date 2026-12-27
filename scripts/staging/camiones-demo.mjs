#!/usr/bin/env node
// Camiones (Venezuela) montado y desmontado en el SITIO DE PRUEBAS, para mirar Driver en un teléfono de
// verdad (Gerencia, 27 dic 2026). Solo staging: la llave y la dirección salen de scripts/aceptacion, que
// paran si no son las del sitio de pruebas. Entra con la cuenta demo del equipo, sin cambiarla.
//   revisar     no escribe nada: quién recibiría una carga, si los mensajes de texto están apagados y
//               cómo está la ciudad
//   montar      un conductor con camión aprobado y un cliente (se reutilizan) y la ciudad encendida
//   carga       publica una carga; suena en el teléfono donde esté abierta la cuenta del conductor
//   desmontar   cierra las cargas, esconde el camión, lo desconecta y deja la ciudad como estaba
// `montar` y `carga` se niegan si el aviso le llegaría a alguien que no sea el conductor de ejemplo, o si
// los mensajes de texto están encendidos. No toca comisiones.
// Las cuentas quedan en ~/.config/tumbite/camiones-staging.json, nunca en el repositorio ni en pantalla.
// Uso: node scripts/staging/camiones-demo.mjs revisar|montar|carga|desmontar
/* eslint-disable security/detect-non-literal-fs-filename -- archivo fijo de la carpeta privada */
import { randomBytes, randomInt } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { URL_PRUEBAS, api, q, sql } from '../aceptacion/base-pruebas.mjs';
import { entrarSuperadmin } from '../aceptacion/panel-datos.mjs';
import { motivosParaNoAvisar } from './camionesDemoReglas.mjs';

const PASOS = ['revisar', 'montar', 'carga', 'desmontar'];
const paso = process.argv[2];
if (!PASOS.includes(paso)) {
  console.error(`Uso: node scripts/staging/camiones-demo.mjs ${PASOS.join('|')}`);
  process.exit(1);
}
const ARCHIVO = join(homedir(), '.config', 'tumbite', 'camiones-staging.json');
const CIUDAD = { id: 'VE-MER-ELVIGIA', nombre: 'El Vigía', lat: 8.6219, lng: -71.6506 };
const guardado = existsSync(ARCHIVO) ? JSON.parse(readFileSync(ARCHIVO, 'utf8')) : null;
const guardar = (d) => writeFileSync(ARCHIVO, JSON.stringify(d, null, 2), { mode: 0o600 });

async function pedir(metodo, ruta, cuerpo, token) {
  const { estado, d } = await api(metodo, ruta, cuerpo, { token });
  if (estado < 200 || estado >= 300)
    throw new Error(`${metodo} ${ruta}: ${estado} ${d.error ?? ''}`);
  return d;
}
const equipo = (await entrarSuperadmin()).token;

async function comoEsta() {
  const { config, zonas } = await pedir('GET', '/datos/admin/camiones', undefined, equipo);
  return { config, ciudad: zonas.find((z) => z.id === CIUDAD.id) };
}

/** Todos los conductores del sitio con un camión que no sea el de ejemplo, en cualquier ciudad. */
const otrosCamiones = (mio) =>
  sql(
    `SELECT u.correo, COUNT(DISTINCT t.token) AS telefonos
       FROM vehiculos v JOIN usuarios u ON u.id = v.conductor_id AND u.activo = 1
       JOIN repartidores d ON d.usuario_id = u.id
       JOIN kyc k ON k.usuario_id = u.id AND k.estado = 'aprobado'
       LEFT JOIN camiones_fichas f ON f.vehiculo_id = v.id
       LEFT JOIN dispositivos t ON t.usuario_id = u.id AND t.activo = 1
      WHERE v.tipo = 'carro' AND v.estado = 'aprobado' AND v.carroceria IS NOT NULL
        AND COALESCE(f.visible, 1) = 1 AND u.id != ${q(mio ?? '')}
      GROUP BY u.id`,
  );

async function revisar() {
  const { config, ciudad } = await comoEsta();
  const otros = await otrosCamiones(guardado?.conductor.id);
  const motivos = motivosParaNoAvisar({ smsActivo: config.smsActivo, otros });
  console.log(`${CIUDAD.nombre}: ${ciudad?.estado}; cargas abiertas: ${ciudad?.cargasAbiertas}`);
  console.log(`mensajes de texto de Camiones: ${config.smsActivo ? 'ENCENDIDOS' : 'apagados'}`);
  console.log(
    `otros conductores con carrocería y a la vista: ${otros.length}; con teléfono abierto: ${otros.filter((o) => o.telefonos > 0).length}`,
  );
  console.log(motivos.length ? `NO se puede avisar: ${motivos.join('; ')}` : 'se puede avisar');
  return { ciudad, motivos };
}
async function exigirSoloElMio() {
  const r = await revisar();
  if (r.motivos.length) throw new Error(`PARADA: ${r.motivos.join('; ')}`);
  return r;
}

const clave = randomBytes(18).toString('base64url');
/** Correo de un dominio que no existe y celular de una serie imposible (0400): no son de nadie. */
async function registrar(nombre, papel, rol) {
  const correo = `camiones.${papel}.${Date.now().toString(36)}@prueba.invalid`;
  const r = await pedir('POST', '/datos/cuentas/registro', {
    nombre,
    correo,
    clave,
    rol,
    idioma: 'es',
  });
  await sql(
    `UPDATE usuarios SET es_prueba = 1, telefono = ${q(`+58400${randomInt(1e6, 1e7)}`)},
       telefono_verificado_en = datetime('now'), zona_id = ${q(CIUDAD.id)}, lugar_pais = 'VE',
       lugar_estado = 'Mérida', lugar_ciudad = ${q(CIUDAD.nombre)}, lugar_id = 've-mer-el-vigia',
       lugar_lat = ${CIUDAD.lat}, lugar_lng = ${CIUDAD.lng}, lugar_en = datetime('now')
     WHERE id = ${q(r.usuario.id)}`,
  );
  return { id: r.usuario.id, correo, clave };
}
const entrar = async ({ correo, clave: suya }) =>
  (await pedir('POST', '/datos/cuentas/entrar', { correo, clave: suya })).token;

async function crearConductor() {
  const c = await registrar('Ramón Conductor', 'conductor', 'repartidor');
  const token = await entrar(c);
  await sql(
    `INSERT INTO repartidores (usuario_id, zona_id) VALUES (${q(c.id)}, ${q(CIUDAD.id)})
     ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`,
  );
  const v = await pedir(
    'POST',
    '/datos/conductor/vehiculos',
    {
      ...{ tipo: 'carro', carroceria: 'camion_mudanza', marca: 'Ford', modelo: 'Cargo 815' },
      ...{ anio: 2016, color: 'Blanco', plazas: 2 },
      placa: `ZZ${randomInt(1e4, 1e5)}`,
    },
    token,
  );
  for (const tipo of ['registro', 'seguro', 'foto_frente'])
    await sql(
      `INSERT OR REPLACE INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado)
       VALUES (${q(`cam-${tipo}-${v.id}`)}, ${q(v.id)}, ${q(tipo)}, 'doc', 'aprobado')`,
    );
  await sql(`UPDATE vehiculos SET estado = 'aprobado' WHERE id = ${q(v.id)}`);
  await sql(
    `INSERT INTO kyc (usuario_id, estado, doc_tipo, doc_frente, selfie, enviado_en, revisado_en)
     VALUES (${q(c.id)}, 'aprobado', 'identificacion', 'zz', 'zz', datetime('now'), datetime('now'))
     ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado', revisado_en = datetime('now')`,
  );
  // El aviso de la revisión de documentos, ya visto: si no, tapa el inicio de Driver.
  await sql(
    `INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version)
     VALUES (${q(c.id)}, 0, 'aviso-2026-12-10/web')
     ON CONFLICT(conductor_id) DO UPDATE SET texto_version = excluded.texto_version`,
  );
  const { terminosPorAceptar } = await pedir('GET', '/datos/repartidor/estado', undefined, token);
  if (terminosPorAceptar)
    await pedir('POST', '/datos/repartidor/terminos', { version: terminosPorAceptar }, token);
  return { ...c, camion: v.id };
}
const mostrar = async ({ conductor }, visible) =>
  pedir(
    'PUT',
    '/datos/conductor/camiones/ficha',
    {
      vehiculoId: conductor.camion,
      capacidadKg: 6000,
      volumenM3: 27,
      nota: 'Ayudante y lona.',
      visible,
    },
    await entrar(conductor),
  );
const encender = (activo) =>
  pedir('PUT', `/datos/admin/camiones/zonas/${CIUDAD.id}`, { activo }, equipo);

async function montar() {
  const { ciudad } = await exigirSoloElMio();
  const d = guardado ?? {
    url: URL_PRUEBAS,
    ciudad: CIUDAD,
    conductor: await crearConductor(),
    cliente: await registrar('Paula Cliente', 'cliente', 'cliente'),
  };
  // Se guarda antes de encender: si algo se corta, `desmontar` sabe cómo estaba la ciudad.
  if (!d.montado)
    Object.assign(d, { montado: true, estabaAbierta: ciudad.estado === 'disponible' });
  guardar(d);
  await mostrar(d, true);
  await encender(true);
  console.log(`montado en ${URL_PRUEBAS}, ${CIUDAD.nombre}; cuentas en ${ARCHIVO}`);
}

async function carga() {
  if (!guardado?.montado) throw new Error('primero: montar');
  await exigirSoloElMio();
  const dia = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  const r = await pedir(
    'POST',
    '/datos/camiones/cargas',
    {
      ...{ zonaId: CIUDAD.id, dia, quienCarga: 'conductor', pisoRecoger: 0, pisoEntregar: 2 },
      queLleva: 'Una nevera, un juego de sala y diez cajas',
      ...{ recoger: 'Avenida Principal, casa 10', entregar: 'Calle 2, edificio 5' },
    },
    await entrar(guardado.cliente),
  );
  const avisos = await sql(
    `SELECT canal, conductor_id AS id FROM camiones_avisos WHERE carga_id = ${q(r.id)}`,
  );
  const ajenos = avisos.filter((a) => a.id !== guardado.conductor.id).length;
  console.log(
    `carga ${r.id}; avisos: ${avisos.map((a) => a.canal).join(', ') || 'ninguno'}; ajenos: ${ajenos}`,
  );
  if (ajenos || !avisos.length) process.exitCode = 1;
}

async function desmontar() {
  if (!guardado) return console.log('no hay nada montado');
  const cliente = await entrar(guardado.cliente);
  const abiertas = await sql(
    `SELECT id FROM camiones_cargas WHERE cliente_id = ${q(guardado.cliente.id)} AND estado = 'abierta'`,
  );
  for (const { id } of abiertas)
    await pedir('POST', `/datos/camiones/cargas/${id}/cerrar`, {}, cliente);
  await mostrar(guardado, false);
  await sql(`UPDATE repartidores SET conectado = 0 WHERE usuario_id = ${q(guardado.conductor.id)}`);
  if (guardado.montado && !guardado.estabaAbierta) await encender(false);
  guardar({ ...guardado, montado: false });
  const { ciudad } = await comoEsta();
  console.log(`desmontado: ${abiertas.length} cargas cerradas; ${CIUDAD.nombre}: ${ciudad.estado}`);
}

await new Map(Object.entries({ revisar, montar, carga, desmontar })).get(paso)();
