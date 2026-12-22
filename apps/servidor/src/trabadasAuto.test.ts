import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_AVISOS_TRABADA, type MotivoTrabada } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { personaDeUsuario, sentenciaMensaje } from './camila/memoria';
import {
  contarCuentasTrabadas,
  desconectarSinRespuesta,
  listarCuentasTrabadas,
  revisarConductor,
  revisarCuentasTrabadas,
} from './cuentasTrabadas';
import type { Env } from './env';
import { AJUSTES_TRABADAS_DE_FABRICA, guardarAjustesTrabadas } from './trabadasAjustes';
import {
  causaPrincipal,
  comprobarTrabadas,
  listarDestrabadas,
  seguirTrabadas,
  textoAvisoTrabada,
} from './trabadasAuto';
import { guardarEstadoPlantilla } from './whatsappFalta';
import { PLANTILLA_FALTA_NOMBRE } from './whatsappPlantillaFalta';
import { AVISO } from './whatsappPlantillasAvisos';

/**
 * C-TRABADAS-AUTO (11 dic 2026, orden de Richard por Gerencia) — todos los países. «Cuentas trabadas»
 * tenía 62 casos y el aviso era a mano, uno por uno, desde el WhatsApp de una persona. Ahora el aviso
 * sale solo por el WhatsApp oficial de Divoox, una vez por caso, con el mensaje de su causa; el caso se
 * sigue solo (segundo y último aviso a las 24 horas, y después «Necesita a una persona») y se cierra
 * solo cuando el conductor se destraba. Meta va SIMULADO: ninguna prueba le habla a Meta de verdad.
 */
type M = ReturnType<typeof mundo>;
const ZONA = 'US-FL-MIAMI';
const META = {
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
};

type Salida = { para: string; tipo: string; plantilla?: string; idioma?: string; texto: string };
function simularMeta() {
  const salidas: Salida[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('graph.facebook.com') && init?.method === 'POST') {
      const b = JSON.parse(String(init.body)) as {
        to: string;
        type: string;
        text?: { body: string };
        template?: {
          name: string;
          language: { code: string };
          components: { parameters: { text: string }[] }[];
        };
      };
      salidas.push({
        para: b.to,
        tipo: b.type,
        plantilla: b.template?.name,
        idioma: b.template?.language.code,
        texto:
          b.text?.body ??
          (b.template?.components[0]?.parameters ?? []).map((x) => x.text).join(' | '),
      });
      return new Response(JSON.stringify({ messages: [{ id: `wamid.t${salidas.length}` }] }), {
        status: 200,
      });
    }
    return new Response('{}', { status: 200 });
  });
  return salidas;
}

afterEach(() => vi.unstubAllGlobals());

const HORA = 3_600_000;
const en = (horas: number) => new Date(Date.now() + horas * HORA);
let n = 0;

async function escenario(o: { propias?: boolean; teFalta?: boolean } = {}) {
  const m = mundo({ ...META });
  const env = { DB: m.DB, ...m.extra } as unknown as Env;
  const salidas = simularMeta();
  const aprobar = (nombre: string, idioma: string) =>
    guardarEstadoPlantilla(m.DB, nombre, idioma, {
      estado: 'APPROVED',
      categoria: 'UTILITY',
      motivo: null,
      fuente: 'meta',
    });
  if (o.propias !== false)
    for (const nombre of Object.values(AVISO).filter((x) => x.includes('_trabada_')))
      for (const idioma of ['es', 'en_US']) await aprobar(nombre, idioma);
  if (o.teFalta)
    for (const idioma of ['es', 'en_US']) await aprobar(PLANTILLA_FALTA_NOMBRE, idioma);
  return { m, env, salidas };
}

