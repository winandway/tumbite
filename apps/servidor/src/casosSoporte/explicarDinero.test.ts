import { afterEach, describe, expect, it } from 'vitest';
import { usarModeloCamila } from '../camila/modelo';
import { usarTransporteCorreo } from '../correo';
import { cobrarReservaViaje } from '../finanzas/conductor';
import { BUENA, escenario } from '../pruebas/casosMundo';
import { EL_VIGIA } from '../pruebas/comidaVe';
import { olvidarSegundoFactor } from '../segundoFactor';
import {
  CARGO_DE_OTRO,
  EN_REVISION,
  montosDe,
  motivosDeDinero,
  NO_CUADRA,
  NO_SE_PUDO_LEER,
  SIN_NOMBRE,
  type ParaExplicar,
} from './explicarDinero';

/** C-CASOS-SOPORTE-SOLO (31 dic 2026, Richard: «Sí, solo explicar») — todos los países. */
const CUENTA = [
  '- 30 dic: comisión de Divoox por el viaje ABC123, -0.15 USD.',
  '- 30 dic: Pasó de sus ganancias a su saldo para trabajar: no es un descuento, -1.52 USD.',
  '- 28 dic: Compensación por una cancelación, 0.50 USD.',
  '- Saldo para trabajar: 2.15 USD. En mano: 1.300,50 Bs.',
].join('\n');
const BIEN: ParaExplicar = {
  tema: 'explica_dinero',
  fuente: 'cuenta',
  tipo: 'consulta',
  escrito: '¿Por qué el saldo de Zafiro bajó ayer?',
  publico:
    'Ayer pasaron 1,52 USD de sus ganancias a su saldo para trabajar, y a Divoox le tocaron -0.15 USD. Hoy tiene 2.15 USD.',
  cuenta: CUENTA,
};
const mira = (d: Partial<ParaExplicar>) => motivosDeDinero({ ...BIEN, ...d });

