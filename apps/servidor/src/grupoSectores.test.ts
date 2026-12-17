import { describe, expect, it } from 'vitest';
import { CIUDAD_EL_VIGIA as EVG, horaLocal } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { sembrarTabuladorVigia } from './semillaTabuladorVigia';
import { TABULADOR_EL_VIGIA } from './tabuladorElVigia';
import { SECTORES_LA_BLANCA_17DIC } from './sectoresLaBlanca';

/**
 * C-GRUPO-SECTORES (17 dic 2026, Richard) — Venezuela, El Vigía, Moto. «Caño Seco 1, 2 y 3, La Blanca,
 * 12 de Octubre, Aroa… vendrían siendo lo mismo, 5 por la noche, después de las 9, y 3 por el día.»
 * El equipo carga el grupo de sectores desde el panel (ida y vuelta, día y noche) y el precio rige al
 * instante, en los dos sentidos, sin publicar código.
 */
const AV_15 = { lat: 8.6188899, lng: -71.6491279, direccion: 'Avenida 15, El Vigía, Mérida' };
const CANO_SECO_II = {
  lat: 8.6350337,
  lng: -71.6186862,
  direccion: 'Caño Seco II, La Blanca 5145, Mérida, Venezuela',
};
const CASCO = { lat: 8.6219, lng: -71.6506, radioKm: 4, nombre: 'El Vigía (casco urbano)' };
const GRUPO = 'La Blanca y Caño Seco';
const lugar = (nombre: string) => {
  const d = TABULADOR_EL_VIGIA.find((x) => x.nombre === nombre);
  if (!d) throw new Error(nombre);
  return { lat: d.lat, lng: d.lng, direccion: nombre };
};

function proxima(hora: number): string {
  let t = Math.ceil(Date.now() / 3_600_000) * 3_600_000 + 3_600_000;
  while (horaLocal(new Date(t), EVG.zonaHoraria) !== hora) t += 3_600_000;
  return new Date(t + 10 * 60_000).toISOString();
}

type Ruta = {
  id: string;
  desde: { nombre: string } | null;
  hasta: { nombre: string };
  precio: number;
  precioNoche: number | null;
  grupo: string | null;
};

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero El Vigía');
  const r = await m.llamar(
    'POST',
    '/datos/admin/viajes/ciudades',
    {
      servicio: 'moto',
      zona: {
        id: EVG.id,
        nombre: EVG.nombre,
        lat: EVG.lat,
        lng: EVG.lng,
        radioKm: EVG.radioKm,
        zonaHoraria: EVG.zonaHoraria,
      },
      motivo: 'El Vigía para Moto',
    },
    admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  expect(await sembrarTabuladorVigia(m.DB)).not.toBeNull();
  const cotizar = async (
    origen: { lat: number; lng: number; direccion: string },
    destino: { lat: number; lng: number; direccion: string },
    hora: number,
  ) => {
    const c = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen, destino, tarifaServicio: true, programadoPara: proxima(hora) },
      cliente.token,
    );
    expect(c.estado, JSON.stringify(c.datos)).toBe(201);
    return c.datos.cotizacion as { total: number; precioZona: boolean; lugarZona?: string };
  };
  const grupo = (cuerpo: Record<string, unknown> = {}) =>
    m.llamar(
      'PUT',
      '/datos/admin/viajes/grupo-sectores',
      {
        zona: EVG.id,
        servicio: 'moto',
        grupo: GRUPO,
        desde: CASCO,
        precio: 300,
        precioNoche: 500,
        idaYVuelta: true,
        sectores: SECTORES_LA_BLANCA_17DIC.map((s) => ({
          nombre: s.nombre,
          lat: s.lat,
          lng: s.lng,
          radioKm: s.radioKm,
        })),
        ...cuerpo,
      },
      admin.token,
    );
  const rutas = async () => {
    const l = await m.llamar(
      'GET',
      `/datos/admin/viajes/precios-zona?zona=${EVG.id}&servicio=moto`,
      undefined,
      admin.token,
    );
    expect(l.estado).toBe(200);
    return l.datos.rutas as Ruta[];
  };
  /** Lo que ordenó Richard, por el panel: la hoja tal cual, carreras cortas = la ciudad, y el grupo. */
  const aplicarOrden = async () => {
    const c = await m.llamar(
      'PUT',
      '/datos/admin/viajes/cobro-ciudad',
      { zona: EVG.id, servicio: 'moto', exacto: true, grupoNucleo: 'Carreras cortas' },
      admin.token,
    );
    expect(c.estado, JSON.stringify(c.datos)).toBe(200);
    const g = await grupo();
    expect(g.estado, JSON.stringify(g.datos)).toBe(200);
    return g.datos.resumen as { nuevas: number; cambiadas: number; iguales: number };
  };
  return { m, admin, cliente, cotizar, grupo, rutas, aplicarOrden };
}

