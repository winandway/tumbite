import { describe, expect, it } from 'vitest';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';
import { soloPosicion } from './rutas/operacion';

/**
 * C-ESCRITURAS-GPS (3 dic 2026, Gerencia; regla de costos «nada escribe por mirar»). El 2 dic la base
 * de producción escribió 19.320 filas, casi el doble del tope de 10 mil: 5.628 eran el GPS de
 * conductores conectados SIN pedido ni viaje (muestras recientes y la ficha con sus índices).
 * Todos los países.
 */

/** Cuenta las escrituras de la ruta del GPS (muestras y ficha, ligera o con índices). */
function contador() {
  const cuenta = { muestras: 0, fichaConIndices: 0, fichaLigera: 0 };
  const envolver = (db: D1Database): D1Database =>
    new Proxy(db, {
      get(blanco, prop, recibidor) {
        if (prop === 'prepare')
          return (sql: string) => {
            if (/INSERT INTO ubicaciones_recientes/i.test(sql)) cuenta.muestras++;
            if (/UPDATE repartidores SET lat = \?, lng = \?, zona_id/i.test(sql))
              cuenta.fichaConIndices++;
            if (/UPDATE repartidores SET lat = \?, lng = \?, ubicacion_en/i.test(sql))
              cuenta.fichaLigera++;
            return blanco.prepare(sql);
          };
        const v = Reflect.get(blanco, prop, recibidor) as unknown;
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(blanco) : v;
      },
    });
  return { cuenta, envolver };
}

const BASE = { lat: 25.77, lng: -80.19 };
const norte = (metros: number) => ({ lat: BASE.lat + metros / 111_320, lng: BASE.lng });

async function conductorConectado() {
  const { cuenta, envolver } = contador();
  const m = mundo({}, { envolver });
  const rep = await m.cuenta('repartidor', 'Repartidor Prueba');
  await m.llamar('POST', '/datos/repartidor/conectar', { conectado: true, ...BASE }, rep.token);
  return { m, rep, cuenta };
}

/** Le da un pedido aceptado (trabajo activo), como si lo hubiera tomado de una oferta. */
async function conPedido(m: ReturnType<typeof mundo>, repartidorId: string) {
  const dueno = await m.cuenta('restaurante');
  const cliente = await m.cuenta('cliente', 'Ana Cliente');
  const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
  const id = crypto.randomUUID();
  await m.DB.prepare(
    `INSERT INTO pedidos (id, cliente_id, restaurante_id, repartidor_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion, lat, lng)
     VALUES (?, ?, ?, ?, 'aceptado', '[]', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 'basico', 'Calle', 25.78, -80.2)`,
  )
    .bind(id, cliente.id, String(r.datos.restaurante.id), repartidorId)
    .run();
  return id;
}

