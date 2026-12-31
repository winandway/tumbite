import { afterEach, describe, expect, it } from 'vitest';
import { type LlamadaModelo, SALIDA_CAMILA, usarModeloCamila } from '../camila/modelo';
import { usarTransporteCorreo } from '../correo';
import { EL_VIGIA } from '../pruebas/comidaVe';
import { escenario } from '../pruebas/casosMundo';
import { olvidarSegundoFactor } from '../segundoFactor';
import { LLAMADAS_POR_BORRADOR, SALIDA_BORRADOR } from './borrador';
import { buscarAfectados } from './consultas';
import { delicados, sinPalabrasDePantalla, sinTarjetasDePantalla } from './envioSolo';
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
async function conViaje(e: Mundo) {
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
    libro('l1', 'reservado', -48, 'tarifa_servicio_viaje', `reserva_viaje:${VIAJE}:${c.id}:cobro`),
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
    expect(visto).toContain('Comisión de Divoox 0.48 USD.');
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
    expect(t.match(/No se pudo leer ahora/g)).toHaveLength(2);
    expect(t).toContain('La comisión no se pudo leer ahora.');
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
    'La app bloqueada en el aviso de más de 1 km.',
    'Reporte: verificación de carrera.',
  ])('no la frena: %s', (t) => expect(mira(t)).toEqual([]));
  it.each([
    ['dinero', 'Le cobraron en la tarjeta y no sale en el panel.'],
    ['dinero', 'En el panel dice que pagó con su tarjeta.'],
    ['dinero', 'Lo pasaron en la tarjeta del cliente, según el panel.'],
    ['dinero', 'El banco no lo aprueba en la tarjeta; toqué el botón.'],
    ['dinero', 'No pasa en la tarjeta.'],
    ['sancion', 'Tiene la cuenta bloqueada en el aviso.'],
    ['identidad', 'Falta la verificación de identidad.'],
  ])('%s de verdad sí: %s', (tema, t) => expect(mira(t)).toContain(tema));
  it('en lo que escribimos nosotros, «en su tarjeta» junto a un botón del panel es la pantalla', () => {
    const nuestra = 'Baja en tu panel y toca «WhatsApp» o «Llamar» en su tarjeta.';
    expect(delicados(sinTarjetasDePantalla(nuestra))).toEqual([]);
    expect(mira(nuestra)).toContain('dinero');
    expect(delicados(sinTarjetasDePantalla('Eso se lo pasaron en su tarjeta.'))).toContain(
      'dinero',
    );
  });
});
