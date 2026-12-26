import { afterEach, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { usarTransporteCorreo } from './correo';
import { despacharRevisiones } from './segundaRevision';
import { bandeja, encolar } from './consultaRevision';
import type { Env } from './env';
afterEach(() => usarTransporteCorreo(null));
async function preparar(falla = false) {
  const { DB, llamar } = mundo();
  await llamar('GET', '/datos/version');
  const env = {
    DB,
    CORREO_HILO_URL: 'https://correo.ejemplo.com',
    YAD_TOKEN: 'x'.repeat(40),
    GERENTE_SECRETO: 's'.repeat(48),
  } as Env;
  const enviados: string[] = [];
  usarTransporteCorreo(async (_, init) => {
    enviados.push(String(init.body));
    return new Response(
      falla ? '{"success":false}' : '{"ok":true,"id":"m1","success":true,"message_id":"m1"}',
      { status: falla ? 400 : 200 },
    );
  });
  for (const sql of [
    "INSERT INTO camila_personas(id,correo,canal_ultimo) VALUES('p','contacto@ejemplo.com','correo')",
    "INSERT INTO camila_correos(id,persona_id,message_id,de,asunto,referencias) VALUES('c','p','<original@ejemplo.com>','contacto@ejemplo.com','Consulta','')",
    "INSERT INTO camila_mensajes(id,persona_id,autor,canal,texto,creado_en) VALUES('m','p','persona','correo','Consulta',datetime('now','-10 minutes'))",
    "INSERT INTO camila_casos(id,persona_id,resumen,motivo) VALUES('k','p','Consulta','no_supo')",
    "INSERT INTO camila_casos_retomados(caso_id,resultado,en) VALUES('k','al_equipo',datetime('now','-10 minutes'))",
  ])
    await DB.prepare(sql).run();
  const cola = () =>
    DB.prepare(encolar)
      .bind('Respuesta revisada', 'src/archivo.ts', 'estado consultado', 'k', 'm', 'm', 'p', '')
      .run();
  return {
    DB,
    env,
    enviados,
    cola,
    estado: () => DB.prepare('SELECT estado FROM revision_gerencia').first('estado'),
  };
}
it('reserva una vez y responde en el hilo desde Gerencia', async () => {
  const { DB, env, enviados, cola, estado } = await preparar();
  expect(await DB.prepare(bandeja).first('pregunta')).toBe('Consulta');
  await cola();
  await cola();
  await Promise.all([despacharRevisiones(env, DB), despacharRevisiones(env, DB)]);
  expect(enviados).toHaveLength(1);
  expect(enviados[0]).toContain('Gerencia General de Divoox');
  expect(enviados[0]).toContain('original@ejemplo.com');
  expect(await estado()).toBe('enviado');
  expect(await DB.prepare(bandeja).first()).toBeNull();
});
it.each([
  "UPDATE camila_casos SET estado='cerrado'",
  "UPDATE camila_personas SET correo='otro@ejemplo.com'",
  "UPDATE camila_personas SET humano_hasta=datetime('now','+1 hour')",
  "INSERT INTO camila_mensajes(id,persona_id,autor,canal,texto) VALUES('otro','p','equipo','correo','Ya atendido')",
])('descarta revisión obsoleta %s', async (sql) => {
  const { DB, env, enviados, cola, estado } = await preparar();
  await cola();
  await DB.prepare(sql).run();
  await despacharRevisiones(env, DB);
  expect(enviados).toHaveLength(0);
  expect(await estado()).toBe('descartado');
});
it.each(['UPDATE camila_personas SET permiso_ia=NULL', 'UPDATE camila_personas SET permiso_ia=0'])(
  'C-CAMILA-SOPORTE-SIN-PERMISO: un «no» guardado no frena la revisión: %s',
  async (sql) => {
    const { DB, env, enviados, cola, estado } = await preparar();
    await DB.prepare(sql).run();
    expect(await DB.prepare(bandeja).first('pregunta')).toBe('Consulta');
    await cola();
    await despacharRevisiones(env, DB);
    expect(enviados).toHaveLength(1);
    expect(await estado()).toBe('enviado');
  },
);
it('no reenvía ni marca como atendido si falla el correo', async () => {
  const { DB, env, enviados, cola, estado } = await preparar(true);
  await cola();
  await despacharRevisiones(env, DB);
  await despacharRevisiones(env, DB);
  expect(await estado()).toBe('error');
  expect(enviados).toHaveLength(1);
  expect(await DB.prepare('SELECT estado FROM camila_casos').first('estado')).toBe('abierto');
});
it.each([
  "UPDATE camila_casos_retomados SET resultado='contestado'",
  "UPDATE camila_mensajes SET canal='app'",
  "UPDATE camila_casos SET motivo='pide_persona'",
  "UPDATE camila_correos SET de='otro@ejemplo.com'",
])('no expone la pregunta ni admite respuesta si %s', async (sql) => {
  const { DB, cola } = await preparar();
  await DB.prepare(sql).run();
  expect(await DB.prepare(bandeja).first()).toBeNull();
  expect((await cola()).meta.changes).toBe(0);
});
it('una sola revisión por pregunta aunque haya dos casos al unir fichas', async () => {
  const { DB, cola } = await preparar();
  await DB.prepare(
    "INSERT INTO camila_casos(id,persona_id,resumen,motivo) VALUES('z','p','Consulta','ayuda')",
  ).run();
  expect((await DB.prepare(bandeja).all()).results).toHaveLength(1);
  await cola();
  expect(await DB.prepare(bandeja).first()).toBeNull();
});
it('no repite una entrega sin confirmación por el transporte normal', async () => {
  const { DB, env, cola } = await preparar();
  delete env.CORREO_HILO_URL;
  let intentos = 0;
  usarTransporteCorreo(async () => {
    intentos++;
    throw new Error('Tiempo agotado');
  });
  await cola();
  await despacharRevisiones(env, DB);
  expect(intentos).toBe(1);
});
it('el borrado de cuenta elimina solo sus revisiones incluso tras unir fichas', async () => {
  const m = mundo();
  const primera = await m.cuenta('repartidor', 'Cuenta de prueba');
  const segunda = await m.cuenta('repartidor', 'Otra cuenta');
  for (const { id } of [primera, segunda]) {
    await m.DB.prepare(
      "INSERT INTO revision_gerencia(caso,pregunta_id,ultimo,persona,cuenta,destino,datos,respuesta,codigo,evidencia) SELECT ?1,?1,?1,id,?1,'',1,'Respuesta','archivo','consulta' FROM camila_personas WHERE usuario_id=?1",
    )
      .bind(id)
      .run();
  }
  expect((await m.DB.prepare('SELECT caso FROM revision_gerencia').all()).results).toHaveLength(2);
  expect((await m.llamar('DELETE', '/datos/cuentas/yo', undefined, primera.token)).estado).toBe(
    200,
  );
  expect((await m.DB.prepare('SELECT caso FROM revision_gerencia').all()).results).toEqual([
    { caso: segunda.id },
  ]);
});

// C-CAMILA-ANDROID-SIN-PERMISO: lo escrito en la app entra solo si salió con la línea a la vista, mensaje por
// mensaje; un «no» guardado de antes, del chat o de las fotos, no lo frena.
it.each([
  ['sin la línea', null, null, null, 0],
  ['con la línea', 'linea-2026-12-26b/android', null, null, 1],
  ['con la línea y un «no» en su ficha', 'linea-2026-12-26b/android', 0, null, 1],
  ['sin la línea y un «no» en su ficha', null, 0, null, 0],
  [
    'con la línea y el «no» de antes',
    'linea-2026-12-26b/android',
    null,
    'aviso-2026-12-10/android/aviso',
    1,
  ],
  [
    'con la línea y un «no» de las fotos',
    'linea-2026-12-26b/android',
    null,
    'aviso-2026-12-26/android/aviso',
    1,
  ],
])('lo escrito en la app, %s', async (_, marca, permiso, aviso, entra) => {
  const e = await preparar();
  await e.DB.prepare(
    "INSERT INTO usuarios(id,nombre,correo,correo_canonico,clave_hash,rol,correo_confirmado_en) VALUES('u','Marina','contacto@ejemplo.com','contacto@ejemplo.com','x','repartidor',datetime('now'))",
  ).run();
  await e.DB.prepare("UPDATE camila_personas SET usuario_id='u',permiso_ia=? WHERE id='p'")
    .bind(permiso)
    .run();
  await e.DB.prepare("UPDATE camila_mensajes SET canal='app',herramienta=? WHERE id='m'")
    .bind(marca)
    .run();
  if (aviso)
    await e.DB.prepare(
      "INSERT INTO verificacion_permiso_ia(conductor_id,acepto,texto_version) VALUES('u',0,?)",
    )
      .bind(aviso)
      .run();
  expect((await e.DB.prepare(bandeja).all()).results).toHaveLength(entra);
});
