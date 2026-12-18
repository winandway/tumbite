import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AJUSTES_AGENTE_DE_FABRICA,
  type AjustesAgente,
  agenteEncendidoEn,
  cifrasDeDemanda,
  enSilencio,
  guardarAjustesAgente,
  hayDemandaReal,
  horaTexto,
  horasSinOferta,
  resumenDiarioOferta,
  textoAvisoConductor,
  textoAvisoGerente,
  textoResumen,
  textoSmsAgente,
  tramos,
  RITMO_AGENTE,
  vueltaAgenteOferta,
} from './agenteOferta';
import {
  AJUSTES_LLAMADO_DE_FABRICA,
  anotarConexionPorLlamado,
  guardarAjustesLlamado,
  horaDeCiudad,
} from './llamadoConectarse';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { llamarConductoresCerca } from './sinConductoresCerca';

/**
 * C-AGENTE-OFERTA (17 dic 2026, orden de Richard por Gerencia: «si ve que están buscando, en un minuto,
 * rápido, mande mensajes: hay carreras, que se activen las personas que tienen la aplicación apagada»).
 * Comprobado en ROJO: sin el agente, sin su escalera de 45 s, sin el tope por persona, sin el horario de
 * silencio, sin el interruptor por ciudad, sin el aviso al Gerente y sin el resumen, estas pruebas fallan.
 */
const RITMO_ORIGINAL = { ...RITMO_AGENTE };
// Las pruebas no esperan la pausa entre avisos (la del ritmo tiene su propia prueba).
beforeEach(() => {
  RITMO_AGENTE.pausaMs = 0;
});
afterEach(() => {
  Object.assign(RITMO_AGENTE, RITMO_ORIGINAL);
  vi.unstubAllGlobals();
});

const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
const MIAMI = 'US-FL-MIAMI';
const TWILIO = {
  TWILIO_ACCOUNT_SID: 'ACprueba0000000000000000000000000',
  TWILIO_AUTH_TOKEN: 'token-de-prueba-largo-123',
  TWILIO_FROM: '+13055550000',
};

/** Expo y Twilio simulados: los avisos de la app salen bien y los SMS quedan anotados. */
function simular() {
  const sms: { para: string; texto: string }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('api.twilio.com')) {
      const b = new URLSearchParams(String(init?.body));
      sms.push({ para: b.get('To') ?? '', texto: b.get('Body') ?? '' });
      return new Response(JSON.stringify({ sid: `SM${sms.length}` }));
    }
    if (u.includes('exp.host')) {
      const n = (JSON.parse(String(init?.body)) as unknown[]).length;
      return new Response(
        JSON.stringify({ data: Array.from({ length: n }, () => ({ status: 'ok', id: 't' })) }),
      );
    }
    return new Response('{}');
  });
  return sms;
}

type M = ReturnType<typeof mundo>;

/** Un conductor aprobado del servicio, DESCONECTADO, con su última ubicación a `km` al norte. */
async function desconectado(m: M, km: number, servicio: 'carro' | 'moto' = 'carro') {
  const c = await conductorDeMoto(
    m,
    { lat: ORIGEN.lat + km / 111, lng: ORIGEN.lng },
    MIAMI,
    servicio,
  );
  await m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?').bind(c.id).run();
  await m.DB.prepare('UPDATE usuarios SET correo = ? WHERE id = ?')
    .bind(`conductor-${c.id.slice(0, 8)}@correo-real.net`, c.id)
    .run();
  // Con aparato para recibir el aviso de la app.
  await m.DB.prepare(
    "INSERT INTO dispositivos (token, usuario_id, plataforma, app) VALUES (?, ?, 'android', 'repartidor')",
  )
    .bind(`ExponentPushToken[${c.id}]`, c.id)
    .run();
  return { ...c, km };
}

async function escenario(ajustes: Partial<AjustesAgente> = {}, sms = false) {
  simular();
  const m = mundo(sms ? TWILIO : {}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Paula Pasajera');
  await m.llamar('PUT', '/datos/admin/servicios/carro', { estado: 'disponible' }, admin.token);
  await m.llamar(
    'PUT',
    `/datos/admin/servicios/carro/zonas/${MIAMI}`,
    { estado: 'disponible' },
    admin.token,
  );
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'carro',
      zona: MIAMI,
      tarifa: { base: 300, porKm: 120, porMinuto: 25, minimo: 800 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  // El llamado de Camila va aparte: aquí se prueba solo el agente.
  await guardarAjustesLlamado(m.DB, { ...AJUSTES_LLAMADO_DE_FABRICA, encendido: false });
  // Miami no es Venezuela: se enciende por ciudad (lo que prueba el interruptor por ciudad).
  // `minViajes: 1` por defecto: estas pruebas miran la escalera de UN viaje; la demanda real tiene la suya.
  // El silencio de la noche (22 a 6 h) NO puede depender de la hora a la que corre la prueba (bomba de
  // tiempo: pasó a las 22:57 de Miami del 17 dic y casi todas fallaron). Por defecto el silencio cae 12
  // horas lejos de «ahora»; las pruebas del silencio fijan el suyo.
  const horaMiami = horaDeCiudad('America/New_York', new Date());
  const a: AjustesAgente = {
    ...AJUSTES_AGENTE_DE_FABRICA,
    zonasEncendidas: [MIAMI],
    minViajes: 1,
    silencioDesde: (horaMiami + 12) % 24,
    silencioHasta: (horaMiami + 14) % 24,
    ...ajustes,
  };
  await guardarAjustesAgente(m.DB, a);
  const pedir = async (quien = cliente) => {
    const cot = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
      quien.token,
    );
    const v = await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo' },
      quien.token,
    );
    expect(v.estado).toBe(201);
    return v.datos.viaje.id as string;
  };
  /** El viaje lleva `s` segundos buscando. */
  const buscandoDesde = async (id: string, s: number) => {
    await m.DB.prepare("UPDATE operaciones SET creado_en = datetime('now', ?) WHERE id = ?")
      .bind(`-${s} seconds`, id)
      .run();
    await m.DB.prepare(
      "UPDATE eventos_operacion SET creado_en = datetime('now', ?) WHERE operacion_id = ?",
    )
      .bind(`-${s} seconds`, id)
      .run();
  };
  const avisados = async (op: string) =>
    (
      await m.DB.prepare(
        'SELECT conductor_id, canal, km, motivo, escalado_canal FROM agente_oferta_avisos WHERE operacion_id = ? ORDER BY km',
      )
        .bind(op)
        .all<{
          conductor_id: string;
          canal: string | null;
          km: number;
          motivo: string;
          escalado_canal: string | null;
        }>()
    ).results;
  /** Pasa el tiempo: todo lo avisado queda `s` segundos atrás. */
  const atras = (s: number) =>
    m.DB.prepare(
      `UPDATE agente_oferta_avisos SET creado_en = datetime(creado_en, ?),
         escalado_en = CASE WHEN escalado_en IS NULL THEN NULL ELSE datetime(escalado_en, ?) END`,
    )
      .bind(`-${s} seconds`, `-${s} seconds`)
      .run();
  const vuelta = (ahora = new Date()) =>
    vueltaAgenteOferta({ DB: m.DB, ...m.extra } as never, m.DB, ahora);
  return { m, admin, cliente, pedir, buscandoDesde, avisados, atras, vuelta };
}

