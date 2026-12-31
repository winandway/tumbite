import { describe, expect, it } from 'vitest';
import { cajaAgente } from './agentesCaja';
import { type Agente, COLUMNAS_AGENTE } from './agentes';
import { gananciasSemanaGerente } from './gerentesOperaciones';
import { FOTO_PRUEBA } from './pruebas/ayuda';
import { PIN_PRUEBA, type Mundo, mundo } from './pruebas/agentesMundo';
import { agentes } from './rutas/agentes';
import { retirosPagoMovil } from './rutas/retirosPagoMovil';

/**
 * C-GERENTE-OPERACIONES (8 dic 2026, orden de Richard) — todos los países. El Gerente de Operaciones
 * opera la zona de su Gerente de Zona con sus mismas herramientas, y NUNCA ve el dinero del Gerente:
 * ni sus ganancias, ni comisiones, ni la deuda con Divoox, ni la entrega semanal, ni su fondo. De
 * ganancias solo ve SU parte de la semana. Cada movimiento queda firmado con quién lo hizo.
 */

const PIN_OP = '3691';
const OP_TEL = '0414-9990011';

/** Las llaves que solo existen en lo confidencial del Gerente. */
const LLAVES_PROHIBIDAS =
  /"(fondo|fondoBajo|deuda|topeDeuda|comision|comisionDefinida|porLiquidar|aLiquidar|liquidaciones|cierres|ganancias|gananciasSemana|partesSemana|deudaQueda|fondoQueda)"\s*:/;

async function escenario() {
  const m = await mundo();
  expect((await m.ciudad()).estado).toBe(200);
  const a = await m.agente('José Martínez');
  // El fondo y lo vendido por el Gerente: números que el Gerente de Operaciones nunca debe ver.
  expect((await m.fondo(a.id, 41_234)).estado).toBe(200);
  const c = await m.conductor('Luis Gómez', 40_000);
  // El conductor es del equipo del Gerente (así entra a «En vivo»).
  const eq = await m.DB.prepare('SELECT id FROM equipos WHERE lider_id = ? AND activo = 1')
    .bind(a.usuarioId)
    .first<{ id: string }>();
  await m.DB.prepare('INSERT INTO miembros_equipo (equipo_id, usuario_id) VALUES (?, ?)')
    .bind(eq?.id, c.id)
    .run();
  expect((await m.como(a.cookie, 'POST', 'drivers/find', { telefono: c.telefono })).estado).toBe(
    200,
  );
  const v = await m.como(a.cookie, 'POST', 'sales', {
    conductorId: c.id,
    monto: 9_876,
    idem: 'venta-gerente-1',
  });
  expect(v.estado, JSON.stringify(v.datos)).toBe(201);
  // Saldo promocional para dar.
  expect(
    (
      await m.admin('POST', `agentes/${a.id}/promo`, {
        accion: 'cargar',
        monto: 30_000,
        motivo: 'Presupuesto de la semana',
        idem: 'promo-carga-1',
      })
    ).estado,
  ).toBe(200);
  return { m, a, c };
}

async function agregar(m: Mundo, cookie: string, extra: Record<string, unknown> = {}) {
  // C-OPERACIONES-PERFIL: la ciudad del alta es la de la zona del Gerente.
  const lista = await m.como(cookie, 'GET', 'operations');
  return m.como(cookie, 'POST', 'operations', {
    nombre: 'Carlos Ramírez',
    telefono: OP_TEL,
    zonaId: lista.datos.ciudades[0].id,
    parteBp: 1_000,
    pin: PIN_PRUEBA,
    ...extra,
  });
}

/** Entra como Gerente de Operaciones: su celular, el código y, la primera vez, crea su PIN. */
async function entrarOperador(m: Mundo, telefono = OP_TEL, pin?: string) {
  const r = await m.e.m.llamar('POST', '/datos/agent/login/phone', { telefono });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  expect(r.datos.codigoPrueba).toBeTruthy();
  const v = await m.e.m.llamar(
    'POST',
    '/datos/agent/verify',
    { codigo: r.datos.codigoPrueba, ...(pin ? { pin } : {}) },
    undefined,
    { cookie: m.galleta(r.res) },
  );
  expect(v.estado, JSON.stringify(v.datos)).toBe(200);
  return m.galleta(v.res);
}

/** C-OPERACIONES-PERFIL: el pago móvil de su perfil (sin él no vende saldo en Venezuela). */
const PAGO_MOVIL_OP = {
  banco: '0102',
  telefono: '0414-9990011',
  documento: 'V-12345678',
  titular: 'Carlos Ramírez',
};

