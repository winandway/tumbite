import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';

/**
 * C-REVISOR-SIN-TRATO-ESPECIAL (11 dic 2026, plan de Apple aprobado por Richard; guía 5.6) — todos
 * los países. Ninguna regla del servidor cambia lo que VE o PUEDE HACER una cuenta de revisión de las
 * tiendas (Apple o Google): al revisor se le muestra lo mismo que a cualquier usuario de su ubicación.
 *
 * Dos cerrojos:
 * 1. Lista cerrada: solo los archivos de `PERMITIDOS` pueden nombrar la tabla `revisores`, la variable
 *    CORREOS_REVISOR o la marca `revision_sin_senal`, y cada uno con su porqué (exclusiones internas
 *    que la cuenta no ve). Un archivo nuevo que las nombre pone esta prueba en rojo.
 * 2. Comportamiento: la cuenta de revisión recorre las mismas puertas que una cuenta normal.
 */
const RAIZ = join(__dirname);

/** Archivos que pueden nombrar a las cuentas de revisión, y por qué no cambia lo que la cuenta ve. */
const PERMITIDOS: Record<string, string> = {
  'revisionAislada.ts':
    'Dinero: el comercio de revisión no se vende a NADIE (misma regla para todas las cuentas).',
  'retirosPagoMovil.ts':
    'Dinero: el retiro de una cuenta de revisión se aparta y no se paga de verdad; en su pantalla es igual.',
  'regaloTodas.ts':
    'CUENTA_REAL_SQL, solo para contar clientes nuevos en los tableros. No decide quién recibe el regalo.',
  'aprobadosNoElegibles.ts': 'Métrica del equipo: conductores aprobados que no reciben viajes.',
  'sinConductoresCerca.ts': 'Métrica del equipo: viajes sin oferta de cuentas reales.',
  'rutas/lugarCuenta.ts': 'Métrica del equipo: cuántas personas esperan su ciudad.',
  'rutas/superadmin.ts':
    'Alta y rotación de clave de las cuentas (panel interno) y filtro de una lista del equipo.',
  'reparacionVehiculoActivo.ts': 'Reparación de datos de una sola vez, ya corrida.',
  'reparacionServiciosVehiculo.ts': 'Reparación de datos de una sola vez, ya corrida.',
  'reparacionLlegaSolo.ts': 'Reparación de datos de una sola vez, ya corrida.',
  'reparacionCiudad.ts': 'Reparación de datos de una sola vez, ya corrida.',
  'rutas/piloto.ts':
    'Quita ventaja: una cuenta de revisión nunca cuenta como participante del piloto.',
  'rutas/cuentaPrueba.ts':
    'Quita ventaja: una cuenta de revisión nunca cuenta como cuenta de prueba.',
  'env.ts': 'Declara la variable CORREOS_REVISOR.',
  'esquema.ts': 'Esquema: la columna existe en producción.',
  'esquemaColumnas.ts': 'Esquema: la tabla existe en producción.',
  'borradoEsquema.ts': 'Clasifica la tabla para el borrado de cuentas.',
};

const NOMBRA = /\brevisores\b(?!-)|CORREOS_REVISOR|revision_sin_senal/;

/**
 * `CUENTA_REAL_SQL` saca a las cuentas de revisión: solo puede CONTAR (tableros del equipo). Lo que
 * decide qué recibe una cuenta (regalos, cupos de campaña, lo que gana un conductor por sus clientes)
 * usa `CUENTA_RECIBE_REGALO_SQL`, que no las saca. Un archivo nuevo que la use pone la prueba en rojo.
 */