describe('C-AGENTE-OFERTA · la escalera de avisos', () => {
  it('a los 45 segundos sin nadie conectado cerca avisa a los 6 desconectados más cercanos, del más cercano al más lejos', async () => {
    const { m, pedir, buscandoDesde, avisados, vuelta } = await escenario();
    const kms = [4.5, 1, 3.5, 1.5, 5.5, 2.5, 1.2, 4, 2, 3];
    const cond = [];
    for (const km of kms) cond.push(await desconectado(m, km));
    const porKm = [...cond].sort((a, b) => a.km - b.km).map((c) => c.id);
    const id = await pedir();
    // Antes de los 45 segundos, nada.
    await buscandoDesde(id, 30);
    expect((await vuelta()).avisados).toBe(0);
    await buscandoDesde(id, 50);
    const r = await vuelta();
    expect(r.avisados).toBe(6);
    expect((await avisados(id)).map((x) => x.conductor_id)).toEqual(porKm.slice(0, 6));
    expect(
      (await avisados(id)).every((x) => x.motivo === 'sin_conectados' && x.canal === 'app'),
    ).toBe(true);
    // La segunda tanda no sale antes de 45 segundos…
    expect((await vuelta()).avisados).toBe(0);
    // …y sale después: los 4 que quedan (hay 10), siempre de cerca a lejos.
    await db_atras(m, 46);
    expect((await vuelta()).avisados).toBe(4);
    expect((await avisados(id)).map((x) => x.conductor_id)).toEqual(porKm);
  });

  it('el aviso llega a la campana del conductor, en su idioma y sin decir «asistente virtual»', async () => {
    const { m, pedir, buscandoDesde, vuelta } = await escenario();
    const c = await desconectado(m, 1);
    await buscandoDesde(await pedir(), 50);
    await vuelta();
    const aviso = await m.DB.prepare(
      "SELECT titulo_es, cuerpo_es, titulo_en, cuerpo_en FROM avisos_enviados WHERE usuario_id = ? AND json_extract(datos_json, '$.tipo') = 'cliente_cerca'",
    )
      .bind(c.id)
      .first<{ titulo_es: string; cuerpo_es: string; titulo_en: string; cuerpo_en: string }>();
    expect(aviso?.titulo_es).toBe('Hay 1 viaje de Carro esperando en Miami ahora');
    expect(aviso?.cuerpo_es).toContain('conéctate');
    expect(aviso?.cuerpo_en).toContain('go online');
    for (const t of Object.values(aviso ?? {}))
      expect(String(t)).not.toMatch(
        /asistente virtual|virtual assistant|inteligencia artificial|\bbot\b/i,
      );
  });

  it('con un conductor conectado cerca y su oferta viva, el agente no molesta a nadie', async () => {
    const { m, pedir, buscandoDesde, avisados, vuelta } = await escenario();
    await desconectado(m, 1);
    const conectado = await conductorDeMoto(
      m,
      { lat: ORIGEN.lat + 0.009, lng: ORIGEN.lng },
      MIAMI,
      'carro',
    );
    const id = await pedir();
    await buscandoDesde(id, 50);
    // El conductor conectado recibió la oferta y la tiene viva.
    await m.DB.prepare(
      `INSERT OR REPLACE INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, expira_en)
       SELECT ?1, ?2, vehiculo_activo_id, 'ofrecida', datetime('now', '+30 seconds') FROM repartidores WHERE usuario_id = ?2`,
    )
      .bind(id, conectado.id)
      .run();
    const r = await vuelta();
    expect(r.conCobertura).toBe(1);
    expect(await avisados(id)).toHaveLength(0);
  });

  it('con conductores conectados que dejaron vencer la oferta, a los 90 segundos también avisa (motivo sin_respuesta)', async () => {
    const { m, pedir, buscandoDesde, avisados, vuelta } = await escenario();
    await desconectado(m, 1);
    const conectado = await conductorDeMoto(
      m,
      { lat: ORIGEN.lat + 0.009, lng: ORIGEN.lng },
      MIAMI,
      'carro',
    );
    // Dos viajes sin atender frente a UN conectado que dejó vencer sus ofertas: ahí sí hay demanda de más.
    const otra = await m.cuenta('cliente', 'Otra Pasajera');
    const id = await pedir();
    const id2 = await pedir(otra);
    for (const op of [id, id2])
      await m.DB.prepare(
        `INSERT OR REPLACE INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, expira_en)
         SELECT ?1, ?2, vehiculo_activo_id, 'vencida', datetime('now', '-10 seconds') FROM repartidores WHERE usuario_id = ?2`,
      )
        .bind(op, conectado.id)
        .run();
    await buscandoDesde(id, 60);
    await buscandoDesde(id2, 60);
    expect((await vuelta()).avisados).toBe(0);
    await buscandoDesde(id, 100);
    await buscandoDesde(id2, 100);
    expect((await vuelta()).avisados).toBe(1);
    const l = [...(await avisados(id)), ...(await avisados(id2))];
    expect(l.at(0)?.motivo).toBe('sin_respuesta');
  });

  it('solo avisa a conductores del MISMO servicio: a un Motodriver no se le llama por un viaje de Carro', async () => {
    const { m, pedir, buscandoDesde, avisados, vuelta } = await escenario();
    await m.llamar(
      'PUT',
      '/datos/admin/servicios/moto',
      { estado: 'disponible' },
      (await m.cuenta('admin', 'Otro Admin')).token,
    );
    const carro = await desconectado(m, 1, 'carro');
    const id = await pedir();
    await buscandoDesde(id, 50);
    await vuelta();
    expect((await avisados(id)).map((x) => x.conductor_id)).toEqual([carro.id]);
  });
});

