import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { abrirZonasDeConductores } from './zonasAutomaticas';
import { heredarResponsablesPanico } from './panicoZona';
import {
  MARCA_VALENCIA_MARACAY,
  borrarCopiasDePanico,
  repararValenciaMaracay,
} from './reparacionValenciaMaracay';
import { claveExigePanico, zonaRecibeConductores } from './zonaRecibeConductores';
import { PREFIJO_ESPERA_PEDIDA } from './esperaPedida';
import { conductorDeMoto } from './pruebas/conductorMoto';

/**
 * Valencia y Maracay al día (11 dic 2026, Richard: «lo de Valencia tiene que estar al día»; «ningún
 * número de pánico sin permiso de su dueño») — Venezuela, y las reglas de fondo para todos los países.
 *
 * - C-PANICO-SIN-COPIA: ninguna zona recibe el teléfono de pánico de otra (Valencia tenía el de un
 *   Gerente de El Vigía); sin responsable propio, el pánico va al equipo central.
 * - C-ZONA-DENTRO-DE-OTRA: un conductor que espera su ciudad no abre una zona dentro de otra ni entra
 *   por el nombre a la que todavía no recibe conductores.
 * - La zona que se abre sola sí recibe Moto y Carro de su ciudad fuente (quedaban «próximamente»).
 * - La reparación única: Valencia y Maracay reciben conductores sin número copiado.
 */
type M = ReturnType<typeof mundo>;
const MARACAY = 'VE-ARA-MARACAY';
const VALENCIA = 'VE-CAR-VALENCIA';

async function preparar() {
  const m = mundo();
  // La primera petición pone al día el esquema.
  await m.cuenta('admin', 'Soporte Divoox');
  return m;
}

async function zona(m: M, id: string, nombre: string, lat: number, lng: number, extra = '') {
  await m.DB.prepare(
    `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES (?, ?, 'VE', 'USD', 'America/Caracas', ?, ?, 30, 1)`,
  )
    .bind(id, nombre, lat, lng)
    .run();
  if (extra) await m.DB.prepare(extra).bind(id).run();
}

const exigePanico = (m: M, id: string) =>
  m.DB.prepare("INSERT OR REPLACE INTO config (clave, valor) VALUES (?, '1')")
    .bind(claveExigePanico(id))
    .run();

async function conductorEsperando(m: M, ciudad: string, lat: number, lng: number) {
  const rep = await m.cuenta('repartidor', `Conductor ${ciudad}`);
  await m.DB.prepare(
    `UPDATE usuarios SET lugar_pais = 'VE', lugar_ciudad = ?, lugar_estado = 'D', lugar_lat = ?, lugar_lng = ?,
            lugar_espera = 1, zona_id = NULL WHERE id = ?`,
  )
    .bind(ciudad, lat, lng, rep.id)
    .run();
  return rep;
}

const zonaDe = async (m: M, id: string) =>
  (
    await m.DB.prepare('SELECT zona_id FROM usuarios WHERE id = ?')
      .bind(id)
      .first<{ zona_id: string | null }>()
  )?.zona_id ?? null;

const cuantasZonas = async (m: M) =>
  Number((await m.DB.prepare('SELECT COUNT(*) AS n FROM zonas').first<{ n: number }>())?.n ?? 0);

describe('C-ZONA-DENTRO-DE-OTRA · quien espera su ciudad no abre una zona dentro de otra', () => {
  it('sin teléfono de pánico donde se exige: no se crea zona ni entra; al recibir conductores, entra a la suya', async () => {
    const m = await preparar();
    await zona(m, MARACAY, 'Maracay', 10.2494, -67.5933);
    await exigePanico(m, MARACAY);
    const antes = await cuantasZonas(m);
    // Turmero queda dentro del círculo de Maracay.
    const c = await conductorEsperando(m, 'Turmero', 10.2283, -67.4747);
    const r1 = await abrirZonasDeConductores(m.DB);
    expect(r1.creadas).toEqual([]);
    expect(await cuantasZonas(m)).toBe(antes);
    expect(await zonaDe(m, c.id)).toBeNull();
    // La zona ya recibe conductores (sin la marca): entra a Maracay, sin crear «Turmero».
    await m.DB.prepare('DELETE FROM config WHERE clave = ?').bind(claveExigePanico(MARACAY)).run();
    const r2 = await abrirZonasDeConductores(m.DB);
    expect(r2.creadas).toEqual([]);
    expect(await zonaDe(m, c.id)).toBe(MARACAY);
  });

  it('por el nombre tampoco entra a una zona que todavía no recibe conductores', async () => {
    const m = await preparar();
    await zona(m, MARACAY, 'Maracay', 10.2494, -67.5933);
    await exigePanico(m, MARACAY);
    // El punto de su ciudad quedó fuera del círculo, pero se llama igual que la zona.
    const c = await conductorEsperando(m, 'Maracay', 10.9, -67.0);
    await abrirZonasDeConductores(m.DB);
    expect(await zonaDe(m, c.id)).toBeNull();
    expect(await zonaRecibeConductores(m.DB, MARACAY)).toBe(false);
  });
});