describe('C-GPS-LIBRE-SIN-MUESTRAS (9 dic 2026, escala) · conductor sin pedido ni viaje', () => {
  it('una hora conectado sin trabajo: cero muestras y la ficha una vez por lectura (30 por hora)', async () => {
    // El 8 dic la base escribió 78.416 filas: 20.688 altas y 7.402 borrados de muestras recientes y
    // 18.452 cambios de la ficha, casi todo de conductores conectados SIN trabajo. Las muestras solo
    // sirven con un pedido o un viaje (hitos y llegada); sin trabajo el salto imposible se compara con
    // la ficha, que ya guarda la última posición.
    const { m, rep, cuenta } = await conductorConectado();
    const antes = { ...cuenta };
    // Una hora: lo que manda Driver conectado sin trabajo (modo libre): una lectura cada 2 minutos,
    // 250 m más lejos cada vez. El reloj de la base se adelanta 2 minutos entre una y otra.
    for (let i = 1; i <= 30; i++) {
      await m.DB.batch([
        m.DB.prepare(
          "UPDATE repartidores SET ubicacion_en = datetime(ubicacion_en, '-120 seconds') WHERE usuario_id = ?",
        ).bind(rep.id),
        m.DB.prepare(
          "UPDATE ubicaciones_recientes SET creado_en = datetime(creado_en, '-120 seconds') WHERE usuario_id = ?",
        ).bind(rep.id),
      ]);
      const r = await m.llamar(
        'POST',
        '/datos/repartidor/ubicacion',
        { ...norte((i % 8) * 250), precision: 10 },
        rep.token,
      );
      expect(r.estado).toBe(200);
      expect(r.datos.salto).toBeUndefined();
    }
    const muestras = cuenta.muestras - antes.muestras;
    const ficha =
      cuenta.fichaLigera + cuenta.fichaConIndices - antes.fichaLigera - antes.fichaConIndices;
    expect(muestras).toBe(0);
    // Una escritura de la ficha por lectura como mucho: 30 por hora (antes 30 más 60 de muestras).
    expect(ficha).toBeLessThanOrEqual(30);
  });

  it('manejando sin trabajo, guarda como mucho una muestra por minuto (antes, cada lectura)', async () => {
    const { m, rep, cuenta } = await conductorConectado();
    const antes = cuenta.muestras;
    // Diez lecturas, una cada 15 s, avanzando 40 m cada vez (150 s de manejo).
    for (let i = 1; i <= 10; i++) {
      await m.DB.prepare(
        "UPDATE ubicaciones_recientes SET creado_en = datetime(creado_en, '-15 seconds') WHERE usuario_id = ?",
      )
        .bind(rep.id)
        .run();
      const r = await m.llamar(
        'POST',
        '/datos/repartidor/ubicacion',
        { ...norte(i * 40), precision: 10 },
        rep.token,
      );
      expect(r.estado).toBe(200);
      expect(r.datos.salto).toBeUndefined();
    }
    // C-GPS-LIBRE-SIN-MUESTRAS: sin trabajo, ya ninguna (el 3 dic eran 3, una por minuto).
    expect(cuenta.muestras - antes).toBe(0);
    // La posición actual (la ficha) sigue al día: es la que usa el reparto para ofrecerle trabajo.
    const ficha = await m.DB.prepare('SELECT lat FROM repartidores WHERE usuario_id = ?')
      .bind(rep.id)
      .first<{ lat: number }>();
    expect(Number(ficha?.lat)).toBeCloseTo(norte(400).lat, 6);
  });

  it('sin trabajo, el salto imposible se sigue detectando', async () => {
    const { m, rep } = await conductorConectado();
    await m.llamar('POST', '/datos/repartidor/ubicacion', { ...BASE, precision: 10 }, rep.token);
    const lejos = await m.llamar(
      'POST',
      '/datos/repartidor/ubicacion',
      { lat: BASE.lat + 0.2, lng: BASE.lng, precision: 10 },
      rep.token,
    );
    expect(lejos.datos.salto).toBe(true);
  });

  it('con un pedido en marcha, las muestras se guardan como siempre (hitos y llegada)', async () => {
    const { m, rep, cuenta } = await conductorConectado();
    await conPedido(m, rep.id);
    const antes = cuenta.muestras;
    await m.llamar(
      'POST',
      '/datos/repartidor/ubicacion',
      { ...norte(40), precision: 10 },
      rep.token,
    );
    await m.llamar(
      'POST',
      '/datos/repartidor/ubicacion',
      { ...norte(80), precision: 10 },
      rep.token,
    );
    expect(cuenta.muestras - antes).toBe(2);
  });
});