describe('C-GRUPO-SECTORES: La Blanca y Caño Seco, 3 $ de día y 5 $ de noche', () => {
  it('Avenida 15 → Caño Seco II: 3 $ de día, 5 $ desde las 9 de la noche y de madrugada, y la vuelta igual', async () => {
    const e = await escenario();
    await e.aplicarOrden();
    for (const [h, total] of [
      [14, 300],
      [20, 300],
      [21, 500],
      [23, 500],
      [1, 500],
      [4, 500],
    ] as const) {
      expect((await e.cotizar(AV_15, CANO_SECO_II, h)).total, `ida a las ${h}`).toBe(total);
      expect((await e.cotizar(CANO_SECO_II, AV_15, h)).total, `vuelta a las ${h}`).toBe(total);
    }
  });

  it('cada sector del grupo cobra lo mismo, ida y vuelta (Aroa I baja de 5 a 3, como dijo Richard)', async () => {
    const e = await escenario();
    await e.aplicarOrden();
    for (const s of SECTORES_LA_BLANCA_17DIC) {
      const p = { lat: s.lat, lng: s.lng, direccion: s.nombre };
      expect((await e.cotizar(AV_15, p, 14)).total, `${s.nombre} de día`).toBe(300);
      expect((await e.cotizar(p, AV_15, 22)).total, `${s.nombre} de noche, de vuelta`).toBe(500);
    }
  });

  it('lo de afuera del grupo no cambia: carreras cortas a 1 $ y Villa los Ángeles a 5 $', async () => {
    const e = await escenario();
    await e.aplicarOrden();
    expect((await e.cotizar(AV_15, lugar('La Páez'), 14)).total).toBe(100);
    expect((await e.cotizar(AV_15, lugar('Villa los Ángeles'), 14)).total).toBe(500);
    expect((await e.cotizar(AV_15, lugar('Palmita'), 14)).total).toBe(700);
  });

  it('carga ida y vuelta por nombre, no duplica, y volver a guardar no escribe nada', async () => {
    const e = await escenario();
    const primera = await e.aplicarOrden();
    expect(primera.nuevas).toBeGreaterThan(0);
    expect(primera.cambiadas).toBeGreaterThan(0);
    const del = (await e.rutas()).filter((r) => r.grupo === GRUPO);
    // Alta Vista ya estaba: su ida y su vuelta pasan al grupo, no se crean otras.
    expect(
      del.filter((r) => r.hasta.nombre === 'Alta Vista' || r.desde?.nombre === 'Alta Vista'),
    ).toHaveLength(2);
    expect(del.every((r) => r.precio === 300 && r.precioNoche === 500)).toBe(true);
    const otra = await e.grupo();
    expect(otra.datos.resumen).toMatchObject({ nuevas: 0, cambiadas: 0 });
    // Cambiar el precio del grupo, al instante, sin mandar los sectores: lo toman todas sus rutas.
    const sube = await e.grupo({ precio: 350, precioNoche: 600, sectores: [] });
    expect(sube.estado).toBe(200);
    expect((await e.cotizar(AV_15, CANO_SECO_II, 14)).total).toBe(350);
    expect((await e.cotizar(CANO_SECO_II, AV_15, 22)).total).toBe(600);
  });

  it('la noche nunca más barata que el día, y solo con permiso de configurar viajes', async () => {
    const e = await escenario();
    const mal = await e.grupo({ precioNoche: 200 });
    expect(mal.estado).toBe(422);
    const sin = await e.m.llamar(
      'PUT',
      '/datos/admin/viajes/grupo-sectores',
      { zona: EVG.id, servicio: 'moto', grupo: GRUPO, desde: CASCO, precio: 300, sectores: [] },
      e.cliente.token,
    );
    expect([401, 403]).toContain(sin.estado);
  });
});
