import { describe, expect, it } from 'vitest';
import { CABECERA_CELDA, TODAS } from '../celdas';
import { carabobo } from '../pruebas/carabobo';
import { AHORA, escenario } from '../pruebas/auditor';
import { CLAVE_INTERRUPTOR } from './avance';
import { resumenAuditor } from './lecturas';
import { aSql, HORA } from './reglas';
import { vueltaAuditor } from './vuelta';

/**
 * C-CAMILA-AUDITOR y C-COLAS-DE-TODOS-LOS-ESTADOS (26 dic 2026) — todos los países. Cada base tiene su
 * vuelta y su avance; el equipo ve la suma de todas; y al mudar un estado, la persona se lleva
 * sus asuntos: ni se pierden ni salen dos veces. Todo es inventado.
 */
type Fila = { id: string; inicio_en: string; persona_id: string };
type Datos = {
  totales: { asuntos: number };
  calculadoEn: string;
  numeros: { clave: string; cuantos: number }[];
  dependen: { clave: string; cuantos: number }[];
  estados: { clave: string; cuantos: number }[];
  asuntos: Fila[];
  siguiente: string | null;
};

async function dosCiudades() {
  const c = await carabobo();
  const ahora = Date.now();
  const hace = (h: number) => aSql(ahora - h * HORA);
  const q = (sql: string, ...v: unknown[]) =>
    c.m.DB.prepare(sql)
      .bind(...v)
      .run();
  await q(
    `INSERT INTO camila_personas (id, usuario_id, nombre, zona_id)
     VALUES ('f-valencia', ?, 'Persona de Valencia', 'VE-CAR-VALENCIA'),
            ('f-central', NULL, 'Persona de otra ciudad', NULL)`,
    c.ana.id,
  );
  // Escriben alternadas: la de Valencia es también la última que leyó la vuelta.
  for (const [i, horas] of [200, 150, 100, 60].entries()) {
    const quien = i % 2 ? 'f-valencia' : 'f-central';
    for (const [autor, texto, h] of [
      ['persona', 'No me puedo conectar', horas],
      ['camila', 'Te explico cómo se hace.', horas - 1],
    ] as const)
      await q(
        `INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en)
         VALUES (?, ?, 'whatsapp', ?, ?, ?)`,
        `${autor}-${i}`,
        quien,
        autor,
        texto,
        hace(h),
      );
  }
  await q(
    `INSERT INTO camila_casos (id, persona_id, resumen, creado_en)
     VALUES ('caso-valencia', 'f-valencia', 'Caso de prueba', ?)`,
    hace(59),
  );
  const ver = async (
    ruta = '',
    cabeceras: Record<string, string> = { [CABECERA_CELDA]: TODAS },
  ) => {
    const r = await c.m.llamar(
      'GET',
      `/datos/admin/camila/auditor${ruta}`,
      undefined,
      c.admin.token,
      cabeceras,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    return r.datos as Datos;
  };
  const lista = async (estado: string, hasta: string) => {
    const vistos: string[] = [];
    let sigue: string | null = null;
    do {
      const d = new URLSearchParams({ estado, hasta });
      if (sigue) d.set('sigue', sigue);
      const p: Datos = await ver(`/asuntos?${d.toString()}`);
      vistos.push(...p.asuntos.map((a) => a.id));
      sigue = p.siguiente;
    } while (sigue);
    return vistos;
  };
  return { ...c, ahora, q, ver, lista };
}
const cuantos = (d: Datos, estado: string) => d.estados.find((x) => x.clave === estado)?.cuantos;
const historial = (db: D1Database) =>
  db.prepare('SELECT COUNT(*) AS n FROM auditor_historial').first<number>('n');

describe('C-CAMILA-AUDITOR · todas las bases', { timeout: 120_000 }, () => {
  it('mudar un estado no pierde ni repite un asunto, y las vueltas de después no cambian nada', async () => {
    const e = await dosCiudades();
    await vueltaAuditor(e.m.DB, { ahora: e.ahora });
    const antes = await e.ver();
    expect(antes.totales.asuntos).toBeGreaterThanOrEqual(3);
    const total = antes.totales.asuntos;
    const cambios = await historial(e.m.DB);
    await e.mudar();
    // Sus asuntos se fueron con ella, viajen o no sus mensajes (eso es de otro cambio).
    const suyos = "SELECT COUNT(*) AS n FROM auditor_asuntos WHERE persona_id = 'f-valencia'";
    expect(await e.m.DB.prepare(suyos).first<number>('n')).toBe(0);
    expect(await e.CAR.prepare(suyos).first<number>('n')).toBeGreaterThan(0);
    const igualQueAntes = async () => {
      const d = await e.ver();
      expect(d.totales).toEqual(antes.totales);
      expect(d.estados.map(({ clave, cuantos: n }) => [clave, n])).toEqual(
        antes.estados.map(({ clave, cuantos: n }) => [clave, n]),
      );
      const vistos: string[] = [];
      for (const { clave, cuantos: n } of d.estados) {
        const abiertos = await e.lista(clave, d.calculadoEn);
        expect(abiertos, clave).toHaveLength(n);
        vistos.push(...abiertos);
      }
      expect(new Set(vistos).size).toBe(total);
    };
    await igualQueAntes();
    // Cada base con su vuelta: vuelven a leer lo suyo y no cambia nada.
    for (const db of [e.m.DB, e.CAR]) {
      expect(await vueltaAuditor(db, { ahora: e.ahora })).toMatchObject({
        cambiados: 0,
        avanzo: true,
      });
      expect(await vueltaAuditor(db, { ahora: e.ahora })).toMatchObject({ leidos: 0 });
    }
    expect(Number(await historial(e.m.DB)) + Number(await historial(e.CAR))).toBe(cambios);
    await igualQueAntes();
  });

  it('el mismo número en dos bases se suma, y la página siguiente sigue en cada una', async () => {
    const e = await dosCiudades();
    await e.mudar();
    const poner = (db: D1Database, persona: string, n: number) =>
      db.batch(
        Array.from({ length: n }, (_, i) =>
          db
            .prepare(
              `INSERT INTO auditor_asuntos
                 (id, persona_id, canal, tema, temas, estado, razon, comprobable, contesto, inicio_en, fin_en, ultimo_id, ultimo_en, reglas)
               VALUES (?1, ?2, 'web', 'conectarse', 'conectarse', 'fallido', 'sin_antes', 1, 'camila', ?3, ?3, ?1, ?3, 1)`,
            )
            .bind(`${persona}-${i}`, persona, aSql(e.ahora - (i + 1) * HORA)),
        ),
      );
    await poner(e.m.DB, 'f-central', 40);
    await poner(e.CAR, 'f-valencia', 40);
    const d = await e.ver();
    expect(d.totales).toMatchObject({ asuntos: 80, comprobables: 80 });
    expect(cuantos(d, 'fallido')).toBe(80);
    // Los tres números también se suman, y siguen siendo tres.
    expect(d.numeros.map((x) => [x.clave, x.cuantos])).toEqual([
      ['con_prueba', 0],
      ['no_resuelto', 80],
      ['no_se_sabe', 0],
    ]);
    // Y lo que va debajo de cada uno.
    expect(d.dependen.map((x) => [x.clave, x.cuantos])).toEqual([
      ['equipo', 0],
      ['persona', 0],
      ['camila', 0],
      ['sin_saber', 80],
    ]);
    expect(d.estados).toHaveLength(7);
    const vistos = await e.lista('fallido', d.calculadoEn);
    expect(vistos).toHaveLength(80);
    expect(new Set(vistos).size).toBe(80);
  });

  it('apagarlo en el panel lo apaga también en cada estado', async () => {
    const e = await dosCiudades();
    await e.mudar();
    const cambiar = async (encendido: boolean) => {
      const r = await e.m.llamar(
        'PUT',
        '/datos/admin/camila/auditor/interruptor',
        { encendido },
        e.admin.token,
        { [CABECERA_CELDA]: TODAS },
      );
      expect(r.estado).toBe(200);
      return e.CAR.prepare('SELECT valor FROM config WHERE clave = ?')
        .bind(CLAVE_INTERRUPTOR)
        .first<string>('valor');
    };
    expect(await cambiar(false)).toBe('apagado');
    expect(await vueltaAuditor(e.CAR, { ahora: e.ahora })).toMatchObject({ apagado: true });
    expect(await cambiar(true)).toBe('encendido');
  });

  it('la cuenta que se fue a otro estado no borra del número lo que se midió aquí', async () => {
    const e = await escenario();
    const p = await e.persona({ rol: 'repartidor' });
    await e.pregunta(p, 'No me puedo conectar', 100);
    await e.vuelta();
    // Así queda una cuenta que viajó: sin clave y contada como de prueba.
    await e.q(
      "UPDATE usuarios SET clave_hash = '!reflejo', activo = 0, es_prueba = 1 WHERE id = ?",
      p.cuenta,
    );
    expect(await resumenAuditor(e.DB, { sql: '', valores: [] }, AHORA)).toMatchObject({
      totales: { asuntos: 1 },
    });
  });

  it('si el último mensaje leído ya no está, vuelve a leer y no crea ni cambia nada', async () => {
    const e = await escenario();
    const p = await e.persona({ rol: 'repartidor' });
    // Dos mensajes viejos quedan de últimos en la tabla, como al llegar de otra base.
    await e.pregunta(p, 'No me puedo conectar', 60);
    await e.pregunta(p, 'No me puedo conectar', 300);
    await e.vuelta();
    const otra = await e.pregunta(await e.persona(), 'Hola', 100);
    await e.vuelta();
    const cambios = await historial(e.DB);
    await e.q('DELETE FROM camila_mensajes WHERE id = ?', otra);
    expect(await e.vuelta()).toMatchObject({ leidos: 2, cambiados: 0, avanzo: true });
    expect(await historial(e.DB)).toBe(cambios);
    expect(await e.vuelta()).toMatchObject({ leidos: 0 });
  });
});
