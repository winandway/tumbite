import { expect, it } from 'vitest';
import { baseDeLaEncuesta } from './encuestasPrecios';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { replicarGlobales } from './replicaGlobal';

/**
 * C-ENCUESTA-DESDE-EL-ESTADO (25 dic 2026) — Venezuela. El Gerente aprueba los precios de su encuesta
 * desde la base de su estado, pero el tabulador es catálogo de todo el país: lo manda la central y la
 * réplica lo copia a cada estado. Escrito solo en el estado, la réplica siguiente lo habría borrado. Y
 * el enlace público de votar entra sin sesión por la central, donde la encuesta no está.
 */
const ZONA = 'US-FL-MIAMI';
const TARIFA = { base: 150, porKm: 60, porMinuto: 12, minimo: 400 };

it('lo que el Gerente aprueba queda en la central y sobrevive a la réplica; el enlace encuentra la encuesta', async () => {
  const central = mundo().DB;
  const m = mundo({ DB_CENTRAL: central }, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const equipo = (metodo: string, ruta: string, cuerpo?: object) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  for (const servicio of ['moto', 'carro']) {
    await equipo('PUT', `/datos/admin/servicios/${servicio}`, { estado: 'disponible' });
    await equipo('PUT', `/datos/admin/servicios/${servicio}/zonas/${ZONA}`, {
      estado: 'disponible',
    });
    await equipo('POST', '/datos/admin/viajes/tarifas', {
      servicio,
      zona: ZONA,
      tarifa: TARIFA,
      motivo: 'Tarifa de prueba',
    });
  }
  const gerente = await m.cuenta('repartidor', 'Gerente Ejemplo');
  await equipo('POST', '/datos/admin/gerentes-zona', { usuarioId: gerente.id, zonaId: ZONA });
  // En la central el Gerente queda como reflejo (así lo deja la mudanza).
  await central
    .prepare(
      "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, 'g@example.invalid', 'Gerente Ejemplo', 'repartidor', '!reflejo')",
    )
    .bind(gerente.id)
    .run();
  const creada = await m.llamar(
    'POST',
    '/datos/gerente-zona/tabulador/encuestas',
    {
      zona: ZONA,
      filas: [
        {
          lugar: 'Sector Encuesta',
          grupo: 'Prueba',
          moto: 500,
          carro: 900,
          lat: 25.79,
          lng: -80.13,
        },
      ],
    },
    gerente.token,
  );
  expect(creada.estado, JSON.stringify(creada.datos)).toBe(201);
  const token = creada.datos.encuesta.token as string;

  // El enlace público entra por la central: la encuesta se encuentra en la base del estado.
  const env = {
    CELDAS_ENCENDIDAS: 'VE-CAR',
    DB: central,
    DB_CENTRAL: central,
    DB_VE_CARABOBO: m.DB,
  } as unknown as Env;
  expect(await baseDeLaEncuesta(env, central, token)).toBe(m.DB);
  expect(await baseDeLaEncuesta(env, central, 'no-existe')).toBe(central);

  const aprob = await m.llamar(
    'POST',
    `/datos/gerente-zona/tabulador/encuestas/${creada.datos.encuesta.id}/aprobar`,
    {},
    gerente.token,
  );
  expect(aprob.estado, JSON.stringify(aprob.datos)).toBe(200);
  const rutas = async (db: D1Database) =>
    (
      await db
        .prepare(
          "SELECT servicio_id, precio FROM rutas_precio_zona WHERE zona_id = ? AND hasta_nombre = 'Sector Encuesta' ORDER BY servicio_id",
        )
        .bind(ZONA)
        .all<{ servicio_id: string; precio: number }>()
    ).results;
  const esperadas = [
    { servicio_id: 'carro', precio: 900 },
    { servicio_id: 'moto', precio: 500 },
  ];
  expect(await rutas(central)).toEqual(esperadas);
  expect(await rutas(m.DB)).toEqual(esperadas);
  // La réplica siguiente no se lo lleva.
  await replicarGlobales(central, m.DB);
  expect(await rutas(m.DB)).toEqual(esperadas);
}, 120_000);
