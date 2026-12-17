import { afterEach, describe, expect, it } from 'vitest';
import {
  CARROCERIAS,
  TIPOS_FLOTA,
  camionesSonDeCarga,
  carroceriasDeGrupo,
  grupoFlota,
} from '@tumbite/compartido';
import { contarFilas } from '../presupuestoFilas';
import { mundo } from '../pruebas/ayuda';
import { medidorDeLecturas, sembrarVolumen } from '../pruebas/lecturas';
import { olvidarSegundoFactor } from '../segundoFactor';
import { olvidarAnotadosRecientes } from '../accesoInterno';
import { leerZonaLugar } from '../flotaVerificaciones';

/**
 * C-VERIFICACIONES-FLOTA (12 dic 2026, Richard por Gerencia) — todos los países. La franja de flota de
 * Verificaciones: por grupo, cuántos vehículos aprobados hay y cuántos conductores están conectados;
 * sigue a los filtros de lugar y de cuentas, y al alcance de quien mira; tocar una ficha filtra la
 * lista; mirar no escribe.
 */
type Mundo = ReturnType<typeof mundo>;

afterEach(() => {
  olvidarSegundoFactor();
  olvidarAnotadosRecientes();
});

const GUAYANA = 'VE-BOL-GUAYANA';
const VIGIA = 'VE-MER-ELVIGIA';
const NORTE = 'US-ZZ-NORTE';

