import { describe, expect, it } from 'vitest';
import { buscarEnEquipo, equipoDelLider, TOPE_BUSQUEDA_EQUIPO } from './equipoLider';
import { mundo } from './pruebas/ayuda';

/**
 * C-EQUIPO-SIN-N-MAS-1 (9 dic 2026, emergencia; Gerencia por orden de Richard) — todos los países.
 *
 * Qué pasó en producción: de 15:56 a 20:07 UTC la base respondió 215 veces «D1 DB is overloaded. Too
 * many resources consumed within a 10 second window»; los conductores no cargaban su estado, no se
 * conectaban ni mandaban la ubicación. La ruta que salía en todas las ráfagas era `/agent/team` (el
 * panel del Gerente, cada 30 s): `equipoDelLider` armaba la luz de CADA persona con su propia tanda de
 * lecturas (unas veinte por persona). El equipo grande tiene 133 personas: miles de consultas por
 * cada vez que el panel miraba.
 *
 * Candado: con 133 personas, una vista del equipo cabe en un tope FIJO de consultas (no crece con la
 * gente), y la segunda vista dentro del minuto no vuelve a la base.
 */
const TOPE_CONSULTAS = 40;
/** Cuenta los VIAJES a la base: cada lectura suelta es uno y cada tanda (`batch`) es uno. */
const consultas = { n: 0 };
function contar(db: D1Database): D1Database {
  const real = new WeakMap<object, D1PreparedStatement>();
  const envolver = (st: D1PreparedStatement): D1PreparedStatement => {
    const p = new Proxy(st, {
      get(t, prop) {
        if (prop === 'bind') return (...a: unknown[]) => envolver(t.bind(...a));
        if (prop === 'first' || prop === 'all' || prop === 'run' || prop === 'raw')
          return (...a: unknown[]) => {
            consultas.n++;
            return (t[prop] as (...x: unknown[]) => unknown).apply(t, a);
          };
        const v = Reflect.get(t, prop) as unknown;
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
      },
    });
    real.set(p, st);
    return p;
  };
  return new Proxy(db, {
    get(t, prop) {
      if (prop === 'prepare') return (sql: string) => envolver(t.prepare(sql));
      if (prop === 'batch')
        return (sts: D1PreparedStatement[]) => {
          consultas.n++;
          return t.batch(sts.map((s) => real.get(s) ?? s));
        };
      const v = Reflect.get(t, prop) as unknown;
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
    },
  });
}

async function equipoGrande(personas: number) {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const lider = await m.cuenta('repartidor', 'Lidia Líder');
  const zona = 'US-FL-MIAMI';
  const equipoId = `eq-${crypto.randomUUID()}`;
  await m.DB.prepare(
    "INSERT INTO equipos (id, nombre, codigo, lider_id, zona_id, activo) VALUES (?, 'Equipo Ejemplo', 'EJEMPLO01', ?, ?, 1)",
  )
    .bind(equipoId, lider.id, zona)
    .run();
  const lote: D1PreparedStatement[] = [];
  for (let i = 0; i < personas; i++) {
    const id = `c-${i}-${crypto.randomUUID()}`;
    lote.push(
      m.DB.prepare(
        "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, zona_id) VALUES (?, ?, ?, 'repartidor', 'x', ?)",
      ).bind(id, `${id}@ejemplo.com`, `Conductor ${i}`, zona),
      m.DB.prepare('INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, ?)').bind(id, zona),
      m.DB.prepare('INSERT INTO miembros_equipo (usuario_id, equipo_id) VALUES (?, ?)').bind(
        id,
        equipoId,
      ),
    );
  }
  await m.DB.batch(lote);
  return { m, lider, equipoId };
}

describe('C-EQUIPO-SIN-N-MAS-1 · el equipo del Gerente no hace una lectura por persona', () => {
  it('133 personas: la vista cabe en un tope fijo de consultas y dentro del minuto no vuelve a la base', async () => {
    const { m, lider } = await equipoGrande(133);
    const db = contar(m.DB);
    consultas.n = 0;
    const vista = await equipoDelLider(db, lider.id);
    expect(vista?.personas).toHaveLength(133);
    expect(vista?.contadores.registrados).toBe(133);
    expect(
      consultas.n,
      `viajes a la base de una vista con 133 personas: ${consultas.n}`,
    ).toBeLessThanOrEqual(TOPE_CONSULTAS);
    consultas.n = 0;
    await equipoDelLider(db, lider.id);
    // Solo la lectura del equipo (quién es el líder) vuelve a la base; las personas salen guardadas.
    expect(consultas.n).toBeLessThanOrEqual(2);
  });
});

