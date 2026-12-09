import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { leerImportacionCiudades } from '@tumbite/compartido';
import { sha256 } from '../cripto';
import { mundo } from '../pruebas/ayuda';
import { COOKIE_AGENTE } from './agentes';

/**
 * C-CIUDADES-MUNICIPIOS (8 dic 2026, orden de Richard: abrir Aragua con Maracay a la cabeza y después
 * Carabobo) — Venezuela. El catálogo de ciudades nace con la lista de Aragua (zona de Maracay), se carga
 * con un JSON sin tocar código, cuenta la penetración por municipio (clientes, conductores y comercios,
 * verificados y pendientes), filtra Verificaciones por ciudad y el Gerente de Zona ve solo lo suyo.
 */
const ENV = { ADMIN_CORREOS: 'jefe@ejemplo.com', ADMIN_SEMILLA: 'semilla-de-prueba-larga-123456' };

type M = ReturnType<typeof mundo>;

async function vivirEn(
  m: M,
  id: string,
  lugar: { estado: string; municipio: string; ciudad: string },
  extra = '',
) {
  await m.DB.prepare(
    `UPDATE usuarios SET lugar_pais = 'VE', lugar_estado = ?, lugar_municipio = ?, lugar_ciudad = ?,
       lugar_id = ?, lugar_en = datetime('now')${extra} WHERE id = ?`,
  )
    .bind(lugar.estado, lugar.municipio, lugar.ciudad, `gn:${lugar.ciudad}`, id)
    .run();
}

async function armar() {
  const m = mundo(ENV);
  const admin = await m.cuenta('admin');
  // Maracay (Girardot): dos clientes; uno es de prueba y no cuenta.
  const c1 = await m.cuenta('cliente', 'Ana Pérez');
  const c2 = await m.cuenta('cliente', 'Luis Prueba');
  await vivirEn(m, c1.id, { estado: 'D', municipio: 'Girardot', ciudad: 'Maracay' });
  await vivirEn(
    m,
    c2.id,
    { estado: 'D', municipio: 'Girardot', ciudad: 'Maracay' },
    ', es_prueba = 1',
  );
  // El Consejo: GeoNames dice «José Rafael Revenga», la lista de Richard dice «Revenga».
  const d1 = await m.cuenta('repartidor', 'Carlos Rojas');
  await vivirEn(m, d1.id, { estado: 'D', municipio: 'José Rafael Revenga', ciudad: 'El Consejo' });
  await m.DB.prepare(
    "INSERT INTO kyc (usuario_id, estado, enviado_en, revisado_en) VALUES (?, 'aprobado', datetime('now'), datetime('now'))",
  )
    .bind(d1.id)
    .run();
  // Un pueblo de Urdaneta que no es Barbacoas también cuenta en Barbacoas (la única de su municipio).
  const d2 = await m.cuenta('repartidor', 'María Gómez');
  await vivirEn(m, d2.id, { estado: 'D', municipio: 'Urdaneta', ciudad: 'Taguay' });
  const r1 = await m.cuenta('restaurante', 'Pizzería Sol');
  await vivirEn(m, r1.id, { estado: 'D', municipio: 'Urdaneta', ciudad: 'Barbacoas' });
  return { m, admin, c1, d1, d2, r1 };
}

const filaDe = (datos: { ciudades: { ciudad: string }[] }, ciudad: string) =>
  datos.ciudades.find((x) => x.ciudad === ciudad) as Record<string, unknown> | undefined;