async function listo({ pagoMovil = true } = {}) {
  const { m, a, c } = await escenario();
  const ag = await agregar(m, a.cookie);
  expect(ag.estado, JSON.stringify(ag.datos)).toBe(201);
  // C-PALANCA-KYC: nace sin «Puede verificar conductores»; aquí se le enciende para recorrer TODAS
  // las rutas (la palanca apagada tiene sus pruebas en palancaKyc.test.ts).
  expect(
    (await m.admin('PUT', `agentes/${a.id}/operaciones/${ag.datos.id}/kyc`, { puede: true }))
      .estado,
  ).toBe(200);
  const op = await entrarOperador(m);
  expect((await m.como(op, 'POST', 'pin', { pin: PIN_OP })).estado).toBe(200);
  if (pagoMovil)
    expect((await m.como(op, 'PUT', 'profile', { pagoMovil: PAGO_MOVIL_OP })).estado).toBe(200);
  return { m, a, c, op, opId: ag.datos.id as string };
}

const leerAgente = (m: Mundo, id: string) =>
  m.DB.prepare(`SELECT ${COLUMNAS_AGENTE} FROM agentes a WHERE a.id = ?`).bind(id).first<Agente>();

/** Los números confidenciales del Gerente en este momento. */
async function numerosDelGerente(m: Mundo, agenteId: string) {
  const ag = (await leerAgente(m, agenteId))!;
  const caja = await cajaAgente(m.DB, ag);
  const g = await gananciasSemanaGerente(m.DB, ag);
  return [caja.fondo, caja.deuda, caja.comision.semana, caja.porLiquidar, g.total].filter(
    (n) => n > 99,
  );
}

function sinNadaDelGerente(texto: string, numeros: number[], ruta: string) {
  expect(texto, `${ruta}: trae una llave del dinero del Gerente`).not.toMatch(LLAVES_PROHIBIDAS);
  for (const n of numeros)
    expect(
      texto.split(/[^\d.]+/).includes(String(n)),
      `${ruta}: trae ${n}, un número del dinero del Gerente`,
    ).toBe(false);
}