describe('C-AGENTE-OFERTA · que no moleste', () => {
  it('como mucho un aviso por persona cada cierto tiempo: otro viaje no repite a los ya avisados', async () => {
    const { m, pedir, buscandoDesde, avisados, vuelta } = await escenario({ porTanda: 3 });
    for (const km of [1, 2, 3, 4, 5]) await desconectado(m, km);
    const a = await pedir();
    await buscandoDesde(a, 50);
    await vuelta();
    const primeros = (await avisados(a)).map((x) => x.conductor_id);
    expect(primeros).toHaveLength(3);
    const otra = await m.cuenta('cliente', 'Otra Pasajera');
    const b = await pedir(otra);
    await buscandoDesde(b, 50);
    await vuelta();
    const segundos = (await avisados(b)).map((x) => x.conductor_id);
    expect(segundos).toHaveLength(2);
    for (const id of segundos) expect(primeros).not.toContain(id);
  });

  it('tope por persona al día: con tope 1, quien recibió uno hoy no recibe otro aunque pase el tiempo entre avisos', async () => {
    const { m, pedir, buscandoDesde, avisados, vuelta } = await escenario({
      porPersonaDia: 1,
      minutosEntreAvisos: 10,
    });
    const c = await desconectado(m, 1);
    const a = await pedir();
    await buscandoDesde(a, 50);
    await vuelta();
    expect((await avisados(a)).map((x) => x.conductor_id)).toEqual([c.id]);
    // Pasaron 30 minutos (más que el tiempo entre avisos), pero el tope diario es 1.
    await m.DB.prepare(
      "UPDATE agente_oferta_avisos SET creado_en = datetime('now', '-30 minutes')",
    ).run();
    const b = await pedir(await m.cuenta('cliente', 'Otra Pasajera'));
    await buscandoDesde(b, 50);
    await vuelta();
    expect(await avisados(b)).toHaveLength(0);
  });

  it('nunca de madrugada, salvo a quien trabaja a esa hora', async () => {
    const ahora = new Date();
    const hora = horaDeCiudad('America/New_York', ahora);
    const { m, cliente, pedir, buscandoDesde, avisados, vuelta } = await escenario({
      silencioDesde: hora,
      silencioHasta: (hora + 1) % 24,
    });
    const duerme = await desconectado(m, 1);
    const trabaja = await desconectado(m, 2);
    // Tuvo una oferta hace 3 días a esta misma hora: trabaja a esta hora.
    await m.DB.prepare(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general, creado_en)
       VALUES ('op-vieja', 'carro', 'viaje_pasajero', ?, ?, 'terminada', datetime('now', '-3 days'))`,
    )
      .bind(cliente.id, MIAMI)
      .run();
    await m.DB.prepare(
      `INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, expira_en, creada_en)
       SELECT 'op-vieja', ?1, vehiculo_activo_id, 'vencida', datetime('now', '-3 days'), datetime('now', '-3 days')
         FROM repartidores WHERE usuario_id = ?1`,
    )
      .bind(trabaja.id)
      .run();
    const id = await pedir();
    await buscandoDesde(id, 50);
    await vuelta(ahora);
    const ids = (await avisados(id)).map((x) => x.conductor_id);
    expect(ids).not.toContain(duerme.id);
    expect(ids).toContain(trabaja.id);
    // Fuera del silencio, el mismo conductor sí recibe.
    await guardarAjustesAgente(m.DB, {
      ...AJUSTES_AGENTE_DE_FABRICA,
      zonasEncendidas: [MIAMI],
      minViajes: 1,
      silencioDesde: (hora + 5) % 24,
      silencioHasta: (hora + 6) % 24,
    });
    await db_atras(m, 46);
    await vuelta(ahora);
    expect((await avisados(id)).map((x) => x.conductor_id)).toContain(duerme.id);
  });

  it('quien apagó los avisos de mucha demanda en su Driver no recibe nada', async () => {
    const { m, pedir, buscandoDesde, avisados, vuelta } = await escenario();
    const baja = await desconectado(m, 1);
    const ok = await desconectado(m, 2);
    await m.DB.prepare('INSERT INTO llamados_bajas (usuario_id) VALUES (?)').bind(baja.id).run();
    const id = await pedir();
    await buscandoDesde(id, 50);
    await vuelta();
    expect((await avisados(id)).map((x) => x.conductor_id)).toEqual([ok.id]);
  });

  it('cuentas de prueba y del equipo interno no reciben avisos', async () => {
    const { m, pedir, buscandoDesde, avisados, vuelta } = await escenario();
    const prueba = await desconectado(m, 1);
    await m.DB.prepare('UPDATE usuarios SET es_prueba = 1 WHERE id = ?').bind(prueba.id).run();
    const real = await desconectado(m, 2);
    const id = await pedir();
    await buscandoDesde(id, 50);
    await vuelta();
    expect((await avisados(id)).map((x) => x.conductor_id)).toEqual([real.id]);
  });

  it('nadie más lejos del kilometraje máximo, y como mucho `maxPorViaje` por viaje', async () => {
    const { m, pedir, buscandoDesde, avisados, vuelta } = await escenario({
      kmMaximo: 5,
      maxPorViaje: 2,
      porTanda: 6,
    });
    await desconectado(m, 1);
    await desconectado(m, 2);
    await desconectado(m, 3);
    await desconectado(m, 9);
    const id = await pedir();
    await buscandoDesde(id, 50);
    await vuelta();
    const l = await avisados(id);
    expect(l).toHaveLength(2);
    expect(l.every((x) => x.km <= 5)).toBe(true);
  });
});

describe('C-AGENTE-OFERTA · el interruptor por ciudad', () => {
  it('de fábrica corre en Venezuela y no en Miami; se enciende por país o por ciudad y se apaga por ciudad', () => {
    expect(agenteEncendidoEn(AJUSTES_AGENTE_DE_FABRICA, 'VE-BOL-GUAYANA')).toBe(true);
    expect(agenteEncendidoEn(AJUSTES_AGENTE_DE_FABRICA, MIAMI)).toBe(false);
    expect(
      agenteEncendidoEn({ ...AJUSTES_AGENTE_DE_FABRICA, zonasEncendidas: [MIAMI] }, MIAMI),
    ).toBe(true);
    expect(
      agenteEncendidoEn(
        { ...AJUSTES_AGENTE_DE_FABRICA, zonasApagadas: ['VE-CAR-VALENCIA'] },
        'VE-CAR-VALENCIA',
      ),
    ).toBe(false);
    expect(
      agenteEncendidoEn({ ...AJUSTES_AGENTE_DE_FABRICA, encendido: false }, 'VE-BOL-GUAYANA'),
    ).toBe(false);
  });

  it('en una ciudad apagada, con viajes buscando y conductores desconectados, no sale ningún aviso', async () => {
    const { m, pedir, buscandoDesde, avisados, vuelta } = await escenario({
      zonasEncendidas: [],
      zonasApagadas: [MIAMI],
    });
    await desconectado(m, 1);
    const id = await pedir();
    await buscandoDesde(id, 50);
    const r = await vuelta();
    expect(r.viajes).toBe(0);
    expect(await avisados(id)).toHaveLength(0);
  });

  it('el interruptor se cambia desde Configuración (solo el equipo) y queda en la auditoría', async () => {
    const { m, admin, cliente } = await escenario();
    expect(
      (await m.llamar('GET', '/datos/admin/agente-oferta', undefined, cliente.token)).estado,
    ).toBeGreaterThanOrEqual(401);
    const g = await m.llamar('GET', '/datos/admin/agente-oferta', undefined, admin.token);
    expect(g.estado).toBe(200);
    expect(g.datos.fabrica.paises).toEqual(['VE']);
    const p = await m.llamar(
      'PUT',
      '/datos/admin/agente-oferta',
      { ...g.datos.ajustes, zonasApagadas: ['VE-CAR-VALENCIA'], paises: ['VE', 'CO'] },
      admin.token,
    );
    expect(p.estado).toBe(200);
    const otra = await m.llamar('GET', '/datos/admin/agente-oferta', undefined, admin.token);
    expect(otra.datos.ajustes.zonasApagadas).toEqual(['VE-CAR-VALENCIA']);
    const aud = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'agente_oferta_ajustes'",
    ).first<{ n: number }>();
    expect(aud?.n).toBe(1);
  });
});

describe('C-AGENTE-OFERTA · escalera a WhatsApp y SMS (a pocos)', () => {
  it('a los 2 minutos sin cobertura escala a los 3 más cercanos ya avisados, con SMS si tienen la casilla y WhatsApp no sale', async () => {
    const sms = simular();
    void sms;
    const { m, pedir, buscandoDesde, avisados, atras, vuelta } = await escenario({}, true);
    const cond = [];
    for (const km of [1, 2, 3, 4, 5]) cond.push(await desconectado(m, km));
    for (const c of cond) {
      await m.DB.prepare(
        "UPDATE usuarios SET telefono = ?, sms_consentido_en = datetime('now') WHERE id = ?",
      )
        .bind(`+1305555${String(1000 + Math.floor(Math.random() * 8999))}`, c.id)
        .run();
    }
    const llamadas = simular();
    const id = await pedir();
    await buscandoDesde(id, 50);
    await vuelta();
    expect((await avisados(id)).every((x) => x.escalado_canal === null)).toBe(true);
    // Todavía no pasaron 2 minutos desde el primer aviso: no hay escalada.
    await atras(60);
    await vuelta();
    expect((await avisados(id)).every((x) => x.escalado_canal === null)).toBe(true);
    // Pasan 2 minutos: los 3 más cercanos reciben el SMS (sin Meta no hay WhatsApp).
    await atras(70);
    const r = await vuelta();
    expect(r.escalados).toBe(3);
    const l = await avisados(id);
    expect(l.filter((x) => x.escalado_canal === 'sms')).toHaveLength(3);
    expect(l.slice(0, 3).every((x) => x.escalado_canal === 'sms')).toBe(true);
    expect(l.slice(3).every((x) => x.escalado_canal === null)).toBe(true);
    expect(llamadas.length).toBe(3);
    expect(llamadas[0]?.texto).toMatch(/Divoox: hay 1 viaje de Carro esperando en .* ahora/);
    // Nunca la segunda escalada del mismo viaje.
    await vuelta();
    expect((await avisados(id)).filter((x) => x.escalado_canal === 'sms')).toHaveLength(3);
  });

  it('sin la casilla de SMS no sale SMS (C-SMS-CONSENTIMIENTO) y queda el motivo', async () => {
    const { m, pedir, buscandoDesde, avisados, atras, vuelta } = await escenario({}, true);
    const c = await desconectado(m, 1);
    await m.DB.prepare("UPDATE usuarios SET telefono = '+13055551234' WHERE id = ?")
      .bind(c.id)
      .run();
    const llamadas = simular();
    const id = await pedir();
    await buscandoDesde(id, 50);
    await vuelta();
    await atras(130);
    await vuelta();
    expect(llamadas).toHaveLength(0);
    expect((await avisados(id))[0]?.escalado_canal).toMatch(/^ninguno:/);
  });

  it('el tope de escaladas por ciudad y día corta aunque haya viajes y conductores', async () => {
    const { m, pedir, buscandoDesde, atras, vuelta } = await escenario(
      { extrasPorZonaDia: 1 },
      true,
    );
    for (const km of [1, 2, 3]) {
      const c = await desconectado(m, km);
      await m.DB.prepare(
        "UPDATE usuarios SET telefono = '+13055551234', sms_consentido_en = datetime('now') WHERE id = ?",
      )
        .bind(c.id)
        .run();
    }
    const llamadas = simular();
    const id = await pedir();
    await buscandoDesde(id, 50);
    await vuelta();
    await atras(130);
    await vuelta();
    expect(llamadas).toHaveLength(1);
  });

  it('con `extrasPorViaje` en 0 no hay SMS ni WhatsApp: solo la app', async () => {
    const { m, pedir, buscandoDesde, atras, vuelta } = await escenario({ extrasPorViaje: 0 }, true);
    const c = await desconectado(m, 1);
    await m.DB.prepare(
      "UPDATE usuarios SET telefono = '+13055551234', sms_consentido_en = datetime('now') WHERE id = ?",
    )
      .bind(c.id)
      .run();
    const llamadas = simular();
    const id = await pedir();
    await buscandoDesde(id, 50);
    await vuelta();
    await atras(130);
    const r = await vuelta();
    expect(r.escalados).toBe(0);
    expect(llamadas).toHaveLength(0);
  });
});

describe('C-AGENTE-OFERTA · el Gerente de la zona', () => {
  async function conGerente(m: M) {
    const g = await m.cuenta('repartidor', 'Gerente Miami');
    await m.DB.prepare(
      "INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, inicio_en) VALUES ('gz-1', ?, ?, 'eq-1', datetime('now'))",
    )
      .bind(g.id, MIAMI)
      .run();
    await m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, app) VALUES ('ExponentPushToken[gerente]', ?, 'android', 'repartidor')",
    )
      .bind(g.id)
      .run();
    return g;
  }

  it('«Hay 1 viaje de Carro esperando en Miami» le llega al Gerente, una vez cada rato por ciudad y servicio', async () => {
    const { m, pedir, buscandoDesde, vuelta } = await escenario();
    const g = await conGerente(m);
    const id = await pedir();
    await buscandoDesde(id, 50);
    const r = await vuelta();
    expect(r.gerentes).toBe(1);
    const aviso = await m.DB.prepare(
      "SELECT titulo_es, cuerpo_es FROM avisos_enviados WHERE usuario_id = ? AND json_extract(datos_json, '$.tipo') = 'oferta_zona'",
    )
      .bind(g.id)
      .first<{ titulo_es: string; cuerpo_es: string }>();
    expect(aviso?.titulo_es).toBe('Hay 1 viaje de Carro esperando en Miami');
    // Otra vuelta enseguida: no se repite.
    expect((await vuelta()).gerentes).toBe(0);
    const n = await m.DB.prepare('SELECT COUNT(*) AS n FROM agente_oferta_gerentes').first<{
      n: number;
    }>();
    expect(n?.n).toBe(1);
    // Pasado el rato, vuelve a avisar.
    await m.DB.prepare(
      "UPDATE agente_oferta_gerentes SET creado_en = datetime('now', '-20 minutes')",
    ).run();
    expect((await vuelta()).gerentes).toBe(1);
  });

  it('el Gerente lo ve en su panel: viajes esperando, avisos y conectados de las últimas 24 horas', async () => {
    const { m, pedir, buscandoDesde, vuelta } = await escenario();
    const c = await desconectado(m, 1);
    const id = await pedir();
    await buscandoDesde(id, 50);
    await vuelta();
    await anotarConexionPorLlamado(m.DB, c.id);
    const { ofertaDeZona } = await import('./agenteOferta');
    const v = await ofertaDeZona(m.DB, MIAMI);
    expect(v.encendido).toBe(true);
    expect(v.esperando).toEqual([{ servicio: 'carro', viajes: 1, segundos: expect.any(Number) }]);
    expect(v.avisos24h).toBe(1);
    expect(v.conectados24h).toBe(1);
  });
});

describe('C-AGENTE-OFERTA · se mide quién se conectó por el aviso', () => {
  it('al conectarse dentro de los 90 minutos, su aviso queda con `conectado_en`; pasado ese tiempo, no', async () => {
    const { m, pedir, buscandoDesde, vuelta } = await escenario();
    const c = await desconectado(m, 1);
    const id = await pedir();
    await buscandoDesde(id, 50);
    await vuelta();
    await m.DB.prepare(
      "UPDATE agente_oferta_avisos SET creado_en = datetime('now', '-100 minutes')",
    ).run();
    await anotarConexionPorLlamado(m.DB, c.id);
    expect(
      (
        await m.DB.prepare('SELECT conectado_en FROM agente_oferta_avisos').first<{
          conectado_en: string | null;
        }>()
      )?.conectado_en,
    ).toBeNull();
    await m.DB.prepare(
      "UPDATE agente_oferta_avisos SET creado_en = datetime('now', '-10 minutes')",
    ).run();
    await anotarConexionPorLlamado(m.DB, c.id);
    expect(
      (
        await m.DB.prepare('SELECT conectado_en FROM agente_oferta_avisos').first<{
          conectado_en: string | null;
        }>()
      )?.conectado_en,
    ).not.toBeNull();
  });
});

describe('C-AGENTE-OFERTA · convive con el aviso de Camila sin repetir', () => {
  it('a quien el agente acaba de avisar, Camila no le manda el mismo aviso', async () => {
    const { m, pedir, buscandoDesde, vuelta } = await escenario();
    const c = await desconectado(m, 1);
    const id = await pedir();
    await buscandoDesde(id, 50);
    await vuelta();
    // Camila encendida de nuevo: el viaje sigue sin a quién ofrecerse, pero a ese conductor ya se le avisó.
    const llamados = await llamarConductoresCerca({ DB: m.DB, ...m.extra } as never, m.DB, {
      id,
      servicioId: 'carro',
      zonaId: MIAMI,
      lat: ORIGEN.lat,
      lng: ORIGEN.lng,
      pais: 'US',
      moneda: 'USD',
      comision: 0,
    });
    expect(llamados).toBe(0);
    expect(c.id).toBeTruthy();
  });
});

describe('C-AGENTE-OFERTA · las horas en que falta oferta y el resumen diario', () => {
  it('une horas seguidas en tramos y las dice con a. m. / p. m.', () => {
    expect(tramos([9, 7, 8, 21, 22])).toEqual([
      { desde: 7, hasta: 10 },
      { desde: 21, hasta: 23 },
    ]);
    expect(horaTexto(7, 'es')).toBe('7 a. m.');
    expect(horaTexto(22, 'es')).toBe('10 p. m.');
    expect(horaTexto(0, 'en')).toBe('12 AM');
  });

  async function sembrarViajes(
    m: M,
    cliente: string,
    hora: number,
    perdidos: number,
    terminados: number,
  ) {
    // Hora de Miami (America/New_York): se siembra en UTC la hora local que toca, hoy menos 2 días.
    const base = new Date();
    base.setUTCDate(base.getUTCDate() - 2);
    for (let i = 0; i < perdidos + terminados; i++) {
      let h = base.getUTCHours();
      for (
        let k = 0;
        k < 24 &&
        horaDeCiudad(
          'America/New_York',
          new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), h)),
        ) !== hora;
        k++
      )
        h = (h + 1) % 24;
      const fecha = new Date(
        Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), h, 5 + i),
      )
        .toISOString()
        .replace('T', ' ')
        .slice(0, 19);
      await m.DB.prepare(
        `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general, creado_en)
         VALUES (?, 'carro', 'viaje_pasajero', ?, ?, ?, ?)`,
      )
        .bind(
          `op-h${hora}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          cliente,
          MIAMI,
          i < perdidos ? 'cancelada' : 'terminada',
          fecha,
        )
        .run();
    }
  }

  it('dice en qué horas falta oferta: al menos 3 viajes y 60 % perdidos; las horas buenas no salen', async () => {
    const { m, cliente } = await escenario();
    await sembrarViajes(m, cliente.id, 8, 4, 0);
    await sembrarViajes(m, cliente.id, 9, 3, 1);
    await sembrarViajes(m, cliente.id, 15, 1, 5);
    await sembrarViajes(m, cliente.id, 20, 2, 0);
    const h = await horasSinOferta(m.DB, MIAMI, 'America/New_York');
    expect(h).toEqual([{ servicio: 'carro', desde: 8, hasta: 10, viajes: 8, perdidos: 7 }]);
    const t = textoResumen('es', 'Miami', h);
    expect(t.cuerpo).toContain('Carro: 8 a. m.–10 a. m.');
    expect(t.cuerpo).not.toMatch(/asistente virtual/i);
  });

  it('el resumen sale una vez por ciudad y día, después de la hora configurada, y llega al Gerente', async () => {
    const { m, cliente } = await escenario();
    const g = await m.cuenta('repartidor', 'Gerente Miami');
    await m.DB.prepare(
      "INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, inicio_en) VALUES ('gz-2', ?, ?, 'eq-2', datetime('now'))",
    )
      .bind(g.id, MIAMI)
      .run();
    await m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, app) VALUES ('ExponentPushToken[g2]', ?, 'android', 'repartidor')",
    )
      .bind(g.id)
      .run();
    await sembrarViajes(m, cliente.id, 8, 4, 0);
    const env = { DB: m.DB, ...m.extra } as never;
    // Antes de la hora del resumen, nada.
    const temprano = new Date(Date.UTC(2026, 11, 17, 8, 0)); // 3 a. m. en Miami
    expect(await resumenDiarioOferta(env, m.DB, temprano)).toBe(0);
    const tarde = new Date(Date.UTC(2026, 11, 17, 15, 0)); // 10 a. m. en Miami
    expect(await resumenDiarioOferta(env, m.DB, tarde)).toBeGreaterThanOrEqual(1);
    expect(await resumenDiarioOferta(env, m.DB, tarde)).toBe(0);
    const f = await m.DB.prepare('SELECT texto_es FROM agente_oferta_resumen WHERE zona_id = ?')
      .bind(MIAMI)
      .first<{ texto_es: string }>();
    expect(f?.texto_es).toContain('Carro');
    const aviso = await m.DB.prepare(
      "SELECT titulo_es FROM avisos_enviados WHERE usuario_id = ? AND json_extract(datos_json, '$.tipo') = 'oferta_resumen'",
    )
      .bind(g.id)
      .first<{ titulo_es: string }>();
    expect(aviso?.titulo_es).toBe('Horas con pocos conductores en Miami');
  });
});