describe('C-CASOS-SOPORTE-SOLO: explicar dinero no es decidirlo', () => {
  it('una explicación con las cifras de esa cuenta puede salir', () => {
    expect(mira({})).toEqual([]);
    expect(mira({ publico: 'Le entró «Compensación por una cancelación», 0.50 USD.' })).toEqual([]);
    expect(mira({ publico: 'En mano eran 1300,50 Bs.' })).toEqual([]);
  });

  it.each([
    'Te vamos a devolver 1.52 USD.',
    'Le corresponde 1.52 USD.',
    'Ese descuento de 1.52 USD fue por error.',
    'Son 1.52 USD y puedes solicitar que lo revisemos.',
    'Su pago llegó: 1.52 USD.',
    'Le reintegraremos 1.52 USD.',
    'You can request 1.52 USD.',
    'We will refund 1.52 USD.',
    'No debió descontarse 1.52 USD.',
    'Se le va a compensar con 0.50 USD.',
    'El cobro fue correcto: 1.52 USD.',
    'La comisión de 0.15 USD está bien.',
  ])('si decide, promete o insinúa, espera: %s', (publico) =>
    expect(mira({ publico })).toContain('decide_dinero'),
  );

  it.each([
    'Le descontaron 1.52 USD de más',
    'A Zafiro le falta dinero en su saldo',
    'Pagó su recarga y no le llegó',
    'Devuélvanle lo que le descontaron',
    'Le cobraron dos veces la comisión',
    'No le aparece lo del viaje',
    'La comisión no cuadra',
    'Ya transfirió y sigue en negativo',
    'Le quitaron 1.52',
    'He was charged twice',
    'His money never arrived, it is missing',
    'Quiere retirar su saldo',
    'Me descontaron y no hice ese viaje',
    'Me cobraron comisión de un viaje que cancelé',
    'Me bajaron el saldo sin razón',
    'Yo no he recibido nada',
    'Quiero mi plata',
    'I want my money',
    'He was charged for no reason',
  ])('un reclamo o un pedido de mover dinero espera: %s', (escrito) =>
    expect(mira({ escrito })).toContain('reclamo_dinero'),
  );

  it.each([
    'Se le descontaron 1.53 USD.',
    'Se le descontaron 1.52 Bs.',
    'Se le descontaron 1.52 USD y 9 USD.',
    'Se le descontaron $3.',
    'Le entraron +1.52 USD.',
    'Le entraron -2.15 USD.',
    'Fueron 1.52 USD, dos dólares casi.',
    'Fueron 1.52 USD y cincuenta centavos.',
    'Fueron 1.52 USD y 50 centavos.',
    'Fueron 1.52 USD y Bs. 3.474.',
    'Fueron 1.52 USD y luego 1,7.',
    'Entre los dos suman 1.67 USD.',
    'Se le descontó la comisión de siempre.',
  ])('una cifra que no está en esa cuenta, o ninguna, espera: %s', (publico) =>
    expect(mira({ publico })).toEqual(['cifra']),
  );

  it.each([NO_SE_PUDO_LEER, EN_REVISION, NO_CUADRA, CARGO_DE_OTRO, SIN_NOMBRE])(
    'una cuenta a medias o que no cuadra espera: %s',
    (linea) => expect(mira({ cuenta: `${CUENTA}\n${linea}` })).toEqual(['no_cuadra']),
  );

  it('solo desde la cuenta leída, y nunca en un caso de recarga o de retiro', () => {
    for (const d of [
      { fuente: 'guia' },
      { fuente: 'hecho' },
      { tema: 'informativo' },
      { tipo: 'recarga' },
      { tipo: 'retiro' },
      { cuenta: '' },
    ])
      expect(mira(d)).toContain('dinero');
  });

  it('lee los montos escritos de las dos formas y no confunde fechas ni horas', () => {
    expect(montosDe('$1,234.50 y 1.234,50 USD')).toEqual(['123450 usd', '123450 usd']);
    expect(
      montosDe(
        'el 30 de diciembre a las 8:33, viaje 272F7D, a 5110 metros, 9.7 km, versión 0.1.250',
      ),
    ).toEqual([]);
  });
});