const USAN_CUENTA_REAL: Record<string, string> = {
  'regaloTodas.ts': 'La define.',
  'clientesNuevos.ts': 'Métrica del equipo: el tablero de clientes nuevos (solo cuenta).',
};
/** Las llaves del trato especial que se quitó: no vuelven con ningún nombre parecido. */
const PROHIBIDO =
  /\besRevisor\s*\(|veRestauranteDeRevision|rutasPractica|ofertasPractica|entregaPractica/;

function archivos(dir: string, fuera: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const ruta = join(dir, n);
    if (statSync(ruta).isDirectory()) {
      if (n !== 'node_modules' && n !== 'pruebas') archivos(ruta, fuera);
    } else if (n.endsWith('.ts') && !n.endsWith('.test.ts')) fuera.push(ruta);
  }
  return fuera;
}
const relativo = (f: string) => f.slice(RAIZ.length + 1);
/** Sin comentarios: una explicación en prosa no es una regla. */
const codigo = (f: string) =>
  readFileSync(f, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

describe('C-REVISOR-SIN-TRATO-ESPECIAL: lista cerrada de quien nombra a las cuentas de revisión', () => {
  const todos = archivos(RAIZ);

  it('solo los archivos permitidos nombran la tabla, la variable o la marca', () => {
    const nombran = todos
      .filter((f) => NOMBRA.test(codigo(f)))
      .map(relativo)
      .sort();
    expect(nombran).toEqual(Object.keys(PERMITIDOS).sort());
  });

  it('CUENTA_REAL_SQL solo la usan los tableros que cuentan, nunca lo que decide qué recibe una cuenta', () => {
    const usan = todos
      .filter((f) => /\bCUENTA_REAL_SQL\b/.test(codigo(f)))
      .map(relativo)
      .sort();
    expect(usan).toEqual(Object.keys(USAN_CUENTA_REAL).sort());
  });

  it('las llaves del trato especial no existen en ningún archivo', () => {
    expect(todos.filter((f) => PROHIBIDO.test(codigo(f))).map(relativo)).toEqual([]);
  });

  it('la pausa sin señal, el pedido y la operación del conductor no preguntan por revisión', () => {
    for (const f of ['pausa.ts', 'rutas/operacion.ts', 'lugarEspera.ts', 'promoCarreras.ts'])
      expect(NOMBRA.test(codigo(join(RAIZ, f))), f).toBe(false);
    // En pedidos.ts la única mención es rechazar el comercio de revisión para TODOS.
    const pedidos = codigo(join(RAIZ, 'rutas/pedidos.ts'));
    expect(pedidos).toMatch(/if \(await esComercioDeRevision\(c, rest\)\)\s*throw/);
    expect(pedidos).not.toMatch(/usuario[\s\S]{0,80}esComercioDeRevision/);
  });
});

type M = ReturnType<typeof mundo>;

async function marcar(m: M, id: string, rol: string, como: 'tabla' | 'variable' | 'nadie') {
  await m.confirmarCorreo(id);
  if (como === 'tabla')
    await m.DB.prepare(
      'INSERT INTO revisores (correo, rol) SELECT correo, ? FROM usuarios WHERE id = ?',
    )
      .bind(rol, id)
      .run();
  if (como === 'variable') {
    const f = await m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
      .bind(id)
      .first<{ correo: string }>();
    (m.extra as Record<string, unknown>).CORREOS_REVISOR = f!.correo;
  }
}

describe('C-REVISOR-SIN-TRATO-ESPECIAL: el conductor de revisión pasa las mismas puertas', () => {
  /** Lo que le pasa a un conductor recién registrado al abrir Driver y conectarse. */
  async function recorrido(como: 'tabla' | 'variable' | 'nadie') {
    const m = mundo({ SELFIE_CONTROL_SIEMPRE: '1' });
    const rep = await m.cuenta('repartidor');
    await marcar(m, rep.id, 'repartidor', como);
    // Los términos cambiaron desde que se registró (como en terminos.test.ts).
    await m.DB.prepare("UPDATE terminos_aceptados SET version = '2026-01-01' WHERE usuario_id = ?")
      .bind(rep.id)
      .run();
    const conectar = () =>
      m.llamar(
        'POST',
        '/datos/repartidor/conectar',
        { conectado: true, lat: 25.77, lng: -80.19 },
        rep.token,
      );
    const estado = await m.llamar('GET', '/datos/repartidor/estado', undefined, rep.token);
    const antes = await conectar();
    const version = estado.datos.terminosPorAceptar as string | null;
    if (version) await m.llamar('POST', '/datos/repartidor/terminos', { version }, rep.token);
    const despues = await conectar();
    const selfie = await m.DB.prepare('SELECT 1 FROM selfies_control WHERE usuario_id = ?')
      .bind(rep.id)
      .first();
    const ofertas = await m.llamar('GET', '/datos/repartidor/ofertas', undefined, rep.token);
    return {
      terminos: version,
      antes: [antes.estado, antes.datos.campo ?? null],
      despues: [despues.estado, despues.datos.campo ?? null],
      selfiePedida: Boolean(selfie),
      ofertas:
        ofertas.estado === 200 ? (ofertas.datos.ofertas as unknown[]).length : ofertas.estado,
    };
  }

  it('términos, celular, lista de espera y selfie de control: igual que una cuenta normal', async () => {
    const normal = await recorrido('nadie');
    // La cuenta normal SÍ pasa por las puertas (si no, la comparación no probaría nada).
    expect(normal.terminos).toBeTruthy();
    expect(normal.antes[0]).toBe(409);
    expect(normal.selfiePedida).toBe(true);
    expect(await recorrido('tabla')).toEqual(normal);
    expect(await recorrido('variable')).toEqual(normal);
  });
});

describe('C-REVISOR-SIN-TRATO-ESPECIAL: el comercio de revisión es un comercio más', () => {
  async function comercio(m: M, nombre: string) {
    const dueno = await m.cuenta('restaurante');
    const admin = await m.cuenta('admin');
    const r = await m.llamar(
      'PUT',
      '/datos/mi-restaurante',
      { ...RESTAURANTE_BASE, nombre },
      dueno.token,
    );
    const rid = r.datos.restaurante.id as string;
    await m.llamar(
      'PATCH',
      `/datos/admin/restaurantes/${rid}`,
      { estado: 'aprobado' },
      admin.token,
    );
    await m.llamar(
      'POST',
      '/datos/mi-restaurante/platos',
      { nombreEs: 'Pizza', precioCentavos: 1400 },
      dueno.token,
    );
    expect((await m.abrir(dueno.token)).estado).toBe(200);
    return rid;
  }
  const abierto = async (m: M, rid: string) =>
    (await m.llamar('GET', `/datos/restaurantes/${rid}`)).datos.restaurante.abiertoAhora as boolean;

  it('sin señal queda en pausa como cualquier otro (ya no está abierto las 24 horas)', async () => {
    const m = mundo();
    const revision = await comercio(m, 'Divoox Review Kitchen');
    const normal = await comercio(m, 'Restaurante Normal');
    await m.DB.prepare('UPDATE restaurantes SET revision_sin_senal = 1 WHERE id = ?')
      .bind(revision)
      .run();
    expect(await abierto(m, revision)).toBe(true);
    await m.DB.prepare("UPDATE restaurantes SET senal_en = datetime('now', '-60 minutes')").run();
    expect(await abierto(m, normal)).toBe(false);
    expect(await abierto(m, revision)).toBe(false);
  });

  it('el listado es el mismo sin cuenta, con cuenta normal y con cuenta de revisión', async () => {
    const m = mundo();
    const revision = await comercio(m, 'Divoox Review Kitchen');
    const normal = await comercio(m, 'Restaurante Normal');
    await m.DB.prepare('UPDATE restaurantes SET revision_sin_senal = 1 WHERE id = ?')
      .bind(revision)
      .run();
    const cliente = await m.cuenta('cliente');
    const revisor = await m.cuenta('cliente');
    await marcar(m, revisor.id, 'cliente', 'tabla');
    const ids = async (t?: string) =>
      (
        (await m.llamar('GET', '/datos/restaurantes?lat=25.77&lng=-80.19', undefined, t)).datos
          .restaurantes as { id: string }[]
      )
        .map((x) => x.id)
        .sort();
    const sinCuenta = await ids();
    expect(sinCuenta).toContain(normal);
    expect(sinCuenta).not.toContain(revision);
    expect(await ids(cliente.token)).toEqual(sinCuenta);
    expect(await ids(revisor.token)).toEqual(sinCuenta);
  });
});

describe('C-REVISOR-SIN-TRATO-ESPECIAL: ni el piloto ni la marca de prueba le abren nada', () => {
  const RUTA = '/datos/servicios?lat=25.77&lng=-80.19';
  type Fila = { id: string; estado: string };
  const abiertos = async (m: M, token?: string) =>
    ((await m.llamar('GET', RUTA, undefined, token)).datos.servicios as Fila[])
      .filter((s) => s.estado === 'disponible')
      .map((s) => s.id);

  it('en la lista del piloto, la cuenta de revisión ve lo mismo que una cuenta normal', async () => {
    const m = mundo();
    const normal = await m.cuenta('cliente');
    const participante = await m.cuenta('cliente');
    const revisor = await m.cuenta('cliente');
    await marcar(m, revisor.id, 'cliente', 'tabla');
    const zona = (await m.llamar('GET', RUTA)).datos.zona.id as string;
    await m.DB.prepare('INSERT INTO servicios_piloto (servicio_id, zona_id) VALUES (?, ?)')
      .bind('farmacia', zona)
      .run();
    for (const id of [participante.id, revisor.id])
      await m.DB.prepare('INSERT INTO piloto_participantes (usuario_id) VALUES (?)').bind(id).run();
    // El piloto sigue vivo para un participante de verdad (si no, la comparación no probaría nada).
    expect(await abiertos(m, participante.token)).toContain('farmacia');
    expect(await abiertos(m, revisor.token)).toEqual(await abiertos(m, normal.token));
    expect(await abiertos(m, revisor.token)).not.toContain('farmacia');
  });

  it('con la marca de prueba, la cuenta de revisión no cuenta como cuenta de prueba', async () => {
    const { esCuentaPrueba } = await import('./rutas/cuentaPrueba');
    const m = mundo();
    const prueba = await m.cuenta('cliente');
    const revisor = await m.cuenta('cliente');
    await marcar(m, revisor.id, 'cliente', 'tabla');
    await m.DB.prepare('UPDATE usuarios SET es_prueba = 1 WHERE id IN (?, ?)')
      .bind(prueba.id, revisor.id)
      .run();
    expect(await esCuentaPrueba(m.DB, prueba.id)).toBe(true);
    expect(await esCuentaPrueba(m.DB, revisor.id)).toBe(false);
  });
});

describe('C-REVISOR-SIN-TRATO-ESPECIAL: la lista de espera no deja fuera a la cuenta de revisión', () => {
  it('el filtro de quién pasa a su ciudad no nombra a los revisores', () => {
    const texto = readFileSync(join(RAIZ, 'lugarEspera.ts'), 'utf8');
    const filtro = /const FILTRO_ESPERA = `([\s\S]*?)`;/.exec(texto)?.[1] ?? '';
    expect(filtro).toContain('lugar_espera = 1');
    expect(filtro).not.toMatch(/revisores/);
  });
});