/** Un conductor real de Miami. `whatsapp`: confirmó su celular por WhatsApp. `aparato`: tiene Driver con avisos. */
async function conductor(
  m: M,
  o: { whatsapp?: boolean; aparato?: boolean; idioma?: 'es' | 'en'; nombre?: string } = {},
) {
  const c = await m.cuenta('repartidor', o.nombre ?? 'Marina Ejemplo');
  const telefono = `+1305555${String(1000 + ++n)}`;
  await m.DB.prepare(
    `INSERT INTO repartidores (usuario_id, conectado, zona_id) VALUES (?, 0, ?)
     ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`,
  )
    .bind(c.id, ZONA)
    .run();
  await m.DB.prepare(
    "UPDATE usuarios SET idioma = ?, telefono = ?, telefono_canonico = ?, telefono_verificado_en = datetime('now', '-2 days') WHERE id = ?",
  )
    .bind(o.idioma ?? 'es', telefono, telefono.replace(/\D/g, ''), c.id)
    .run();
  await m.DB.prepare(
    `INSERT INTO codigos_telefono (usuario_id, telefono, codigo_hash, intentos, enviados_hoy, canal, referencia)
     VALUES (?, ?, '-', 5, 1, ?, ?)
     ON CONFLICT(usuario_id) DO UPDATE SET telefono = excluded.telefono, canal = excluded.canal`,
  )
    .bind(c.id, telefono, o.whatsapp === false ? 'sms' : 'whatsapp', `wamid.codigo-${c.id}`)
    .run();
  if (o.aparato)
    await m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, activo, app) VALUES (?, ?, 'android', 1, 'repartidor')",
    )
      .bind(`ExponentPushToken[t${n}]`, c.id)
      .run();
  return { id: c.id, telefono: telefono.replace(/\D/g, '') };
}

/** Deja la lista de «Cuentas trabadas» con exactamente estos casos (lo demás se cierra, como el reloj). */
const trabar = (m: M, casos: { id: string; motivo: MotivoTrabada }[]) =>
  revisarCuentasTrabadas(
    undefined,
    m.DB,
    casos.map((c) => ({
      conductorId: c.id,
      motivo: c.motivo,
      zonaId: ZONA,
      desde: '2026-12-10 10:00:00',
    })),
  );

const caso = (m: M, id: string) =>
  m.DB.prepare(
    'SELECT estado, avisos, via, porque, causa, cerrado_en FROM trabadas_seguimiento WHERE conductor_id = ? ORDER BY abierto_en DESC, rowid DESC',
  )
    .bind(id)
    .first<{
      estado: string;
      avisos: number;
      via: string | null;
      porque: string | null;
      causa: string;
      cerrado_en: string | null;
    }>();

