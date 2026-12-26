#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { pedirConReintento } from './pedirConReintento.mjs';
// C-CASOS-SOPORTE (25 dic 2026, Richard) — todos los países. Los casos de soporte de las gerencias de
// PUNTA A PUNTA en la vista previa de la rama, por la API, como lo hacen las pantallas, el correo y las
// sesiones de trabajo:
//   el Gerente entra a su panel y recibe su código → abre un caso con el botón → el caso tiene número
//   y su correo lleva el número en el asunto → una sesión le pide algo por la puerta (con una nota
//   interna) → el Gerente responde POR CORREO y la respuesta cae en ese caso → le pregunta a Camila y
//   ella contesta el estado real, sin la nota interna → la sesión lo cierra → una respuesta dentro de
//   las 72 horas lo reabre → pasadas las 72 horas abre un caso nuevo que sigue al anterior → un correo
//   al buzón de soporte, sin caso, abre otro.
// La vista previa lleva su propio token de la puerta y su propia llave del correo entrante, derivados de
// su secreto del reloj (scripts/vista-previa/vista-previa.mjs): ninguna llave de producción.
// Reutiliza las cuentas fijas del guion del agente («zz-age-…») y antes de empezar borra los casos de
// esa persona de prueba. Nunca escribe en producción: se niega si la dirección no es una vista previa.
// Uso: URL_PRUEBAS=https://divoox-preview-<rama>.windoce1.workers.dev RELOJ_SECRETO=… \
//        node scripts/staging/probar-casos-soporte.mjs

const URL_PRUEBAS = (process.env.URL_PRUEBAS ?? '').replace(/\/$/, '');
if (!/^https:\/\/divoox-preview-[a-z0-9-]+\.windoce1\.workers\.dev$/.test(URL_PRUEBAS)) {
  console.error('PARADA: esto solo corre contra la vista previa de una rama.');
  process.exit(1);
}
const SECRETO = process.env.RELOJ_SECRETO ?? '';
if (!SECRETO) {
  console.error('Falta RELOJ_SECRETO.');
  process.exit(1);
}
const derivar = (para) => createHash('sha256').update(`${para}:${SECRETO}`).digest('hex');
const TOKEN_PUERTA = derivar('casos-soporte');
const LLAVE_CORREO = derivar('camila-correo');
const TRAMPA = 'NOTA-INTERNA-DE-LA-PRUEBA';
const hechos = [];

