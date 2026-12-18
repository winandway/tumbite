import { expect } from 'vitest';
import { olvidarSesionesMudadas } from '../celdas';
import { pasoDeMudanza } from '../mudanza';
import { olvidarFormaDeTablas } from '../mudanzaCuenta';
import { mundo } from './ayuda';
import { crearBasePruebas } from './d1';
import { conductorListoEn } from './motoVe';

/**
 * C-EQUIPO-EN-LA-BASE-DE-LA-CUENTA y C-COLAS-DE-TODOS-LOS-ESTADOS — el escenario de Carabobo: dos ciudades
 * (Valencia y Puerto Cabello), una clienta (Ana) con una deuda y un ticket, y un conductor listo en
 * Valencia. `mudar()` muda Carabobo a su propia base y la enciende, como en producción.
 */
export const VALENCIA = { lat: 10.162, lng: -68.0077, direccion: 'Plaza Bolívar de Valencia' };
export const PUERTO = { lat: 10.4731, lng: -68.0125, direccion: 'Malecón de Puerto Cabello' };

export async function carabobo() {
  const CAR = crearBasePruebas(':memory:');
  const m = mundo(
    { DB_VE_CARABOBO: CAR, CELDAS_ENCENDIDAS: '' },
    { host: 'staging.tumbite.com', entrada: true },
  );
  olvidarSesionesMudadas();
  olvidarFormaDeTablas();
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.hacerDueno(admin.id);
  for (const [id, nombre, p] of [
    ['VE-CAR-VALENCIA', 'Valencia', VALENCIA],
    ['VE-CAR-PUERTOCABELLO', 'Puerto Cabello', PUERTO],
  ] as const) {
    const r = await m.llamar(
      'POST',
      '/datos/admin/viajes/ciudades',
      {
        servicio: 'moto',
        zona: { id, nombre, lat: p.lat, lng: p.lng, radioKm: 15, zonaHoraria: 'America/Caracas' },
        motivo: 'Ciudades de pruebas del equipo',
      },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBeLessThan(300);
  }
  const ana = await m.cuenta('cliente', 'Ana de Carabobo');
  await m.DB.prepare(
    "UPDATE usuarios SET zona_id = 'VE-CAR-VALENCIA', correo_confirmado_en = NULL WHERE id = ?",
  )
    .bind(ana.id)
    .run();
  const valencia = await conductorListoEn(
    { m, admin, cliente: ana },
    { zonaId: 'VE-CAR-VALENCIA', origen: VALENCIA, saldo: 300, nombre: 'Conductor Valencia' },
  );
  // Lo de Ana que el equipo atiende: una deuda de una cancelación y un ticket.
  await m.DB.batch([
    m.DB.prepare(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general)
       VALUES ('op-cancelada', 'moto', 'viaje_pasajero', ?, 'VE-CAR-VALENCIA', 'cancelada')`,
    ).bind(ana.id),
    m.DB.prepare(
      `INSERT INTO deudas_pasajero (id, cliente_id, operacion_id, motivo, monto, moneda)
       VALUES ('d-car', ?, 'op-cancelada', 'cancelacion', 100, 'USD')`,
    ).bind(ana.id),
    m.DB.prepare(
      `INSERT INTO tickets (id, codigo, tipo, nombre, correo, pais, ciudad, idioma, asunto, datos_json, usuario_id, zona_id)
       VALUES ('t-car', 'tcar0001', 'soporte', 'Ana de Carabobo', 'ana@prueba.invalid', 'VE', 'Valencia', 'es',
               'No me llega el código', '{}', ?, 'VE-CAR-VALENCIA')`,
    ).bind(ana.id),
  ]);
  // Carabobo se muda a su base y se enciende.
  const mudar = async () => {
    for (const paso of ['plan', 'copiar', 'verificar', 'directorio', 'sesiones', 'quitar'] as const)
      for (let i = 0; i < 50; i++) {
        const a = await pasoDeMudanza(
          { central: m.DB, celda: CAR },
          m.extra.BUCKET as R2Bucket,
          'VE-CAR',
          'ida',
          paso,
        );
        if (paso === 'verificar' && a.hecho) expect(a.diferencias).toEqual({});
        if (a.hecho) break;
      }
    (m.extra as Record<string, unknown>).CELDAS_ENCENDIDAS = 'VE-CAR';
    olvidarSesionesMudadas();
  };
  return { m, CAR, admin, ana, valencia, mudar };
}
