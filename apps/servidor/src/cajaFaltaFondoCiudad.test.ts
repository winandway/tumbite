import { describe, expect, it } from 'vitest';
import { avisarRetirosSinFondo } from './cajaGerente';
import { type Mundo, mundo } from './pruebas/agentesMundo';

/**
 * C-FALTA-FONDO-CIUDAD (23 dic 2026, Gerencia) — Venezuela. El caso: una ciudad con retiros esperando
 * desde hace días y un Gerente que nunca tuvo carga en su fondo en bolívares. El servidor no lo deja
 * pagar (C-CAJA-SIN-NEGATIVO), el aviso de falta de fondo solo salía si él intentaba pagar, y la alerta
 * de la caja decía «tiene dinero en la mano» por sus dólares para vender: justo lo contrario.
 * Datos de ejemplo (ciudad de las pruebas, montos inventados): nada real en el repositorio.
 * Comprobado en ROJO: con el código de antes, la caja daba la alerta y el equipo no recibía el aviso.
 */

const PM = { banco: '0102', cedula: 'V-12345678', telefono: '0414-0000001' };

async function conRetirosEsperando() {
  const m = await mundo();
  await m.DB.prepare(
    "INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours'), 'bcv', 1000)",
  ).run();
  expect((await m.ciudad({ pagaEn: 'VES', minimo: 100 })).estado).toBe(200);
  const a = await m.agente('Gerente de Ejemplo');
  // 200 USD para vender, y nunca una carga en su fondo para pagar.
  expect(
    (
      await m.admin('POST', `agentes/${a.id}/libro`, {
        concepto: 'fondo',
        caja: 'vender',
        monto: 20_000,
        comprobante: 'ZELLE-0003',
        captura: await m.capturaFondo(a.id),
      })
    ).estado,
  ).toBe(200);
  const ids: string[] = [];
  for (const [nombre, usd] of [
    ['Carlos Rojas', 500],
    ['Ana Pérez', 800],
  ] as const) {
    const c = await m.conductor(nombre, usd + 1_000);
    const p = await m.e.m.llamar(
      'POST',
      '/datos/repartidor/retiro-pago-movil',
      { monto: usd, ...PM },
      c.token,
    );
    expect(p.estado, JSON.stringify(p.datos)).toBe(201);
    ids.push(p.datos.retiro.id as string);
  }
  // El más viejo, de hace cinco días.
  await m.DB.prepare(
    "UPDATE retiros_pago_movil SET creado_en = datetime('now', '-120 hours') WHERE id = ?",
  )
    .bind(ids[0])
    .run();
  return { m, a };
}

const abiertas = async (m: Mundo) =>
  (await m.admin('GET', 'agentes/alertas')).datos.alertas as {
    agenteId: string;
    tipo: string;
    detalle: string;
  }[];

const campana = async (m: Mundo) =>
  (await m.e.m.llamar('GET', '/datos/panel/avisos', undefined, m.e.admin.token)).datos;

