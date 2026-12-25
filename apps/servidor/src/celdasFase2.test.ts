import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from './app';
import {
  CABECERA_CELDA,
  CABECERA_ZONA,
  TODAS,
  crearEntrada,
  sinReflejos,
  unirRespuestas,
} from './celdas';
import type { Env } from './env';
import { crearBasePruebas } from './pruebas/d1';
import { CLAVE_REFLEJO, _forzarSesionEnMemoria } from './sesion';
import { claveMarca } from './reloj';

/**
 * C-BASE-POR-PAIS, fase 2 (15 dic 2026) — Venezuela. La sesión vive en la base de su token y el
 * equipo mira las demás celdas (una o todas a la vez) sin mudarse. Ficha:
 * docs/investigaciones-rea/2026-12-09-base-por-pais.md §8.
 */
afterEach(() => {
  vi.unstubAllGlobals();
  _forzarSesionEnMemoria(null);
});

const PRUEBAS = 'https://staging.tumbite.com';
const ejecucion = {
  waitUntil: () => undefined,
  passThroughOnException: () => undefined,
  props: {},
} as unknown as ExecutionContext;

function mundoCeldas() {
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
  const DB = crearBasePruebas();
  const DB_VE_CARABOBO = crearBasePruebas();
  const DB_VE_ARAGUA = crearBasePruebas();
  const env = {
    DB,
    DB_VE_CARABOBO,
    DB_VE_ARAGUA,
    CELDAS_ENCENDIDAS: 'VE-CAR,VE-ARA',
    RELOJ_SECRETO: 'secreto-del-reloj-de-pruebas-1234',
  } as Env;
  const entrada = crearEntrada(app);
  let ip = 0;
  async function llamar(
    metodo: string,
    ruta: string,
    cuerpo?: unknown,
    token?: string,
    cabeceras: Record<string, string> = {},
    host = PRUEBAS,
  ) {
    ip++;
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.77.${Math.floor(ip / 250)}.${ip % 250}`,
      ...cabeceras,
    };
    if (token) headers.authorization = `Bearer ${token}`;
    const res = await entrada.fetch(
      new Request(`${host}${ruta}`, {
        method: metodo,
        headers,
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      }),
      env,
      ejecucion,
    );
    const texto = await res.text();
    let datos: any;
    try {
      datos = JSON.parse(texto);
    } catch {
      datos = { texto };
    }
    return { res, datos, estado: res.status };
  }
  async function cuenta(zona: string | null, rol: 'cliente' | 'repartidor' = 'cliente') {
    const correo = `p-${Math.random().toString(36).slice(2)}@ejemplo.com`;
    const r = await llamar(
      'POST',
      '/datos/cuentas/registro',
      { nombre: 'Persona Ejemplo', correo, clave: 'clave-segura-1', rol },
      undefined,
      zona ? { [CABECERA_ZONA]: zona } : {},
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    return { token: r.datos.token as string, id: r.datos.usuario.id as string, correo };
  }
  async function admin() {
    const a = await cuenta(null);
    await DB.prepare("UPDATE usuarios SET rol = 'admin' WHERE id = ?").bind(a.id).run();
    return a;
  }
  return { DB, DB_VE_CARABOBO, DB_VE_ARAGUA, env, llamar, cuenta, admin };
}

const contar = async (db: D1Database, correo: string) =>
  (await db
    .prepare('SELECT count(*) AS n FROM usuarios WHERE correo = ?')
    .bind(correo)
    .first<{ n: number }>())!.n;

describe('C-BASE-POR-PAIS fase 2: la mirada del equipo', { timeout: 30_000 }, () => {
  it('el superadmin (sesión en la central) mira Carabobo con la cabecera de celda', async () => {
    const m = mundoCeldas();
    const jefe = await m.admin();
    const valencia = await m.cuenta('VE-CAR-VALENCIA');
    expect(valencia.token.startsWith('vecar.')).toBe(true);
    // Sin mirada, la lista sale de su casa (la central): la cuenta de Valencia no está.
    const casa = await m.llamar('GET', '/datos/admin/clientes-nuevos', undefined, jefe.token);
    expect(casa.estado).toBe(200);
    expect(JSON.stringify(casa.datos)).not.toContain(valencia.id);
    const vista = await m.llamar('GET', '/datos/admin/clientes-nuevos', undefined, jefe.token, {
      [CABECERA_CELDA]: 'VE-CAR',
    });
    expect(vista.estado, JSON.stringify(vista.datos)).toBe(200);
    expect(JSON.stringify(vista.datos)).toContain(valencia.id);
    // Su fila quedó REFLEJADA en Carabobo (para las llaves foráneas), sin clave con la que entrar.
    const reflejo = await m.DB_VE_CARABOBO.prepare(
      'SELECT clave_hash, rol FROM usuarios WHERE id = ?',
    )
      .bind(jefe.id)
      .first<{ clave_hash: string; rol: string }>();
    expect(reflejo).toEqual({ clave_hash: CLAVE_REFLEJO, rol: 'admin' });
  });

  it('una cuenta que no es del equipo NO puede mirar otra celda: 403 y nada escrito allí', async () => {
    const m = mundoCeldas();
    const ana = await m.cuenta(null);
    const r = await m.llamar('GET', '/datos/cuentas/yo', undefined, ana.token, {
      [CABECERA_CELDA]: 'VE-CAR',
    });
    expect(r.estado).toBe(403);
    expect(await contar(m.DB_VE_CARABOBO, ana.correo)).toBe(0);
    // Un cliente de Valencia tampoco puede mirar Aragua ni la central.
    const luis = await m.cuenta('VE-CAR-VALENCIA');
    for (const otra of ['VE-ARA', 'CENTRAL'])
      expect(
        (
          await m.llamar('GET', '/datos/cuentas/yo', undefined, luis.token, {
            [CABECERA_CELDA]: otra,
          })
        ).estado,
      ).toBe(403);
    // Sin sesión válida, tampoco.
    expect(
      (
        await m.llamar('GET', '/datos/cuentas/yo', undefined, 'vecar.tokenfalso123', {
          [CABECERA_CELDA]: 'VE-ARA',
        })
      ).estado,
    ).toBe(403);
  });

  it('con la sesión en memoria (C-ESCUDO-BASE) la mirada a otra celda sigue cerrada: 403', async () => {
    _forzarSesionEnMemoria(true);
    const m = mundoCeldas();
    const luis = await m.cuenta('VE-CAR-VALENCIA');
    // Su lectura normal guarda la sesión en la memoria del servidor.
    expect((await m.llamar('GET', '/datos/cuentas/yo', undefined, luis.token)).estado).toBe(200);
    const r = await m.llamar('GET', '/datos/cuentas/yo', undefined, luis.token, {
      [CABECERA_CELDA]: 'VE-ARA',
    });
    expect(r.estado).toBe(403);
    expect(await contar(m.DB_VE_ARAGUA, luis.correo)).toBe(0);
  });

  it('una sesión de un papel suspendido tampoco mira otra celda: 403 (ni en rutas públicas)', async () => {
    const m = mundoCeldas();
    const luis = await m.cuenta('VE-CAR-VALENCIA');
    for (const db of [m.DB, m.DB_VE_CARABOBO])
      await db
        .prepare(
          "INSERT OR REPLACE INTO usuario_papeles (usuario_id, papel, estado) VALUES (?, 'cliente', 'suspendido')",
        )
        .bind(luis.id)
        .run();
    const r = await m.llamar('GET', '/datos/version', undefined, luis.token, {
      [CABECERA_CELDA]: 'VE-ARA',
    });
    expect(r.estado).toBe(403);
  });

  it('un Gerente con dos estados (vive en Carabobo) mira Aragua, donde tiene zona', async () => {
    const m = mundoCeldas();
    const jose = await m.cuenta('VE-CAR-VALENCIA', 'repartidor');
    const sinZona = await m.llamar('GET', '/datos/cuentas/yo', undefined, jose.token, {
      [CABECERA_CELDA]: 'VE-ARA',
    });
    expect(sinZona.estado).toBe(403);
    await m.DB_VE_ARAGUA.prepare(
      "INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, cargo, inicio_en) VALUES ('gz1', ?, 'VE-ARA-MARACAY', 'eq1', 'gerente', datetime('now'))",
    )
      .bind(jose.id)
      .run();
    const conZona = await m.llamar('GET', '/datos/cuentas/yo', undefined, jose.token, {
      [CABECERA_CELDA]: 'VE-ARA',
    });
    expect(conZona.estado, JSON.stringify(conZona.datos)).toBe(200);
    expect(conZona.datos.usuario?.id ?? conZona.datos.id).toBe(jose.id);
  });

  it('TODAS: una lectura del equipo junta la central y cada celda, y marca de dónde salió cada fila', async () => {
    const m = mundoCeldas();
    const jefe = await m.admin();
    const valencia = await m.cuenta('VE-CAR-VALENCIA');
    const maracay = await m.cuenta('VE-ARA-MARACAY');
    const central = await m.cuenta(null);
    const r = await m.llamar('GET', '/datos/admin/clientes-nuevos', undefined, jefe.token, {
      [CABECERA_CELDA]: TODAS,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.res.headers.get('x-divoox-celdas')).toBe('CENTRAL,VE-ARA,VE-CAR');
    const texto = JSON.stringify(r.datos);
    for (const c of [valencia, maracay, central]) expect(texto).toContain(c.id);
    expect(texto).toContain('"_celda":"VE-CAR"');
    expect(texto).toContain('"_celda":"VE-ARA"');
    // Un cliente que pide TODAS: 403 (nunca media vista).
    const cli = await m.llamar('GET', '/datos/admin/clientes-nuevos', undefined, central.token, {
      [CABECERA_CELDA]: TODAS,
    });
    expect(cli.estado).toBe(403);
  });
});

describe('C-BASE-POR-PAIS fase 2: juntar respuestas', { timeout: 30_000 }, () => {
  it('las listas se unen con su celda, los conteos se suman y lo demás queda de la central', () => {
    const r = unirRespuestas([
      { celda: 'CENTRAL', cuerpo: { filas: [{ id: 'a' }], total: 1, tasa: 36.5, pagina: 1 } },
      { celda: 'VE-CAR', cuerpo: { filas: [{ id: 'b' }], total: 2, tasa: 36.5, pagina: 1 } },
    ]);
    expect(r).toEqual({
      filas: [
        { id: 'a', _celda: 'CENTRAL' },
        { id: 'b', _celda: 'VE-CAR' },
      ],
      total: 3,
      tasa: 36.5,
      pagina: 1,
    });
  });

  it('una misma fila de un catálogo en la central y en su celda: manda la central y lo vacío lo completa la otra', () => {
    // C-COLAS-DE-TODOS-LOS-ESTADOS: la copia de un catálogo en el estado no guarda quién del equipo lo
    // editó (null); la copia vieja de una fila mudada no llega aquí: `sinReflejos` la quita de la central.
    const r = unirRespuestas([
      {
        celda: 'CENTRAL',
        cuerpo: [{ id: 'x', nombre: 'Moto', editadoPor: 'u-equipo', notas: null }],
      },
      {
        celda: 'VE-CAR',
        cuerpo: [{ id: 'x', nombre: 'Moto', editadoPor: null, notas: 'de la celda' }],
      },
    ]);
    expect(r).toEqual([
      { id: 'x', nombre: 'Moto', editadoPor: 'u-equipo', notas: 'de la celda', _celda: 'CENTRAL' },
    ]);
  });
  it('la copia vieja de una fila mudada (reflejo) sale de la central antes de juntar', async () => {
    const central = crearBasePruebas(':memory:');
    // Las dos tablas que mira (en producción vienen del esquema).
    await central.batch([
      central.prepare('CREATE TABLE usuarios (id TEXT PRIMARY KEY, clave_hash TEXT)'),
      central.prepare(
        'CREATE TABLE filas_reflejo (tabla TEXT, llave TEXT, PRIMARY KEY (tabla, llave))',
      ),
      central.prepare("INSERT INTO filas_reflejo (tabla, llave) VALUES ('vehiculos', 'v-mudado')"),
    ]);
    const cuerpo = await sinReflejos({ DB: central } as unknown as Env, {
      vehiculos: [
        { id: 'v-mudado', placa: 'VIEJA' },
        { id: 'v-central', placa: 'AB123CD' },
      ],
    });
    expect(cuerpo).toEqual({ vehiculos: [{ id: 'v-central', placa: 'AB123CD' }] });
  });
});

describe('C-BASE-POR-PAIS fase 2: el reloj y el tiempo real por celda', { timeout: 30_000 }, () => {
  it('el reloj corre en la central y en cada celda encendida, cada uno sobre SU base', async () => {
    const m = mundoCeldas();
    // En la computadora (en el sitio de pruebas el reloj está en pausa por código).
    const r = await m.llamar(
      'POST',
      '/datos/reloj',
      undefined,
      undefined,
      { 'x-reloj-secreto': m.env.RELOJ_SECRETO! },
      'http://localhost:8787',
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.res.headers.get('x-divoox-celdas')).toBe('VE-ARA:200,VE-CAR:200');
    // C-COLAS-DE-TODOS-LOS-ESTADOS: los robots (verificación de identidad, lector de placas, revisor de
    // comercios y vehículos) son tareas de ese reloj: corren en la base de cada estado, sin fallar.
    const robots = [
      'robot_identidad',
      'relectura_placas',
      'comercios_revisor',
      'vehiculos_aprueban_solos',
      'plazo_habilita_solo',
    ];
    const { TAREAS_RELOJ } = await import('./rutas/operacion');
    expect(robots.filter((n) => !TAREAS_RELOJ.some((t) => t.nombre === n))).toEqual([]);
    expect(
      await m.DB_VE_CARABOBO.prepare(
        'SELECT tarea FROM reloj_tareas WHERE ok = 0 AND tarea IN (SELECT value FROM json_each(?))',
      )
        .bind(JSON.stringify(robots))
        .all()
        .then((x) => x.results),
    ).toEqual([]);
    for (const db of [m.DB, m.DB_VE_CARABOBO, m.DB_VE_ARAGUA]) {
      const marca = await db
        .prepare('SELECT count(*) AS n FROM config WHERE clave = ?')
        .bind(claveMarca('reloj'))
        .first<{ n: number }>()
        .catch(() => ({ n: -1 }));
      expect(marca?.n).toBeGreaterThan(0);
    }
  });
});

describe('C-BASE-POR-PAIS fase 2: el directorio al día', { timeout: 30_000 }, () => {
  it('el directorio se pone al día al cambiar el correo, y entrar con el correo nuevo encuentra Carabobo', async () => {
    const m = mundoCeldas();
    const luis = await m.cuenta('VE-CAR-VALENCIA');
    const nuevo = `nuevo-${luis.correo}`;
    const cambio = await m.llamar(
      'POST',
      '/datos/cuentas/correo',
      { correo: nuevo, clave: 'clave-segura-1' },
      luis.token,
    );
    expect(cambio.estado, JSON.stringify(cambio.datos)).toBeLessThan(300);
    const dir = await m.DB.prepare(
      'SELECT celda, correo FROM directorio_cuentas WHERE usuario_id = ?',
    )
      .bind(luis.id)
      .first<{ celda: string; correo: string }>();
    expect(dir).toEqual({ celda: 'VE-CAR', correo: nuevo });
    const entrar = await m.llamar('POST', '/datos/cuentas/entrar', {
      correo: nuevo,
      clave: 'clave-segura-1',
    });
    expect(entrar.estado, JSON.stringify(entrar.datos)).toBe(200);
    expect(String(entrar.datos.token).startsWith('vecar.')).toBe(true);
  });

  it('el correo de una cuenta de la central no abre una segunda cuenta en un estado', async () => {
    const m = mundoCeldas();
    const ana = await m.cuenta(null);
    const r = await m.llamar(
      'POST',
      '/datos/cuentas/registro',
      { nombre: 'Ana Otra', correo: ana.correo, clave: 'clave-segura-1', rol: 'cliente' },
      undefined,
      { [CABECERA_ZONA]: 'VE-CAR-VALENCIA' },
    );
    expect(r.estado).toBe(409);
    expect(await contar(m.DB_VE_CARABOBO, ana.correo)).toBe(0);
  });
});

/**
 * C-PAUSA-POR-ESTADO (16 dic 2026, Richard por Gerencia: «uno falla, quedan otros trabajando»). El
 * interruptor de Configuración pausa UN estado en segundos, sin publicar: sus apps reciben el aviso
 * amable y su reloj no corre; los demás estados y el equipo siguen igual.
 * Comprobado en ROJO: sin la pausa en la entrada, Carabobo seguía atendiendo y su reloj corría.
 */
describe('C-PAUSA-POR-ESTADO: el interruptor de cada estado', { timeout: 30_000 }, () => {
  it('pausar Carabobo: sus apps reciben el aviso, Aragua sigue, el equipo lo ve y su reloj no corre', async () => {
    const { olvidarPausa } = await import('./pausaEstados');
    olvidarPausa();
    const m = mundoCeldas();
    const jefe = await m.admin();
    const valencia = await m.cuenta('VE-CAR-VALENCIA');
    const maracay = await m.cuenta('VE-ARA-MARACAY');
    const lista = await m.llamar('GET', '/datos/admin/estados-pausa', undefined, jefe.token);
    expect(lista.estado, JSON.stringify(lista.datos)).toBe(200);
    expect(lista.datos.estados).toEqual([
      { id: 'VE-ARA', celda: 'VE-ARA', nombre: 'Aragua', pausa: false },
      { id: 'VE-CAR', celda: 'VE-CAR', nombre: 'Carabobo', pausa: false },
    ]);
    // La vista de todos los estados (la que pide el panel) da la misma lista, sin repetir.
    const todas = await m.llamar('GET', '/datos/admin/estados-pausa', undefined, jefe.token, {
      [CABECERA_CELDA]: TODAS,
    });
    expect(todas.estado, JSON.stringify(todas.datos)).toBe(200);
    expect(todas.datos.estados.map((e: { celda: string }) => e.celda)).toEqual([
      'VE-ARA',
      'VE-CAR',
    ]);
    // Una cuenta que no es del equipo no puede pausar nada.
    const ajena = await m.llamar(
      'PUT',
      '/datos/admin/estados-pausa/VE-CAR',
      { pausa: true },
      maracay.token,
    );
    expect(ajena.estado).toBe(403);
    const p = await m.llamar(
      'PUT',
      '/datos/admin/estados-pausa/VE-CAR',
      { pausa: true },
      jefe.token,
    );
    expect(p.estado, JSON.stringify(p.datos)).toBe(200);

    const enPausa = await m.llamar('GET', '/datos/cuentas/yo', undefined, valencia.token);
    expect(enPausa.estado).toBe(503);
    expect(enPausa.datos.codigo).toBe('estado_en_pausa');
    expect(enPausa.datos.error).toContain('mantenimiento');
    // La salud sigue respondiendo en el estado en pausa.
    expect((await m.llamar('GET', '/datos/salud', undefined, valencia.token)).estado).not.toBe(503);
    // Aragua no se entera.
    expect((await m.llamar('GET', '/datos/cuentas/yo', undefined, maracay.token)).estado).toBe(200);
    // El equipo (sesión en la central) sigue mirando Carabobo para arreglarlo.
    const vista = await m.llamar('GET', '/datos/admin/clientes-nuevos', undefined, jefe.token, {
      [CABECERA_CELDA]: 'VE-CAR',
    });
    expect(vista.estado).toBe(200);
    // El reloj de Carabobo no corre; el de Aragua sí.
    const r = await m.llamar(
      'POST',
      '/datos/reloj',
      undefined,
      undefined,
      { 'x-reloj-secreto': m.env.RELOJ_SECRETO! },
      'http://localhost:8787',
    );
    expect(r.res.headers.get('x-divoox-celdas')).toBe('VE-ARA:200,VE-CAR:pausa');

    // Reanudar: vuelve a atender.
    await m.llamar('PUT', '/datos/admin/estados-pausa/VE-CAR', { pausa: false }, jefe.token);
    expect((await m.llamar('GET', '/datos/cuentas/yo', undefined, valencia.token)).estado).toBe(
      200,
    );
  });
});

/**
 * C-CORTE-SIN-ESCRITORES (24 dic 2026) — Venezuela. Mientras un estado se muda (entre encenderlo y
 * quitar sus filas de la central) sus cuentas pueden leer, pero no escribir en ninguna de las dos
 * bases: así la copia final no pisa lo que alguien cambió en el estado ni deja dinero en las dos.
 * Comprobado en ROJO: sin el corte en la entrada, la cuenta rezagada escribía en la central y la de
 * Valencia en su estado durante la mudanza.
 */
describe(
  'C-CORTE-SIN-ESCRITORES: nadie del estado escribe durante su corte',
  { timeout: 30_000 },
  () => {
    it('Carabobo en corte: sus cuentas leen y no escriben, en la central y en el estado; los demás siguen', async () => {
      const { olvidarPausa, CLAVE_CORTE } = await import('./pausaEstados');
      olvidarPausa();
      const m = mundoCeldas();
      const jefe = await m.admin();
      const valencia = await m.cuenta('VE-CAR-VALENCIA');
      const maracay = await m.cuenta('VE-ARA-MARACAY');
      // Una cuenta de Carabobo que todavía vive en la central con su sesión de antes (sin prefijo).
      const rezagada = await m.cuenta(null);
      await m.DB.prepare("UPDATE usuarios SET zona_id = 'VE-CAR-VALENCIA' WHERE id = ?")
        .bind(rezagada.id)
        .run();
      const escribir = (c: { token: string; correo: string }) =>
        m.llamar(
          'POST',
          '/datos/cuentas/correo',
          {
            correo: `n${Math.random().toString(36).slice(2)}-${c.correo}`,
            clave: 'clave-segura-1',
          },
          c.token,
        );
      const corte = async (lista: string[]) => {
        await m.DB.prepare(
          `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
        )
          .bind(CLAVE_CORTE, JSON.stringify(lista))
          .run();
        olvidarPausa();
      };
      await corte(['VE-CAR']);

      for (const c of [rezagada, valencia]) {
        const r = await escribir(c);
        expect(r.estado, JSON.stringify(r.datos)).toBe(503);
        expect(r.datos.codigo).toBe('estado_en_corte');
        expect(r.res.headers.get('retry-after')).toBe('60');
        // Leer sigue funcionando: la app no se queda en blanco.
        expect((await m.llamar('GET', '/datos/cuentas/yo', undefined, c.token)).estado).toBe(200);
      }
      // Aragua y el equipo no se enteran.
      expect((await escribir(maracay)).estado).toBeLessThan(300);
      const p = await m.llamar(
        'PUT',
        '/datos/admin/estados-pausa/VE-ARA',
        { pausa: false },
        jefe.token,
      );
      expect(p.estado, JSON.stringify(p.datos)).toBe(200);
      // El reloj de Carabobo no corre durante su corte.
      const r = await m.llamar(
        'POST',
        '/datos/reloj',
        undefined,
        undefined,
        { 'x-reloj-secreto': m.env.RELOJ_SECRETO! },
        'http://localhost:8787',
      );
      expect(r.res.headers.get('x-divoox-celdas')).toBe('VE-ARA:200,VE-CAR:pausa');

      // Termina el corte: las dos vuelven a escribir.
      await corte([]);
      for (const c of [rezagada, valencia]) expect((await escribir(c)).estado).toBeLessThan(300);
    });
  },
);

