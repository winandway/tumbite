import { afterEach, describe, expect, it } from 'vitest';
import { type LlamadaModelo, SALIDA_CAMILA, usarModeloCamila } from '../camila/modelo';
import { usarTransporteCorreo } from '../correo';
import { cobrarReservaViaje, devolverComisionRechazada } from '../finanzas/conductor';
import { EL_VIGIA } from '../pruebas/comidaVe';
import { escenario } from '../pruebas/casosMundo';
import { olvidarSegundoFactor } from '../segundoFactor';
import { LLAMADAS_POR_BORRADOR, SALIDA_BORRADOR } from './borrador';
import { buscarAfectados } from './consultas';
import { delicados, sinPalabrasDePantalla, sinTarjetasDePantalla } from './envioSolo';
import { CARGO_DE_OTRO, EN_REVISION, NO_CUADRA, SIN_NOMBRE } from './explicarDinero';
import { GUIAS_GERENCIA } from './guiasGerencia';
import { lecturasDeCiudad, lecturasDeCuenta } from './lecturas';

/**
 * C-CASOS-SOPORTE-LECTURAS (31 dic 2026) — todos los países. La IA que prepara la respuesta de un caso ve lo
 * que el equipo miraba a mano: solo lee, solo de la ciudad de quien pide, y nunca de la otra persona del viaje.
 */
afterEach(() => {
  usarTransporteCorreo(null);
  usarModeloCamila(null);
  olvidarSegundoFactor();
});
type Mundo = Awaited<ReturnType<typeof escenario>>;
const VIAJE = 'abc123de-viaje';

/** Un viaje en efectivo terminado, con su comisión, su cancelación, sus conexiones y su cuenta trabada. */
async function conViaje(e: Mundo, cobrado = true) {
  const c = await e.m.conductor('Zafiro Conductora');
  const cliente = await e.m.e.m.cuenta('cliente', 'Pasajero Secreto');
  const db = e.m.DB;
  const libro = (id: string, bolsillo: string, monto: number, concepto: string, ref: string) =>
    db
      .prepare(
        "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia) VALUES (?, ?, ?, 'VE', 'USD', ?, ?, ?)",
      )
      .bind(id, c.id, bolsillo, monto, concepto, ref);
  await db.batch([
    db
      .prepare(
        "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, zona_id, estado_general) VALUES (?, 'moto', 'viaje_pasajero', ?, ?, ?, 'terminada')",
      )
      .bind(VIAJE, cliente.id, c.id, EL_VIGIA.id),
    db
      .prepare(
        `INSERT INTO viajes (operacion_id, estado, ultimo_actor, ultima_clave, origen_lat, origen_lng, origen_direccion,
           destino_lat, destino_lng, destino_direccion, pin_recogida, metodo_pago, total_final_centavos, terminado_en)
         VALUES (?, 'terminado', 'conductor', 'k', 8.6, -71.6, 'Calle Secreta', 8.7, -71.7, 'Avenida Secreta', '1234',
           'efectivo', 366, '2026-12-29 01:13:00')`,
      )
      .bind(VIAJE),
    libro('l0', 'prepago', -48, 'reserva_viaje:ride', `reserva_viaje:${VIAJE}:${c.id}:prepago`),
    libro('l1', 'reservado', 48, 'reserva_viaje:ride', `reserva_viaje:${VIAJE}:${c.id}:reservado`),
    libro('l2', 'prepago', 50, 'regalo_cancelacion', 'cancelacion:1'),
    db
      .prepare(
        "INSERT INTO historial_conexion (conductor_id, zona_id, evento, motivo, origen) VALUES (?, ?, 'desconectado', 'sin_senal', 'servidor')",
      )
      .bind(c.id, EL_VIGIA.id),
    db
      .prepare(
        "INSERT INTO cuentas_trabadas (id, conductor_id, motivo, zona_id, desde) VALUES ('t1', ?, 'viaje_trabado', ?, '2026-12-29 01:13:00')",
      )
      .bind(c.id, EL_VIGIA.id),
  ]);
  // El cobro de verdad: escribirlo a mano escondió que la comisión normal no salía (revisor, 31 dic 2026).
  if (cobrado) expect(await cobrarReservaViaje(db, VIAJE, c.id)).toBe(48);
  return c;
}
const suCuenta = async (e: Mundo) => {
  const [p] = await buscarAfectados(e.m.DB, 'Zafiro Conductora', { zonas: [EL_VIGIA.id] });
  if (!p) throw new Error('no aparece');
  return p;
};