async function pedir(metodo, ruta, cuerpo, cabeceras = {}) {
  const r = await pedirConReintento(`${URL_PRUEBAS}${ruta}`, {
    method: metodo,
    headers: { 'content-type': 'application/json', 'x-idioma': 'es', ...cabeceras },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  return { estado: r.status, d, galleta: (r.headers.get('set-cookie') ?? '').split(';')[0] ?? '' };
}
const exigir = (cond, texto) => {
  if (!cond) throw new Error(texto);
};
const ok = (r, que) => {
  exigir(
    r.estado >= 200 && r.estado < 300,
    `${que}: ${r.estado} ${JSON.stringify(r.d).slice(0, 300)}`,
  );
  return r.d;
};
const interno = (ruta, cuerpo = {}) =>
  pedir('POST', `/datos/interno/diagnostico/${ruta}`, cuerpo, { 'x-reloj-secreto': SECRETO });
const sql = async (consulta) => ok(await interno('sql', { sql: consulta }), 'consulta').results;
const puerta = (metodo, ruta, cuerpo) =>
  pedir(metodo, `/datos/casos-soporte/puerta${ruta}`, cuerpo, {
    authorization: `Bearer ${TOKEN_PUERTA}`,
    'x-quien': 'prueba-de-la-rama',
  });
const comillas = (t) => String(t).replace(/'/g, "''");

// ── Las cuentas fijas del guion del agente, y esa cuenta como Gerente de Zona de la zona de pruebas. ──
const armado = ok(await interno('agente/armar', {}), 'armar las cuentas de prueba');
const { ids, agente: cuentaDelGuion, zona } = armado;
// La cuenta fija del agente lleva un correo de relleno, que los casos no toman por correo de nadie.
// Durante esta prueba el Gerente tiene uno de verdad (de un dominio de pruebas que no existe).
const CORREO_GERENTE = 'zz-casos-gerente@vista.test';
const cuentaAgente = { ...cuentaDelGuion, correo: CORREO_GERENTE };
// El guion del agente usa esta misma cuenta: al terminar queda enlazada como estaba.
const [antes] = await sql(`SELECT usuario_id FROM agentes WHERE id = '${comillas(ids.agente)}'`);
const dejarComoEstaba = async () => {
  await sql(
    `UPDATE agentes SET usuario_id = ${antes?.usuario_id ? `'${comillas(antes.usuario_id)}'` : 'NULL'}
      WHERE id = '${comillas(ids.agente)}'`,
  );
  await sql(
    `UPDATE agentes SET correo = '${comillas(cuentaDelGuion.correo)}' WHERE id = '${comillas(ids.agente)}'`,
  );
  await sql("UPDATE gerentes_zona SET fin_en = datetime('now') WHERE id = 'zz-casos-gerente'");
};
await sql(
  `UPDATE agentes SET usuario_id = '${comillas(ids.conductor)}', correo = '${CORREO_GERENTE}'
    WHERE id = '${comillas(ids.agente)}'`,
);
await sql(
  `INSERT OR IGNORE INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, inicio_en)
   VALUES ('zz-casos-gerente', '${comillas(ids.conductor)}', '${comillas(zona)}', 'zz-casos-equipo', date('now'))`,
);
await sql("UPDATE gerentes_zona SET fin_en = NULL WHERE id = 'zz-casos-gerente'");
try {
  // Borrón de la corrida anterior: los casos de esta persona de prueba (el tope por correo es por día).
  const viejos = `SELECT c.id FROM casos_soporte c JOIN soporte_personas p ON p.id = c.persona_id
                 WHERE p.cargo = 'gerente_zona' AND p.ref_id = 'zz-casos-gerente'`;
  for (const tabla of ['casos_soporte_adjuntos', 'casos_soporte_publico', 'casos_soporte_interno'])
    await sql(`DELETE FROM ${tabla} WHERE caso_id IN (${viejos})`);
  await sql(`UPDATE casos_soporte SET sigue_a = NULL WHERE id IN (${viejos})`);
  await sql(
    `DELETE FROM casos_soporte WHERE persona_id IN
     (SELECT id FROM soporte_personas WHERE cargo = 'gerente_zona' AND ref_id = 'zz-casos-gerente')`,
  );

  // ── La puerta: cerrada sin token, abierta con el de esta vista previa. ──
  exigir(
    (await pedir('GET', '/datos/casos-soporte/puerta/personas')).estado === 401,
    'la puerta abrió sin token',
  );
  ok(await puerta('GET', '/personas'), 'la puerta con su token');
  hechos.push('la puerta de las sesiones no abre sin token y abre con el de la vista previa');

  // ── El Gerente entra a su panel en dos pasos y ve su código. ──
  const entrada = await pedir('POST', '/datos/agent/login', cuentaAgente);
  ok(entrada, 'entrar al panel');
  let galleta = entrada.galleta;
  exigir(entrada.d.codigoPrueba, 'la vista previa no devolvió el código de entrada');
  const verificada = await pedir(
    'POST',
    '/datos/agent/verify',
    { codigo: entrada.d.codigoPrueba },
    { cookie: galleta },
  );
  ok(verificada, 'segundo paso');
  galleta = verificada.galleta || galleta;
  const gerente = (metodo, ruta, cuerpo) =>
    pedir(metodo, `/datos/agent/cases${ruta}`, cuerpo, { cookie: galleta });
  const mios = ok(await gerente('GET', ''), '«Mis casos»');
  exigir(/^[A-Z]{3}-\d+$/.test(mios.codigo ?? ''), `código de soporte raro: ${mios.codigo}`);
  exigir(mios.casos.length === 0, 'la persona de prueba no empezó sin casos');
  hechos.push(`el Gerente entra a su panel y tiene su código de soporte (${mios.codigo})`);

  // ── Abre un caso con el botón de su panel. ──
  const abierto = ok(
    await gerente('POST', '/ask', {
      texto: 'Un conductor de mi equipo pagó una recarga y le acreditaron un monto distinto.',
      abrir: true,
    }),
    'abrir un caso desde el panel',
  );
  const N = abierto.caso;
  exigir(
    Number.isInteger(N) && N > 0,
    `no devolvió el número del caso: ${JSON.stringify(abierto)}`,
  );
  const [fila] = await sql(`SELECT id, hilo, estado FROM casos_soporte WHERE numero = ${N}`);
  exigir(
    fila?.estado === 'recibido' && /^[0-9a-f]{20}$/.test(fila.hilo),
    'el caso no quedó «recibido»',
  );
  const [aviso] = await sql(
    `SELECT correo FROM casos_soporte_publico WHERE caso_id = '${fila.id}' AND correo <> '' ORDER BY creado_en LIMIT 1`,
  );
  exigir(aviso, 'abrir el caso no dejó anotado el intento de su correo');
  hechos.push(`abre el caso C-${N} desde su panel; el correo del caso quedó «${aviso.correo}»`);

  // ── Una sesión de trabajo le pide algo, con una nota que nunca sale. ──
  ok(
    await puerta('POST', `/casos/C-${N}/paso`, {
      estado: 'esperando_gerente',
      hicimos: 'Revisamos la recarga del conductor.',
      teToca: 'Mándanos la captura del comprobante con el monto completo.',
      interna: `${TRAMPA}: comparar con el reporte del banco.`,
    }),
    'anotar por la puerta',
  );

  // ── El Gerente responde POR CORREO: cae en su caso y lo devuelve a «en proceso». ──
  const correo = (extra) =>
    pedir(
      'POST',
      '/datos/gerente/camila/correo',
      {
        de: cuentaAgente.correo,
        nombre: 'Gerente de pruebas',
        autenticado: true,
        messageId: `<prueba-${Date.now()}-${Math.random().toString(36).slice(2)}@vista.test>`,
        ...extra,
      },
      { authorization: `Bearer ${LLAVE_CORREO}` },
    );
  const respuesta = ok(
    await correo({
      para: `support+s${fila.hilo}@divoox.com`,
      asunto: `Re: [C-${N}] Necesitamos algo de ti`,
      texto: 'Ya mandé la captura del comprobante. El monto real fue de dos mil.',
    }),
    'la respuesta por correo',
  );
  exigir(
    respuesta.motivo === 'caso_soporte',
    `el correo no cayó en el caso: ${JSON.stringify(respuesta)}`,
  );
  const visto = ok(await puerta('GET', `/casos/C-${N}`), 'ver el caso por la puerta');
  exigir(visto.caso.estado === 'en_proceso', `tras la respuesta quedó «${visto.caso.estado}»`);
  exigir(
    JSON.stringify(visto.publico).includes('El monto real fue de dos mil'),
    'la respuesta del Gerente no quedó anotada en el caso',
  );
  exigir(
    JSON.stringify(visto.interno).includes(TRAMPA),
    'la nota interna no quedó en la capa interna',
  );
  hechos.push(
    'la respuesta por correo cae en su caso, sin escribir el número, y lo devuelve a «en proceso»',
  );

  // ── Camila contesta el estado real, y lo interno no sale por ningún lado del Gerente. ──
  const estado = ok(
    await gerente('POST', '/ask', { texto: `¿Cómo va el caso C-${N}?` }),
    'preguntar',
  );
  exigir(
    estado.caso === N && /En proceso|In progress/i.test(estado.respuesta),
    `Camila no dio el estado: ${estado.respuesta}`,
  );
  const suCaso = ok(await gerente('GET', `/${N}`), 'el caso en «Mis casos»');
  for (const [donde, texto] of [
    ['la respuesta de Camila', estado.respuesta],
    ['«Mis casos»', JSON.stringify(suCaso)],
    ['la lista del Gerente', JSON.stringify(ok(await gerente('GET', ''), 'lista'))],
  ])
    exigir(
      !texto.includes(TRAMPA) && !/reporte del banco/.test(texto),
      `lo interno salió en ${donde}`,
    );
  exigir(
    !/asistente virtual|inteligencia artificial|\bbot\b/i.test(estado.respuesta),
    'Camila se presentó como máquina',
  );
  hechos.push(
    'Camila contesta el estado real del caso, y la nota interna no sale en nada del Gerente',
  );

  // ── Cierre, reapertura dentro de las 72 horas y caso nuevo pasado el plazo. ──
  const cerrar = () =>
    puerta('POST', `/casos/C-${N}/cerrar`, {
      hicimos: 'Se acreditó la diferencia al conductor.',
      problema: 'La recarga se acreditó por un monto distinto al pagado.',
      causa: 'El monto del comprobante no se leía completo.',
      solucion: 'Pedir la captura completa y acreditar la diferencia.',
      tema: 'recarga con monto distinto',
    });
  ok(await cerrar(), 'cerrar el caso');
  await sql(
    `UPDATE casos_soporte SET cerrado_en = datetime('now', '-71 hours') WHERE numero = ${N}`,
  );
  const aTiempo = ok(
    await gerente('POST', `/${N}/message`, { texto: 'Volvió a pasar con el mismo conductor.' }),
    'escribir en el caso resuelto',
  );
  exigir(aTiempo.caso === N, 'una respuesta a las 71 horas abrió otro caso');
  exigir(
    ok(await puerta('GET', `/casos/C-${N}`), 'ver').caso.estado === 'en_proceso',
    'la respuesta dentro de las 72 horas no reabrió el caso',
  );
  ok(await cerrar(), 'cerrar de nuevo');
  await sql(
    `UPDATE casos_soporte SET cerrado_en = datetime('now', '-73 hours') WHERE numero = ${N}`,
  );
  const tarde = ok(
    await gerente('POST', `/${N}/message`, { texto: 'Un mes después volvió a pasar lo mismo.' }),
    'escribir pasado el plazo',
  );
  exigir(tarde.caso !== N, 'pasadas las 72 horas el caso no se cerró solo');
  const [sigue] = await sql(`SELECT c.estado, o.numero AS origen FROM casos_soporte c
                             JOIN casos_soporte o ON o.id = c.sigue_a WHERE c.numero = ${tarde.caso}`);
  exigir(sigue?.origen === N && sigue.estado === 'recibido', 'el caso nuevo no sigue al anterior');
  hechos.push(
    `resuelto: a las 71 horas una respuesta lo reabre; a las 73 ya se cerró solo y abre el C-${tarde.caso}, que sigue al C-${N}`,
  );

  // ── Un correo al buzón de soporte, sin caso, abre uno; sin autenticar no. ──
  const sinFirma = ok(
    await correo({
      para: 'support@divoox.com',
      asunto: 'Conductora sin viajes desde ayer',
      texto: 'Una conductora de mi equipo está conectada desde ayer y no le llega ningún viaje.',
      autenticado: false,
    }),
    'correo sin autenticar',
  );
  exigir(
    !String(sinFirma.motivo ?? '').startsWith('caso_soporte'),
    'un correo sin autenticar abrió un caso',
  );
  const porCorreo = ok(
    await correo({
      para: 'support@divoox.com',
      asunto: 'Conductora sin viajes desde ayer',
      texto: 'Una conductora de mi equipo está conectada desde ayer y no le llega ningún viaje.',
    }),
    'abrir un caso por correo',
  );
  exigir(
    porCorreo.motivo === 'caso_soporte',
    `el correo no abrió un caso: ${JSON.stringify(porCorreo)}`,
  );
  const alFinal = ok(await gerente('GET', ''), 'lista final').casos;
  const nuevo = alFinal.find((c) => c.resumen === 'Conductora sin viajes desde ayer');
  exigir(nuevo?.estado === 'recibido', 'el caso abierto por correo no está en «Mis casos»');
  exigir(alFinal.length === 3, `esperaba tres casos en paralelo y hay ${alFinal.length}`);
  hechos.push(
    `un correo al buzón de soporte abre el C-${nuevo.numero}; sin autenticar no abre nada; tres casos en paralelo`,
  );
} finally {
  await dejarComoEstaba();
}

console.log('Casos de soporte de punta a punta en la vista previa:');
for (const h of hechos) console.log(`  bien: ${h}`);
