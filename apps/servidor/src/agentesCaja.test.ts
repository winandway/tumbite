import { nombrarGerente } from './gerentesZona';
import { describe, expect, it } from 'vitest';
import { saludAgentes } from './agentes';
import { MAX_PIN_FALLIDOS, cortesLocales } from './agentesCaja';
import { saldoLibro } from './internacional/libro';
import { PIN_PRUEBA, mundo } from './pruebas/agentesMundo';
import { EL_VIGIA } from './pruebas/comidaVe';

/**
 * Paquete E (30 nov 2026, orden de Richard por Gerencia) — Venezuela primero, todos los países con
 * prepago. Lo que le faltaba al Agente Divoox: PIN, deshacer en 10 minutos, caja, cierre del día,
 * liquidación semanal, alertas, tope de ventas del día, doble firma, nombrarlo desde una cuenta,
 * comisión sin valor y «Agentes cerca de ti» en Driver. Cada bloque es un candado de CANDADOS.md.
 */

/** Un agente con fondo y un conductor de su ciudad ya buscado (listo para venderle). */
async function listoParaVender(fondo = 10_000) {
  const m = await mundo();
  expect((await m.ciudad()).estado).toBe(200);
  const a = await m.agente();
  if (fondo) await m.fondo(a.id, fondo);
  const c = await m.conductor('Carlos Rojas');
  const buscar = () => m.como(a.cookie, 'POST', 'drivers/find', { telefono: c.telefono });
  expect((await buscar()).estado).toBe(200);
  let n = 0;
  const vender = (monto: number, extra: Record<string, unknown> = {}) =>
    m.como(a.cookie, 'POST', 'sales', {
      conductorId: c.id,
      monto,
      idem: `venta-prueba-${++n}-${Math.random().toString(36).slice(2, 8)}`,
      ...extra,
    });
  const prepago = () => saldoLibro(m.DB, c.id, 'prepago', 'VE', 'USD');
  const deuda = async () =>
    Number(
      (
        await m.DB.prepare(
          "SELECT COALESCE(SUM(monto), 0) AS s FROM agente_libro WHERE agente_id = ? AND cuenta = 'deuda'",
        )
          .bind(a.id)
          .first<{ s: number }>()
      )?.s ?? 0,
    );
  return { m, a, c, buscar, vender, prepago, deuda };
}

describe('C-AGENTE-PIN: el PIN de 4 números confirma cada movimiento de dinero', () => {
  it('sin PIN no vende; PIN fácil no; equivocado avisa; cinco seguidos bloquean hasta que el equipo lo reactive', async () => {
    const p = await listoParaVender();
    // Sin PIN creado: no mueve dinero.
    await p.m.DB.prepare('UPDATE agentes SET pin_hash = NULL WHERE id = ?').bind(p.a.id).run();
    const sinPin = await p.vender(1_000);
    expect(sinPin.estado).toBe(409);
    expect(sinPin.datos.campo).toBe('pin_falta');
    // Un PIN fácil de adivinar no se acepta.
    expect((await p.m.como(p.a.cookie, 'POST', 'pin', { pin: '1234' })).estado).toBe(422);
    expect((await p.m.como(p.a.cookie, 'POST', 'pin', { pin: '7391' })).estado).toBe(200);
    // Cambiarlo exige el actual.
    expect((await p.m.como(p.a.cookie, 'POST', 'pin', { pin: '8402' })).estado).toBe(401);
    expect(
      (await p.m.como(p.a.cookie, 'POST', 'pin', { pin: PIN_PRUEBA, actual: '7391' })).estado,
    ).toBe(200);
    expect((await p.vender(1_000)).estado).toBe(201);
    // Equivocado: no vende y dice cuántos intentos quedan.
    const mal = await p.vender(1_000, { pin: '0001' });
    expect(mal.estado).toBe(401);
    expect(mal.datos.error).toMatch(/PIN equivocado|Wrong PIN/);
    for (let i = 2; i < MAX_PIN_FALLIDOS; i++)
      expect((await p.vender(1_000, { pin: '0001' })).estado).toBe(401);
    expect((await p.vender(1_000, { pin: '0001' })).estado).toBe(403);
    // Bloqueado: ni con el PIN bueno. Queda la alerta para el equipo.
    expect((await p.vender(1_000)).estado).toBe(403);
    const alertas = (await p.m.admin('GET', 'agentes/alertas')).datos.alertas;
    expect(alertas.map((x: { tipo: string }) => x.tipo)).toContain('pin_bloqueado');
    expect(await p.prepago()).toBe(1_000);
    // El equipo lo reactiva.
    expect((await p.m.admin('PATCH', `agentes/${p.a.id}`, { desbloquearPagos: true })).estado).toBe(
      200,
    );
    expect((await p.buscar()).estado).toBe(200);
    expect((await p.vender(1_000)).estado).toBe(201);
    expect(await p.prepago()).toBe(2_000);
  });
});