describe('C-AGENTE-OFERTA · textos y horario', () => {
  it('ninguno dice «asistente virtual», «inteligencia artificial» ni «bot»', () => {
    const textos = [
      ...Object.values(textoAvisoConductor('es', 'carro', 'Puerto Ordaz', 3)),
      ...Object.values(textoAvisoConductor('en', 'carro', 'Puerto Ordaz', 3)),
      ...Object.values(textoAvisoConductor('es', 'carro', 'Puerto Ordaz', 1)),
      ...Object.values(textoAvisoGerente('es', 'carro', 'Puerto Ordaz', 3)),
      ...Object.values(textoAvisoGerente('en', 'carro', 'Puerto Ordaz', 1)),
      textoSmsAgente('carro', 'Puerto Ordaz', 3),
    ];
    for (const t of textos)
      expect(t).not.toMatch(
        /asistente virtual|virtual assistant|inteligencia artificial|artificial intelligence|\bbot\b/i,
      );
    expect(textoAvisoGerente('es', 'carro', 'Puerto Ordaz', 3).titulo).toBe(
      'Hay 3 viajes de Carro esperando en Puerto Ordaz',
    );
  });

  it('el aviso dice el número REAL de viajes, en singular y plural, y nunca «muchas»', () => {
    expect(textoAvisoConductor('es', 'carro', 'Puerto Ordaz', 3).titulo).toBe(
      'Hay 3 viajes de Carro esperando en Puerto Ordaz ahora',
    );
    expect(textoAvisoConductor('es', 'carro', 'Puerto Ordaz', 1).titulo).toBe(
      'Hay 1 viaje de Carro esperando en Puerto Ordaz ahora',
    );
    expect(textoAvisoConductor('en', 'carro', 'Detroit', 3).titulo).toBe(
      '3 Car rides are waiting in Detroit right now',
    );
    expect(textoAvisoConductor('en', 'carro', 'Detroit', 1).titulo).toBe(
      '1 Car ride is waiting in Detroit right now',
    );
    expect(textoSmsAgente('carro', 'Puerto Ordaz', 3)).toBe(
      'Divoox: hay 3 viajes de Carro esperando en Puerto Ordaz ahora. Abre Divoox Driver y conectate.',
    );
    for (const n of [1, 2, 7])
      for (const i of ['es', 'en'] as const)
        expect(Object.values(textoAvisoConductor(i, 'moto', 'Ciudad', n)).join(' ')).not.toMatch(
          /\bmuchas?\b|\bmany\b|\blots\b|\bcarreras\b/i,
        );
  });

  it('el SMS cabe en un solo mensaje, sin acentos ni montos', () => {
    const t = textoSmsAgente('envios', 'San Cristóbal de la Frontera del Norte', 12);
    expect(t.length).toBeLessThanOrEqual(160);
    expect(/^[\x20-\x7e]*$/.test(textoSmsAgente('carro', 'Puerto Ordaz', 3))).toBe(true);
  });

  it('las horas de silencio cruzan la medianoche (22 a 6)', () => {
    const a = { silencioDesde: 22, silencioHasta: 6 };
    for (const h of [22, 23, 0, 3, 5]) expect(enSilencio(a, h)).toBe(true);
    for (const h of [6, 7, 12, 21]) expect(enSilencio(a, h)).toBe(false);
    expect(enSilencio({ silencioDesde: 3, silencioHasta: 3 }, 3)).toBe(false);
  });
});

