import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import {
  CLAVE_VENCE_ZONAS,
  type ReglaVencePromo,
  ahoraSql,
  aplicarReglaVence,
  avisoVenceDeCuenta,
  correrReglasVence,
  diasParaVencer,
  resumenReglasVence,
  revertirReglaVence,
  textosAvisoVence,
} from './promoVenceZona';
import { vencerLotes, avisarVencimientos } from './saldoLotes';
import { saldoDeCliente } from './saldoCliente';
import { regaloVigenteConductor } from './regaloConductorVence';

/**
 * C-PROMO-VENCE-ZONA (11 dic 2026, Richard: el saldo de promoción de Puerto Ordaz y San Félix vence el
 * 15 de diciembre, con aviso desde el 12) — Venezuela hoy; la regla sirve a cualquier zona y campaña.
 */
const GUAYANA = 'VE-BOL-GUAYANA';
const VIGIA = 'VE-MER-ELVIGIA';
const en = (ms: number) => ahoraSql(new Date(Date.now() + ms));
const HORA = 3_600_000;
const DIA = 24 * HORA;

function regla(p: Partial<ReglaVencePromo> = {}): ReglaVencePromo {
  return {
    id: 'prueba-guayana',
    nombre: 'Promociones de Guayana vencen',
    zonas: [GUAYANA],
    origenes: ['bienvenida', 'masiva', 'fidelidad', 'regalo_manual'],
    reglas: [],
    avisar: true,
    textoFin: null,
    conductores: true,
    venceEn: en(3 * DIA),
    avisoDesde: en(-HORA),
    avisosCelular: [en(-HORA)],
    zonaHoraria: 'America/Caracas',
    activa: true,
    ...p,
  };
}

async function preparar() {
  const m = mundo();
  await m.llamar('GET', '/datos/salud');
  const db = m.DB;
  let n = 0;
  const lote = async (
    clienteId: string,
    p: {
      tipo?: 'regalo' | 'prepago';
      origen?: string;
      monto: number;
      zona?: string | null;
      vence?: string | null;
      regla?: string | null;
    },
  ) => {
    const id = `lote-${++n}`;
    const tipo = p.tipo ?? 'regalo';
    await db.batch([
      db
        .prepare(
          `INSERT INTO saldo_cliente_lotes (id, cliente_id, moneda, tipo, origen, zona_id, monto_inicial, restante, vence_en, movimiento_ref, regla_id, creado_en)
           VALUES (?1, ?2, 'USD', ?3, ?4, ?5, ?6, ?6, ?7, ?1, ?8, datetime('now', '-1 day'))`,
        )
        .bind(
          id,
          clienteId,
          tipo,
          p.origen ?? (tipo === 'prepago' ? 'prepago' : 'bienvenida'),
          p.zona ?? null,
          p.monto,
          tipo === 'prepago' ? null : p.vence === undefined ? en(30 * DIA) : p.vence,
          p.regla ?? null,
        ),
      db
        .prepare(
          `INSERT INTO saldo_cliente_movimientos (id, cliente_id, monto, moneda, concepto, referencia)
           VALUES (?1, ?2, ?3, 'USD', ?4, ?1)`,
        )
        .bind(id, clienteId, p.monto, tipo === 'prepago' ? 'recarga' : 'regalo'),
    ]);
    return id;
  };
  const cuenta = async (rol: 'cliente' | 'repartidor', zona: string) => {
    const c = await m.cuenta(
      rol,
      `Persona ${[...String(++n)].map((d) => 'ABCDEFGHIJ'[Number(d)]).join('')}x Prueba`,
    );
    await db.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(zona, c.id).run();
    return c;
  };
  const regaloConductor = async (conductorId: string, zona: string, monto = 500) => {
    const id = `carga-${++n}`;
    await db.batch([
      db
        .prepare(
          `INSERT INTO cargas_saldo_conductor (id, conductor_id, zona_id, pais, moneda, monto, tipo, vence_en, creado_en)
           VALUES (?1, ?2, ?3, 'VE', 'USD', ?4, 'regalo_nuevo', ?5, datetime('now', '-1 day'))`,
        )
        .bind(id, conductorId, zona, monto, en(30 * DIA)),
      db
        .prepare(
          `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, creado_en)
           VALUES (?1, ?2, 'prepago', 'VE', 'USD', ?3, 'carga_regalo_nuevo', ?1, datetime('now', '-1 day'))`,
        )
        .bind(`libro-${id}`, conductorId, monto),
    ]);
    return id;
  };
  const venceDe = async (id: string) =>
    (
      await db
        .prepare('SELECT vence_en FROM saldo_cliente_lotes WHERE id = ?')
        .bind(id)
        .first<{ vence_en: string | null }>()
    )?.vence_en ?? null;
  const guardar = (reglas: ReglaVencePromo[]) =>
    db
      .prepare(
        'INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor',
      )
      .bind(CLAVE_VENCE_ZONAS, JSON.stringify(reglas))
      .run();
  return { m, db, lote, cuenta, regaloConductor, venceDe, guardar };
}