describe('C-AGENTE-DESHACER: anular una venta en sus primeros 10 minutos', () => {
  it('devuelve todo junto una sola vez; pasados 10 minutos o con el saldo gastado, no', async () => {
    const p = await listoParaVender();
    const v = await p.vender(2_000);
    expect(v.estado).toBe(201);
    expect(await p.prepago()).toBe(2_000);
    expect(await p.deuda()).toBe(2_000);
    const id = v.datos.recibo.ventaId as string;
    // Sin PIN no anula.
    expect((await p.m.como(p.a.cookie, 'POST', `sales/${id}/undo`, {})).estado).toBe(401);
    const u = await p.m.como(p.a.cookie, 'POST', `sales/${id}/undo`, { pin: PIN_PRUEBA });
    expect(u.estado, JSON.stringify(u.datos)).toBe(200);
    expect(await p.prepago()).toBe(0);
    expect(await p.deuda()).toBe(0);
    expect(u.datos.historial[0]).toMatchObject({ tipo: 'venta_anulada', anulable: false });
    // Una sola vez.
    expect(
      (await p.m.como(p.a.cookie, 'POST', `sales/${id}/undo`, { pin: PIN_PRUEBA })).estado,
    ).toBe(409);
    // Pasados 10 minutos, no.
    expect((await p.buscar()).estado).toBe(200);
    const v2 = await p.vender(1_000);
    await p.m.DB.prepare(
      "UPDATE ventas_saldo_agente SET creado_en = datetime('now', '-11 minutes') WHERE id = ?",
    )
      .bind(v2.datos.recibo.ventaId)
      .run();
    expect(
      (
        await p.m.como(p.a.cookie, 'POST', `sales/${v2.datos.recibo.ventaId}/undo`, {
          pin: PIN_PRUEBA,
        })
      ).estado,
    ).toBe(409);
    // Con el saldo ya gastado por el conductor, no.
    const v3 = await p.vender(1_500);
    await p.m.DB.prepare(
      "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia) VALUES ('gasto-prueba', ?, 'prepago', 'VE', 'USD', -2000, 'comision_viaje', 'gasto-prueba')",
    )
      .bind(p.c.id)
      .run();
    const gastado = await p.m.como(p.a.cookie, 'POST', `sales/${v3.datos.recibo.ventaId}/undo`, {
      pin: PIN_PRUEBA,
    });
    expect(gastado.estado).toBe(409);
    expect(gastado.datos.error).toMatch(/ya usó ese saldo|already used that balance/);
    // Lo anulado cuadra en la salud.
    expect(await saludAgentes(p.m.DB)).toBe('ok');
  });
});