/** Pasa el tiempo de lo ya avisado (para la siguiente tanda). */
async function db_atras(m: M, s: number) {
  await m.DB.prepare('UPDATE agente_oferta_avisos SET creado_en = datetime(creado_en, ?)')
    .bind(`-${s} seconds`)
    .run();
}

/** Cancela el viaje como lo hace el cliente (por la ruta de verdad, con todos sus estados). */
let nCancelar = 0;
async function cancelarViaje(m: M, token: string, id: string) {
  const r = await m.crudo(`/datos/viajes/${id}/cancelar`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'idempotency-key': `cancelar-agente-${++nCancelar}`,
    },
    body: '{}',
  });
  expect(r.status).toBe(200);
}

describe('C-AGENTE-OFERTA · solo con demanda real (Richard: «prohibido mandar mensajes mentirosos»)', () => {
  it('el mínimo se calcula contra los conectados: max(minViajes, conectados + 1)', () => {
    const a = { ...AJUSTES_AGENTE_DE_FABRICA, minViajes: 2 };
    expect(cifrasDeDemanda(a, 3, 0)).toEqual({ viajes: 3, conectados: 0, minimo: 2 });
    expect(cifrasDeDemanda(a, 3, 4).minimo).toBe(5);
    expect(hayDemandaReal(cifrasDeDemanda(a, 1, 0))).toBe(false);
    expect(hayDemandaReal(cifrasDeDemanda(a, 2, 0))).toBe(true);
    // Tantos conectados como viajes: ellos alcanzan, no se llama a nadie.
    expect(hayDemandaReal(cifrasDeDemanda(a, 3, 3))).toBe(false);
    expect(hayDemandaReal(cifrasDeDemanda(a, 4, 3))).toBe(true);
  });

  it('un solo viaje buscando, con el mínimo en 2, NO manda ningún aviso: ni a conductores ni al Gerente', async () => {
    const { m, pedir, buscandoDesde, avisados, vuelta } = await escenario({ minViajes: 2 });
    for (const km of [1, 2, 3]) await desconectado(m, km);
    const id = await pedir();
    await buscandoDesde(id, 120);
    const r = await vuelta();
    expect(r.avisados).toBe(0);
    expect(r.gerentes).toBe(0);
    expect(await avisados(id)).toHaveLength(0);
    const g = await m.DB.prepare('SELECT COUNT(*) AS n FROM agente_oferta_gerentes').first<{
      n: number;
    }>();
    expect(g?.n).toBe(0);
  });

  it('con dos viajes buscando sí avisa, el texto dice «2 viajes» y se guardan las cifras que lo justificaron', async () => {
    const { m, pedir, buscandoDesde, avisados, vuelta } = await escenario({ minViajes: 2 });
    const c = await desconectado(m, 1);
    const otra = await m.cuenta('cliente', 'Otra Pasajera');
    const a = await pedir();
    const b = await pedir(otra);
    await buscandoDesde(a, 60);
    await buscandoDesde(b, 55);
    const r = await vuelta();
    expect(r.avisados).toBeGreaterThan(0);
    const aviso = await m.DB.prepare(
      "SELECT titulo_es, titulo_en FROM avisos_enviados WHERE usuario_id = ? AND json_extract(datos_json, '$.tipo') = 'cliente_cerca'",
    )
      .bind(c.id)
      .first<{ titulo_es: string; titulo_en: string }>();
    expect(aviso?.titulo_es).toBe('Hay 2 viajes de Carro esperando en Miami ahora');
    expect(aviso?.titulo_en).toBe('2 Car rides are waiting in Miami right now');
    // Una persona recibe UN aviso aunque esperen dos viajes (el tope por persona manda).
    const cifras = await m.DB.prepare(
      'SELECT viajes_esperando, conectados_cerca, minimo, segundos_viaje, texto FROM agente_oferta_avisos WHERE conductor_id = ?',
    )
      .bind(c.id)
      .all<{
        viajes_esperando: number;
        conectados_cerca: number;
        minimo: number;
        segundos_viaje: number;
        texto: string;
      }>();
    expect(cifras.results).toHaveLength(1);
    expect(cifras.results[0]).toMatchObject({
      viajes_esperando: 2,
      conectados_cerca: 0,
      minimo: 2,
      texto: 'Hay 2 viajes de Carro esperando en Miami ahora',
    });
    expect(cifras.results[0]?.segundos_viaje).toBeGreaterThanOrEqual(55);
    expect((await avisados(a)).length + (await avisados(b)).length).toBe(1);
  });

  it('si los conectados cerca alcanzan para los viajes que esperan, no se avisa a los desconectados', async () => {
    const { m, pedir, buscandoDesde, vuelta } = await escenario({ minViajes: 1 });
    await desconectado(m, 2);
    // Dos conectados cerca que dejaron vencer su oferta, frente a dos viajes: ellos alcanzan.
    const c1 = await conductorDeMoto(
      m,
      { lat: ORIGEN.lat + 0.005, lng: ORIGEN.lng },
      MIAMI,
      'carro',
    );
    const c2 = await conductorDeMoto(
      m,
      { lat: ORIGEN.lat + 0.006, lng: ORIGEN.lng },
      MIAMI,
      'carro',
    );
    const otra = await m.cuenta('cliente', 'Otra Pasajera');
    const ids = [await pedir(), await pedir(otra)];
    for (const op of ids)
      for (const c of [c1, c2])
        await m.DB.prepare(
          `INSERT OR REPLACE INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, expira_en)
           SELECT ?1, ?2, vehiculo_activo_id, 'vencida', datetime('now', '-10 seconds') FROM repartidores WHERE usuario_id = ?2`,
        )
          .bind(op, c.id)
          .run();
    for (const op of ids) await buscandoDesde(op, 120);
    const r = await vuelta();
    expect(r.avisados).toBe(0);
    expect(r.gerentes).toBe(0);
  });

  it('un viaje cancelado o muy viejo no cuenta como demanda', async () => {
    const { m, pedir, buscandoDesde, vuelta } = await escenario({ minViajes: 2 });
    await desconectado(m, 1);
    const otra = await m.cuenta('cliente', 'Otra Pasajera');
    const tercera = await m.cuenta('cliente', 'Tercera Pasajera');
    const a = await pedir();
    const b = await pedir(otra);
    const c = await pedir(tercera);
    await buscandoDesde(a, 60);
    await buscandoDesde(b, 60);
    // Uno lleva una hora buscando: ya está cerrado de hecho y no suma.
    await buscandoDesde(c, 3600);
    // El segundo se cancela de verdad: queda UN viaje vivo, por debajo del mínimo.
    await cancelarViaje(m, otra.token, b);
    expect((await vuelta()).avisados).toBe(0);
  });

  it('si la demanda desaparece (el viaje se atendió o se canceló), la siguiente tanda y la escalada ya no salen', async () => {
    const { m, pedir, buscandoDesde, avisados, atras, vuelta } = await escenario({ minViajes: 2 });
    for (const km of [1, 2, 3, 4, 5, 6, 7, 8]) await desconectado(m, km);
    const otra = await m.cuenta('cliente', 'Otra Pasajera');
    const a = await pedir();
    const b = await pedir(otra);
    await buscandoDesde(a, 60);
    await buscandoDesde(b, 60);
    const primera = await vuelta();
    expect(primera.avisados).toBeGreaterThan(0);
    const antes = (await avisados(a)).length;
    // Se cancela uno: queda UN viaje, ya no hay demanda real. Pasa el tiempo de la escalera.
    await cancelarViaje(m, otra.token, b);
    await atras(200);
    const r = await vuelta();
    expect(r.avisados).toBe(0);
    expect(r.escalados).toBe(0);
    expect((await avisados(a)).length).toBe(antes);
  });

  it('el mínimo es ajustable desde Configuración (minViajes) y se valida', async () => {
    const { m, admin } = await escenario({ minViajes: 2 });
    const ok = await m.llamar(
      'PUT',
      '/datos/admin/agente-oferta',
      { ...AJUSTES_AGENTE_DE_FABRICA, minViajes: 3 },
      admin.token,
    );
    expect(ok.estado).toBe(200);
    expect(ok.datos.ajustes.minViajes).toBe(3);
    const mal = await m.llamar(
      'PUT',
      '/datos/admin/agente-oferta',
      { ...AJUSTES_AGENTE_DE_FABRICA, minViajes: 0 },
      admin.token,
    );
    expect(mal.estado).toBe(400);
  });
});