describe('C-CASOS-SOPORTE-LECTURAS: lo que el equipo miraba a mano', () => {
  it('le cuenta a la IA el viaje, la billetera, las conexiones y la cuenta trabada, sin nada de la otra persona', async () => {
    const e = await escenario();
    await conViaje(e);
    e.modelo(e.busca('Zafiro Conductora'), e.entrega());
    await e.vuelta();
    const visto = e.vistos.at(-1) ?? '';
    expect(visto).toContain('Viaje ABC123: se pidió con pago en efectivo.');
    expect(visto).toContain('Al conductor le tocaba recibir en mano 3.66 USD');
    expect(visto).toContain('A Divoox le tocaron 0.48 USD, que salen de su saldo.');
    expect(visto).toContain('lo que le tocó a Divoox por el viaje ABC123, -0.48 USD.');
    expect(visto).toContain('Compensación por una cancelación, 0.50 USD.');
    expect(visto).toContain('el sistema dejó de recibir su señal');
    expect(visto).toContain('tiene un viaje sin finalizar');
    expect(visto).toContain('SU CIUDAD HOY');
    expect(visto).not.toMatch(/Pasajero Secreto|Calle Secreta|Avenida Secreta/);
  });

  it('solo lee: ninguna lectura cambia una fila', async () => {
    const e = await escenario();
    await conViaje(e);
    const p = await suCuenta(e);
    const cambios = () => e.m.DB.prepare('SELECT total_changes() AS n').first<number>('n');
    const antes = await cambios();
    await lecturasDeCuenta(e.m.DB, p);
    await lecturasDeCiudad(e.m.DB, EL_VIGIA.id);
    expect(await cambios()).toBe(antes);
  });

  it('si una lectura falla lo dice, en vez de parecer que no hay nada', async () => {
    const e = await escenario();
    await conViaje(e);
    const p = await suCuenta(e);
    const rota = {
      prepare: (sql: string) => {
        if (/FROM (libro|conexion_intentos)/.test(sql)) throw new Error('base ocupada');
        return e.m.DB.prepare(sql);
      },
    } as unknown as D1Database;
    const t = await lecturasDeCuenta(rota, p);
    expect(t.match(/No se pudo leer ahora/g)).toHaveLength(3);
    expect(t).toContain('La comisión: No se pudo leer ahora');
    expect(t).not.toMatch(/Sin movimientos|Sin intentos/);
    expect(t).toContain('Viaje ABC123');
  });

  it('dice qué hay abierto en su ciudad y no promete lo que no lo está', async () => {
    const e = await escenario();
    await e.m.DB.batch([
      e.m.DB.prepare(
        "INSERT OR REPLACE INTO servicios_zona (servicio_id, zona_id, estado, motivo) VALUES ('moto', ?, 'disponible', '')",
      ).bind(EL_VIGIA.id),
      e.m.DB.prepare(
        "INSERT OR REPLACE INTO servicios_zona (servicio_id, zona_id, estado, motivo) VALUES ('carro', ?, 'suspendido', 'nota interna')",
      ).bind(EL_VIGIA.id),
    ]);
    const t = await lecturasDeCiudad(e.m.DB, EL_VIGIA.id);
    expect(t).toMatch(/Servicios abiertos: .*Moto/);
    expect(t).toMatch(/No abiertos .*Carro/);
    expect(t).not.toContain('nota interna');
  });

  it('un cobro rechazado no se cuenta como un viaje que no se hizo', async () => {
    const e = await escenario();
    const c = await conViaje(e);
    expect(await devolverComisionRechazada(e.m.DB, VIAJE, c.id)).toBe(48);
    const t = await lecturasDeCuenta(e.m.DB, await suCuenta(e));
    expect(t).toContain('el equipo rechazó el cobro del viaje ABC123');
    expect(t).toContain(CARGO_DE_OTRO);
    expect(t).not.toContain('viajes que no terminaron');
  });

  it('la cancelación de otro viaje no dice que se la pagaron: eso la app no lo sabe', async () => {
    const e = await escenario();
    const c = await conViaje(e);
    await e.m.DB.prepare(
      "INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia) VALUES ('m0', ?, 85, 'entrega', 'saldo-divoox:v1'), ('m1', ?, -152, 'ajuste', 'deuda-viaje:d1:cobrador')",
    )
      .bind(c.id, c.id)
      .run();
    const t = await lecturasDeCuenta(e.m.DB, await suCuenta(e));
    expect(t).toMatch(
      /se le descontó a él\. La app no comprueba si el pasajero se la pagó, -1\.52 USD/,
    );
    expect(t).toContain(CARGO_DE_OTRO);
    expect(t).toContain('Justo después de eso, sus ganancias quedaron en 0.85 USD.');
  });

  it('mientras el equipo revisa ese cobro o ese Saldo Divoox lo dice, y no que no cuadra', async () => {
    const e = await escenario();
    const c = await conViaje(e, false);
    const p = await suCuenta(e);
    expect(await lecturasDeCuenta(e.m.DB, p)).not.toContain(EN_REVISION);
    await e.m.DB.batch([
      e.m.DB.prepare(
        "INSERT INTO usos_saldo_divoox (operacion_id, cliente_id, conductor_id, monto, apartado, pais, estado) VALUES (?, 'x', ?, 366, 366, 'VE', 'en_revision')",
      ).bind(VIAJE, c.id),
      e.m.DB.prepare('UPDATE viajes SET saldo_divoox = 366 WHERE operacion_id = ?').bind(VIAJE),
    ]);
    const t = await lecturasDeCuenta(e.m.DB, p);
    expect(t).toContain(EN_REVISION);
    expect(t).not.toContain(NO_CUADRA);
    expect(t).toContain('no tenía que pagarle nada en la mano');
    await e.m.DB.prepare("UPDATE usos_saldo_divoox SET estado = 'cobrado'").run();
    expect(await lecturasDeCuenta(e.m.DB, p)).toContain(NO_CUADRA);
  });

  it('el cargo de otro pasajero detiene la cuenta aunque ya no salga en la lista', async () => {
    const e = await escenario();
    const c = await conViaje(e);
    await e.m.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 20)
       INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia, creado_en)
       SELECT 'v' || i, ?, 10, 'ajuste', CASE i WHEN 0 THEN 'deuda-viaje:d1:cobrador' WHEN 20 THEN 'retiro-pago-movil-devuelto:r1' ELSE 'saldo-divoox:v' || i END,
              datetime('2026-12-01', '+' || i || ' hours') FROM n`,
    )
      .bind(c.id)
      .run();
    const t = await lecturasDeCuenta(e.m.DB, await suCuenta(e));
    expect(t).not.toContain('Cancelación que cobraste');
    expect(t).toContain(CARGO_DE_OTRO);
    expect(t).toContain('Volvió a sus ganancias un retiro que no se pagó');
  });

  it('cada movimiento sale en su moneda, no en la de la ciudad', async () => {
    const e = await escenario();
    const c = await conViaje(e);
    await e.m.DB.prepare(
      "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia) VALUES ('cop', ?, 'prepago', 'CO', 'COP', 900, 'carga_manual', 'carga-saldo:x')",
    )
      .bind(c.id)
      .run();
    expect(await lecturasDeCuenta(e.m.DB, await suCuenta(e))).toContain(
      'Carga del equipo de Divoox, 9.00 COP.',
    );
  });

  it('cada línea que puede salir dice su bolsa, y un retiro no se puede señalar', async () => {
    const e = await escenario();
    const c = await conViaje(e);
    await e.m.DB.batch(
      ['retiro-pago-movil:r1', 'cobro-efectivo:c1', 'saldo-divoox:v1'].map((ref) =>
        e.m.DB.prepare(
          "INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia) VALUES (?, ?, -10, 'ajuste', ?)",
        ).bind(ref, c.id, ref),
      ),
    );
    const t = await lecturasDeCuenta(e.m.DB, await suCuenta(e));
    const marcadas = t.split('\n').filter((l) => l.includes('[mov'));
    expect(marcadas.length).toBeGreaterThan(1);
    for (const l of marcadas) expect(l).toMatch(/^- \[mov \d+\] (Saldo para trabajar|Ganancias), /);
    expect(marcadas.join()).toContain('Ganancias, ');
    expect(marcadas.join()).not.toMatch(/Retiro|cobrarlo en efectivo/);
    expect(t).toContain('Retiro por pago móvil');
  });

  it('a un movimiento que no conoce no le inventa un nombre', async () => {
    const e = await escenario();
    const c = await conViaje(e);
    const p = await suCuenta(e);
    const pone = (ref: string) =>
      e.m.DB.prepare(
        "INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia) VALUES (?, ?, -10, 'ajuste', ?)",
      )
        .bind(ref, c.id, ref)
        .run();
    await pone('regalo-a-saldo:1');
    const t = await lecturasDeCuenta(e.m.DB, p);
    expect(t).toContain('no es un descuento, -0.10 USD');
    expect(t).not.toContain(SIN_NOMBRE);
    await pone('algo-nuevo:1');
    expect(await lecturasDeCuenta(e.m.DB, p)).toContain(SIN_NOMBRE);
  });

  it('si hay más movimientos de los que lee, lo dice', async () => {
    const e = await escenario();
    const c = await conViaje(e);
    const p = await suCuenta(e);
    expect(await lecturasDeCuenta(e.m.DB, p)).not.toContain('puede haber otros antes');
    await e.m.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 200)
       INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto)
       SELECT 'x' || i, ?, 'prepago', 'VE', 'USD', 1, 'carga_manual' FROM n`,
    )
      .bind(c.id)
      .run();
    expect(await lecturasDeCuenta(e.m.DB, p)).toContain('puede haber otros antes');
  });

  it('un viaje que hizo en otra ciudad no se le cuenta a la gerencia de esta', async () => {
    const e = await escenario();
    await conViaje(e);
    const p = await suCuenta(e);
    await e.m.DB.prepare(
      'UPDATE operaciones SET zona_id = (SELECT id FROM zonas WHERE id <> ? LIMIT 1) WHERE id = ?',
    )
      .bind(EL_VIGIA.id, VIAJE)
      .run();
    expect(await lecturasDeCuenta(e.m.DB, p)).not.toContain('Viaje ABC123');
  });

  it('un final de celular con cero no encuentra a otra persona', async () => {
    const e = await escenario();
    const c = await e.m.conductor('Zafiro Conductora');
    const fin = c.telefono.slice(-4);
    expect(await buscarAfectados(e.m.DB, `0${fin}`, { zonas: [EL_VIGIA.id] })).toEqual([]);
    expect(await buscarAfectados(e.m.DB, fin, { zonas: [EL_VIGIA.id] })).toHaveLength(1);
  });

  it('encuentra al conductor por el celular como se dice en el país, con el cero', async () => {
    const e = await escenario();
    const c = await e.m.conductor('Zafiro Conductora');
    const [p] = await buscarAfectados(e.m.DB, c.telefono, { zonas: [EL_VIGIA.id] });
    expect(p?.id).toBe(c.id);
  });
});