describe('C-ESCRITURAS-GPS · la ficha toca sus índices solo si cambian', () => {
  it('moverse dentro de la misma celda, zona y área escribe la ficha ligera', async () => {
    const { m, rep, cuenta } = await conductorConectado();
    const antes = { ...cuenta };
    // 30 m al norte: se movió (se reescribe la posición) pero sigue en la misma celda del mapa.
    await m.llamar(
      'POST',
      '/datos/repartidor/ubicacion',
      { ...norte(30), precision: 10 },
      rep.token,
    );
    expect(cuenta.fichaConIndices - antes.fichaConIndices).toBe(0);
    expect(cuenta.fichaLigera - antes.fichaLigera).toBe(1);
  });

  it('la ficha ligera sigue dando posición y hora: «Mi equipo» (conectado hace X) y la ubicación compartida de seguridad', async () => {
    const { m, rep, cuenta } = await conductorConectado();
    await m.DB.prepare(
      "UPDATE repartidores SET ubicacion_en = datetime('now', '-5 minutes') WHERE usuario_id = ?",
    )
      .bind(rep.id)
      .run();
    const antes = cuenta.fichaLigera;
    await m.llamar(
      'POST',
      '/datos/repartidor/ubicacion',
      { ...norte(30), precision: 10 },
      rep.token,
    );
    expect(cuenta.fichaLigera - antes).toBe(1);
    // equipoLider.ts lee `repartidores.ubicacion_en` para «Conectado hace X» y
    // seguridadRepartidor.ts lee lat, lng y ubicacion_en para la ubicación compartida.
    const f = await m.DB.prepare(
      "SELECT lat, lng, ubicacion_en >= datetime('now', '-1 minute') AS fresca, conectado FROM repartidores WHERE usuario_id = ?",
    )
      .bind(rep.id)
      .first<{ lat: number; lng: number; fresca: number; conectado: number }>();
    expect(f?.fresca).toBe(1);
    expect(f?.conectado).toBe(1);
    expect(Number(f?.lat)).toBeCloseTo(norte(30).lat, 6);
  });

  it('soloPosicion: cualquier cambio de zona, área o celda reescribe los índices', () => {
    const ficha = { zona_id: 'Z1', area_id: 'A1', geohash: 'dhwfk' };
    expect(soloPosicion(ficha, 'Z1', 'A1', 'dhwfk')).toBe(true);
    expect(soloPosicion(ficha, null, null, 'dhwfk')).toBe(true);
    expect(soloPosicion(ficha, 'Z2', 'A1', 'dhwfk')).toBe(false);
    expect(soloPosicion(ficha, 'Z1', 'A2', 'dhwfk')).toBe(false);
    expect(soloPosicion(ficha, 'Z1', 'A1', 'dhwfm')).toBe(false);
    expect(soloPosicion({}, null, null, 'dhwfk')).toBe(false);
  });
});

describe('C-ESCRITURAS-GPS · el celular que vuelve a registrar su token de avisos', () => {
  function contadorDispositivos() {
    const cuenta = { escrituras: 0 };
    const envolver = (db: D1Database): D1Database =>
      new Proxy(db, {
        get(blanco, prop, recibidor) {
          if (prop === 'prepare')
            return (sql: string) => {
              if (/^\s*(INSERT INTO|UPDATE) dispositivos/i.test(sql)) cuenta.escrituras++;
              return blanco.prepare(sql);
            };
          const v = Reflect.get(blanco, prop, recibidor) as unknown;
          return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(blanco) : v;
        },
      });
    return { cuenta, envolver };
  }
  const TOKEN = 'ExponentPushToken[escrituras-1]';

  it('abrir la app diez veces seguidas escribe una sola vez; un cambio sí se guarda', async () => {
    const { cuenta, envolver } = contadorDispositivos();
    const m = mundo({}, { envolver });
    const ana = await m.cuenta('cliente', 'Ana Cliente');
    const registrar = (extra: Record<string, unknown> = {}) =>
      m.llamar(
        'POST',
        '/datos/cuentas/dispositivo',
        { token: TOKEN, plataforma: 'android', idioma: 'es', ...extra },
        ana.token,
      );
    for (let i = 0; i < 10; i++) expect((await registrar()).estado).toBe(200);
    expect(cuenta.escrituras).toBe(1);
    // Pasados los minutos de la visita, se anota la hora (para «En vivo»), sin reescribir el resto.
    await m.DB.prepare(
      "UPDATE dispositivos SET visto_en = datetime('now', '-11 minutes') WHERE token = ?",
    )
      .bind(TOKEN)
      .run();
    await registrar();
    expect(cuenta.escrituras).toBe(2);
    const visto = await m.DB.prepare(
      "SELECT visto_en >= datetime('now', '-1 minute') AS hoy FROM dispositivos WHERE token = ?",
    )
      .bind(TOKEN)
      .first<{ hoy: number }>();
    expect(visto?.hoy).toBe(1);
    // Cambia el idioma: se guarda.
    await registrar({ idioma: 'en' });
    expect(cuenta.escrituras).toBe(3);
    const fila = await m.DB.prepare('SELECT idioma FROM dispositivos WHERE token = ?')
      .bind(TOKEN)
      .first<{ idioma: string }>();
    expect(fila?.idioma).toBe('en');
    // El token de otra cuenta activa sigue protegido.
    const beto = await m.cuenta('cliente', 'Beto Cliente');
    const ajeno = await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      { token: TOKEN, plataforma: 'android' },
      beto.token,
    );
    expect(ajeno.estado).toBe(409);
  });
});