/** De punta a punta: un viaje cobrado de verdad, el caso, la respuesta, las dos revisiones y el correo. */
describe('C-CASOS-SOPORTE-SOLO: la explicación de una cuenta, de punta a punta', () => {
  afterEach(() => {
    usarTransporteCorreo(null);
    usarModeloCamila(null);
    olvidarSegundoFactor();
  });
  const VIAJE = 'abc123de-viaje';
  const EXPLICA = {
    ...BUENA,
    entendimos: 'Nos preguntas por qué el saldo de Zafiro bajó ayer.',
    hicimos: 'En el viaje ABC123 a Divoox le tocaron 0.48 USD, que salen de su saldo.',
    te_toca: '',
    tema: 'explica_dinero',
    fuente: 'cuenta',
  };
  const SI =
    '{"delicado":false,"contesta":true,"respaldada":true,"decide_dinero":false,"cifras":true}';
  const mundo = async (
    d: { pregunta?: string; responde?: object; revisa?: string; cobrado?: boolean } = {},
  ) => {
    const e = await escenario({ solo: true });
    const c = await e.m.conductor('Zafiro Conductora');
    const cliente = await e.m.e.m.cuenta('cliente', 'Pasajero Secreto');
    const db = e.m.DB;
    const libro = (id: string, bolsillo: string, monto: number) =>
      db
        .prepare(
          "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia) VALUES (?, ?, ?, 'VE', 'USD', ?, 'reserva_viaje:ride', ?)",
        )
        .bind(id, c.id, bolsillo, monto, `reserva_viaje:${VIAJE}:${c.id}:${bolsillo}`);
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
           VALUES (?, 'terminado', 'conductor', 'k', 8.6, -71.6, 'a', 8.7, -71.7, 'b', '1234', 'efectivo', 366, '2026-12-29 01:13:00')`,
        )
        .bind(VIAJE),
      libro('l0', 'prepago', -48),
      libro('l1', 'reservado', 48),
    ]);
    if (d.cobrado !== false) await cobrarReservaViaje(db, VIAJE, c.id);
    await db.prepare('DELETE FROM casos_soporte_publico').run();
    await db.prepare("UPDATE casos_soporte SET resumen = 'Una duda de su billetera'").run();
    await e.escribe(1, d.pregunta ?? '¿Por qué bajó ayer el saldo de Zafiro?');
    e.revisor.dice = d.revisa ?? SI;
    e.modelo(e.busca('Zafiro Conductora'), e.entrega(d.responde ?? EXPLICA));
    const saldos = () =>
      db
        .prepare(
          'SELECT (SELECT COUNT(*) FROM libro) AS l, (SELECT SUM(monto) FROM libro) AS s, (SELECT COUNT(*) FROM movimientos) AS m',
        )
        .first();
    const antes = await saldos();
    await e.vuelta();
    expect(await saldos()).toEqual(antes);
    const avisos = await db
      .prepare('SELECT avisos FROM casos_soporte_borradores ORDER BY rowid DESC LIMIT 1')
      .first<string>('avisos');
    return {
      e,
      avisos: String(avisos),
      salio: e.enviados.some((x) => x.texto.includes('Lo que te toca a ti')),
    };
  };

  it('la explicación respaldada sale sola, no mueve nada y la segunda revisión mira el dinero aparte', async () => {
    const { salio, avisos, e } = await mundo();
    expect(avisos).toBe('');
    expect(salio).toBe(true);
    expect(e.revisor.vio).toHaveLength(1);
  });

  it.each([
    ['decide_dinero', { ...EXPLICA, hicimos: `${EXPLICA.hicimos} Se los vamos a devolver.` }],
    ['cifra', { ...EXPLICA, hicimos: 'En el viaje ABC123 a Divoox le tocaron 0.84 USD.' }],
    ['dinero', { ...EXPLICA, tema: 'informativo' }],
    ['dinero', { ...EXPLICA, fuente: 'guia' }],
    ['falta', { ...EXPLICA, falta: 'Revisar esa comisión.' }],
    ['identidad', { ...EXPLICA, hicimos: `${EXPLICA.hicimos} Su cédula está bien.` }],
    ['precio', { ...EXPLICA, hicimos: `${EXPLICA.hicimos} La tarifa es esa.` }],
  ])('no sale (%s) si la respuesta no es solo una explicación', async (motivo, responde) => {
    const { salio, avisos } = await mundo({ responde });
    expect(salio).toBe(false);
    expect(avisos.split('retenida:')[1]?.split(',')).toContain(motivo);
  });

  it('un reclamo no sale aunque el modelo diga que es una explicación', async () => {
    const { salio, avisos } = await mundo({
      pregunta: 'A Zafiro le cobraron de más, le falta plata',
    });
    expect(salio).toBe(false);
    expect(avisos).toContain('reclamo_dinero');
  });

  it('una cuenta que no cuadra no sale', async () => {
    const { salio, avisos } = await mundo({
      cobrado: false,
      responde: { ...EXPLICA, hicimos: 'El viaje ABC123 terminó en 3.66 USD.' },
    });
    expect(salio).toBe(false);
    expect(avisos).toContain('no_cuadra');
  });

  it.each([
    ['decide_dinero', SI.replace('"decide_dinero":false', '"decide_dinero":true')],
    ['decide_dinero', SI.replace('"decide_dinero":false,', '')],
    ['cifra', SI.replace('"cifras":true', '"cifras":false')],
    ['cifra', SI.replace(',"cifras":true', '')],
    ['delicado', SI.replace('"delicado":false', '"delicado":true')],
  ])('sin el visto bueno expreso de la segunda revisión no sale: %s', async (motivo, revisa) => {
    const { salio, avisos } = await mundo({ revisa });
    expect(salio).toBe(false);
    expect(avisos).toContain(`retenida:${motivo}`);
  });
});