describe('C-AGENTE-CAJA y C-AGENTE-CIERRE: la caja del agente y el cierre del día', () => {
  it('vendido en el día, la semana y el mes; efectivo y pago móvil; comisión del 10 %; cierre en un toque', async () => {
    const p = await listoParaVender();
    expect((await p.vender(1_000)).estado).toBe(201);
    expect((await p.vender(2_000, { medio: 'pago_movil' })).estado).toBe(201);
    const caja = (await p.m.como(p.a.cookie, 'GET', 'cash')).datos.caja;
    expect(caja.hoy).toMatchObject({
      vendido: 3_000,
      ventas: 2,
      efectivo: 1_000,
      pagoMovil: 2_000,
    });
    expect(caja.semana.vendido).toBe(3_000);
    expect(caja.mes.vendido).toBe(3_000);
    // C-AGENTE-COMISION-10: el 10 % de lo vendido, de fábrica (Richard, 30 nov 2026).
    expect(caja.comision).toEqual({ definida: true, bp: 1_000, semana: 300 });
    expect(caja.porLiquidar).toBe(2_700);
    expect(caja.fondo).toBe(10_000);
    expect(caja.cerradoHoy).toBe(false);
    // Cierre del día: con PIN, uno por día (repetirlo devuelve el mismo).
    expect((await p.m.como(p.a.cookie, 'POST', 'close-day', {})).estado).toBe(401);
    const c1 = await p.m.como(p.a.cookie, 'POST', 'close-day', { pin: PIN_PRUEBA });
    expect(c1.estado).toBe(200);
    expect(c1.datos.cierre).toMatchObject({ vendido: 3_000, efectivo: 1_000, pagoMovil: 2_000 });
    expect((await p.vender(500)).estado).toBe(201);
    const c2 = await p.m.como(p.a.cookie, 'POST', 'close-day', { pin: PIN_PRUEBA });
    expect(c2.datos.cierre.vendido).toBe(3_000);
    expect((await p.m.como(p.a.cookie, 'GET', 'cash')).datos.caja.cerradoHoy).toBe(true);
  });

  it('C-AGENTE-COMISION-10: toda ciudad nace con el 10 %; el equipo la cambia por ciudad y por agente', async () => {
    const p = await listoParaVender();
    const ciudades = (await p.m.admin('GET', 'agentes')).datos.ciudades;
    const vigia = ciudades.find((z: { zonaId: string }) => z.zonaId === EL_VIGIA.id);
    expect(vigia).toMatchObject({ comisionBp: 1_000, comisionDeFabrica: true });
    expect((await p.vender(4_000)).estado).toBe(201);
    let caja = (await p.m.como(p.a.cookie, 'GET', 'cash')).datos.caja;
    expect(caja.comision).toEqual({ definida: true, bp: 1_000, semana: 400 });
    // La ciudad, a mano.
    expect((await p.m.ciudad({ comisionBp: 250 })).estado).toBe(200);
    caja = (await p.m.como(p.a.cookie, 'GET', 'cash')).datos.caja;
    expect(caja.comision).toEqual({ definida: true, bp: 250, semana: 100 });
    expect(caja.porLiquidar).toBe(3_900);
    // El agente, a mano: manda sobre la ciudad; sin valor vuelve a la de su ciudad.
    expect((await p.m.admin('PATCH', `agentes/${p.a.id}`, { comisionBp: 1_200 })).estado).toBe(200);
    caja = (await p.m.como(p.a.cookie, 'GET', 'cash')).datos.caja;
    expect(caja.comision).toEqual({ definida: true, bp: 1_200, semana: 480 });
    expect((await p.m.admin('PATCH', `agentes/${p.a.id}`, { comisionBp: null })).estado).toBe(200);
    caja = (await p.m.como(p.a.cookie, 'GET', 'cash')).datos.caja;
    expect(caja.comision.bp).toBe(250);
  });

  it('el día, la semana y el mes se cortan en la hora de la ciudad', () => {
    // 30 nov 2026 03:00 UTC = 29 nov 23:00 en Caracas (domingo): el día local sigue siendo el 29.
    const c = cortesLocales('America/Caracas', new Date('2026-11-30T03:00:00Z'));
    expect(c.dia).toBe('2026-11-29');
    expect(c.desdeDia).toBe('2026-11-29 04:00:00');
    expect(c.lunes).toBe('2026-11-23');
    expect(c.desdeSemana).toBe('2026-11-23 04:00:00');
    expect(c.desdeMes).toBe('2026-11-01 04:00:00');
    expect(c.semanaPasada).toEqual({
      lunes: '2026-11-16',
      desde: '2026-11-16 04:00:00',
      hasta: '2026-11-23 04:00:00',
    });
  });
});