describe('C-GERENTE-OPERACIONES: ninguna ruta del Gerente le muestra su dinero', () => {
  it('entra a CADA ruta del panel como Gerente de Operaciones y ninguna respuesta trae ganancias, comisiones, deuda ni entrega', async () => {
    const { m, a, c, op } = await listo({ pagoMovil: false });
    const pedido = await m.e.m.llamar(
      'POST',
      '/datos/repartidor/retiro-pago-movil',
      { monto: 2_000, banco: '0102', cedula: 'V-12345678', telefono: '0414-0000001' },
      c.token,
    );
    expect(pedido.estado, JSON.stringify(pedido.datos)).toBe(201);
    const retiroId = pedido.datos.retiro.id as string;
    const cobro = await m.pedir(c.token, 1_000);
    expect(cobro.estado, JSON.stringify(cobro.datos)).toBe(201);
    const cubiertas = new Set<string>();
    const revisar = async (
      metodo: string,
      patron: string,
      ruta: string,
      cuerpo?: unknown,
      init?: RequestInit,
    ) => {
      cubiertas.add(`${metodo} ${patron}`);
      const numeros = await numerosDelGerente(m, a.id);
      let estado: number;
      let texto: string;
      if (init) {
        const res = await m.e.m.crudo(`/datos/agent/${ruta}`, {
          method: metodo,
          ...init,
          headers: { cookie: op, ...(init.headers as Record<string, string>) },
        });
        estado = res.status;
        texto = await res.text();
      } else {
        const r = await m.como(op, metodo, ruta, cuerpo);
        estado = r.estado;
        texto = JSON.stringify(r.datos);
      }
      sinNadaDelGerente(texto, numeros, `${metodo} ${patron}`);
      return { estado, datos: JSON.parse(texto || '{}') as Record<string, any> };
    };
    // C-FICHA-ZONA. La cuenta de operaciones no hereda el acceso del Gerente.
    expect(
      (await revisar('POST', '/agent/drivers/search', 'drivers/search', { texto: 'zona' })).estado,
    ).toBe(403);
    expect((await revisar('GET', '/agent/drivers/:id/case', `drivers/${c.id}/case`)).estado).toBe(
      403,
    );
    expect(
      (
        await revisar('POST', '/agent/drivers/:id/correction', `drivers/${c.id}/correction`, {
          clave: 'cara',
          motivo: 'Foto borrosa',
        })
      ).estado,
    ).toBe(403);
    // Mirar.
    const yo = await revisar('GET', '/agent/me', 'me');
    expect(yo.estado).toBe(200);
    expect(yo.datos.agente.nombre).toBe('Carlos Ramírez');
    expect(yo.datos.agente.operaciones.gerente).toBe('José M.');
    expect(yo.datos.agente.operaciones.tuParte.monto).toBeGreaterThan(0);
    // C-CREDITO-SOLO-GRAVES: tampoco ve a quién se le apagó el crédito (es parte de la deuda).
    expect((await m.como(op, 'GET', 'owed')).datos).toEqual({ deudores: [], apagados: [] });
    expect((await m.como(op, 'GET', 'cities')).datos).toEqual({ ciudades: [] });
    // C-EQUIPO-GRANDE-SE-BUSCA: busca en el equipo sin ver dinero de nadie.
    const busca = await revisar('POST', '/agent/team/search', 'team/search', { texto: 'gomez' });
    expect(busca.datos.personas).toHaveLength(1);
    expect(JSON.stringify(busca.datos)).not.toContain('"dinero":');
    const equipo = await revisar('GET', '/agent/team', 'team');
    expect(JSON.stringify(equipo.datos)).not.toContain('"dinero":');
    expect(equipo.datos).toMatchObject({ esGerente: true, esOperaciones: true });
    // C-CUENTAS-TRABADAS: ve las cuentas trabadas de la zona, como su Gerente.
    expect((await revisar('GET', '/agent/team/stuck', 'team/stuck')).estado).toBe(200);
    // C-VEHICULO-SIN-FOTOS: y los vehículos guardados sin fotos de la zona, para escribirles.
    expect((await revisar('GET', '/agent/team/no-photos', 'team/no-photos')).estado).toBe(200);
    expect(
      (
        await revisar('POST', '/agent/team/stuck/:id/contact', `team/stuck/${c.id}/contact`, {
          incidentes: ['ajeno'],
        })
      ).estado,
    ).toBe(409);
    // C-ESPERA-CON-TOPE: cierra un viaje trabado de la zona (aquí no hay ninguno: nada que cerrar).
    expect(
      (await revisar('POST', '/agent/team/stuck/:id/close-trip', `team/stuck/${c.id}/close-trip`))
        .estado,
    ).toBe(409);
    // C-HISTORIAL-DESCONEXIONES: ve quién se desconectó en la zona, sin dinero.
    expect((await revisar('GET', '/agent/team/disconnections', 'team/disconnections')).estado).toBe(
      200,
    );
    expect((await revisar('GET', '/agent/businesses', 'businesses')).estado).toBe(200);
    expect((await revisar('GET', '/agent/promo', 'promo')).estado).toBe(200);
    const caja = await revisar('GET', '/agent/cash', 'cash');
    expect(caja.datos.caja.operaciones).toBe(true);
    expect((await revisar('GET', '/agent/history', 'history')).estado).toBe(200);
    expect((await revisar('GET', '/agent/withdrawals', 'withdrawals')).estado).toBe(200);
    expect(
      (await revisar('GET', '/agent/drivers/:id/verification', `drivers/${c.id}/verification`))
        .estado,
    ).toBe(200);
    // Su equipo de operaciones es solo del Gerente.
    expect((await revisar('GET', '/agent/operations', 'operations')).estado).toBe(403);
    expect(
      (
        await revisar('POST', '/agent/operations', 'operations', {
          nombre: 'Otro Ejemplo',
          telefono: '0414-9990022',
          parteBp: 500,
          pin: PIN_OP,
        })
      ).estado,
    ).toBe(403);
    expect(
      (await revisar('PATCH', '/agent/operations/:id', 'operations/x', { estado: 'pausado' }))
        .estado,
    ).toBe(403);
    expect((await revisar('GET', '/agent/operations/activity', 'operations/activity')).estado).toBe(
      403,
    );
    expect((await revisar('GET', '/agent/operations/:id', 'operations/x')).estado).toBe(403);
    // C-OPERACIONES-BIENVENIDA: «¿Quisiste decir …?» también es solo del Gerente de Zona.
    expect(
      (
        await revisar('POST', '/agent/operations/phone-check', 'operations/phone-check', {
          telefono: '0412-5550142',
        })
      ).estado,
    ).toBe(403);
    expect(
      (
        await revisar('POST', '/agent/operations/:id/cash', 'operations/x/cash', {
          tipo: 'entrega',
          monto: 100,
        })
      ).estado,
    ).toBe(403);
    // C-OPERACIONES-PERFIL: su perfil (lo llena él); sin pago móvil no vende saldo.
    const perfil = await revisar('GET', '/agent/profile', 'profile');
    expect(perfil.datos.avance).toMatchObject({ hechos: 0, total: 7 });
    expect(
      (
        await revisar('POST', '/agent/profile/photo/:tipo', 'profile/photo/foto', undefined, {
          body: FOTO_PRUEBA as BodyInit,
          headers: { 'content-type': 'image/png' },
        })
      ).estado,
    ).toBe(201);
    const suFoto = await m.e.m.crudo('/datos/agent/profile/photo/foto', {
      headers: { cookie: op },
    });
    expect(suFoto.status).toBe(200);
    cubiertas.add('GET /agent/profile/photo/:tipo');
    expect(
      (
        await revisar('PUT', '/agent/profile', 'profile', {
          pagoMovil: PAGO_MOVIL_OP,
        })
      ).datos.avance,
    ).toMatchObject({ hechos: 2, total: 7 });
    expect(
      (await revisar('GET', '/agent/operations/:id/photo/:tipo', 'operations/x/photo/foto')).estado,
    ).toBe(403);
    // Trabajar: vender, pagar, retiros, promo, registrar y verificar (todo con SU PIN).
    expect(
      (await revisar('POST', '/agent/drivers/find', 'drivers/find', { telefono: c.telefono }))
        .estado,
    ).toBe(200);
    const venta = await revisar('POST', '/agent/sales', 'sales', {
      conductorId: c.id,
      monto: 5_000,
      idem: 'venta-op-0001',
      pin: PIN_OP,
    });
    expect(venta.estado, JSON.stringify(venta.datos)).toBe(201);
    expect(
      (
        await revisar('POST', '/agent/business-sales', 'business-sales', {
          usuarioId: 'no-existe',
          monto: 1_000,
          idem: 'venta-comercio-01',
          pin: PIN_OP,
        })
      ).estado,
    ).toBeGreaterThanOrEqual(400);
    const visto = await revisar('POST', '/agent/payouts/lookup', 'payouts/lookup', {
      codigo: cobro.datos.cobro.codigo,
    });
    expect(visto.estado, JSON.stringify(visto.datos)).toBe(200);
    const pago = await revisar(
      'POST',
      '/agent/payouts/:id/pay',
      `payouts/${cobro.datos.cobro.id}/pay`,
      { codigo: cobro.datos.cobro.codigo, pin: PIN_OP },
    );
    expect(pago.estado, JSON.stringify(pago.datos)).toBe(200);
    expect(
      (await revisar('GET', '/agent/photo/:objeto', `photo/${cobro.datos.cobro.id}`)).estado,
    ).toBe(404);
    const captura = await revisar(
      'POST',
      '/agent/withdrawals/:id/proof',
      `withdrawals/${retiroId}/proof`,
      undefined,
      { headers: { 'content-type': 'image/webp' }, body: FOTO_PRUEBA as BodyInit },
    );
    expect(captura.estado, JSON.stringify(captura.datos)).toBe(201);
    // C-RETIRO-CORREGIR-DATOS: corrige los datos del conductor (devolver, abajo, ya pagado: 409).
    const corregido = await revisar(
      'POST',
      '/agent/withdrawals/:id/fix',
      `withdrawals/${retiroId}/fix`,
      { banco: '0105', cedula: 'V-12345678', telefono: '0414-0000001', pin: PIN_OP },
    );
    expect(corregido.estado, JSON.stringify(corregido.datos)).toBe(200);
    const retiro = await revisar(
      'POST',
      '/agent/withdrawals/:id/pay',
      `withdrawals/${retiroId}/pay`,
      {
        captura: captura.datos.captura,
        referencia: '0001234',
        montoCaptura: 100_000,
        vistos: { banco: '0105', cedula: 'V-12345678', telefono: '0414-0000001' },
      },
    );
    expect(retiro.estado, JSON.stringify(retiro.datos)).toBe(200);
    const devuelto = await revisar(
      'POST',
      '/agent/withdrawals/:id/return',
      `withdrawals/${retiroId}/return`,
      { motivo: 'Datos equivocados', pin: PIN_OP },
    );
    expect(devuelto.estado, JSON.stringify(devuelto.datos)).toBe(409);
    const verCaptura = await m.e.m.crudo(`/datos/agent/withdrawals/${retiroId}/proof`, {
      headers: { cookie: op },
    });
    cubiertas.add('GET /agent/withdrawals/:id/proof');
    expect(verCaptura.status).toBe(200);
    expect(
      (
        await revisar('POST', '/agent/promo/find', 'promo/find', {
          tipo: 'conductor',
          telefono: c.telefono,
        })
      ).estado,
    ).toBe(200);
    const prueba = await revisar('POST', '/agent/promo/proof', 'promo/proof', undefined, {
      headers: { 'content-type': 'image/webp' },
      body: FOTO_PRUEBA as BodyInit,
    });
    expect(prueba.estado).toBe(201);
    const promo = await revisar('POST', '/agent/promo/grants', 'promo/grants', {
      personaId: c.id,
      tipo: 'conductor',
      monto: 500,
      motivo: 'Bienvenida al equipo de la zona',
      idem: 'promo-op-0001',
      pin: PIN_OP,
    });
    expect(promo.estado, JSON.stringify(promo.datos)).toBe(201);
    const forma = new FormData();
    forma.set('nombre', 'Pedro');
    const registro = await revisar(
      'POST',
      '/agent/drivers/register',
      'drivers/register',
      undefined,
      {
        body: forma,
      },
    );
    expect(registro.estado).toBeGreaterThanOrEqual(400);
    const verif = await revisar(
      'POST',
      '/agent/drivers/:id/verification',
      `drivers/${c.id}/verification`,
      undefined,
      { body: new FormData() },
    );
    expect(verif.estado).toBeLessThan(500);
    // Anula SU venta; el cierre del día (la foto de la caja del Gerente) no es suyo.
    const anular = await revisar('POST', '/agent/sales/:id/undo', 'sales/va-x/undo', {
      pin: PIN_OP,
    });
    expect(anular.estado).toBeGreaterThanOrEqual(400);
    const deshacer = await revisar(
      'POST',
      '/agent/sales/:id/undo',
      `sales/${venta.datos.recibo.ventaId}/undo`,
      { pin: PIN_OP, motivo: 'Monto equivocado' },
    );
    expect(deshacer.estado, JSON.stringify(deshacer.datos)).toBe(200);
    expect((await revisar('POST', '/agent/close-day', 'close-day', { pin: PIN_OP })).estado).toBe(
      403,
    );
    expect((await revisar('PUT', '/agent/language', 'language', { idioma: 'en' })).estado).toBe(
      200,
    );
    expect((await revisar('GET', '/agent/tabulador', 'tabulador')).estado).toBe(403);
    expect(
      (await revisar('POST', '/agent/tabulador/propuestas', 'tabulador/propuestas', {})).estado,
    ).toBe(403);
    const gestion = await revisar('POST', '/agent/zone-tasks/follow-up', 'zone-tasks/follow-up', {
      id: 'fuera-de-zona',
      dias: 3,
      motivo: 'sin_respuesta',
    });
    expect(gestion.estado).toBe(403);
    expect((await revisar('POST', '/agent/logout', 'logout')).estado).toBe(200);
    // La entrada (antes de tener sesión) no trae nada del Gerente.
    for (const [patron, cuerpo] of [
      ['/agent/login/phone', { telefono: OP_TEL }],
      ['/agent/login', { correo: 'nadie@ejemplo.com', clave: 'x' }],
      ['/agent/verify', { codigo: '000000' }],
      ['/agent/password/forgot', { correo: 'nadie@ejemplo.com' }],
      ['/agent/password', { token: 'x'.repeat(30), clave: 'una-clave-larga' }],
      ['/agent/pin', { pin: '8520' }],
    ] as const) {
      cubiertas.add(`POST ${patron}`);
      const r = await m.e.m.llamar('POST', `/datos${patron}`, cuerpo);
      sinNadaDelGerente(JSON.stringify(r.datos), await numerosDelGerente(m, a.id), patron);
    }
    // CADA ruta del panel del Gerente quedó revisada (una ruta nueva sin revisar pone esto en rojo).
    const todas = [...agentes.routes, ...retirosPagoMovil.routes]
      .filter((r) => r.path.startsWith('/agent/') && r.method !== 'ALL')
      .map((r) => `${r.method} ${r.path}`);
    // C-AVISOS-ZONA-LOCALES: las tareas de la zona y el contacto de pánico propio, sin dinero del Gerente.
    for (const [metodo, cuerpo] of [
      ['GET', undefined],
      ['POST', { acepto: true }],
      ['DELETE', undefined],
    ] as const) {
      const ruta = metodo === 'GET' ? 'zone-tasks' : 'zone-tasks/panic-contact';
      const r = await revisar(metodo, `/agent/${ruta}`, ruta, cuerpo);
      expect(r.estado, JSON.stringify(r.datos)).toBeLessThan(500);
    }
    // C-AGENTE-OFERTA: los viajes esperando y los avisos de su ciudad; solo cuentas, nada del Gerente.
    const oferta = await revisar('GET', '/agent/oferta', 'oferta');
    expect(oferta.estado, JSON.stringify(oferta.datos)).toBeLessThan(500);
    // C-RECARGA-PAGO-MOVIL: la bandeja de recargas por confirmar (datos del conductor, nada del Gerente).
    for (const [metodo, patron, ruta, cuerpo] of [
      ['GET', '/agent/recharges', 'recharges', undefined],
      // C-BILLETERA-GANANCIAS: la billetera del Gerente nunca se abre para su equipo.
      ['GET', '/agent/wallet', 'wallet', undefined],
      ['GET', '/agent/recharges/:id/photo', 'recharges/rpm-no-existe/photo', undefined],
      ['POST', '/agent/recharges/:id/approve', 'recharges/rpm-no-existe/approve', { pin: '2580' }],
      // C-RECARGA-SIN-COMPROBANTE: solo el Gerente de Zona; su equipo no lo ve ni lo puede usar.
      ['POST', '/agent/recharges/missing/photo', 'recharges/missing/photo?conductor=x', undefined],
      ['POST', '/agent/recharges/missing', 'recharges/missing', { pin: '2580' }],
      [
        'POST',
        '/agent/recharges/:id/reject',
        'recharges/rpm-no-existe/reject',
        { motivo: 'Prueba' },
      ],
    ] as const) {
      const r = await revisar(metodo, patron, ruta, cuerpo);
      expect(r.estado, JSON.stringify(r.datos)).toBeLessThan(500);
      if (ruta === 'wallet') expect([401, 403]).toContain(r.estado);
    }
    // El grupo de la zona lo carga solo el Gerente de Zona: el Gerente de Operaciones recibe 403.
    const grupo = await revisar('POST', '/agent/zone-tasks/group', 'zone-tasks/group', {
      url: 'https://chat.whatsapp.com/EJEMPLO0000000000000003',
    });
    expect([401, 403], JSON.stringify(grupo.datos)).toContain(grupo.estado);
    const faltan = [...new Set(todas)].filter((r) => !cubiertas.has(r));
    expect(faltan, 'rutas del Gerente sin revisar como Gerente de Operaciones').toEqual([]);
  });

  it('el Gerente lo ve todo como hoy, más su pestaña «Operaciones» con lo de cada uno', async () => {
    const { m, a, c, op, opId } = await listo();
    expect((await m.como(op, 'POST', 'drivers/find', { telefono: c.telefono })).estado).toBe(200);
    const venta = await m.como(op, 'POST', 'sales', {
      conductorId: c.id,
      monto: 4_000,
      idem: 'venta-op-0002',
      pin: PIN_OP,
    });
    expect(venta.estado, JSON.stringify(venta.datos)).toBe(201);
    // Su recibo no trae la deuda del Gerente; el del Gerente sí.
    expect(venta.datos.recibo.deuda).toBeUndefined();
    const lista = await m.como(a.cookie, 'GET', 'operations');
    expect(lista.estado, JSON.stringify(lista.datos)).toBe(200);
    const p = lista.datos.personas[0];
    expect(p).toMatchObject({
      id: opId,
      nombre: 'Carlos Ramírez',
      estado: 'activo',
      parteBp: 1_000,
      telefonoFinal: '0011',
      hoy: { vendido: 4_000, pagado: 0 },
      efectivoEnMano: 4_000,
    });
    const g = await gananciasSemanaGerente(m.DB, (await leerAgente(m, a.id))!);
    expect(lista.datos.gananciasSemana).toBe(g.total);
    expect(p.parteSemana).toBe(Math.floor(g.total / 10));
    // Lo mismo que él ve como «Tu parte esta semana».
    const yo = await m.como(op, 'GET', 'me');
    expect(yo.datos.agente.operaciones.tuParte.monto).toBe(p.parteSemana);
    // El historial del Gerente, firmado con quién lo hizo.
    const h = await m.como(a.cookie, 'GET', 'history');
    const suya = (h.datos.historial as { ventaId: string | null; hechoPor: string | null }[]).find(
      (x) => x.ventaId === venta.datos.recibo.ventaId,
    );
    expect(suya?.hechoPor).toBe('Carlos R.');
    const delGerente = (h.datos.historial as { ventaId: string | null; hechoPor: string | null }[])
      .filter((x) => x.ventaId && x.ventaId !== venta.datos.recibo.ventaId)
      .map((x) => x.hechoPor);
    expect(delGerente).toContain('');
    // El historial del Gerente de Operaciones: SOLO lo suyo.
    const hop = await m.como(op, 'GET', 'history');
    expect(hop.datos.historial).toHaveLength(1);
    expect(hop.datos.historial[0]).toMatchObject({ tipo: 'venta', monto: 4_000 });
    // El Gerente recibe su efectivo: queda anotado y baja lo que tiene en mano.
    expect(
      (
        await m.como(a.cookie, 'POST', `operations/${opId}/cash`, {
          tipo: 'entrega',
          monto: 5_000,
          pin: PIN_PRUEBA,
        })
      ).estado,
    ).toBe(409);
    const entrega = await m.como(a.cookie, 'POST', `operations/${opId}/cash`, {
      tipo: 'entrega',
      monto: 3_000,
      pin: PIN_PRUEBA,
    });
    expect(entrega.estado, JSON.stringify(entrega.datos)).toBe(200);
    expect(entrega.datos.personas[0].efectivoEnMano).toBe(1_000);
    const caja = await m.como(op, 'GET', 'cash');
    expect(caja.datos.caja).toMatchObject({ efectivoEnMano: 1_000 });
    expect(caja.datos.caja.movimientos[0]).toMatchObject({ tipo: 'entrega', monto: 3_000 });
    // El superadmin ve los Gerentes de Operaciones de cada Gerente.
    const adm = await m.admin('GET', `agentes/${a.id}`);
    expect(adm.datos.operaciones).toEqual([
      expect.objectContaining({ nombre: 'Carlos Ramírez', estado: 'activo', parteBp: 1_000 }),
    ]);
  });

  it('pausar o quitar cierra su sesión al instante; no puede entrar hasta que lo reanuden', async () => {
    const { m, a, op, opId } = await listo();
    expect((await m.como(op, 'GET', 'me')).estado).toBe(200);
    expect(
      (
        await m.como(a.cookie, 'PATCH', `operations/${opId}`, {
          estado: 'pausado',
          pin: PIN_PRUEBA,
        })
      ).estado,
    ).toBe(200);
    expect((await m.como(op, 'GET', 'me')).estado).toBe(401);
    // Pausado: el celular responde igual pero no manda código que sirva.
    const r = await m.e.m.llamar('POST', '/datos/agent/login/phone', { telefono: OP_TEL });
    expect(r.estado).toBe(200);
    expect(r.datos.codigoPrueba).toBeUndefined();
    // El Gerente sigue dentro.
    expect((await m.como(a.cookie, 'GET', 'me')).estado).toBe(200);
    expect(
      (await m.como(a.cookie, 'PATCH', `operations/${opId}`, { estado: 'activo', pin: PIN_PRUEBA }))
        .estado,
    ).toBe(200);
    const otra = await entrarOperador(m, OP_TEL, PIN_OP);
    expect((await m.como(otra, 'GET', 'me')).estado).toBe(200);
    expect(
      (
        await m.como(a.cookie, 'PATCH', `operations/${opId}`, {
          estado: 'quitado',
          pin: PIN_PRUEBA,
        })
      ).estado,
    ).toBe(200);
    expect((await m.como(otra, 'GET', 'me')).estado).toBe(401);
    expect((await m.como(a.cookie, 'GET', 'operations')).datos.personas).toEqual([]);
  });

  it('sus topes diarios propios frenan la venta; sin tope, solo rigen los del Gerente', async () => {
    const { m, a, c, op, opId } = await listo();
    expect(
      (
        await m.como(a.cookie, 'PATCH', `operations/${opId}`, {
          topeVentaDia: 3_000,
          pin: PIN_PRUEBA,
        })
      ).estado,
    ).toBe(200);
    await m.como(op, 'POST', 'drivers/find', { telefono: c.telefono });
    const vender = (monto: number, idem: string) =>
      m.como(op, 'POST', 'sales', { conductorId: c.id, monto, idem, pin: PIN_OP });
    expect((await vender(2_000, 'tope-op-0001')).estado).toBe(201);
    const pasa = await vender(1_500, 'tope-op-0002');
    expect(pasa.estado).toBe(409);
    // Sin idioma pedido el servidor responde en inglés (C-INGLES-PRINCIPAL).
    expect(pasa.datos.error).toMatch(/daily sales limit/);
    expect(
      (
        await m.como(a.cookie, 'PATCH', `operations/${opId}`, {
          topeVentaDia: null,
          pin: PIN_PRUEBA,
        })
      ).estado,
    ).toBe(200);
    expect((await vender(1_500, 'tope-op-0003')).estado).toBe(201);
  });

  it('C-RECARGA-MONTO-RECIBIDO: su tope del día se mide con lo que llegó, no con lo que se pidió', async () => {
    const { m, a, c, op, opId } = await listo();
    expect(
      (
        await m.como(a.cookie, 'PATCH', `operations/${opId}`, {
          topeVentaDia: 3_000,
          pin: PIN_PRUEBA,
        })
      ).estado,
    ).toBe(200);
    const id = 'rpm-00000000-0000-4000-8000-000000000001';
    await m.DB.prepare(
      `INSERT INTO recargas_pago_movil (id, conductor_id, zona_id, agente_id, monto, pagado_en, referencia, banco_origen, captura)
       SELECT ?, ?, zona_id, id, 2000, 'USD', 'REF1', '0105', 'recarga-pm/x' FROM agentes WHERE id = ?`,
    )
      .bind(id, c.id, a.id)
      .run();
    const aprobar = (recibido: number) =>
      m.como(op, 'POST', `recharges/${id}/approve`, { pin: PIN_OP, recibido });
    const pasa = await aprobar(3_500);
    expect(pasa.estado).toBe(409);
    expect(pasa.datos.error).toMatch(/daily sales limit/);
    expect((await m.como(op, 'GET', 'recharges')).datos.pendientes).toHaveLength(1);
    const bien = await aprobar(2_500);
    expect(bien.estado, JSON.stringify(bien.datos)).toBe(200);
    expect(bien.datos.recarga.acreditado).toBe(2_500);
  });

  it('su PIN es suyo: el del Gerente no le sirve, y entrar no cierra la sesión del Gerente', async () => {
    const { m, a, c, op } = await listo();
    await m.como(op, 'POST', 'drivers/find', { telefono: c.telefono });
    const conPinGerente = await m.como(op, 'POST', 'sales', {
      conductorId: c.id,
      monto: 1_000,
      idem: 'pin-op-00001',
      pin: PIN_PRUEBA,
    });
    expect(conPinGerente.estado).toBe(401);
    expect((await m.como(a.cookie, 'GET', 'me')).estado).toBe(200);
    // Un celular que ya entra a un panel de Gerente no se puede usar.
    expect((await agregar(m, a.cookie, { telefono: a.telefono })).estado).toBe(409);
    expect((await agregar(m, a.cookie)).estado).toBe(409);
  });

  it('el Gerente administra a cada uno: edita nombre y celular, le reinicia el PIN y queda anotado', async () => {
    const { m, a, op, opId } = await listo();
    const cambio = await m.como(a.cookie, 'PATCH', `operations/${opId}`, {
      nombre: 'Carlos Andrés Ramírez',
      telefono: '0414-9990033',
      pin: PIN_PRUEBA,
    });
    expect(cambio.estado, JSON.stringify(cambio.datos)).toBe(200);
    expect(cambio.datos.personas[0]).toMatchObject({
      nombre: 'Carlos Andrés Ramírez',
      telefonoFinal: '0033',
    });
    // Con el celular nuevo, su sesión vieja se cierra y entra con el número nuevo.
    expect((await m.como(op, 'GET', 'me')).estado).toBe(401);
    const nueva = await entrarOperador(m, '0414-9990033', PIN_OP);
    expect((await m.como(nueva, 'GET', 'me')).estado).toBe(200);
    // Un celular que ya usa otro panel de Gerente no se acepta.
    expect(
      (
        await m.como(a.cookie, 'PATCH', `operations/${opId}`, {
          telefono: a.telefono,
          pin: PIN_PRUEBA,
        })
      ).estado,
    ).toBe(409);
    // Olvidó su PIN: el Gerente lo reinicia sin llamar a Divoox; entra y crea uno nuevo.
    expect(
      (await m.como(a.cookie, 'PATCH', `operations/${opId}`, { nuevoPin: true, pin: PIN_PRUEBA }))
        .estado,
    ).toBe(200);
    expect((await m.como(nueva, 'GET', 'me')).estado).toBe(401);
    const sinPin = await entrarOperador(m, '0414-9990033');
    expect((await m.como(sinPin, 'POST', 'pin', { pin: '1593' })).estado).toBe(200);
    const anotado = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM agente_acciones WHERE agente_id = ? AND accion = 'operaciones_cambio'",
    )
      .bind(a.id)
      .first<{ n: number }>();
    expect(anotado?.n).toBeGreaterThanOrEqual(2);
  });

  it('el Gerente ve su conexión, su dinero por día y por semana, y todo lo que hizo; él no ve lo de nadie', async () => {
    const { m, a, c, op, opId } = await listo();
    // Entró: está conectado ahora.
    const lista = await m.como(a.cookie, 'GET', 'operations');
    expect(lista.datos.personas[0]).toMatchObject({ conectado: true });
    expect(lista.datos.personas[0].ultimaVez).toBeTruthy();
    await m.como(op, 'POST', 'drivers/find', { telefono: c.telefono });
    expect(
      (
        await m.como(op, 'POST', 'sales', {
          conductorId: c.id,
          monto: 6_000,
          idem: 'ficha-op-0001',
          pin: PIN_OP,
        })
      ).estado,
    ).toBe(201);
    expect(
      (
        await m.como(a.cookie, 'POST', `operations/${opId}/cash`, {
          tipo: 'entrega',
          monto: 2_500,
          pin: PIN_PRUEBA,
        })
      ).estado,
    ).toBe(200);
    expect((await m.como(op, 'POST', 'logout')).estado).toBe(200);
    const ficha = await m.como(a.cookie, 'GET', `operations/${opId}`);
    expect(ficha.estado, JSON.stringify(ficha.datos)).toBe(200);
    expect(ficha.datos.persona).toMatchObject({ id: opId, nombre: 'Carlos Ramírez' });
    expect(ficha.datos.conexion.conectado).toBe(false);
    expect(ficha.datos.dinero).toMatchObject({
      efectivoEnMano: 3_500,
      leDebe: 3_500,
      hoy: { vendido: 6_000, entregado: 2_500 },
      semana: { vendido: 6_000, entregado: 2_500 },
    });
    expect(ficha.datos.dias).toHaveLength(7);
    const hoy = ficha.datos.dias[0];
    expect(hoy.dinero.vendido).toBe(6_000);
    expect(hoy.conexiones[0]).toMatchObject({ motivo: 'salio', abierta: false });
    expect(hoy.conexiones[0].entrada).toBeTruthy();
    expect(hoy.conexiones[0].salida).toBeTruthy();
    // Actividad: todo lo que hizo, firmado, y filtrable por persona.
    const act = await m.como(a.cookie, 'GET', `operations/activity?operador=${opId}`);
    expect(act.estado).toBe(200);
    const tipos = (act.datos.actividad as { tipo: string; quien: string }[]).map((x) => x.tipo);
    expect(tipos).toEqual(expect.arrayContaining(['venta', 'entrega']));
    expect(act.datos.actividad[0].quien).toBe('Carlos R.');
    expect(act.datos.personas).toEqual([{ id: opId, nombreCorto: 'Carlos R.' }]);
    expect((await m.como(a.cookie, 'GET', 'operations/no-existe')).estado).toBe(404);
    expect((await m.como(a.cookie, 'GET', 'operations/activity?operador=no-existe')).estado).toBe(
      404,
    );
  });
});