describe('C-FALTA-FONDO-CIUDAD: retiros esperando sin fondo en bolívares que los cubra', () => {
  it('el equipo recibe «Falta cargar fondo en <ciudad>» y la caja no dice «tiene dinero en la mano»', async () => {
    const { m, a } = await conRetirosEsperando();

    // La caja no da la alerta de «dinero en la mano» por sus 200 USD para vender.
    const caja = (await m.admin('GET', `agentes/${a.id}/caja`)).datos;
    expect(caja.fondoBs).toMatchObject({ cargado: 0, disponible: 0 });
    expect(caja.saldoVender.disponible).toBe(20_000);
    expect(caja.alerta).toBe(false);
    expect((await m.admin('GET', 'agentes/caja/alertas')).datos.alertas).toHaveLength(0);

    // La pasada del reloj deja el aviso para el equipo, una sola vez en el día.
    expect(await avisarRetirosSinFondo(m.DB)).toMatchObject({ avisos: 1 });
    expect(await avisarRetirosSinFondo(m.DB)).toMatchObject({ avisos: 0 });
    const lista = (await abiertas(m)).filter((x) => x.detalle.startsWith('Falta cargar fondo'));
    expect(lista).toEqual([
      expect.objectContaining({
        agenteId: a.id,
        tipo: 'fondo_bajo',
        detalle:
          'Falta cargar fondo en El Vigía: 2 retiros, Bs 13.000,00, el más viejo de hace 120 horas.',
      }),
    ]);
    // También en la campana del equipo.
    expect(JSON.stringify(await campana(m))).toContain('Falta cargar fondo en El Vigía');

    // Es para el equipo: al Gerente no le llega nada.
    const gerente = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM avisos_enviados WHERE usuario_id = ? AND titulo_es = 'Falta fondo para pagar'",
    )
      .bind(a.usuarioId)
      .first<{ n: number }>();
    expect(Number(gerente?.n ?? 0)).toBe(0);
  });

  it('al cargar el fondo que los cubre, el aviso se va solo', async () => {
    const { m, a } = await conRetirosEsperando();
    await avisarRetirosSinFondo(m.DB);
    expect((await abiertas(m)).some((x) => x.detalle.startsWith('Falta cargar fondo'))).toBe(true);
    expect(
      (
        await m.admin('POST', `agentes/${a.id}/libro`, {
          concepto: 'fondo',
          caja: 'pagar',
          bolivares: 1_300_000,
          comprobante: '000038908',
          captura: await m.capturaFondo(a.id),
        })
      ).estado,
    ).toBe(200);
    expect((await abiertas(m)).some((x) => x.detalle.startsWith('Falta cargar fondo'))).toBe(false);
    // Y ahora sí tiene con qué pagar: la alerta de la caja vuelve a mirar su fondo.
    const caja = (await m.admin('GET', `agentes/${a.id}/caja`)).datos;
    expect(caja.fondoBs.disponible).toBe(1_300_000);
    // Las pasadas siguientes no lo vuelven a abrir.
    expect(await avisarRetirosSinFondo(m.DB)).toMatchObject({ avisos: 0 });
  });

  it('con un fondo que no alcanza también avisa; sin retiros esperando, no escribe nada', async () => {
    const { m, a } = await conRetirosEsperando();
    await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      caja: 'pagar',
      bolivares: 500_000,
      comprobante: '000038909',
      captura: await m.capturaFondo(a.id),
    });
    // 5.000 Bs no cubren los 13.000 Bs: la misma carga ya deja el aviso abierto.
    await avisarRetirosSinFondo(m.DB);
    expect((await abiertas(m)).some((x) => x.detalle.startsWith('Falta cargar fondo'))).toBe(true);

    const otro = await mundo();
    expect(await avisarRetirosSinFondo(otro.DB)).toEqual({ avisos: 0, resueltas: 0 });
  });

  it('la de hoy reemplaza a la de ayer, y si se resolvió hoy y vuelve a faltar, se reabre', async () => {
    const { m, a } = await conRetirosEsperando();
    await avisarRetirosSinFondo(m.DB);
    // La alerta abierta pasa a ser de ayer: la pasada de hoy deja una nueva y cierra la vieja.
    await m.DB.prepare(
      "UPDATE agente_alertas SET dia = date('now', '-1 day') WHERE objeto LIKE 'sin-fondo:%'",
    ).run();
    expect(await avisarRetirosSinFondo(m.DB)).toMatchObject({ avisos: 1, resueltas: 1 });
    const filas = async () =>
      (
        await m.DB.prepare(
          "SELECT dia = date('now') AS hoy, vista_en IS NULL AS abierta FROM agente_alertas WHERE objeto LIKE 'sin-fondo:%' ORDER BY dia",
        ).all<{ hoy: number; abierta: number }>()
      ).results.map((r) => [Number(r.hoy), Number(r.abierta)]);
    expect(await filas()).toEqual([
      [0, 0],
      [1, 1],
    ]);
    // Se cubre y se resuelve sola…
    await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      caja: 'pagar',
      bolivares: 1_300_000,
      comprobante: '000038911',
      captura: await m.capturaFondo(a.id),
    });
    expect(await filas()).toEqual([
      [0, 0],
      [1, 0],
    ]);
    // …y vuelve a faltar el mismo día (un retiro nuevo): se reabre, sin otra fila.
    const c = await m.conductor('Luis Díaz', 3_000);
    expect(
      (
        await m.e.m.llamar(
          'POST',
          '/datos/repartidor/retiro-pago-movil',
          { monto: 1_500, ...PM },
          c.token,
        )
      ).estado,
    ).toBe(201);
    expect(await avisarRetirosSinFondo(m.DB)).toMatchObject({ avisos: 1 });
    expect(await filas()).toEqual([
      [0, 0],
      [1, 1],
    ]);
  });

  it('los retiros de cuentas de revisión de las tiendas (que ningún Gerente paga) no cuentan', async () => {
    const { m } = await conRetirosEsperando();
    await m.DB.prepare(
      `INSERT INTO revisores (correo, rol)
         SELECT u.correo, 'repartidor' FROM retiros_pago_movil r JOIN usuarios u ON u.id = r.conductor_id
          WHERE r.estado = 'pendiente'`,
    ).run();
    expect(await avisarRetirosSinFondo(m.DB)).toEqual({ avisos: 0, resueltas: 0 });
  });
});