describe(
  'C-REGION-CAIDA-NO-PARA-A-LAS-DEMAS: una base de estado caída no frena a nadie más',
  { timeout: 30_000 },
  () => {
    it('Carabobo sin base: Aragua y la central leen y escriben, el reloj sigue y Carabobo recibe un error limpio', async () => {
      const { olvidarPausa } = await import('./pausaEstados');
      olvidarPausa();
      const m = mundoCeldas();
      const jefe = await m.admin();
      const valencia = await m.cuenta('VE-CAR-VALENCIA');
      const maracay = await m.cuenta('VE-ARA-MARACAY');
      const central = await m.cuenta(null);
      // La base de Carabobo deja de responder: toda consulta falla.
      const caida = new Proxy(m.DB_VE_CARABOBO, {
        get(_o, k) {
          if (k === 'prepare' || k === 'batch' || k === 'exec')
            return () => {
              throw new Error('D1_ERROR: base no disponible (ensayo)');
            };
          return undefined;
        },
      });
      m.env.DB_VE_CARABOBO = caida as D1Database;
      const escribir = (c: { token: string; correo: string }) =>
        m.llamar(
          'POST',
          '/datos/cuentas/correo',
          {
            correo: `n${Math.random().toString(36).slice(2)}-${c.correo}`,
            clave: 'clave-segura-1',
          },
          c.token,
        );
      for (const c of [maracay, central]) {
        expect((await m.llamar('GET', '/datos/cuentas/yo', undefined, c.token)).estado).toBe(200);
        expect((await escribir(c)).estado).toBeLessThan(300);
      }
      // El equipo sigue trabajando en la central y mirando Aragua.
      const p = await m.llamar(
        'PUT',
        '/datos/admin/estados-pausa/VE-ARA',
        { pausa: false },
        jefe.token,
      );
      expect(p.estado, JSON.stringify(p.datos)).toBe(200);
      // Carabobo: error del servidor, nunca un 200 con datos de otra base ni una cuenta nueva en la central.
      const v = await m.llamar('GET', '/datos/cuentas/yo', undefined, valencia.token);
      expect(v.estado).toBeGreaterThanOrEqual(500);
      expect(await contar(m.DB, valencia.correo)).toBe(0);
      // El reloj atiende la central y Aragua aunque Carabobo falle.
      const r = await m.llamar(
        'POST',
        '/datos/reloj',
        undefined,
        undefined,
        { 'x-reloj-secreto': m.env.RELOJ_SECRETO! },
        'http://localhost:8787',
      );
      expect(r.estado).toBe(200);
      expect(r.res.headers.get('x-divoox-celdas')).toMatch(/VE-ARA:200/);
      expect(r.res.headers.get('x-divoox-celdas')).not.toMatch(/VE-CAR:200/);
    });
  },
);