async function zonas(m: Mundo) {
  for (const [id, nombre, pais] of [
    [GUAYANA, 'Ciudad Guayana', 'VE'],
    [VIGIA, 'El Vigía', 'VE'],
    [NORTE, 'Ciudad Norte', 'US'],
  ])
    await m.DB.prepare(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES (?, ?, ?, 'USD', 'America/Caracas', 8, -62, 20, 1)`,
    )
      .bind(id, nombre, pais)
      .run();
}

type Vehiculo = { tipo: string; carroceria?: string; estado?: string };
type Persona = {
  nombre: string;
  zona?: string;
  vehiculos: Vehiculo[];
  /** Conectado con el vehículo de esa posición como activo. */
  conectadoCon?: number;
  prueba?: boolean;
  kyc?: 'pendiente' | 'aprobado';
};

let serie = 0;
async function conductor(m: Mundo, p: Persona) {
  const c = await m.cuenta('repartidor', p.nombre);
  const zona = p.zona ?? GUAYANA;
  const ids = p.vehiculos.map(() => `veh-flota-${++serie}`);
  await m.DB.batch([
    m.DB.prepare('UPDATE usuarios SET zona_id = ?, es_prueba = ? WHERE id = ?').bind(
      zona,
      p.prueba ? 1 : 0,
      c.id,
    ),
    m.DB.prepare(
      `INSERT INTO repartidores (usuario_id, zona_id, ciudad_elegida_en) VALUES (?, ?, datetime('now'))
       ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id, ciudad_elegida_en = excluded.ciudad_elegida_en`,
    ).bind(c.id, zona),
    m.DB.prepare(
      `INSERT OR REPLACE INTO kyc (usuario_id, estado, doc_tipo, enviado_en, revisado_en)
       VALUES (?, ?, 'identificacion', datetime('now', '-1 hours'), datetime('now'))`,
    ).bind(c.id, p.kyc ?? 'aprobado'),
    ...p.vehiculos.map((v, i) =>
      m.DB.prepare(
        `INSERT INTO vehiculos (id, conductor_id, tipo, carroceria, placa, placa_estado, anio, estado)
         VALUES (?, ?, ?, ?, ?, 'VE', 2022, ?)`,
      ).bind(
        ids.at(i),
        c.id,
        v.tipo,
        v.carroceria ?? 'auto',
        `EJ${String(1000 + serie - i)}`,
        v.estado ?? 'aprobado',
      ),
    ),
  ]);
  if (p.conectadoCon !== undefined)
    await m.DB.prepare(
      'UPDATE repartidores SET vehiculo_activo_id = ?, conectado = 1 WHERE usuario_id = ?',
    )
      .bind(ids.at(p.conectadoCon), c.id)
      .run();
  return c;
}

type Grupo = { grupo: string; vehiculos: number; conectados: number };
const flota = (m: Mundo, token: string, q = '') =>
  m.llamar('GET', `/datos/admin/kyc/flota${q ? `?${q}` : ''}`, undefined, token);
const deGrupo = (r: { datos: { grupos: Grupo[] } }, g: string) =>
  r.datos.grupos.find((x) => x.grupo === g);
const bandeja = (m: Mundo, token: string, q = '') =>
  m.llamar('GET', `/datos/admin/kyc?${q}`, undefined, token);
const nombres = (r: { datos: { solicitudes: { nombre: string }[] } }) =>
  r.datos.solicitudes.map((s) => s.nombre).sort();

async function preparar() {
  const m = mundo();
  await zonas(m);
  const admin = await m.cuenta('admin', 'Soporte Flota');
  // Guayana: 3 motos (1 conectada), 2 autos (1 conectado), 2 camionetas (0), 1 camión (1 conectado).
  await conductor(m, { nombre: 'Ana Moto', vehiculos: [{ tipo: 'moto' }], conectadoCon: 0 });
  await conductor(m, { nombre: 'Beto Scooter', vehiculos: [{ tipo: 'scooter' }] });
  // Dos vehículos: sale en motos y en autos; conectado con el auto (cuenta solo ahí).
  await conductor(m, {
    nombre: 'Caro Dos',
    vehiculos: [{ tipo: 'moto' }, { tipo: 'carro', carroceria: 'auto' }],
    conectadoCon: 1,
  });
  await conductor(m, { nombre: 'Dani Auto', vehiculos: [{ tipo: 'carro' }], kyc: 'pendiente' });
  await conductor(m, {
    nombre: 'Eva Rustico',
    vehiculos: [{ tipo: 'carro', carroceria: 'camioneta' }],
  });
  await conductor(m, {
    nombre: 'Fito Pickup',
    vehiculos: [{ tipo: 'carro', carroceria: 'pickup_doble' }],
  });
  await conductor(m, {
    nombre: 'Gabi Camion',
    vehiculos: [{ tipo: 'carro', carroceria: 'camion_mudanza' }],
    conectadoCon: 0,
  });
  // No cuentan: en revisión, cuenta de prueba, y un conectado cuyo vehículo activo no está aprobado.
  await conductor(m, {
    nombre: 'Hugo Revision',
    vehiculos: [{ tipo: 'moto', estado: 'en_revision' }],
  });
  await conductor(m, {
    nombre: 'Iris Prueba',
    vehiculos: [{ tipo: 'moto' }],
    prueba: true,
    conectadoCon: 0,
  });
  // Otra ciudad del mismo país y otro país.
  await conductor(m, {
    nombre: 'Juan Vigia',
    zona: VIGIA,
    vehiculos: [{ tipo: 'moto' }],
    conectadoCon: 0,
  });
  await conductor(m, { nombre: 'Kate Norte', zona: NORTE, vehiculos: [{ tipo: 'carro' }] });
  return { m, admin };
}

describe('C-VERIFICACIONES-FLOTA · los grupos (puro)', () => {
  it('cada carrocería cae en un grupo, los camiones son de carga y la consulta usa la misma regla', () => {
    for (const c of CARROCERIAS) expect(TIPOS_FLOTA).toContain(grupoFlota('carro', c));
    expect(carroceriasDeGrupo('auto')).toEqual(['auto']);
    expect(carroceriasDeGrupo('camioneta')).toEqual([
      'camioneta',
      'van',
      'pickup',
      'pickup_doble',
      // C-AMBULANCIA: la ambulancia se cuenta con las camionetas en la flota.
      'ambulancia',
    ]);
    expect(carroceriasDeGrupo('camion')).toEqual([
      'camion_350',
      'camion_cerrado',
      'camion_refrigerado',
      'camion_mudanza',
    ]);
    expect(camionesSonDeCarga()).toBe(true);
    expect(grupoFlota('moto')).toBe('moto');
    expect(grupoFlota('scooter')).toBe('moto');
    expect(grupoFlota('carro', null)).toBe('auto');
    expect(grupoFlota('bicicleta')).toBe('otro');
    expect(leerZonaLugar('VE', 'VE-BOL')).toEqual({ pais: 'VE', estado: 'BOL' });
    expect(leerZonaLugar('VE', 'VE-')).toEqual({ pais: 'VE', estado: '' });
    expect(leerZonaLugar("VE' OR 1", '%')).toBeUndefined();
  });
});

describe('C-VERIFICACIONES-FLOTA · la franja', () => {
  it('cuenta vehículos aprobados por grupo y a cada conectado una vez, en su vehículo activo', async () => {
    const { m, admin } = await preparar();
    const r = await flota(m, admin.token, `zona=${GUAYANA}`);
    expect(r.estado).toBe(200);
    expect(r.datos.grupos).toEqual([
      { grupo: 'moto', vehiculos: 3, conectados: 1 },
      // C-MOTOCARGA: su propio grupo, en cero mientras la ciudad no tenga ninguna.
      { grupo: 'motocarga', vehiculos: 0, conectados: 0 },
      // C-MOTOCARRO: también su propio grupo.
      { grupo: 'motocarro', vehiculos: 0, conectados: 0 },
      { grupo: 'auto', vehiculos: 2, conectados: 1 },
      { grupo: 'camioneta', vehiculos: 2, conectados: 0 },
      { grupo: 'camion', vehiculos: 1, conectados: 1 },
    ]);
    // Personas: «Caro Dos» tiene dos vehículos y cuenta una sola vez.
    expect(r.datos.total).toEqual({ conductores: 7, conectados: 3, vehiculos: 8 });
  });

  it('sigue a la ciudad, al país y al estado del selector, y a las cuentas', async () => {
    const { m, admin } = await preparar();
    const todo = await flota(m, admin.token);
    expect(deGrupo(todo, 'moto')).toEqual({ grupo: 'moto', vehiculos: 4, conectados: 2 });
    expect(deGrupo(todo, 'auto')?.vehiculos).toBe(3);
    const vigia = await flota(m, admin.token, `zona=${VIGIA}`);
    expect(vigia.datos.total).toEqual({ conductores: 1, conectados: 1, vehiculos: 1 });
    const pais = await flota(m, admin.token, 'zonaPais=VE');
    expect(pais.datos.total.conductores).toBe(8);
    const estado = await flota(m, admin.token, 'zonaPais=VE&zonaEstado=VE-MER');
    expect(estado.datos.total.conductores).toBe(1);
    const otroPais = await flota(m, admin.token, 'zonaPais=US');
    expect(otroPais.datos.total).toEqual({ conductores: 1, conectados: 0, vehiculos: 1 });
    const prueba = await flota(m, admin.token, `zona=${GUAYANA}&cuentas=prueba`);
    expect(prueba.datos.total).toEqual({ conductores: 1, conectados: 1, vehiculos: 1 });
    // «Otros» (bicicleta y a pie) solo sale si hay alguno.
    expect(deGrupo(todo, 'otro')).toBeUndefined();
    await conductor(m, { nombre: 'Leo Bici', vehiculos: [{ tipo: 'bicicleta' }] });
    expect(deGrupo(await flota(m, admin.token), 'otro')?.vehiculos).toBe(1);
  });

  it('solo el equipo, y quien trabaja en una ciudad ve la franja solo de su ciudad', async () => {
    const { m, admin } = await preparar();
    const rep = await m.cuenta('repartidor', 'Curioso Flota');
    expect((await flota(m, rep.token)).estado).toBe(403);
    const correo = `emp-${Math.random().toString(36).slice(2)}@ejemplo.com`;
    const inv = await m.llamar(
      'POST',
      '/datos/admin/equipo/invitaciones',
      {
        correo,
        nombre: 'Persona Vigia',
        plantillas: ['total'],
        motivo: 'Alta de prueba',
        alcance: { zonas: [VIGIA] },
      },
      admin.token,
    );
    expect(inv.estado, JSON.stringify(inv.datos)).toBe(201);
    const a = await m.llamar('POST', '/datos/equipo-interno/invitacion/aceptar', {
      codigo: new URL(inv.datos.enlace).searchParams.get('code'),
      nombre: 'Persona Vigia',
      clave: 'clave-segura-1',
    });
    const suya = await flota(m, a.datos.token as string);
    expect(suya.estado).toBe(200);
    expect(suya.datos.total).toEqual({ conductores: 1, conectados: 1, vehiculos: 1 });
    // Aunque pida otra ciudad, no ve la flota de afuera.
    const ajena = await flota(m, a.datos.token as string, `zona=${GUAYANA}`);
    expect(ajena.datos.total.conductores).toBe(0);
  });

  it('tocar una ficha filtra la lista: solo quien tiene un vehículo aprobado de ese grupo', async () => {
    const { m, admin } = await preparar();
    const q = (extra: string) => `estado=no_pueden&zona=${GUAYANA}&${extra}`;
    expect(nombres(await bandeja(m, admin.token, q('vehiculo=moto')))).toEqual([
      'Ana Moto',
      'Beto Scooter',
      'Caro Dos',
    ]);
    expect(nombres(await bandeja(m, admin.token, q('vehiculo=camioneta')))).toEqual([
      'Eva Rustico',
      'Fito Pickup',
    ]);
    const camion = await bandeja(m, admin.token, q('vehiculo=camion'));
    expect(nombres(camion)).toEqual(['Gabi Camion']);
    // Los números de las pestañas siguen al filtro.
    expect(camion.datos.totales.no_pueden).toBe(1);
    const autos = await bandeja(m, admin.token, `estado=cuentas_nuevas&vehiculo=auto`);
    expect(nombres(autos)).toEqual(['Dani Auto']);
    // El país y el estado del selector también filtran la lista.
    const merida = await bandeja(m, admin.token, 'estado=no_pueden&zonaPais=VE&zonaEstado=VE-MER');
    expect(nombres(merida)).toEqual(['Juan Vigia']);
    expect(nombres(await bandeja(m, admin.token, 'estado=no_pueden&zonaPais=US'))).toEqual([
      'Kate Norte',
    ]);
  });
});

describe('C-VERIFICACIONES-FLOTA · mirar no escribe y lee poco (con el volumen de un sitio con uso)', () => {
  it('pedir la franja escribe 0 filas y no recorre las tablas de cuentas ni de conductores', async () => {
    let medidor!: ReturnType<typeof medidorDeLecturas>;
    let conteo!: ReturnType<typeof contarFilas>;
    const escrituras: string[] = [];
    const m = mundo(
      {},
      {
        envolver: (db) => {
          medidor = medidorDeLecturas(db);
          conteo = contarFilas(medidor.db);
          return new Proxy(conteo.db, {
            get(t, prop) {
              if (prop === 'prepare')
                return (sql: string) => {
                  if (/^\s*(INSERT|UPDATE|DELETE|REPLACE)/i.test(sql)) escrituras.push(sql);
                  return t.prepare(sql);
                };
              const v = Reflect.get(t, prop, t) as unknown;
              return typeof v === 'function' ? (v as (...x: unknown[]) => unknown).bind(t) : v;
            },
          });
        },
      },
    );
    await sembrarVolumen(m.DB);
    await m.llamar('GET', '/datos/version');
    await zonas(m);
    const admin = await m.cuenta('admin', 'Soporte Lecturas Flota');
    await conductor(m, { nombre: 'Persona Flota', vehiculos: [{ tipo: 'moto' }], conectadoCon: 0 });
    // Una flota con uso: 300 vehículos aprobados de los conductores sembrados.
    await m.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 300)
       INSERT INTO vehiculos (id, conductor_id, tipo, carroceria, placa, placa_estado, anio, estado)
       SELECT 'vol-v-' || i, 'vol-u-' || (4000 + i), CASE WHEN i % 2 THEN 'moto' ELSE 'carro' END,
              CASE WHEN i % 6 = 0 THEN 'camioneta' ELSE 'auto' END, 'VOL' || i, 'FL', 2022, 'aprobado' FROM n`,
    ).run();
    await m.sesionLista(admin.token);
    escrituras.length = 0;
    const antes = { ...conteo.cuenta };
    const medida = await medidor.medir(async () => {
      for (const q of ['', `zona=${GUAYANA}`, 'zonaPais=VE&zonaEstado=VE-BOL', 'cuentas=todas'])
        expect((await flota(m, admin.token, q)).estado).toBe(200);
    });
    expect(escrituras, escrituras.join('\n')).toEqual([]);
    expect(conteo.cuenta.escritas - antes.escritas).toBe(0);
    const deFlota = medida.lecturas.filter((l) => /AS conectados/.test(l.sql));
    expect(deFlota.length).toBe(8);
    for (const l of deFlota) {
      // Ningún recorrido completo de una tabla: baja por el índice de vehículos por estado y llega a
      // la cuenta y a la ficha del conductor por su llave.
      expect(
        l.escaneos.filter((e) => !/ por (vehiculos_revision|sqlite_autoindex_\w+) /.test(e)),
        l.sql,
      ).toEqual([]);
      // 300 vehículos aprobados: los lee una vez, con su cuenta y su ficha (nunca las 5600 cuentas).
      expect(l.filas, l.sql).toBeLessThan(2000);
    }
  });
});