describe('C-CASOS-SOPORTE-LECTURAS: el manual del panel', () => {
  const ruta = 'business/zone-manager-live-team';
  const lee = [{ functionCall: { name: 'leer_guia', args: { ruta }, id: 'g1' } }];

  it('el Gerente la puede leer; un Fleet Partner no, porque ese panel no es el suyo', async () => {
    const cuerpo = GUIAS_GERENCIA.find((g) => g.ruta === ruta && g.idioma === 'es')?.cuerpo ?? '';
    const trozo = cuerpo.slice(0, 60);
    expect(trozo).toHaveLength(60);
    const e = await escenario();
    e.modelo(lee, e.entrega());
    await e.vuelta();
    expect(e.vistos.at(-1)).toContain(trozo);
    expect(e.vistos[0]).toContain('Ya lo contacté');

    const otro = await escenario();
    await otro.m.DB.prepare("UPDATE soporte_personas SET cargo = 'fleet_partner'").run();
    otro.modelo(lee, otro.entrega());
    await otro.vuelta();
    expect(otro.vistos.length).toBeGreaterThan(0);
    for (const v of otro.vistos) expect(v).not.toContain(trozo);
    expect(otro.vistos[0]).not.toContain('business/zone-manager-');
    expect(otro.vistos[0]).not.toContain('Ya lo contacté');
  });
});