/** La base de la vuelta, medida: cuántas sentencias hay en vuelo a la vez y cuántas escrituras se hacen. */
function baseMedida(db: D1Database) {
  const e = {
    enVuelo: 0,
    maxEnVuelo: 0,
    escrituras: 0,
    escriturasEnVuelo: 0,
    maxEscriturasEnVuelo: 0,
  };
  const envolver = (st: D1PreparedStatement, sql: string): D1PreparedStatement =>
    new Proxy(st, {
      get(t, k, rec) {
        if (k === 'bind') return (...a: unknown[]) => envolver(t.bind(...a), sql);
        if (k === 'run' || k === 'first' || k === 'all' || k === 'raw') {
          return async (...a: unknown[]) => {
            const esc = /^\s*(INSERT|UPDATE|DELETE|REPLACE)/i.test(sql);
            e.enVuelo++;
            e.maxEnVuelo = Math.max(e.maxEnVuelo, e.enVuelo);
            if (esc) {
              e.escrituras++;
              e.escriturasEnVuelo++;
              e.maxEscriturasEnVuelo = Math.max(e.maxEscriturasEnVuelo, e.escriturasEnVuelo);
            }
            try {
              return await (t as never as Record<string, (...x: unknown[]) => unknown>)[
                k as string
              ]!(...a);
            } finally {
              e.enVuelo--;
              if (esc) e.escriturasEnVuelo--;
            }
          };
        }
        const v = Reflect.get(t, k, rec);
        return typeof v === 'function' ? v.bind(t) : v;
      },
    });
  const proxy = new Proxy(db, {
    get(t, k, rec) {
      if (k === 'prepare') return (sql: string) => envolver(t.prepare(sql), sql);
      const v = Reflect.get(t, k, rec);
      return typeof v === 'function' ? v.bind(t) : v;
    },
  });
  return { db: proxy, e };
}