describe('C-AGENTE-LIQUIDACION: la liquidación semanal con referencia', () => {
  it('nace sola por la semana pasada; pagada con su referencia baja la deuda una sola vez', async () => {
    const p = await listoParaVender();
    const v = await p.vender(3_000);
    expect(v.estado).toBe(201);
    // La venta fue la semana pasada (lunes a domingo en la hora de la ciudad).
    const tz = (
      await p.m.DB.prepare('SELECT zona_horaria FROM zonas WHERE id = ?')
        .bind(EL_VIGIA.id)
        .first<{ zona_horaria: string }>()
    )?.zona_horaria as string;
    await p.m.DB.prepare("UPDATE ventas_saldo_agente SET creado_en = datetime(?, '+1 hour')")
      .bind(cortesLocales(tz).semanaPasada.desde)
      .run();
    const lista = (await p.m.como(p.a.cookie, 'GET', 'cash')).datos.liquidaciones;
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({
      vendido: 3_000,
      comision: 300,
      comisionDefinida: true,
      aLiquidar: 2_700,
      estado: 'pendiente',
    });
    // Mirar otra vez no la duplica.
    expect((await p.m.como(p.a.cookie, 'GET', 'cash')).datos.liquidaciones).toHaveLength(1);
    const pagar = (referencia: string) =>
      p.m.admin('POST', `agentes/${p.a.id}/liquidaciones/${lista[0].id}/pagar`, { referencia });
    const r = await pagar('PM 123456');
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.liquidaciones[0]).toMatchObject({ estado: 'pagada', referencia: 'PM123456' });
    expect(await p.deuda()).toBe(0);
    expect((await pagar('PM 999999')).estado).toBe(409);
    expect(await p.deuda()).toBe(0);
  });
});

describe('C-AGENTE-ALERTAS: ventas raras, el mismo conductor muchas veces y fondo bajo', () => {
  it('cada causa deja UNA alerta; el equipo la marca revisada', async () => {
    const p = await listoParaVender();
    await p.m.admin('PATCH', `agentes/${p.a.id}`, { topeVenta: 50_000, topeDeuda: 300_000 });
    for (let i = 0; i < 3; i++) expect((await p.vender(500)).estado).toBe(201);
    let alertas = (await p.m.admin('GET', 'agentes/alertas')).datos.alertas;
    expect(alertas.filter((x: { tipo: string }) => x.tipo === 'mismo_conductor')).toHaveLength(1);
    // Una cuarta al mismo no repite la alerta del día.
    expect((await p.vender(500)).estado).toBe(201);
    expect((await p.vender(500)).estado).toBe(201);
    alertas = (await p.m.admin('GET', 'agentes/alertas')).datos.alertas;
    expect(alertas.filter((x: { tipo: string }) => x.tipo === 'mismo_conductor')).toHaveLength(1);
    expect(alertas.some((x: { tipo: string }) => x.tipo === 'venta_rara')).toBe(false);
    // Una venta de 3 veces su promedio (o más): rara.
    expect((await p.vender(1_500)).estado).toBe(201);
    alertas = (await p.m.admin('GET', 'agentes/alertas')).datos.alertas;
    const rara = alertas.find((x: { tipo: string }) => x.tipo === 'venta_rara');
    expect(rara.detalle).toMatch(/promedio/);
    const vista = await p.m.admin('POST', `agentes/alertas/${rara.id}/vista`);
    expect(vista.estado).toBe(200);
    expect(vista.datos.alertas.some((x: { id: string }) => x.id === rara.id)).toBe(false);
  });

  it('fondo bajo también queda en la bandeja', async () => {
    const m = await mundo();
    await m.ciudad();
    const a = await m.agente();
    await m.fondo(a.id, 6_000);
    await m.admin('PATCH', `agentes/${a.id}`, { avisoFondo: 5_000 });
    const c = await m.conductor('Carlos Rojas', 2_000);
    const p = await m.pedir(c.token, 2_000);
    expect(
      (
        await m.como(a.cookie, 'POST', `payouts/${p.datos.cobro.id}/pay`, {
          codigo: p.datos.cobro.codigo,
        })
      ).estado,
    ).toBe(200);
    const alertas = (await m.admin('GET', 'agentes/alertas')).datos.alertas;
    expect(alertas.map((x: { tipo: string }) => x.tipo)).toContain('fondo_bajo');
  });
});

