import { expect } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { saldoLibro } from '../internacional/libro';
import { olvidarQuienLoTome } from '../servicioSinOferta';
import { mundo } from './ayuda';
import { type EscenarioVe, abrirCaracas, conductorListoVe } from './motoVe';

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. La escena de las pruebas de Camiones: Caracas de pruebas con el
 * servicio, un cliente, el equipo y los camioneros aprobados que haga falta.
 */
/** El nombre de la ciudad en estas pruebas: sin «(pruebas)», para que sea una ciudad de verdad. */
export const CARACAS = 'Caracas';
export const MANANA = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
export const AYER = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
export const CARGA = {
  zonaId: CCS.id,
  queLleva: 'Veinte sacos de cemento y una mezcladora',
  recoger: 'Ferretería del centro, Caracas',
  entregar: 'Obra en La Guaira',
  dia: MANANA,
};
export const CELULAR_CLIENTE = '+584125550101';
export const CELULAR_CAMION = '+584245550102';

export async function escena(
  opciones: { sms?: boolean; correo?: boolean; llamadas?: boolean; rutas?: boolean } = {},
) {
  const m = mundo(
    opciones.sms
      ? {
          TWILIO_ACCOUNT_SID: 'AC_prueba',
          TWILIO_AUTH_TOKEN: 'token_prueba_largo',
          TWILIO_FROM: '+18665550100',
          SMS_PREFIJOS: '+1,+58',
          YAD_TOKEN: 'tok_prueba',
        }
      : opciones.correo
        ? { YAD_TOKEN: 'tok_prueba' }
        : opciones.llamadas
          ? {
              LIVEKIT_URL: 'wss://ejemplo.livekit.cloud',
              LIVEKIT_API_KEY: 'llave',
              LIVEKIT_API_SECRET: 'x'.repeat(32),
            }
          : opciones.rutas
            ? { GOOGLE_ROUTES_KEY: 'llave-de-prueba' }
            : {},
    { host: 'staging.tumbite.com' },
  );
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.hacerDueno(admin.id);
  const cliente = await m.cuenta('cliente', 'Paula Contratante Pérez');
  await m.DB.prepare('UPDATE usuarios SET telefono = ? WHERE id = ?')
    .bind(CELULAR_CLIENTE, cliente.id)
    .run();
  const e: EscenarioVe = { m, admin, cliente };
  expect((await abrirCaracas(e)).estado).toBeLessThan(300);
  // C-CAMIONES-DOS-LADOS: aquí Caracas hace de ciudad de verdad, con clientes y camioneros reales. Con su nombre
  // de ciudad de pruebas, un cliente sin zona no la vería.
  await m.DB.prepare('UPDATE zonas SET nombre = ? WHERE id = ?').bind(CARACAS, CCS.id).run();
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, cliente.token);
  const encender = async () => {
    const r = await equipo('PUT', `/datos/admin/camiones/zonas/${CCS.id}`, { activo: true });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    olvidarQuienLoTome(m.DB);
  };
  /** Un conductor de Caracas con su camión aprobado por el equipo. */
  const camionero = async (
    nombre: string,
    saldo = 2_000,
    carroceria = 'camion_350',
    aprobado = true,
  ) => {
    const c = await conductorListoVe(e, saldo, nombre);
    const v = await c.yo('POST', '/datos/conductor/vehiculos', {
      tipo: 'carro',
      marca: 'Ford',
      modelo: 'F-350',
      anio: 2016,
      color: 'Blanco',
      placa: `A${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}B`,
      plazas: 2,
      carroceria,
    });
    expect(v.estado, JSON.stringify(v.datos)).toBe(201);
    const camion = v.datos.id as string;
    await m.DB.prepare("UPDATE vehiculos SET estado = 'en_revision' WHERE id = ?")
      .bind(camion)
      .run();
    if (!aprobado) return { ...c, camion, id: c.rep.id };
    for (const tipo of ['registro', 'seguro'])
      await m.DB.prepare(
        "INSERT OR REPLACE INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES (?, ?, ?, 'doc', 'aprobado')",
      )
        .bind(`c-${tipo}-${camion}`, camion, tipo)
        .run();
    await m.DB.prepare("UPDATE vehiculos SET estado = 'aprobado' WHERE id = ?").bind(camion).run();
    return { ...c, camion, id: c.rep.id };
  };
  /** La comisión de la ciudad: 15 % del saldo prepago (la carga el equipo, con su revisión legal). */
  const comision = async (pb = 1500) => {
    const r = await equipo('POST', '/datos/admin/finanzas/politicas', {
      nombre: 'Comisión de Camiones de prueba',
      servicio: 'car',
      tipoCuenta: 'conductor',
      pais: 'VE',
      ciudad: CCS.id,
      modalidad: 'prepago',
      moneda: 'USD',
      regla: { tipo: 'porcentaje', pb },
      prioridad: 50,
      motivo: 'Orden de prueba',
      revisionLegalAprobada: true,
      revisionLegalNota: 'Revisión legal de prueba',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  };
  const publicar = async (extra: object = {}) => {
    const r = await yo('POST', '/datos/camiones/cargas', { ...CARGA, ...extra });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    return r.datos.id as string;
  };
  const saldo = (id: string) => saldoLibro(m.DB, id, 'prepago', 'VE', 'USD');
  return { m, admin, cliente, e, equipo, yo, encender, camionero, comision, publicar, saldo };
}

export type Escena = Awaited<ReturnType<typeof escena>>;
export type Camionero = Awaited<ReturnType<Escena['camionero']>>;

/** Hasta el acuerdo aceptado: carga publicada, precio contestado, tarjeta enviada y aceptada. */
export async function contratar(s: Escena, c: Camionero, precio = 4_000) {
  const carga = await s.publicar();
  expect(
    (await c.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, { precio })).estado,
  ).toBe(200);
  const p = await c.yo('POST', `/datos/conductor/camiones/cargas/${carga}/acuerdo`, {
    queLleva: CARGA.queLleva,
    recoger: CARGA.recoger,
    entregar: CARGA.entregar,
    dia: MANANA,
    precio,
  });
  expect(p.estado, JSON.stringify(p.datos)).toBe(201);
  const acuerdo = p.datos.acuerdo.id as string;
  const a = await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/aceptar`);
  expect(a.estado, JSON.stringify(a.datos)).toBe(200);
  return { carga, acuerdo };
}

export const paso = (c: Camionero, acuerdo: string, nombre: string) =>
  c.yo('POST', `/datos/conductor/camiones/acuerdos/${acuerdo}/${nombre}`);