describe('C-CASOS-SOPORTE-LECTURAS: la respuesta no se corta ni se queda buscando', () => {
  const espia = (f: (i: number) => object) => {
    const pedidos: Parameters<LlamadaModelo>[1][] = [];
    usarModeloCamila(async (_e, p) => {
      pedidos.push(p);
      return { partes: [], entrada: 10, salida: 10, ...f(pedidos.length) };
    });
    return pedidos;
  };

  it('tiene más sitio que un chat, y una cortada no se entrega aunque traiga algo', async () => {
    const e = await escenario();
    const pedidos = espia(() => ({ partes: e.entrega(), cortada: true }));
    expect(await e.vuelta()).toEqual({ listos: 0, fallos: 1 });
    expect(pedidos[0]?.salida).toBe(SALIDA_BORRADOR);
    expect(SALIDA_BORRADOR).toBeGreaterThan(SALIDA_CAMILA);
    expect((await e.ver()).borrador).toBeNull();
  });

  it('en la última llamada solo puede entregar', async () => {
    const e = await escenario();
    const pedidos = espia((i) => ({
      partes: i < LLAMADAS_POR_BORRADOR ? e.busca('Nadie Conocido') : e.entrega(),
    }));
    expect(await e.vuelta()).toEqual({ listos: 1, fallos: 0 });
    expect(pedidos).toHaveLength(LLAMADAS_POR_BORRADOR);
    expect(pedidos.at(-1)?.herramientas?.map((h) => h.name)).toEqual(['entregar_respuesta']);
    // Sin obligarlo siguió buscando aunque ya no tuviera la herramienta (visto con un caso real).
    expect(JSON.stringify(pedidos.at(-1)?.turnos.at(-1))).toContain('Ya no puedes buscar');
    expect(pedidos[0]?.herramientas?.length).toBeGreaterThan(1);
  });
});