describe('C-EQUIPO-GRANDE-SE-BUSCA · en un equipo de más de 200 se encuentra a cualquiera', () => {
  it('250 personas: quien no cabe en la vista sale al buscarlo, sin acento o por su placa, y sin cargar la base', async () => {
    const { m, lider, equipoId } = await equipoGrande(250);
    const [viejo, conectado] = (
      await m.DB.prepare('SELECT usuario_id AS id FROM miembros_equipo WHERE equipo_id = ? LIMIT 2')
        .bind(equipoId)
        .all<{ id: string }>()
    ).results.map((x) => x.id);
    await m.DB.batch([
      m.DB.prepare(
        "UPDATE miembros_equipo SET creado_en = '2020-01-01 00:00:00' WHERE usuario_id IN (?, ?)",
      ).bind(viejo, conectado),
      m.DB.prepare("UPDATE usuarios SET nombre = 'Jesús Márquez' WHERE id = ?").bind(viejo),
      // De último en el orden alfabético: solo entra en la búsqueda si los conectados van primero.
      m.DB.prepare("UPDATE usuarios SET nombre = 'Zulma Conductor' WHERE id = ?").bind(conectado),
      m.DB.prepare(
        "INSERT INTO vehiculos (id, conductor_id, tipo, placa, marca, modelo) VALUES ('v-viejo', ?, 'moto', 'AN4N11E', 'Marca', 'Modelo')",
      ).bind(viejo),
      m.DB.prepare('UPDATE repartidores SET conectado = 1 WHERE usuario_id = ?').bind(conectado),
    ]);
    const vista = await equipoDelLider(m.DB, lider.id);
    expect(vista?.personas).toHaveLength(200);
    expect(vista?.parcial).toBe(true);
    expect(vista?.personas.some((p) => p.id === viejo)).toBe(false);
    // Quien está conectado entra siempre, aunque lleve años en el equipo.
    expect(vista?.personas.some((p) => p.id === conectado)).toBe(true);
    const db = contar(m.DB);
    for (const texto of ['marquez jesus', 'an4n11e']) {
      consultas.n = 0;
      const r = await buscarEnEquipo(db, lider.id, texto);
      expect(r.personas.map((p) => p.id)).toEqual([viejo]);
      expect(r.hayMas).toBe(false);
      expect(consultas.n).toBeLessThanOrEqual(TOPE_CONSULTAS);
    }
    // Un texto que coincide con todos no arma la luz de todo el equipo, y dice que hay más.
    const todos = await buscarEnEquipo(db, lider.id, 'conductor');
    expect(todos.personas).toHaveLength(TOPE_BUSQUEDA_EQUIPO);
    expect(todos.hayMas).toBe(true);
    // El conectado entra antes del corte: el filtro «Conectados» no lo pierde.
    expect(todos.personas.some((p) => p.id === conectado)).toBe(true);
    // Solo su equipo.
    const otro = await m.cuenta('repartidor', 'Otro Líder');
    expect((await buscarEnEquipo(db, otro.id, 'marquez')).personas).toEqual([]);
    await expect(
      buscarEnEquipo(db, otro.id, 'marquez', undefined, { pedido: equipoId }),
    ).rejects.toThrow('Solo puedes ver a tu propio equipo.');
    // Lo que se cuenta sin la luz sale de todo el equipo, no de las 200 personas de la vista.
    expect(vista?.contadores.registrados).toBe(250);
    expect(vista!.contadores.listos + vista!.contadores.lesFalta).toBe(200);
  });

  it('un equipo que cabe entero no se anuncia como incompleto', async () => {
    const { m, lider } = await equipoGrande(5);
    expect((await equipoDelLider(m.DB, lider.id))?.parcial).toBe(false);
  });
});