describe('C-GPS-TEMBLOR-SIN-ESCRIBIR (15 dic 2026, Gerencia) · conductor quieto con GPS impreciso', () => {
  it('el temblor dentro de la precisión no reescribe la ficha en cada latido; el refresco de 60 s sigue', async () => {
    // El 14 dic «UPDATE repartidores» escribió 58.204 filas. Un conductor quieto con GPS de 60 m de
    // precisión «salta» 40 m de un lado a otro: pasaba de 25 m y reescribía la ficha en cada latido
    // (cada 15 s). Ese temblor no es movimiento: el piso de 60 s mantiene la hora de señal al día.
    const { m, rep, cuenta } = await conductorConectado();
    const antes = cuenta.fichaLigera + cuenta.fichaConIndices;
    // Ocho latidos, uno cada 15 s (dos minutos), alternando 40 m al norte y de vuelta.
    for (let i = 1; i <= 8; i++) {
      await m.DB.prepare(
        "UPDATE repartidores SET ubicacion_en = datetime(ubicacion_en, '-15 seconds') WHERE usuario_id = ?",
      )
        .bind(rep.id)
        .run();
      const r = await m.llamar(
        'POST',
        '/datos/repartidor/ubicacion',
        { ...norte(i % 2 ? 40 : 0), precision: 60 },
        rep.token,
      );
      expect(r.estado).toBe(200);
    }
    const ficha = cuenta.fichaLigera + cuenta.fichaConIndices - antes;
    // Dos minutos quieto: dos refrescos por tiempo como mucho (antes, ocho: uno por latido).
    expect(ficha).toBeLessThanOrEqual(2);
    // Y la hora de señal sigue al día: nunca más vieja que el refresco de 60 s.
    const f = await m.DB.prepare(
      "SELECT (julianday('now') - julianday(ubicacion_en)) * 86400 AS s FROM repartidores WHERE usuario_id = ?",
    )
      .bind(rep.id)
      .first<{ s: number }>();
    expect(Number(f?.s)).toBeLessThan(60);
  });

  it('con buena precisión, 40 m sí es movimiento y se escribe como hoy', async () => {
    const { m, rep, cuenta } = await conductorConectado();
    const antes = cuenta.fichaLigera + cuenta.fichaConIndices;
    for (let i = 1; i <= 4; i++) {
      await m.DB.prepare(
        "UPDATE repartidores SET ubicacion_en = datetime(ubicacion_en, '-15 seconds') WHERE usuario_id = ?",
      )
        .bind(rep.id)
        .run();
      await m.llamar(
        'POST',
        '/datos/repartidor/ubicacion',
        { ...norte(i * 40), precision: 10 },
        rep.token,
      );
    }
    expect(cuenta.fichaLigera + cuenta.fichaConIndices - antes).toBe(4);
  });

  it('con una precisión enorme (2 km), el umbral se queda en 100 m: quien se mueve no se congela', async () => {
    const { m, rep, cuenta } = await conductorConectado();
    const antes = cuenta.fichaLigera + cuenta.fichaConIndices;
    for (let i = 1; i <= 4; i++) {
      await m.DB.prepare(
        "UPDATE repartidores SET ubicacion_en = datetime(ubicacion_en, '-15 seconds') WHERE usuario_id = ?",
      )
        .bind(rep.id)
        .run();
      await m.llamar(
        'POST',
        '/datos/repartidor/ubicacion',
        { ...norte(i * 150), precision: 2000 },
        rep.token,
      );
    }
    expect(cuenta.fichaLigera + cuenta.fichaConIndices - antes).toBe(4);
    const f = await m.DB.prepare('SELECT lat FROM repartidores WHERE usuario_id = ?')
      .bind(rep.id)
      .first<{ lat: number }>();
    expect(Number(f?.lat)).toBeCloseTo(norte(600).lat, 6);
  });
});