describe('C-AGENTE-LIMITES: tope de ventas del día y bloqueo remoto', () => {
  it('no vende por encima de su tope del día (lo anulado no cuenta); suspendido, nada', async () => {
    const p = await listoParaVender();
    expect((await p.m.admin('PATCH', `agentes/${p.a.id}`, { topeVentaDia: 2_500 })).estado).toBe(
      200,
    );
    const v = await p.vender(2_000);
    expect(v.estado).toBe(201);
    const pasa = await p.vender(1_000);
    expect(pasa.estado).toBe(409);
    expect(pasa.datos.error).toMatch(/tope del día|daily limit/);
    // Anulada, ya no cuenta para el tope.
    await p.m.como(p.a.cookie, 'POST', `sales/${v.datos.recibo.ventaId}/undo`, { pin: PIN_PRUEBA });
    expect((await p.buscar()).estado).toBe(200);
    expect((await p.vender(1_000)).estado).toBe(201);
    // Bloqueo remoto: suspendido, su sesión deja de servir al instante.
    expect((await p.m.admin('PATCH', `agentes/${p.a.id}`, { estado: 'suspendido' })).estado).toBe(
      200,
    );
    expect((await p.vender(500)).estado).toBe(401);
  });
});

describe('C-AGENTE-DOBLE-FIRMA: un fondo grande necesita la firma de otra persona', () => {
  it('queda esperando; quien lo pidió no lo firma; otra persona sí, y entra al libro una vez', async () => {
    const m = await mundo();
    await m.ciudad();
    const a = await m.agente();
    const grande = await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      monto: 60_000,
      comprobante: 'TRF-GRANDE-1',
      captura: await m.capturaFondo(a.id),
    });
    expect(grande.estado).toBe(202);
    expect(grande.datos.agente.fondo).toBe(0);
    const f = grande.datos.porFirmar[0];
    expect(f).toMatchObject({ monto: 60_000, comprobante: 'TRF-GRANDE-1' });
    // El mismo que lo pidió no lo firma.
    expect((await m.admin('POST', `agentes/fondos/${f.id}/firmar`, { aprobar: true })).estado).toBe(
      403,
    );
    const otro = await m.e.m.cuenta('admin', 'Segunda Firma');
    const firma = await m.e.m.llamar(
      'POST',
      `/datos/admin/agentes/fondos/${f.id}/firmar`,
      { aprobar: true },
      otro.token,
    );
    expect(firma.estado, JSON.stringify(firma.datos)).toBe(200);
    expect(firma.datos.porFirmar).toHaveLength(0);
    expect(firma.datos.agentes.find((x: { id: string }) => x.id === a.id).fondo).toBe(60_000);
    // El mismo comprobante no se vuelve a usar.
    expect(
      (
        await m.admin('POST', `agentes/${a.id}/libro`, {
          concepto: 'fondo',
          monto: 60_000,
          comprobante: 'TRF-GRANDE-1',
          captura: await m.capturaFondo(a.id),
        })
      ).estado,
    ).toBe(409);
    // Por debajo del umbral entra directo.
    expect((await m.fondo(a.id, 10_000)).estado).toBe(200);
  });
});