describe('C-TRABADAS-AUTO · el aviso sale solo, una vez, por el WhatsApp oficial', () => {
  it('manda la plantilla de SU causa una sola vez y el caso queda «avisado»', async () => {
    const { m, env, salidas } = await escenario();
    const a = await conductor(m);
    const b = await conductor(m, { nombre: 'Pedro Ejemplo' });
    await trabar(m, [
      { id: a.id, motivo: 'ofertas_sin_respuesta' },
      { id: b.id, motivo: 'nunca_conectado' },
    ]);
    const r = await seguirTrabadas(env, m.DB);
    expect(r).toMatchObject({ abiertos: 2, nuevos: 2, avisados: 2, aPersona: 0 });
    expect(salidas.map((s) => [s.para, s.plantilla, s.texto])).toEqual([
      [a.telefono, AVISO.trabadaSolicitudes, 'Marina'],
      [b.telefono, AVISO.trabadaConectate, 'Pedro'],
    ]);
    expect(await caso(m, a.id)).toMatchObject({ estado: 'avisado', avisos: 1, via: 'whatsapp' });
    // La vuelta de la hora siguiente NO repite: uno por día por persona.
    await seguirTrabadas(env, m.DB, { ahora: en(1) });
    await seguirTrabadas(env, m.DB, { ahora: en(23) });
    expect(salidas).toHaveLength(2);
    // Nadie del equipo tiene que mirar todavía: el número del menú está en cero.
    expect(await contarCuentasTrabadas(m.DB)).toBe(0);
  });

  it('en inglés a la cuenta en inglés, firmado por el equipo de Divoox', async () => {
    const { m, env, salidas } = await escenario();
    const a = await conductor(m, { idioma: 'en', nombre: 'Mary Example' });
    await trabar(m, [{ id: a.id, motivo: 'sin_avisos' }]);
    await seguirTrabadas(env, m.DB);
    expect(salidas[0]).toMatchObject({ plantilla: AVISO.trabadaAvisos, idioma: 'en_US' });
    expect(textoAvisoTrabada('sin_avisos', 'Mary Example', 'en')).toContain(
      'Hi Mary, this is the Divoox team.',
    );
    expect(textoAvisoTrabada('sin_avisos', 'Marina Ejemplo', 'es')).toContain(
      'te escribe el equipo de Divoox',
    );
  });

  it('a las 24 horas sale el segundo y último; otras 24 después pasa a una persona, sin tercer aviso', async () => {
    const { m, env, salidas } = await escenario();
    const a = await conductor(m);
    await trabar(m, [{ id: a.id, motivo: 'sin_conectarse' }]);
    await seguirTrabadas(env, m.DB);
    await seguirTrabadas(env, m.DB, { ahora: en(24.5) });
    expect(salidas).toHaveLength(2);
    expect(await caso(m, a.id)).toMatchObject({ estado: 'avisado', avisos: MAX_AVISOS_TRABADA });
    expect(await contarCuentasTrabadas(m.DB)).toBe(0);
    const r = await seguirTrabadas(env, m.DB, { ahora: en(49) });
    expect(r.aPersona).toBe(1);
    expect(await caso(m, a.id)).toMatchObject({ estado: 'necesita_persona', porque: 'sin_cambio' });
    // Lo único que el equipo mira: ahora sí cuenta, y sale primero en la lista con su estado.
    expect(await contarCuentasTrabadas(m.DB)).toBe(1);
    expect((await listarCuentasTrabadas(m.DB))[0]?.caso).toMatchObject({
      estado: 'necesita_persona',
      avisos: 2,
      via: 'whatsapp',
    });
    await seguirTrabadas(env, m.DB, { ahora: en(80) });
    await seguirTrabadas(env, m.DB, { ahora: en(200) });
    expect(salidas).toHaveLength(2);
  });

  it('cuando se destraba, el caso se cierra solo (también desde «Volver a revisar»)', async () => {
    const { m, env } = await escenario();
    const a = await conductor(m);
    const b = await conductor(m);
    await trabar(m, [
      { id: a.id, motivo: 'sin_avisos' },
      { id: b.id, motivo: 'sin_avisos' },
    ]);
    await seguirTrabadas(env, m.DB);
    // El reloj de la hora ya no lo encuentra trabado.
    await trabar(m, [{ id: b.id, motivo: 'sin_avisos' }]);
    const r = await seguirTrabadas(env, m.DB, { ahora: en(1) });
    expect(r).toMatchObject({ destrabados: 1, abiertos: 1 });
    expect(await caso(m, a.id)).toMatchObject({ estado: 'destrabado' });
    expect((await caso(m, a.id))?.cerrado_en).toBeTruthy();
    expect((await listarDestrabadas(m.DB)).map((d) => d.conductorId)).toEqual([a.id]);
    // «Volver a revisar» a quien ya no puede trabajar ni tiene nada abierto: se cierra en el momento.
    await revisarConductor(m.DB, b.id);
    expect(await caso(m, b.id)).toMatchObject({ estado: 'destrabado' });
  });
});