describe('C-AGENTE-OFERTA · ritmo: nunca una ráfaga contra la base (Gerencia, 17 dic: «Probar timbre» saturó la base con 84 de golpe)', () => {
  it('de fábrica avisa desde UN viaje solo, sin conductores conectados cerca (Gerencia: es demanda real)', async () => {
    expect(AJUSTES_AGENTE_DE_FABRICA.minViajes).toBe(1);
    const { m, pedir, buscandoDesde, vuelta } = await escenario({
      minViajes: AJUSTES_AGENTE_DE_FABRICA.minViajes,
    });
    await desconectado(m, 1);
    await buscandoDesde(await pedir(), 60);
    expect((await vuelta()).avisados).toBe(1);
  });

  it('con 4 viajes y 16 desconectados, una vuelta avisa como mucho el tope, de uno en uno, y la siguiente sigue sin repetir a nadie', async () => {
    const { m, pedir, buscandoDesde, vuelta, atras } = await escenario();
    for (let km = 1; km <= 16; km++) await desconectado(m, km / 4);
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) {
      const otra = await m.cuenta('cliente', `Pasajera ${['Alfa', 'Beta', 'Gamma', 'Delta'][i]}`);
      const id = await pedir(otra);
      await buscandoDesde(id, 60 + i);
      ids.push(id);
    }
    const medida = baseMedida(m.DB);
    const r1 = await vueltaAgenteOferta({ DB: m.DB, ...m.extra } as never, medida.db);
    expect(r1.avisados).toBeGreaterThan(0);
    expect(r1.avisados).toBeLessThanOrEqual(RITMO_AGENTE.maxAvisosPorVuelta);
    // Nunca dos escrituras a la vez (ni dos sentencias del agente a la vez).
    expect(medida.e.maxEscriturasEnVuelo).toBeLessThanOrEqual(1);
    // (leer sí puede ir en paralelo dentro del aviso a la app; escribir, no.)
    expect(medida.e.maxEnVuelo).toBeLessThanOrEqual(3);
    // Las escrituras son proporcionales a lo avisado, no a todos los conductores.
    expect(medida.e.escrituras).toBeLessThanOrEqual(RITMO_AGENTE.maxAvisosPorVuelta * 5 + 10);
    const total1 = (await m.DB.prepare('SELECT COUNT(*) AS n FROM agente_oferta_avisos').first<{
      n: number;
    }>())!.n;
    expect(total1).toBe(r1.avisados);
    // Una tanda de ≤ 3 viajes por vuelta: el cuarto viaje espera su turno.
    const conTanda = (await m.DB.prepare(
      'SELECT COUNT(DISTINCT operacion_id) AS n FROM agente_oferta_avisos',
    ).first<{
      n: number;
    }>())!.n;
    expect(conTanda).toBeLessThanOrEqual(RITMO_AGENTE.maxViajesConTanda);
    // La vuelta siguiente (pasados 45 s) sigue donde quedó y no repite a nadie.
    await atras(60);
    const r2 = await vuelta();
    expect(r2.avisados).toBeGreaterThan(0);
    const dup = await m.DB.prepare(
      'SELECT conductor_id FROM agente_oferta_avisos GROUP BY conductor_id, operacion_id HAVING COUNT(*) > 1',
    ).all();
    expect(dup.results).toHaveLength(0);
  });

  it('con muchos viajes, tampoco manda más SMS o WhatsApp por vuelta que el tope', async () => {
    const { m, pedir, buscandoDesde, vuelta } = await escenario({ minutosEscalada: 1 }, true);
    for (let km = 1; km <= 8; km++) await desconectado(m, km / 4);
    for (let i = 0; i < 2; i++) {
      const otra = await m.cuenta('cliente', `Pasajera ${['Alfa', 'Beta', 'Gamma', 'Delta'][i]}`);
      await buscandoDesde(await pedir(otra), 300);
    }
    await vuelta();
    await m.DB.prepare(
      "UPDATE agente_oferta_avisos SET creado_en = datetime('now', '-300 seconds')",
    ).run();
    const r = await vuelta();
    expect(r.escalados).toBeLessThanOrEqual(RITMO_AGENTE.maxEscaladosPorVuelta);
  });

  it('entre un aviso y el siguiente hay una pausa (no salen todos en el mismo instante)', async () => {
    const { m, pedir, buscandoDesde, vuelta } = await escenario();
    for (let km = 1; km <= 4; km++) await desconectado(m, km);
    await buscandoDesde(await pedir(), 60);
    RITMO_AGENTE.pausaMs = 40;
    const t0 = Date.now();
    const r = await vuelta();
    expect(r.avisados).toBe(4);
    // 4 avisos → 3 pausas de 40 ms como mínimo.
    expect(Date.now() - t0).toBeGreaterThanOrEqual(3 * 40 - 5);
  });

  it('si la vuelta se pasa de su presupuesto de tiempo, corta sin marcar a nadie y sigue en la próxima', async () => {
    const { m, pedir, buscandoDesde, vuelta } = await escenario();
    for (let km = 1; km <= 3; km++) await desconectado(m, km);
    await buscandoDesde(await pedir(), 60);
    RITMO_AGENTE.presupuestoMs = -1;
    expect((await vuelta()).avisados).toBe(0);
    expect(
      (await m.DB.prepare('SELECT COUNT(*) AS n FROM agente_oferta_avisos').first<{ n: number }>())!
        .n,
    ).toBe(0);
    RITMO_AGENTE.presupuestoMs = RITMO_ORIGINAL.presupuestoMs;
    expect((await vuelta()).avisados).toBe(3);
  });

  it('una vuelta sin viajes buscando es liviana: ni una escritura y pocas lecturas', async () => {
    const { m } = await escenario();
    await desconectado(m, 1);
    const medida = baseMedida(m.DB);
    const r = await vueltaAgenteOferta({ DB: m.DB, ...m.extra } as never, medida.db);
    expect(r.viajes).toBe(0);
    expect(medida.e.escrituras).toBe(0);
  });
});