describe('C-ANUNCIOS-TOPE-NACIONAL: el interruptor y la meta de los anuncios son del país', () => {
  it('el equipo apaga un anuncio en la central y deja de salir en Carabobo; lo visto en Carabobo cuenta en la central', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-20T15:00:00Z'));
    try {
      const { olvidarEstadoAnuncios } = await import('./rutas/anunciosInternos');
      olvidarEstadoAnuncios();
      const m = mundoCeldas();
      const jefe = await m.admin();
      const valencia = await m.cuenta('VE-CAR-VALENCIA');
      const ID = 'restaurantes-divoox-2027';
      const vivos = async () =>
        (await m.llamar('GET', '/datos/anuncios-internos', undefined, valencia.token)).datos
          .vivos as string[];
      expect(await vivos()).toContain(ID);
      const visto = await m.llamar(
        'POST',
        `/datos/anuncios-internos/${ID}/alcance`,
        { persona: 'a1b2c3d4e5f6a7b8c9d0e1f2' },
        valencia.token,
      );
      expect(visto.datos, JSON.stringify(visto.datos)).toEqual({ ok: true, contado: true });
      const n = (db: D1Database) =>
        db.prepare('SELECT count(*) AS n FROM anuncios_alcance').first<number>('n');
      expect(await n(m.DB)).toBe(1);
      expect(await n(m.DB_VE_CARABOBO)).toBe(0);
      const apagar = await m.llamar(
        'PUT',
        `/datos/admin/anuncios-internos/${ID}`,
        { apagado: true },
        jefe.token,
      );
      expect(apagar.estado, JSON.stringify(apagar.datos)).toBe(200);
      expect(await vivos()).not.toContain(ID);
    } finally {
      vi.useRealTimers();
    }
  });
});