describe('C-CASOS-SOPORTE-LECTURAS: una palabra de la pantalla no es un tema delicado', () => {
  const mira = (t: string) => delicados(sinPalabrasDePantalla(t));
  it.each([
    'En el panel no hay cómo escribirle al conductor desde la tarjeta.',
    'No puedo escribirle ni llamarle desde esa misma tarjeta.',
  ])('no la frena: %s', (t) => expect(mira(t)).toEqual([]));
  // Las del revisor (31 dic 2026): con «panel», «botón» o «seguimiento» cerca seguían siendo dinero.
  it.each([
    ['dinero', 'Seguimiento: a Pedro le salió dos veces en la tarjeta.'],
    ['dinero', 'Reviso el panel: al pasajero le pasaron doble en la tarjeta.'],
    ['dinero', 'Toqué el botón y no pasa en la tarjeta, le rebotó.'],
    ['dinero', 'Para dar seguimiento: quiere que le regresen lo que le salió en la tarjeta.'],
    ['dinero', 'Quiero llamar al banco desde la tarjeta que sale en el panel.'],
    ['dinero', 'No puedo escribir desde la tarjeta del cliente.'],
    ['identidad', 'El pasajero no le canceló al conductor, pido verificación de carrera.'],
    ['identidad', 'Verificación de la carrera: dice que no era ese pasajero.'],
    ['sancion', 'La app bloqueada en el aviso de que incumplió las normas.'],
    ['sancion', 'Le sale la aplicación bloqueada en un mensaje de infracción.'],
    ['sancion', 'Tiene la cuenta bloqueada en el aviso.'],
  ])('%s de verdad sí: %s', (tema, t) => expect(mira(t)).toContain(tema));
  it('en lo que escribimos nosotros, «en su tarjeta» junto a un botón del panel es la pantalla', () => {
    const nuestra = 'Baja en tu panel y toca «WhatsApp» o «Llamar» en su tarjeta.';
    expect(delicados(sinTarjetasDePantalla(nuestra))).toEqual([]);
    expect(mira(nuestra)).toContain('dinero');
    for (const t of [
      'Eso se lo pasaron en su tarjeta.',
      'Toca el botón «Soporte»; lo que salió en la tarjeta se le regresa solo.',
      'Toca «Soporte» en su tarjeta.',
    ])
      expect(delicados(sinTarjetasDePantalla(t))).toContain('dinero');
  });
});