describe('C-PROMO-VENCE-ZONA: el saldo de promoción de una zona vence en la fecha de su regla', () => {
  it('solo recorta lo promocional de la zona: nunca el prepago, otra zona ni el regalo de cliente de un conductor', async () => {
    const p = await preparar();
    const ana = await p.cuenta('cliente', GUAYANA);
    const luis = await p.cuenta('cliente', VIGIA);
    const pedro = await p.cuenta('repartidor', GUAYANA);
    const r = regla();
    const regaloAna = await p.lote(ana.id, { monto: 500, zona: GUAYANA });
    const masivaAna = await p.lote(ana.id, {
      monto: 200,
      origen: 'masiva',
      zona: null,
      vence: null,
    });
    const prepagoAna = await p.lote(ana.id, { tipo: 'prepago', monto: 1_000 });
    const devolucionAna = await p.lote(ana.id, { monto: 100, origen: 'devolucion', zona: GUAYANA });
    const antesCorta = await p.lote(ana.id, { monto: 300, zona: GUAYANA, vence: en(DIA) });
    const regaloLuis = await p.lote(luis.id, { monto: 500, zona: VIGIA });
    const regaloPedroCliente = await p.lote(pedro.id, { monto: 500, zona: GUAYANA });
    const cargaPedro = await p.regaloConductor(pedro.id, GUAYANA);

    expect(await aplicarReglaVence(p.db, r)).toBe(3);
    expect(await p.venceDe(regaloAna)).toBe(r.venceEn);
    // La carga masiva sin zona propia toma la zona de la cuenta; sin fecha, recibe la de la regla.
    expect(await p.venceDe(masivaAna)).toBe(r.venceEn);
    // Nunca el prepago, ni una devolución (si hay duda, no vence), ni una fecha que ya era antes.
    expect(await p.venceDe(prepagoAna)).toBeNull();
    expect(await p.venceDe(devolucionAna)).not.toBe(r.venceEn);
    expect(await p.venceDe(antesCorta)).not.toBe(r.venceEn);
    // Otra zona, y el regalo de cliente intacto de un conductor (pasa a su saldo de conductor).
    expect(await p.venceDe(regaloLuis)).not.toBe(r.venceEn);
    expect(await p.venceDe(regaloPedroCliente)).not.toBe(r.venceEn);
    // El regalo de arranque del conductor de la zona, sí.
    expect((await regaloVigenteConductor(p.db, pedro.id))?.venceEn).toBe(r.venceEn);
    expect(cargaPedro).toBeTruthy();
    // Repetirlo no mueve nada más.
    expect(await aplicarReglaVence(p.db, r)).toBe(0);
    // Los avisos genéricos de «vence pronto» (que saldrían de noche) no tocan los lotes de la regla.
    await p.db
      .prepare("UPDATE saldo_cliente_lotes SET vence_en = datetime('now', '+2 days') WHERE id = ?")
      .bind(regaloLuis)
      .run();
    expect(await avisarVencimientos(undefined, p.db)).toBe(0);
    const marca = await p.db
      .prepare('SELECT aviso_3d_en, aviso_hoy_en FROM saldo_cliente_lotes WHERE id = ?')
      .bind(regaloAna)
      .first<{ aviso_3d_en: string | null; aviso_hoy_en: string | null }>();
    expect(marca?.aviso_3d_en).not.toBeNull();
    expect(marca?.aviso_hoy_en).not.toBeNull();
  });

  it('la app muestra el aviso con la cuenta regresiva desde su fecha y solo a quien le queda promoción', async () => {
    const p = await preparar();
    const ana = await p.cuenta('cliente', GUAYANA);
    const luis = await p.cuenta('cliente', VIGIA);
    const pedro = await p.cuenta('repartidor', GUAYANA);
    await p.lote(ana.id, { monto: 500, zona: GUAYANA });
    await p.lote(ana.id, { tipo: 'prepago', monto: 1_000 });
    await p.lote(luis.id, { monto: 500, zona: VIGIA });
    await p.regaloConductor(pedro.id, GUAYANA);
    const r = regla();
    await p.guardar([r]);
    await correrReglasVence(undefined, p.db);
    const a = await avisoVenceDeCuenta(p.db, { id: ana.id, rol: 'cliente' }, 'es');
    // Solo los 5 US$ de promoción: el prepago no vence ni se cuenta.
    expect(a?.monto).toBe(500);
    expect(a?.texto).toMatch(
      /^Tu saldo de promoción de .*5.* vence el \d+ de \w+\. Úsalo antes\.$/,
    );
    expect(a?.cuenta).toMatch(/^Vence en \d días$|^Vence mañana$/);
    expect((await avisoVenceDeCuenta(p.db, { id: ana.id, rol: 'cliente' }, 'en'))?.texto).toMatch(
      /^Your .*5.* promo balance expires on \w+ \d+\. Use it before then\.$/,
    );
    expect(await avisoVenceDeCuenta(p.db, { id: luis.id, rol: 'cliente' }, 'es')).toBeNull();
    expect((await avisoVenceDeCuenta(p.db, { id: pedro.id, rol: 'repartidor' }, 'es'))?.monto).toBe(
      500,
    );
    // Antes de la fecha del aviso, nada en la pantalla.
    await p.guardar([{ ...r, avisoDesde: en(HORA), avisosCelular: [] }]);
    expect(await avisoVenceDeCuenta(p.db, { id: ana.id, rol: 'cliente' }, 'es')).toBeNull();
    // La billetera y la tarjeta regalo lo llevan.
    await p.guardar([r]);
    const w = await p.m.llamar('GET', '/datos/cliente/saldo-divoox', undefined, ana.token);
    expect(w.datos.avisoVence?.monto).toBe(500);
    const t = await p.m.llamar('GET', '/datos/cuentas/yo/regalo', undefined, ana.token, {
      'accept-language': 'es',
    });
    expect(t.datos.regalo?.aviso?.texto).toMatch(/vence el/);
  });

  it('cuenta 3, 2, 1 y «hoy» en la hora de Venezuela, en español y en inglés', () => {
    const fin = '2026-12-16 03:59:59'; // 15 dic a las 23:59:59 de Venezuela
    const z = 'America/Caracas';
    expect(diasParaVencer(fin, new Date('2026-12-12T04:30:00Z'), z)).toBe(3);
    expect(diasParaVencer(fin, new Date('2026-12-13T15:00:00Z'), z)).toBe(2);
    expect(diasParaVencer(fin, new Date('2026-12-14T15:00:00Z'), z)).toBe(1);
    expect(diasParaVencer(fin, new Date('2026-12-15T13:00:00Z'), z)).toBe(0);
    // A las 23:30 del 15 (03:30 UTC del 16) todavía es «hoy» allá.
    expect(diasParaVencer(fin, new Date('2026-12-16T03:30:00Z'), z)).toBe(0);
    const base = { monto: 500, moneda: 'USD', venceEn: fin, zonaHoraria: z };
    const es12 = textosAvisoVence(base, 'es', new Date('2026-12-12T13:00:00Z'));
    expect(es12.cuenta).toBe('Vence en 3 días');
    expect(es12.texto).toContain('vence el 15 de diciembre. Úsalo antes.');
    expect(textosAvisoVence(base, 'es', new Date('2026-12-14T13:00:00Z')).cuenta).toBe(
      'Vence mañana',
    );
    expect(textosAvisoVence(base, 'es', new Date('2026-12-15T13:00:00Z')).cuenta).toBe('Vence hoy');
    const en12 = textosAvisoVence(base, 'en', new Date('2026-12-12T13:00:00Z'));
    expect(en12.cuenta).toBe('Expires in 3 days');
    expect(en12.texto).toContain('expires on December 15. Use it before then.');
  });

  it('al pasar la hora, lo que quedó sale con «Promoción terminada» y el dueño lo puede devolver', async () => {
    const p = await preparar();
    const ana = await p.cuenta('cliente', GUAYANA);
    const pedro = await p.cuenta('repartidor', GUAYANA);
    const admin = await p.m.cuenta('admin', 'Dueño Divoox');
    const regaloAna = await p.lote(ana.id, { monto: 500, zona: GUAYANA });
    await p.lote(ana.id, { tipo: 'prepago', monto: 1_000 });
    await p.regaloConductor(pedro.id, GUAYANA);
    // La regla terminó hace un minuto (C-PROMO-FIN-SE-CUMPLE: también se aplica después del fin).
    const r = regla({ venceEn: en(-60_000), avisoDesde: en(-2 * DIA), avisosCelular: [] });
    await aplicarReglaVence(p.db, r);
    await p.guardar([r]);
    expect(await vencerLotes(p.db)).toBe(1);
    const mov = await p.db
      .prepare(
        "SELECT monto, motivo FROM saldo_cliente_movimientos WHERE cliente_id = ? AND concepto = 'vencimiento'",
      )
      .bind(ana.id)
      .first<{ monto: number; motivo: string }>();
    expect(mov).toEqual({ monto: -500, motivo: 'Promoción terminada' });
    // Su dinero (el prepago) sigue entero.
    expect(await saldoDeCliente(p.db, ana.id)).toBe(1_000);
    // El reloj vence el regalo del conductor aunque no abra la app.
    await correrReglasVence(undefined, p.db);
    expect(await regaloVigenteConductor(p.db, pedro.id)).toBeNull();
    const venceConductor = await p.db
      .prepare("SELECT monto FROM libro WHERE cuenta_id = ? AND concepto = 'vence_regalo_nuevo'")
      .bind(pedro.id)
      .first<{ monto: number }>();
    expect(venceConductor?.monto).toBe(-500);
    const resumen = await resumenReglasVence(p.db);
    expect(resumen[0]?.vencidoClientes).toBe(500);

    // La reversa del dueño: el saldo vuelve (un lote nuevo y un asiento nuevo; nada se borra).
    expect(
      await revertirReglaVence(p.db, admin.id, {
        reglaId: r.id,
        cuentaId: ana.id,
        motivo: 'Prueba',
      }),
    ).toBe(1);
    expect(await saldoDeCliente(p.db, ana.id)).toBe(1_500);
    expect(await p.venceDe(regaloAna)).toBe(r.venceEn);
    // Repetirla no devuelve dos veces.
    expect(
      await revertirReglaVence(p.db, admin.id, {
        reglaId: r.id,
        cuentaId: ana.id,
        motivo: 'Prueba',
      }),
    ).toBe(0);
    expect(await saldoDeCliente(p.db, ana.id)).toBe(1_500);
    await revertirReglaVence(p.db, admin.id, { reglaId: r.id, motivo: 'Prueba conductor' });
    const saldoPedro = await p.db
      .prepare("SELECT SUM(monto) AS s FROM libro WHERE cuenta_id = ? AND bolsillo = 'prepago'")
      .bind(pedro.id)
      .first<{ s: number }>();
    expect(saldoPedro?.s).toBe(500);
  });

  it('la promoción de lanzamiento termina en silencio: solo su campaña, sin cuenta regresiva y con «Promoción terminada»', async () => {
    const p = await preparar();
    const ana = await p.cuenta('cliente', GUAYANA);
    const beto = await p.cuenta('cliente', GUAYANA);
    const pedro = await p.cuenta('repartidor', GUAYANA);
    const lanzamiento = await p.lote(ana.id, {
      monto: 500,
      zona: GUAYANA,
      regla: 'bienvenida:VE-BOL-GUAYANA',
    });
    const todas = await p.lote(beto.id, { monto: 500, zona: GUAYANA, regla: 'regalo-todas' });
    const todasVigia = await p.lote(beto.id, { monto: 500, zona: VIGIA, regla: 'regalo-todas' });
    const otraCampana = await p.lote(beto.id, {
      monto: 300,
      zona: GUAYANA,
      regla: 'campana:VE-BOL-GUAYANA',
    });
    await p.lote(ana.id, { tipo: 'prepago', monto: 1_000 });
    await p.regaloConductor(pedro.id, GUAYANA);
    const r = regla({
      reglas: ['bienvenida:VE-BOL-GUAYANA', 'regalo-todas'],
      origenes: ['bienvenida'],
      avisar: false,
      conductores: false,
      avisoDesde: en(3 * DIA),
      avisosCelular: [],
      textoFin: {
        es: {
          titulo: 'Promoción de lanzamiento terminada',
          cuerpo: 'Gracias por estrenar Divoox con nosotros.',
        },
        en: { titulo: 'Launch promotion ended', cuerpo: 'Thank you.' },
      },
    });
    await p.guardar([r]);
    await correrReglasVence(undefined, p.db);
    // Solo la campaña de lanzamiento de la ciudad; ni el regalo general ni el del conductor.
    expect(await p.venceDe(lanzamiento)).toBe(r.venceEn);
    // Las dos campañas que se dieron en Guayana; el regalo general de otra ciudad y otra campaña, no.
    expect(await p.venceDe(todas)).toBe(r.venceEn);
    expect(await p.venceDe(todasVigia)).not.toBe(r.venceEn);
    expect(await p.venceDe(otraCampana)).not.toBe(r.venceEn);
    expect((await regaloVigenteConductor(p.db, pedro.id))?.venceEn).not.toBe(r.venceEn);
    // Antes del corte, nada lo anuncia: ni aviso, ni «vence el …» en la billetera.
    expect(await avisoVenceDeCuenta(p.db, { id: ana.id, rol: 'cliente' }, 'es')).toBeNull();
    const w = await p.m.llamar('GET', '/datos/cliente/saldo-divoox', undefined, ana.token);
    expect(w.datos.proximoVence).toBeNull();
    expect(w.datos.avisoVence).toBeNull();
    expect(w.datos.promoTerminada).toBeNull();
    const avisos = await p.db
      .prepare('SELECT COUNT(*) AS n FROM promo_vence_avisos')
      .first<{ n: number }>();
    expect(avisos?.n).toBe(0);
    // Pasado el corte: sale del saldo con «Promoción terminada» y la billetera lo dice con amabilidad.
    await p.db
      .prepare('UPDATE saldo_cliente_lotes SET vence_en = ? WHERE id = ?')
      .bind(en(-60_000), lanzamiento)
      .run();
    await p.guardar([{ ...r, venceEn: en(-60_000), avisoDesde: en(-60_000) }]);
    expect(await vencerLotes(p.db)).toBe(1);
    expect(await saldoDeCliente(p.db, ana.id)).toBe(1_000);
    const mov = await p.db
      .prepare(
        "SELECT motivo FROM saldo_cliente_movimientos WHERE cliente_id = ? AND concepto = 'vencimiento'",
      )
      .bind(ana.id)
      .first<{ motivo: string }>();
    expect(mov?.motivo).toBe('Promoción terminada');
    const despues = await p.m.llamar('GET', '/datos/cliente/saldo-divoox', undefined, ana.token, {
      'accept-language': 'es',
    });
    expect(despues.datos.promoTerminada).toEqual({
      titulo: 'Promoción de lanzamiento terminada',
      cuerpo: 'Gracias por estrenar Divoox con nosotros.',
    });
    const tarjeta = await p.m.llamar('GET', '/datos/cuentas/yo/regalo', undefined, ana.token, {
      'accept-language': 'es',
    });
    expect(tarjeta.datos.regalo).toBeNull();
    expect(tarjeta.datos.terminada?.titulo).toBe('Promoción de lanzamiento terminada');
    // Quien todavía tiene otro regalo vigente no ve el mensaje mezclado con su saldo.
    const otro = await p.m.llamar('GET', '/datos/cliente/saldo-divoox', undefined, beto.token);
    expect(otro.datos.promoTerminada).toBeNull();
    // Un regalo nuevo de después del corte (la promoción que viene) no lo toca la regla.
    const nuevo = await p.lote(ana.id, {
      monto: 200,
      zona: GUAYANA,
      regla: 'bienvenida:VE-BOL-GUAYANA',
    });
    await p.db
      .prepare("UPDATE saldo_cliente_lotes SET creado_en = datetime('now') WHERE id = ?")
      .bind(nuevo)
      .run();
    await correrReglasVence(undefined, p.db);
    expect(await saldoDeCliente(p.db, ana.id)).toBe(1_200);
    const conNuevo = await p.m.llamar('GET', '/datos/cliente/saldo-divoox', undefined, ana.token);
    expect(conNuevo.datos.promoTerminada).toBeNull();
  });

  it('C-PROMO-FIN-SE-CUMPLE: después de la hora límite, lo de la campaña que la regla no alcanzó o que se prorrogó vence igual; lo nuevo y lo del conductor no', async () => {
    const p = await preparar();
    const ana = await p.cuenta('cliente', GUAYANA);
    const carla = await p.cuenta('cliente', GUAYANA);
    const pedro = await p.cuenta('repartidor', GUAYANA);
    const r = regla({
      reglas: ['bienvenida:VE-BOL-GUAYANA', 'regalo-todas'],
      origenes: ['bienvenida'],
      avisar: false,
      conductores: false,
      venceEn: en(-HORA),
      avisoDesde: en(-HORA),
      avisosCelular: [],
      textoFin: {
        es: {
          titulo: 'Promoción de lanzamiento terminada',
          cuerpo: 'Gracias por estrenar Divoox con nosotros.',
        },
        en: { titulo: 'Launch promotion ended', cuerpo: 'Thank you.' },
      },
    });
    await p.guardar([r]);
    // Ana: su lote estaba apartado para un viaje cuando pasó la hora; volvió después, sin cortar.
    const tarde = await p.lote(ana.id, {
      monto: 500,
      zona: GUAYANA,
      regla: 'bienvenida:VE-BOL-GUAYANA',
    });
    // Y gastó 1 US$ de él después de la hora.
    await p.db
      .prepare(
        `INSERT INTO saldo_cliente_consumos (id, lote_id, cliente_id, referencia, tipo, monto)
         VALUES ('uso-tarde', ?1, ?2, 'viaje-tarde', 'uso', 100)`,
      )
      .bind(tarde, ana.id)
      .run();
    await p.db
      .prepare('UPDATE saldo_cliente_lotes SET restante = 400 WHERE id = ?')
      .bind(tarde)
      .run();
    // Carla: la regla ya la había cortado, pero una devolución le dio prórroga.
    const prorrogado = await p.lote(carla.id, {
      monto: 300,
      zona: GUAYANA,
      regla: 'regalo-todas',
      vence: en(7 * DIA),
    });
    await p.db
      .prepare(
        `INSERT INTO promo_vence_lotes (regla_id, tipo, lote_id, cuenta_id, vence_antes)
         VALUES (?, 'cliente', ?, ?, ?)`,
      )
      .bind(r.id, prorrogado, carla.id, en(30 * DIA))
      .run();
    // Lo nuevo (creado después de la hora) y el regalo de arranque del conductor no se tocan.
    const nuevo = await p.lote(carla.id, {
      monto: 200,
      zona: GUAYANA,
      regla: 'bienvenida:VE-BOL-GUAYANA',
    });
    await p.db
      .prepare("UPDATE saldo_cliente_lotes SET creado_en = datetime('now') WHERE id = ?")
      .bind(nuevo)
      .run();
    await p.regaloConductor(pedro.id, GUAYANA);
    // El panel dice cuántos siguen viendo la tarjeta y cuánto se gastó tarde, por ciudad.
    const [antes] = await resumenReglasVence(p.db);
    expect(antes?.vivosDespuesDelFin).toEqual({ cuentas: 2, saldo: 700 });
    expect(antes?.gastadoDespuesDelFin).toEqual([{ zona: GUAYANA, cuentas: 1, monto: 100 }]);
    await correrReglasVence(undefined, p.db);
    await vencerLotes(p.db);
    const restante = async (id: string) =>
      (
        await p.db
          .prepare('SELECT restante FROM saldo_cliente_lotes WHERE id = ?')
          .bind(id)
          .first<{ restante: number }>()
      )?.restante;
    expect(await restante(tarde)).toBe(0);
    expect(await restante(prorrogado)).toBe(0);
    expect(await saldoDeCliente(p.db, carla.id)).toBe(200);
    expect(await p.venceDe(nuevo)).not.toBe(r.venceEn);
    expect((await regaloVigenteConductor(p.db, pedro.id))?.venceEn).not.toBe(r.venceEn);
    const tarjeta = await p.m.llamar('GET', '/datos/cuentas/yo/regalo', undefined, ana.token, {
      'accept-language': 'es',
    });
    expect(tarjeta.datos.regalo).toBeNull();
    expect(tarjeta.datos.terminada?.titulo).toBe('Promoción de lanzamiento terminada');
    const [despues] = await resumenReglasVence(p.db);
    expect(despues?.vivosDespuesDelFin).toEqual({ cuentas: 0, saldo: 0 });
  });

  it('el panel: solo el dueño guarda las reglas, con motivo y en la auditoría', async () => {
    const p = await preparar();
    const admin = await p.m.cuenta('admin', 'Equipo Divoox');
    const dueno = await p.m.cuenta('admin', 'Dueño Divoox');
    await p.m.hacerDueno(dueno.id);
    const r = regla();
    const sinPermiso = await p.m.llamar(
      'PUT',
      '/datos/admin/saldo-regalos/promo-vence',
      { reglas: [r], motivo: 'Orden de Richard' },
      admin.token,
    );
    expect(sinPermiso.estado).toBe(403);
    const mala = await p.m.llamar(
      'PUT',
      '/datos/admin/saldo-regalos/promo-vence',
      { reglas: [{ ...r, avisoDesde: r.venceEn }], motivo: 'Orden de Richard' },
      dueno.token,
    );
    expect(mala.estado, JSON.stringify(mala.datos)).toBe(422);
    const ok = await p.m.llamar(
      'PUT',
      '/datos/admin/saldo-regalos/promo-vence',
      { reglas: [r], motivo: 'Orden de Richard' },
      dueno.token,
    );
    expect(ok.estado, JSON.stringify(ok.datos)).toBe(200);
    expect(ok.datos.reglas[0].regla.id).toBe(r.id);
    const aud = await p.db
      .prepare("SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'promo_vence_zonas'")
      .first<{ n: number }>();
    expect(aud?.n).toBe(1);
    const ver = await p.m.llamar(
      'GET',
      '/datos/admin/saldo-regalos/promo-vence',
      undefined,
      dueno.token,
    );
    expect(ver.datos.dueno).toBe(true);
  });
});