describe('C-TRABADAS-AUTO · por dónde sale', () => {
  it('mientras Meta no aprueba la plantilla propia, sale por «te falta», que ya está aprobada', async () => {
    const { m, env, salidas } = await escenario({ propias: false, teFalta: true });
    const a = await conductor(m);
    await trabar(m, [{ id: a.id, motivo: 'sin_avisos' }]);
    await seguirTrabadas(env, m.DB);
    expect(salidas).toHaveLength(1);
    expect(salidas[0]).toMatchObject({ para: a.telefono, plantilla: PLANTILLA_FALTA_NOMBRE });
    expect(salidas[0]?.texto).toBe(
      'Marina | permitir las notificaciones de Divoox Driver en tu celular',
    );
    expect(await caso(m, a.id)).toMatchObject({ estado: 'avisado', via: 'whatsapp' });
  });

  it('si nos escribió por WhatsApp en las últimas 24 horas, va como mensaje de sesión y queda en su hilo de Camila', async () => {
    const { m, env, salidas } = await escenario({ propias: false });
    const a = await conductor(m);
    const persona = await personaDeUsuario(m.DB, a.id);
    await sentenciaMensaje(m.DB, {
      personaId: persona.id,
      canal: 'whatsapp',
      autor: 'persona',
      texto: 'Hola, no me llegan viajes',
    }).run();
    await trabar(m, [{ id: a.id, motivo: 'ofertas_sin_respuesta' }]);
    await seguirTrabadas(env, m.DB);
    expect(salidas).toHaveLength(1);
    expect(salidas[0]).toMatchObject({ tipo: 'text', para: a.telefono });
    expect(salidas[0]?.texto).toBe(textoAvisoTrabada('ofertas_sin_respuesta', 'Marina', 'es'));
    const hilo = await m.DB.prepare(
      "SELECT autor, texto FROM camila_mensajes WHERE persona_id = ? AND herramienta = 'aviso_trabada'",
    )
      .bind(persona.id)
      .first<{ autor: string; texto: string }>();
    expect(hilo).toMatchObject({ autor: 'camila', texto: salidas[0]?.texto });
  });

  it('sin WhatsApp confirmado: aviso en Divoox Driver; sin la app tampoco: directo a una persona', async () => {
    const { m, env, salidas } = await escenario();
    const conApp = await conductor(m, { whatsapp: false, aparato: true });
    const sinNada = await conductor(m, { whatsapp: false });
    await trabar(m, [
      { id: conApp.id, motivo: 'sin_conectarse' },
      { id: sinNada.id, motivo: 'nunca_conectado' },
    ]);
    const r = await seguirTrabadas(env, m.DB);
    expect(salidas).toHaveLength(0);
    expect(r).toMatchObject({ avisados: 1, aPersona: 1 });
    expect(await caso(m, conApp.id)).toMatchObject({ estado: 'avisado', via: 'app' });
    expect(await caso(m, sinNada.id)).toMatchObject({
      estado: 'necesita_persona',
      porque: 'sin_canal',
    });
    expect(await comprobarTrabadas(m.DB)).toEqual({
      total: 2,
      porWhatsapp: 0,
      porApp: 1,
      aPersona: 1,
    });
  });

  it('quien pidió la baja nunca recibe WhatsApp, ni dentro de la ventana', async () => {
    const { m, env, salidas } = await escenario();
    const a = await conductor(m, { aparato: true });
    const persona = await personaDeUsuario(m.DB, a.id);
    await sentenciaMensaje(m.DB, {
      personaId: persona.id,
      canal: 'whatsapp',
      autor: 'persona',
      texto: 'BAJA',
    }).run();
    await m.DB.prepare('INSERT INTO rezagados_bajas (usuario_id) VALUES (?)').bind(a.id).run();
    await trabar(m, [{ id: a.id, motivo: 'sin_conectarse' }]);
    await seguirTrabadas(env, m.DB);
    expect(salidas).toHaveLength(0);
    expect(await caso(m, a.id)).toMatchObject({ via: 'app' });
  });

  it('un viaje abierto: se le avisa y pasa de una vez a una persona (solo el equipo lo cierra)', async () => {
    const { m, env, salidas } = await escenario();
    const a = await conductor(m);
    await trabar(m, [
      { id: a.id, motivo: 'viaje_trabado' },
      { id: a.id, motivo: 'sin_avisos' },
    ]);
    await seguirTrabadas(env, m.DB);
    expect(salidas.map((s) => s.plantilla)).toEqual([AVISO.trabadaViaje]);
    expect(await caso(m, a.id)).toMatchObject({ estado: 'necesita_persona', porque: 'viaje' });
    expect(await contarCuentasTrabadas(m.DB)).toBe(1);
  });
});