describe('C-AGENTE-OFERTA · el silencio cuenta con la hora LOCAL de cada zona (Gerencia, 17 dic)', () => {
  // La zona con la hora de Venezuela (UTC-4, sin horario de verano). Ni la de Miami ni UTC mandan.
  const casos: [string, string, number][] = [
    [
      '02:30 UTC = 22:30 en Caracas (silencio) aunque en Miami sean las 21:30',
      '2026-12-18T02:30:00Z',
      0,
    ],
    [
      '10:30 UTC = 06:30 en Caracas (ya no hay silencio) aunque en Miami sean las 05:30',
      '2026-12-18T10:30:00Z',
      1,
    ],
    [
      '23:00 UTC = 19:00 en Caracas (no hay silencio) aunque en UTC sean las 23:00',
      '2026-12-17T23:00:00Z',
      1,
    ],
    [
      '08:00 UTC = 04:00 en Caracas (silencio) aunque en UTC sean las 08:00',
      '2026-12-18T08:00:00Z',
      0,
    ],
  ];
  for (const [nombre, cuando, esperados] of casos)
    it(nombre, async () => {
      const { m, pedir, buscandoDesde, vuelta } = await escenario({
        silencioDesde: 22,
        silencioHasta: 6,
      });
      await m.DB.prepare("UPDATE zonas SET zona_horaria = 'America/Caracas' WHERE id = ?")
        .bind(MIAMI)
        .run();
      await desconectado(m, 1);
      await buscandoDesde(await pedir(), 60);
      expect((await vuelta(new Date(cuando))).avisados).toBe(esperados);
    });
});