describe('C-ZONA-SE-ABRE-SOLA · la zona nueva recibe Moto y Carro de su ciudad fuente', () => {
  it('lo disponible en la ciudad más cercana queda disponible en la nueva', async () => {
    const m = await preparar();
    for (const s of ['moto', 'carro', 'comida'])
      await m.DB.prepare(
        'INSERT OR IGNORE INTO servicios_implementados (servicio_id, contrato) VALUES (?, 1)',
      )
        .bind(s)
        .run();
    await zona(m, VALENCIA, 'Valencia', 10.1828, -68.0033);
    for (const s of ['moto', 'carro'])
      await m.DB.prepare(
        `INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES (?, ?, 'disponible')
         ON CONFLICT(servicio_id, zona_id) DO UPDATE SET estado = 'disponible'`,
      )
        .bind(s, VALENCIA)
        .run();
    await m.DB.prepare(
      `INSERT INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo, espera_gratis_s,
         por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento, tope_dinamico_pb, redondeo)
       VALUES ('t-moto', 'moto', ?, 'USD', 50, 22, 3, 100, 180, 5, 120, 50, 75, 10000, 1)`,
    )
      .bind(VALENCIA)
      .run();
    // Puerto Cabello: fuera del círculo de Valencia (50 km), sin zona.
    await conductorEsperando(m, 'Puerto Cabello', 10.4731, -68.0125);
    const { creadas } = await abrirZonasDeConductores(m.DB);
    expect(creadas.map((z) => z.nombre)).toEqual(['Puerto Cabello']);
    const { results } = await m.DB.prepare(
      "SELECT servicio_id, estado FROM servicios_zona WHERE zona_id = ? AND servicio_id IN ('moto', 'carro') ORDER BY servicio_id",
    )
      .bind(creadas[0]!.id)
      .all<{ servicio_id: string; estado: string }>();
    expect(results).toEqual([
      { servicio_id: 'carro', estado: 'disponible' },
      { servicio_id: 'moto', estado: 'disponible' },
    ]);
  });
});

describe('C-PANICO-SIN-COPIA · ningún número de pánico sin permiso de su dueño', () => {
  it('la zona sin responsable no recibe el de otra ciudad, ni al abrirse sola', async () => {
    const m = await preparar();
    await zona(
      m,
      'VE-MER-ELVIGIA',
      'El Vigía',
      8.6219,
      -71.6506,
      "UPDATE zonas SET responsable_nombre = 'Gerente El Vigía', responsable_telefono = '+584121112233' WHERE id = ?",
    );
    await zona(m, VALENCIA, 'Valencia', 10.1828, -68.0033);
    // Un conductor real en Valencia: con él, la copia vieja le ponía el número de El Vigía.
    const real = await conductorDeMoto(m, { lat: 10.18, lng: -68.0 }, VALENCIA);
    await m.DB.prepare('UPDATE usuarios SET correo = ? WHERE id = ?')
      .bind(`real.${real.id.slice(0, 8)}@gmail.com`, real.id)
      .run();
    expect(await heredarResponsablesPanico(m.DB)).toEqual([]);
    expect(await heredarResponsablesPanico(m.DB, VALENCIA)).toEqual([]);
    await conductorEsperando(m, 'Puerto Cabello', 10.4731, -68.0125);
    const { creadas } = await abrirZonasDeConductores(m.DB);
    const { results } = await m.DB.prepare(
      'SELECT id, responsable_telefono AS t, responsable_heredado_de AS h FROM zonas WHERE id IN (?, ?)',
    )
      .bind(VALENCIA, creadas[0]!.id)
      .all<{ id: string; t: string | null; h: string | null }>();
    for (const z of results) {
      expect(z.t ?? '').toBe('');
      expect(z.h ?? '').toBe('');
    }
  });
});