describe('C-AGENTE-ROL: nombrar Agente Divoox a cualquier cuenta, por ciudad', () => {
  it('se busca la cuenta, se nombra en una ciudad y recibe su bienvenida; sin celular no; dos veces no', async () => {
    const m = await mundo();
    await m.ciudad();
    const persona = await m.e.m.cuenta('cliente', 'Rosa Pérez');
    const correo = (
      await m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
        .bind(persona.id)
        .first<{ correo: string }>()
    )?.correo as string;
    // C-AGENTE-SOLO-CELULAR: una cuenta sin celular no se puede nombrar agente (entra con él).
    const sinCelular = await m.admin('POST', 'agentes/desde-cuenta', {
      usuarioId: persona.id,
      zonaId: EL_VIGIA.id,
    });
    expect(sinCelular.estado).toBe(409);
    await m.DB.prepare('UPDATE usuarios SET telefono = ?, telefono_canonico = ? WHERE id = ?')
      .bind('+584247770099', '584247770099', persona.id)
      .run();
    // C-UN-GERENTE-VENDE: vende saldo solo el Gerente de Zona de esa zona, desde su cuenta.
    const noGerente = await m.admin('POST', 'agentes/desde-cuenta', {
      usuarioId: persona.id,
      zonaId: EL_VIGIA.id,
    });
    expect(noGerente.estado).toBe(409);
    expect(noGerente.datos.error).toMatch(/Gerente de Zona|Zone Manager/);
    const otra = await m.e.m.cuenta('cliente', 'Luis Gómez');
    await nombrarGerente(undefined, m.DB, {
      usuarioId: persona.id,
      zonaId: EL_VIGIA.id,
      actorId: m.e.admin.id,
    });
    expect(
      (await m.admin('POST', 'agentes/desde-cuenta', { usuarioId: otra.id, zonaId: EL_VIGIA.id }))
        .estado,
    ).toBe(409);
    // C-GERENTE-CON-PANEL: al nombrarlo ya nació su cuenta del panel (unida a su cuenta).
    const buscar = await m.admin('GET', `agentes/cuentas?q=${encodeURIComponent(correo)}`);
    expect(buscar.datos.cuentas).toHaveLength(1);
    expect(buscar.datos.cuentas[0]).toMatchObject({ id: persona.id, yaEsAgente: true });
    const r = await m.admin('POST', 'agentes/desde-cuenta', {
      usuarioId: persona.id,
      zonaId: EL_VIGIA.id,
      direccion: 'Local 2',
      lat: EL_VIGIA.lat,
      lng: EL_VIGIA.lng,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.agente).toMatchObject({
      nombre: 'Rosa Pérez',
      usuarioId: persona.id,
      zonaId: EL_VIGIA.id,
    });
    expect(r.datos.bienvenida.mensaje).toMatch(/divoox\.com\/(es\/gerente|manager)/);
    expect(r.datos.bienvenida.whatsapp).toContain('wa.me/584247770099');
    // La búsqueda ya la muestra como agente (queda unida a su cuenta).
    expect(
      (await m.admin('GET', `agentes/cuentas?q=${encodeURIComponent(correo)}`)).datos.cuentas[0]
        .yaEsAgente,
    ).toBe(true);
    // Dos veces no duplica: sigue UNA sola cuenta del panel para esa persona.
    const otraVez = await m.admin('POST', 'agentes/desde-cuenta', {
      usuarioId: persona.id,
      zonaId: EL_VIGIA.id,
    });
    expect(otraVez.estado).toBe(200);
    expect(otraVez.datos.agente.id).toBe(r.datos.agente.id);
    expect(
      (
        await m.DB.prepare('SELECT COUNT(*) AS n FROM agentes WHERE usuario_id = ?')
          .bind(persona.id)
          .first<{ n: number }>()
      )?.n,
    ).toBe(1);
    // Su cuenta de cliente NO gana ningún acceso de agente (la sesión del agente sigue aparte).
    expect((await m.e.m.llamar('GET', '/datos/agent/me', undefined, persona.token)).estado).toBe(
      401,
    );
  });
});

describe('C-AGENTES-CERCA: «Agentes cerca de ti» en Driver', () => {
  it('solo con la ciudad encendida; del más cercano al más lejano, con su WhatsApp', async () => {
    const m = await mundo();
    const c = await m.conductor('Carlos Rojas');
    const cerca = () => m.e.m.llamar('GET', '/datos/repartidor/agentes-cerca', undefined, c.token);
    // C-UN-GERENTE-VENDE: el Gerente de Zona de la ciudad (y, si quedó uno de antes, también ese).
    const junto = await m.agente('Casa Junto');
    const lejos = await m.agenteLegado('Casa Lejos');
    // Con la ciudad apagada: no aparece ninguno.
    expect((await cerca()).datos).toEqual({ disponible: false, agentes: [] });
    await m.ciudad();
    await m.admin('PATCH', `agentes/${lejos.id}`, { lat: EL_VIGIA.lat + 0.05, lng: EL_VIGIA.lng });
    await m.admin('PATCH', `agentes/${junto.id}`, { lat: EL_VIGIA.lat + 0.001, lng: EL_VIGIA.lng });
    // Cambiar solo la ubicación no le borra el celular (con él entra a su panel).
    expect(
      (
        await m.DB.prepare('SELECT telefono FROM agentes WHERE id = ?')
          .bind(junto.id)
          .first<{ telefono: string | null }>()
      )?.telefono,
    ).toBe(junto.telefono);
    const r = (await cerca()).datos;
    expect(r.disponible).toBe(true);
    expect(r.agentes.map((x: { nombre: string }) => x.nombre)).toEqual([
      'Casa Junto',
      'Casa Lejos',
    ]);
    expect(r.agentes[0].whatsapp).toMatch(/^https:\/\/wa\.me\/\d{10,}$/);
    expect(r.agentes[0].distanciaKm).toBeLessThan(1);
    // Suspendido, ya no aparece.
    await m.admin('PATCH', `agentes/${junto.id}`, { estado: 'suspendido' });
    expect((await cerca()).datos.agentes.map((x: { nombre: string }) => x.nombre)).toEqual([
      'Casa Lejos',
    ]);
  });
});

describe('C-EQUIPO-CIUDAD-DRIVER: el equipo Divoox de la ciudad en la billetera del conductor', () => {
  it('después del Gerente de Zona, sus Gerentes de Operaciones de ese tipo de vehículo, con su WhatsApp', async () => {
    const m = await mundo();
    await m.ciudad();
    const jose = await m.agente('Gerente De Ejemplo');
    const c = await m.conductor('Conductor De Ejemplo');
    const cerca = () => m.e.m.llamar('GET', '/datos/repartidor/agentes-cerca', undefined, c.token);
    const ciudades = await m.como(jose.cookie, 'GET', 'operations');
    const crear = async (nombre: string, telefono: string, vehiculo: string) => {
      const r = await m.como(jose.cookie, 'POST', 'operations', {
        nombre,
        telefono,
        zonaId: ciudades.datos.ciudades[0].id,
        parteBp: 1_000,
        vehiculo,
        pin: PIN_PRUEBA,
      });
      expect(r.estado, JSON.stringify(r.datos)).toBe(201);
      return r.datos.id as string;
    };
    await crear('Operaciones Motos', '0414-9990051', 'moto');
    await crear('Operaciones Camiones', '0414-9990052', 'camion');
    await crear('Operaciones Todos', '0414-9990053', '');
    // Sin vehículo todavía: le toca a todos (nadie se queda sin quien le atienda).
    let r = (await cerca()).datos;
    expect(
      r.agentes.map((x: { nombre: string; papel: string }) => `${x.papel}:${x.nombre}`),
    ).toEqual([
      'gerente:Gerente De Ejemplo',
      'operaciones:Operaciones Camiones',
      'operaciones:Operaciones Motos',
      'operaciones:Operaciones Todos',
    ]);
    expect(
      r.agentes.every((x: { whatsapp: string | null }) =>
        /^https:\/\/wa\.me\/\d+$/.test(String(x.whatsapp)),
      ),
    ).toBe(true);
    // Con su moto registrada: solo el de motos y el que atiende a todos.
    await m.DB.prepare(
      "INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, anio, color, placa, estado) VALUES ('veh-moto-1', ?, 'moto', 'Motos', 'M1', 2023, 'Negro', 'AB123CD', 'aprobado')",
    )
      .bind(c.id)
      .run();
    r = (await cerca()).datos;
    expect(r.agentes.map((x: { nombre: string }) => x.nombre)).toEqual([
      'Gerente De Ejemplo',
      'Operaciones Motos',
      'Operaciones Todos',
    ]);
  });
});

describe('C-VARIOS-GERENTES: dos Gerentes de Zona en la misma zona venden saldo', () => {
  it('cada uno desde su cuenta, con su caja y su 10 % sobre lo que ÉL vende, una sola vez', async () => {
    const m = await mundo();
    expect((await m.ciudad()).estado).toBe(200);
    const ruben = await m.agente('Rubén Ejemplo');
    const elensi = await m.agente('Elensi Ejemplo');
    const c = await m.conductor('Carlos Rojas');
    const vender = async (a: { cookie: string }, monto: number) => {
      // Como en la pantalla: primero se busca al conductor.
      await m.como(a.cookie, 'POST', 'drivers/find', { telefono: c.telefono });
      return m.como(a.cookie, 'POST', 'sales', {
        conductorId: c.id,
        monto,
        idem: `venta-${monto}-${Math.random().toString(36).slice(2, 8)}`,
      });
    };
    const v1 = await vender(ruben, 2_000);
    expect(v1.estado, JSON.stringify(v1.datos)).toBe(201);
    const v2 = await vender(elensi, 3_000);
    expect(v2.estado, JSON.stringify(v2.datos)).toBe(201);
    const caja = async (a: { cookie: string }) =>
      (await m.como(a.cookie, 'GET', 'cash')).datos.caja.comision;
    expect(await caja(ruben)).toEqual({ definida: true, bp: 1_000, semana: 200 });
    expect(await caja(elensi)).toEqual({ definida: true, bp: 1_000, semana: 300 });
  });
});