describe('C-TRABADAS-AUTO · topes y ajustes', () => {
  it('uno por día por persona: si hoy ya recibió un «te falta», espera su turno', async () => {
    const { m, env, salidas } = await escenario();
    const a = await conductor(m);
    await m.DB.prepare(
      `INSERT INTO rezagados_mensajes (id, usuario_id, paso, canal, origen, estado, texto, creado_en)
       VALUES ('m-hoy', ?, 'conectarse', 'whatsapp', 'auto', 'entregado', 'x', datetime('now', '-2 hours'))`,
    )
      .bind(a.id)
      .run();
    await trabar(m, [{ id: a.id, motivo: 'nunca_conectado' }]);
    await seguirTrabadas(env, m.DB);
    expect(salidas).toHaveLength(0);
    expect(await caso(m, a.id)).toMatchObject({ estado: 'en_espera', avisos: 0 });
    await seguirTrabadas(env, m.DB, { ahora: en(23) });
    expect(salidas).toHaveLength(1);
  });

  it('con los avisos apagados no sale nada y el menú vuelve a contar a todos', async () => {
    const { m, env, salidas } = await escenario();
    const a = await conductor(m);
    await guardarAjustesTrabadas(m.DB, { ...AJUSTES_TRABADAS_DE_FABRICA, avisos: false });
    await trabar(m, [{ id: a.id, motivo: 'sin_avisos' }]);
    await seguirTrabadas(env, m.DB);
    expect(salidas).toHaveLength(0);
    expect(await contarCuentasTrabadas(m.DB)).toBe(1);
  });

  it('la causa sale por reglas, sin IA', () => {
    expect(causaPrincipal(['sin_avisos', 'viaje_trabado'], true)).toBe('viaje_trabado');
    expect(causaPrincipal(['ofertas_sin_respuesta'], true)).toBe('app_vieja');
    expect(causaPrincipal(['sin_avisos', 'nunca_conectado'], false)).toBe('nunca_conectado');
    expect(causaPrincipal(['ofertas_sin_respuesta', 'sin_avisos'], false)).toBe('sin_avisos');
    expect(causaPrincipal(['ofertas_sin_respuesta'], false)).toBe('ofertas_sin_respuesta');
    expect(causaPrincipal(['sin_conectarse'], false)).toBe('sin_conectarse');
  });

  it('el umbral que desconecta se cambia en el panel (y se puede apagar)', async () => {
    const { m } = await escenario();
    const a = await conductor(m);
    const veh = `veh-${a.id}`;
    await m.DB.prepare(
      "INSERT INTO vehiculos (id, conductor_id, tipo, placa, placa_estado, anio, estado) VALUES (?, ?, 'carro', ?, 'FL', 2022, 'aprobado')",
    )
      .bind(veh, a.id, `T${a.telefono.slice(-6)}`)
      .run();
    const cliente = await m.cuenta('cliente', 'Pasajero Prueba');
    const vencida = async (min: number) => {
      const op = `op-${a.id}-${min}`;
      await m.DB.prepare(
        "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general) VALUES (?, 'carro', 'viaje_pasajero', ?, ?, 'buscando')",
      )
        .bind(op, cliente.id, ZONA)
        .run();
      await m.DB.prepare(
        `INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, creada_en, expira_en, respondida_en)
         VALUES (?, ?, ?, 'vencida', datetime('now', ?), datetime('now', ?), datetime('now', ?))`,
      )
        .bind(op, a.id, veh, `-${min + 1} minutes`, `-${min} minutes`, `-${min} minutes`)
        .run();
    };
    const conectado = async () =>
      (
        await m.DB.prepare('SELECT conectado FROM repartidores WHERE usuario_id = ?')
          .bind(a.id)
          .first<{ conectado: number }>()
      )?.conectado;
    await m.DB.prepare('UPDATE repartidores SET conectado = 1 WHERE usuario_id = ?')
      .bind(a.id)
      .run();
    for (const min of [9, 8, 7]) await vencida(min);
    // Con el umbral en 5, tres vencidas seguidas todavía no lo desconectan.
    await guardarAjustesTrabadas(m.DB, { ...AJUSTES_TRABADAS_DE_FABRICA, ofertasSeguidas: 5 });
    expect(await desconectarSinRespuesta(undefined, m.DB, [a.id])).toEqual([]);
    expect(await conectado()).toBe(1);
    for (const min of [6, 5]) await vencida(min);
    // Apagado: nadie se desconecta solo.
    await guardarAjustesTrabadas(m.DB, {
      ...AJUSTES_TRABADAS_DE_FABRICA,
      ofertasSeguidas: 5,
      desconectar: false,
    });
    expect(await desconectarSinRespuesta(undefined, m.DB, [a.id])).toEqual([]);
    await guardarAjustesTrabadas(m.DB, { ...AJUSTES_TRABADAS_DE_FABRICA, ofertasSeguidas: 5 });
    expect(await desconectarSinRespuesta(undefined, m.DB, [a.id])).toEqual([a.id]);
    expect(await conectado()).toBe(0);
  });

  it('el panel lee los casos con su estado y solo el alcance total cambia los ajustes', async () => {
    const { m, env } = await escenario();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const a = await conductor(m);
    await trabar(m, [{ id: a.id, motivo: 'sin_avisos' }]);
    await seguirTrabadas(env, m.DB);
    const lista = await m.llamar('GET', '/datos/admin/cuentas-trabadas', undefined, admin.token);
    expect(lista.estado).toBe(200);
    const cuerpo = lista.datos as {
      cuentas: { conductorId: string; caso: { estado: string; avisos: number } }[];
      ajustes: { ofertasSeguidas: number };
    };
    expect(cuerpo.cuentas[0]).toMatchObject({
      conductorId: a.id,
      caso: { estado: 'avisado', avisos: 1 },
    });
    expect(cuerpo.ajustes.ofertasSeguidas).toBe(3);
    const mal = await m.llamar(
      'PUT',
      '/datos/admin/viajes/trabadas-ajustes',
      { avisos: true, desconectar: true, ofertasSeguidas: 1 },
      admin.token,
    );
    expect(mal.estado).toBe(400);
    const bien = await m.llamar(
      'PUT',
      '/datos/admin/viajes/trabadas-ajustes',
      { avisos: true, desconectar: true, ofertasSeguidas: 4 },
      admin.token,
    );
    expect(bien.estado).toBe(200);
    const comprobacion = await m.llamar(
      'GET',
      '/datos/admin/cuentas-trabadas/comprobacion',
      undefined,
      admin.token,
    );
    expect(comprobacion.datos).toEqual({ total: 1, porWhatsapp: 1, porApp: 0, aPersona: 0 });
  });
});

it('en piloto vuelve a observar la inactividad sin otro aviso, y escala si se agrega una falla', async () => {
  const { m, env, salidas } = await escenario();
  const a = await conductor(m);
  await trabar(m, [{ id: a.id, motivo: 'sin_conectarse' }]);
  for (const h of [0, 25, 50]) await seguirTrabadas(env, m.DB, { ahora: en(h) });
  expect(await contarCuentasTrabadas(m.DB)).toBe(1);
  await m.DB.prepare("INSERT INTO config(clave,valor) VALUES('camila2',?)")
    .bind(JSON.stringify({ modo: 'piloto', fecha: new Date().toISOString() }))
    .run();
  await seguirTrabadas(env, m.DB, { ahora: en(51) });
  expect(await caso(m, a.id)).toMatchObject({ estado: 'avisado', avisos: 2 });
  await trabar(m, [{ id: a.id, motivo: 'sin_avisos' }]);
  await seguirTrabadas(env, m.DB, { ahora: en(52) });
  expect(await contarCuentasTrabadas(m.DB)).toBe(1);
  expect(salidas).toHaveLength(2);
});