describe('C-PANICO-SIN-COPIA · reparación única de Valencia y Maracay', () => {
  it('borra solo el número copiado, abre las dos a conductores y pide pasar a los que esperan, una vez', async () => {
    const m = await preparar();
    await zona(
      m,
      VALENCIA,
      'Valencia',
      10.1828,
      -68.0033,
      "UPDATE zonas SET responsable_telefono = '+584121112233', responsable_heredado_de = 'VE-CAJASECA' WHERE id = ?",
    );
    // Maracay con un número puesto a mano por el equipo: ese no se toca.
    await zona(
      m,
      MARACAY,
      'Maracay',
      10.2494,
      -67.5933,
      "UPDATE zonas SET responsable_telefono = '+584149998877' WHERE id = ?",
    );
    await exigePanico(m, VALENCIA);
    await exigePanico(m, MARACAY);
    expect(await repararValenciaMaracay(m.DB)).toBe(true);
    const v = await m.DB.prepare(
      'SELECT responsable_telefono AS t, responsable_heredado_de AS h FROM zonas WHERE id = ?',
    )
      .bind(VALENCIA)
      .first<{ t: string; h: string }>();
    expect(v).toEqual({ t: '', h: '' });
    const mc = await m.DB.prepare('SELECT responsable_telefono AS t FROM zonas WHERE id = ?')
      .bind(MARACAY)
      .first<{ t: string }>();
    expect(mc?.t).toBe('+584149998877');
    expect(await zonaRecibeConductores(m.DB, VALENCIA)).toBe(true);
    expect(await zonaRecibeConductores(m.DB, MARACAY)).toBe(true);
    for (const z of [VALENCIA, MARACAY])
      expect(
        await m.DB.prepare('SELECT valor FROM config WHERE clave = ?')
          .bind(`${PREFIJO_ESPERA_PEDIDA}${z}`)
          .first(),
      ).toEqual({ valor: '' });
    expect(
      await m.DB.prepare('SELECT valor FROM config WHERE clave = ?')
        .bind(MARCA_VALENCIA_MARACAY)
        .first(),
    ).toEqual({ valor: '1' });
    // La segunda vez no hace nada: el equipo puede volver a poner la marca o un número.
    await exigePanico(m, VALENCIA);
    expect(await repararValenciaMaracay(m.DB)).toBe(false);
    expect(await zonaRecibeConductores(m.DB, VALENCIA)).toBe(false);
  });
});

describe('C-PANICO-SIN-COPIA · reparación única de todas las zonas', () => {
  it('borra toda copia de otra ciudad, nunca un número puesto a mano, y no deja sin conductores a quien exige pánico', async () => {
    const m = await preparar();
    const copia = (de: string) =>
      `UPDATE zonas SET responsable_nombre = 'Gerente Ejemplo', responsable_telefono = '+584121112233', responsable_heredado_de = '${de}' WHERE id = ?`;
    await zona(m, 'VE-EJ-GUACARA', 'Guacara', 10.23, -67.88, copia(VALENCIA));
    await zona(m, 'VE-EJ-GUASIPATI', 'Guasipati', 7.47, -61.9, copia('VE-BOL-GUAYANA'));
    await zona(
      m,
      'VE-EJ-PROPIA',
      'Propia',
      9.0,
      -70.0,
      "UPDATE zonas SET responsable_telefono = '+584149998877' WHERE id = ?",
    );
    await zona(m, 'VE-EJ-EXIGE', 'Exige', 8.5, -71.0, copia(VALENCIA));
    await exigePanico(m, 'VE-EJ-EXIGE');
    expect(await borrarCopiasDePanico(m.DB)).toBe(2);
    const tel = async (id: string) =>
      await m.DB.prepare(
        'SELECT responsable_telefono AS t, responsable_heredado_de AS h FROM zonas WHERE id = ?',
      )
        .bind(id)
        .first<{ t: string; h: string }>();
    expect(await tel('VE-EJ-GUACARA')).toEqual({ t: '', h: '' });
    expect(await tel('VE-EJ-GUASIPATI')).toEqual({ t: '', h: '' });
    expect((await tel('VE-EJ-PROPIA'))?.t).toBe('+584149998877');
    expect(await zonaRecibeConductores(m.DB, 'VE-EJ-EXIGE')).toBe(true);
    // Una sola vez.
    await zona(m, 'VE-EJ-OTRA', 'Otra', 8.0, -66.0, copia(VALENCIA));
    expect(await borrarCopiasDePanico(m.DB)).toBe(-1);
  });
});
