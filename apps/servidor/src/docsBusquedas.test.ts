import { describe, expect, it } from 'vitest';
import { contarFilas, type CuentaFilas } from './presupuestoFilas';
import { mundo } from './pruebas/ayuda';
import { ESPERA_MINUTOS, TOPE_PALABRAS_DIA, terminoLimpio } from './rutas/docsBusquedas';

/**
 * C-BUSCADOR-SIN-RESULTADO (12 dic 2026, orden de Richard) — todos los países. Lo que se busca en Docs
 * y no se encuentra se anota sin datos personales, agrupado por palabra, y el equipo lo ve en el panel.
 * Comprobado en ROJO antes de existir la ruta (404) y quitando la espera por palabra (la misma palabra
 * escribía en cada llamada).
 */
const RUTA = '/datos/docs/busqueda-sin-resultado';
const ADMIN = '/datos/admin/camila/docs-busquedas';

function conConteo() {
  let cuenta: CuentaFilas = { leidas: 0, escritas: 0 };
  const m = mundo(
    {},
    {
      envolver: (db) => {
        const r = contarFilas(db);
        cuenta = r.cuenta;
        return r.db;
      },
    },
  );
  return { m, escritas: () => cuenta.escritas };
}

type Fila = { termino: string; idioma: string; veces: number };
const lista = async (m: ReturnType<typeof mundo>, token: string) =>
  ((await m.llamar('GET', ADMIN, undefined, token)).datos as { busquedas: Fila[] }).busquedas;

describe('C-BUSCADOR-SIN-RESULTADO · búsquedas de Docs sin resultado', () => {
  it('se anota sin cuenta, sin acentos ni mayúsculas, y el equipo la ve en su lista', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin');
    expect(
      (await m.llamar('POST', RUTA, { termino: '  Facturación  ', idioma: 'es' })).estado,
    ).toBe(200);
    await m.llamar('POST', RUTA, { termino: 'invoice', idioma: 'en' });
    const l = await lista(m, admin.token);
    expect(l.map((x) => `${x.idioma}:${x.termino}:${x.veces}`).sort()).toEqual([
      'en:invoice:1',
      'es:facturacion:1',
    ]);
    // De la persona no se guarda nada: la tabla solo tiene la palabra, el idioma y las cuentas.
    const columnas = await m.DB.prepare(
      "SELECT name FROM pragma_table_info('docs_busquedas_sin_resultado')",
    ).all<{ name: string }>();
    expect(columnas.results.map((x) => x.name).sort()).toEqual([
      'atendida_en',
      'idioma',
      'primera_en',
      'termino',
      'ultima_en',
      'veces',
    ]);
  });

  it('lo que puede ser un dato personal no se guarda (correo, teléfono, número largo, enlace)', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin');
    for (const termino of ['ana@ejemplo.com', '0414 5551234', 'pedido 987654', 'https://x.yz/a'])
      expect((await m.llamar('POST', RUTA, { termino, idioma: 'es' })).estado).toBe(200);
    expect(await lista(m, admin.token)).toEqual([]);
    expect(terminoLimpio('Cómo  FACTURAR')).toBe('como facturar');
    expect(terminoLimpio('ab')).toBeNull();
    expect(terminoLimpio('<script>alert(1)</script>')).toBe('script alert 1 /script');
    // Datos que no son los esperados no pasan.
    expect((await m.llamar('POST', RUTA, { termino: 'x'.repeat(61), idioma: 'es' })).estado).toBe(
      400,
    );
    expect((await m.llamar('POST', RUTA, { termino: 'hola', idioma: 'fr' })).estado).toBe(400);
  });

  it('presupuesto de escrituras: la misma palabra seguida escribe una sola vez', async () => {
    const { m, escritas } = conConteo();
    const admin = await m.cuenta('admin');
    await m.llamar('GET', '/datos/servicios'); // la primera petición prepara la base
    const antes = escritas();
    for (let i = 0; i < 5; i++) await m.llamar('POST', RUTA, { termino: 'xilofono', idioma: 'es' });
    expect(escritas() - antes).toBe(1);
    // Pasada la espera, la misma palabra suma al contador de su fila (no crea otra).
    await m.DB.prepare(
      `UPDATE docs_busquedas_sin_resultado SET ultima_en = datetime('now', '-${ESPERA_MINUTOS + 1} minutes')`,
    ).run();
    await m.llamar('POST', RUTA, { termino: 'Xilófono', idioma: 'es' });
    expect(await lista(m, admin.token)).toMatchObject([{ termino: 'xilofono', veces: 2 }]);
  });

  it('tope diario: pasado el tope no se anotan palabras nuevas, y responde igual', async () => {
    const m = mundo();
    await m.llamar('GET', '/datos/servicios');
    const lote = Array.from({ length: TOPE_PALABRAS_DIA }, (_, i) => `('relleno ${i}', 'es')`);
    await m.DB.prepare(
      `INSERT INTO docs_busquedas_sin_resultado (termino, idioma) VALUES ${lote.join(',')}`,
    ).run();
    expect((await m.llamar('POST', RUTA, { termino: 'una mas', idioma: 'es' })).estado).toBe(200);
    const n = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM docs_busquedas_sin_resultado WHERE termino = 'una mas'",
    ).first<{ n: number }>();
    expect(n?.n).toBe(0);
  });

  it('«ya la atendí» la saca de la lista; si la vuelven a buscar sin éxito, reaparece', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin');
    const cliente = await m.cuenta('cliente');
    await m.llamar('POST', RUTA, { termino: 'factura fiscal', idioma: 'es' });
    // Solo el equipo ve la lista y la marca.
    expect((await m.llamar('GET', ADMIN, undefined, cliente.token)).estado).toBe(403);
    expect((await m.llamar('GET', ADMIN)).estado).toBe(401);
    const cuerpo = { termino: 'factura fiscal', idioma: 'es' };
    expect((await m.llamar('POST', `${ADMIN}/atendida`, cuerpo, cliente.token)).estado).toBe(403);
    expect((await m.llamar('POST', `${ADMIN}/atendida`, cuerpo, admin.token)).estado).toBe(200);
    expect(await lista(m, admin.token)).toEqual([]);
    await m.DB.prepare(
      `UPDATE docs_busquedas_sin_resultado SET ultima_en = datetime('now', '-${ESPERA_MINUTOS + 1} minutes'),
         atendida_en = datetime('now', '-${ESPERA_MINUTOS + 1} minutes')`,
    ).run();
    await m.llamar('POST', RUTA, cuerpo);
    expect(await lista(m, admin.token)).toMatchObject([{ termino: 'factura fiscal', veces: 1 }]);
  });
});