describe('C-CIUDADES-MUNICIPIOS: el catálogo de ciudades y su penetración', () => {
  it('nace con las 18 ciudades de Aragua en la zona de Maracay, Maracay primero', async () => {
    const { m, admin } = await armar();
    const r = await m.llamar(
      'GET',
      '/datos/admin/ciudades-catalogo?estado=D',
      undefined,
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.ciudades).toHaveLength(18);
    expect(r.datos.ciudades[0]).toMatchObject({
      ciudad: 'Maracay',
      municipio: 'Girardot',
      estado: 'Aragua',
      habitantes: 475000,
      prioridad: 1,
      zonaId: 'VE-ARA-MARACAY',
    });
    expect(new Set(r.datos.ciudades.map((x: { zonaId: string }) => x.zonaId))).toEqual(
      new Set(['VE-ARA-MARACAY']),
    );
    expect(r.datos.ciudades[0].eje).toBe('Gran Maracay');
    expect(filaDe(r.datos, 'Camatagua')?.eje).toBe('Costa, Montaña y Sur');
  });

  it('nace también con las 14 de Carabobo en la zona de Valencia, cada una con el eje de su prioridad', async () => {
    const { m, admin } = await armar();
    const r = await m.llamar(
      'GET',
      '/datos/admin/ciudades-catalogo?estado=G',
      undefined,
      admin.token,
    );
    expect(r.datos.ciudades).toHaveLength(14);
    expect(r.datos.ciudades[0]).toMatchObject({
      ciudad: 'Valencia',
      habitantes: 950000,
      prioridad: 1,
      eje: 'Gran Valencia',
      zonaId: 'VE-CAR-VALENCIA',
    });
    expect(filaDe(r.datos, 'Guacara')?.eje).toBe('Eje Oriental e Industrial');
    expect(filaDe(r.datos, 'Puerto Cabello')?.eje).toBe('Eje Costero y Occidental');
  });

  it('la semilla del esquema es IGUAL a las listas de Richard leídas por la pieza de importación', async () => {
    // Si alguien cambia un nombre a mano en schema.sql, la llave deja de coincidir con la del archivo
    // y la misma ciudad importada después quedaría duplicada.
    const { m, admin } = await armar();
    const dir = join(import.meta.dirname, '..', '..', '..', '..', 'packages', 'compartido', 'src');
    for (const [archivo, estado, zona] of [
      ['aragua', 'D', 'VE-ARA-MARACAY'],
      ['carabobo', 'G', 'VE-CAR-VALENCIA'],
    ] as const) {
      const lista = JSON.parse(readFileSync(join(dir, `ciudadesCatalogo.${archivo}.json`), 'utf8'));
      const leido = leerImportacionCiudades(lista, { zonaPorDefecto: zona });
      expect(leido.errores).toEqual([]);
      const r = await m.llamar(
        'GET',
        `/datos/admin/ciudades-catalogo?solo=lista&estado=${estado}`,
        undefined,
        admin.token,
      );
      const enBase = new Map((r.datos.ciudades as { id: string }[]).map((x) => [x.id, x] as const));
      for (const c of leido.ciudades) expect(enBase.get(c.id), c.id).toMatchObject(c);
      expect(enBase.size).toBe(leido.ciudades.length);
    }
  });

  it('cuenta clientes, conductores y comercios por municipio, sin las cuentas de prueba', async () => {
    const { m, admin } = await armar();
    const r = await m.llamar(
      'GET',
      '/datos/admin/ciudades-catalogo?estado=D',
      undefined,
      admin.token,
    );
    expect(filaDe(r.datos, 'Maracay')).toMatchObject({
      clientes: 1,
      conductores: 0,
      registrados: 1,
    });
    expect(filaDe(r.datos, 'El Consejo')).toMatchObject({
      conductores: 1,
      verificados: 1,
      pendientes: 0,
    });
    expect(filaDe(r.datos, 'Barbacoas')).toMatchObject({
      conductores: 1,
      comercios: 1,
      registrados: 2,
      verificados: 0,
      pendientes: 2,
    });
    // 1 de 475 000 habitantes.
    expect(Number(filaDe(r.datos, 'Maracay')?.penetracion)).toBeCloseTo((1 / 475000) * 100, 8);
    expect(filaDe(r.datos, 'Turmero')).toMatchObject({ registrados: 0, penetracion: 0 });
  });

  it('un estado nuevo (Lara) se carga con un JSON sin tocar código; la fila rota vuelve con su número y repetir no duplica', async () => {
    const { m, admin } = await armar();
    const archivo = [
      {
        estado: 'Lara',
        ciudad: 'Barquisimeto',
        municipio: 'Iribarren',
        habitantes_estimados: 900000,
        prioridad: 1,
        eje: 'Gran Barquisimeto',
      },
      {
        estado: 'Lara',
        ciudad: 'Cabudare',
        municipio: 'Palavecino',
        habitantes_estimados: 200000,
        prioridad: 1,
        zona_id: 'VE-LAR-BARQUISIMETO',
        eje: 'Gran Barquisimeto',
      },
      {
        estado: 'Lara',
        ciudad: 'Carora',
        municipio: 'Torres',
        habitantes_estimados: 50000,
        prioridad: 7,
      },
    ];
    const r = await m.llamar(
      'POST',
      '/datos/admin/ciudades-catalogo/importar',
      { ciudades: archivo, zonaId: 'VE-LAR-BARQUISIMETO' },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos).toMatchObject({ nuevas: 2, actualizadas: 0 });
    expect(r.datos.errores).toEqual([{ fila: 3, error: 'La prioridad va del 1 al 3.' }]);
    // El mismo archivo otra vez, ahora SIN la columna «eje»: no duplica ni borra el eje guardado.
    const sinEje = archivo
      .slice(0, 2)
      .map((f) => Object.fromEntries(Object.entries(f).filter(([k]) => k !== 'eje')));
    const otra = await m.llamar(
      'POST',
      '/datos/admin/ciudades-catalogo/importar',
      { ciudades: sinEje, zonaId: 'VE-LAR-BARQUISIMETO' },
      admin.token,
    );
    expect(otra.datos).toMatchObject({ nuevas: 0, actualizadas: 2 });
    const g = await m.llamar(
      'GET',
      '/datos/admin/ciudades-catalogo?estado=K',
      undefined,
      admin.token,
    );
    expect(g.datos.ciudades.map((x: { ciudad: string }) => x.ciudad)).toEqual([
      'Barquisimeto',
      'Cabudare',
    ]);
    expect(g.datos.ciudades[0]).toMatchObject({
      zonaId: 'VE-LAR-BARQUISIMETO',
      eje: 'Gran Barquisimeto',
    });
  });

  it('se agrega, se edita y se quita una ciudad a mano', async () => {
    const { m, admin } = await armar();
    const nueva = {
      estado: 'Aragua',
      ciudad: 'Tocorón',
      municipio: 'Zamora',
      habitantes_estimados: 9000,
      prioridad: 3,
      zona_id: 'VE-ARA-MARACAY',
    };
    const a = await m.llamar('POST', '/datos/admin/ciudades-catalogo', nueva, admin.token);
    expect(a.estado, JSON.stringify(a.datos)).toBe(201);
    const id = a.datos.ciudad.id as string;
    const e = await m.llamar(
      'PUT',
      `/datos/admin/ciudades-catalogo/${id}`,
      { ...nueva, habitantes_estimados: 12000, prioridad: 2, eje: 'Ruta del Sur' },
      admin.token,
    );
    expect(e.estado, JSON.stringify(e.datos)).toBe(200);
    const fila = await m.DB.prepare(
      'SELECT habitantes, prioridad, eje FROM ciudades_catalogo WHERE id = ?',
    )
      .bind(id)
      .first();
    expect(fila).toMatchObject({ habitantes: 12000, prioridad: 2, eje: 'Ruta del Sur' });
    // Al agregarla sin eje tomó el de su prioridad en Aragua.
    expect(a.datos.ciudad.eje).toBe('Costa, Montaña y Sur');
    const mal = await m.llamar(
      'POST',
      '/datos/admin/ciudades-catalogo',
      { ...nueva, estado: 'Narnia' },
      admin.token,
    );
    expect(mal.estado).toBe(422);
    const q = await m.llamar(
      'DELETE',
      `/datos/admin/ciudades-catalogo/${id}`,
      undefined,
      admin.token,
    );
    expect(q.estado).toBe(200);
  });

  it('Verificaciones filtra por ciudad (con su municipio) y por estado', async () => {
    const { m, admin, d1, d2, r1 } = await armar();
    const ids = async (consulta: string) => {
      const r = await m.llamar('GET', `/datos/admin/kyc?${consulta}`, undefined, admin.token);
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      return (r.datos.solicitudes as { id: string }[]).map((s) => s.id).sort();
    };
    expect(await ids('estado=sin_enviar&ciudad=VE-D-urdaneta-barbacoas')).toEqual(
      [d2.id, r1.id].sort(),
    );
    expect(await ids('estado=pueden_trabajar&ciudad=VE-D-urdaneta-barbacoas')).toEqual([]);
    expect(await ids('estado=sin_enviar&ciudad=VE-D-revenga-el-consejo')).toEqual([]);
    expect(await ids('estado=no_pueden&ciudad=VE-D-revenga-el-consejo')).toEqual([d1.id]);
    expect(await ids('estado=sin_enviar&lugarEstado=D')).toEqual([d2.id, r1.id].sort());
    expect(await ids('estado=sin_enviar&lugarEstado=G')).toEqual([]);
  });

  it('quien trabaja en otra ciudad no ve las de Aragua ni carga el catálogo', async () => {
    const { m, admin } = await armar();
    const inv = await m.llamar(
      'POST',
      '/datos/admin/equipo/invitaciones',
      {
        correo: 'otra-ciudad@ejemplo.com',
        nombre: 'Persona Equipo',
        plantillas: ['total'],
        motivo: 'Alta de prueba',
        alcance: { zonas: ['US-FL-MIAMI'] },
      },
      admin.token,
    );
    expect(inv.estado, JSON.stringify(inv.datos)).toBe(201);
    const a = await m.llamar('POST', '/datos/equipo-interno/invitacion/aceptar', {
      codigo: new URL(inv.datos.enlace).searchParams.get('code'),
      nombre: 'Persona Equipo',
      clave: 'clave-segura-1',
    });
    expect(a.estado, JSON.stringify(a.datos)).toBe(201);
    const token = a.datos.token as string;
    const r = await m.llamar('GET', '/datos/admin/ciudades-catalogo', undefined, token);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.ciudades).toEqual([]);
    const cargar = await m.llamar(
      'POST',
      '/datos/admin/ciudades-catalogo/importar',
      {
        ciudades: [
          {
            estado: 'Carabobo',
            ciudad: 'Valencia',
            municipio: 'Valencia',
            habitantes_estimados: 1,
            prioridad: 1,
          },
        ],
      },
      token,
    );
    expect(cargar.estado).toBe(403);
  });

  it('el Gerente de Zona ve la misma tabla solo de sus zonas; otro agente no la ve', async () => {
    const { m } = await armar();
    const entrar = async (agente: string, usuarioId: string, zona: string, gerente: boolean) => {
      await m.DB.prepare(
        "INSERT INTO agentes (id, nombre, correo, zona_id, usuario_id) VALUES (?, 'Agente', ?, ?, ?)",
      )
        .bind(agente, `${agente}@ejemplo.com`, zona, usuarioId)
        .run();
      if (gerente)
        await m.DB.prepare(
          "INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, cargo, inicio_en) VALUES (?, ?, ?, 'eq', 'gerente', datetime('now'))",
        )
          .bind(`gz-${agente}`, usuarioId, zona)
          .run();
      const token = `token-${agente}`;
      await m.DB.prepare(
        "INSERT INTO agentes_sesiones (id, agente_id, verificada, expira_en) VALUES (?, ?, 1, datetime('now', '+1 day'))",
      )
        .bind(await sha256(token), agente)
        .run();
      return { cookie: `${COOKIE_AGENTE}=${token}` };
    };
    const jose = await m.cuenta('repartidor', 'José Martínez');
    const gerente = await entrar('ag-jose', jose.id, 'VE-ARA-MARACAY', true);
    const r = await m.llamar('GET', '/datos/agent/cities', undefined, undefined, gerente);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.ciudades).toHaveLength(18);
    expect(filaDe(r.datos, 'Barbacoas')).toMatchObject({ comercios: 1, conductores: 1 });
    // El Gerente de Valencia ve Carabobo y no Aragua.
    const otro = await m.cuenta('repartidor', 'Otro Gerente');
    const deOtra = await entrar('ag-otro', otro.id, 'VE-CAR-VALENCIA', true);
    const o = await m.llamar('GET', '/datos/agent/cities', undefined, undefined, deOtra);
    expect(o.datos.ciudades).toHaveLength(14);
    expect(new Set(o.datos.ciudades.map((x: { estado: string }) => x.estado))).toEqual(
      new Set(['Carabobo']),
    );
    // Un agente que no es Gerente de Zona no la ve.
    const vende = await m.cuenta('cliente', 'Vende Saldo');
    const agente = await entrar('ag-vende', vende.id, 'VE-ARA-MARACAY', false);
    const n = await m.llamar('GET', '/datos/agent/cities', undefined, undefined, agente);
    expect(n.estado).toBe(403);
  });
});
