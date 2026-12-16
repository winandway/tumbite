import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANUNCIOS_INTERNOS } from '@tumbite/compartido';
import { mundo } from '../pruebas/ayuda';
import { olvidarEstadoAnuncios } from './anunciosInternos';

/**
 * C-ANUNCIOS-CON-TOPE (Richard, 16 dic 2026): los anuncios salen del servidor, con interruptor,
 * meta de alcance y fecha de fin. Mirar no escribe: solo la primera vez de cada persona, una fila.
 */
const ID = 'restaurantes-divoox-2027';
const resto = ANUNCIOS_INTERNOS.find((a) => a.id === ID)!;
const persona = (n: number) => `persona-de-prueba-${String(n).padStart(6, '0')}`;

async function filas(m: ReturnType<typeof mundo>, tabla: string) {
  const r = await m.DB.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).first<{ n: number }>();
  return r?.n ?? 0;
}

describe('C-ANUNCIOS-CON-TOPE · el servidor decide qué anuncio sigue vivo', () => {
  beforeEach(() => {
    olvidarEstadoAnuncios();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-20T15:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
    olvidarEstadoAnuncios();
  });

  it('el de restaurantes está vivo; el del camión no (apagado por fecha)', async () => {
    const m = mundo();
    const r = await m.llamar('GET', '/datos/anuncios-internos');
    expect(r.estado).toBe(200);
    expect(r.datos.vivos).toEqual([ID]);
    expect(r.datos.vivos).not.toContain('flota-pesada-2027');
  });

  it('interruptor: el equipo lo apaga y deja de salir al instante; un cliente no puede', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const cliente = await m.cuenta('cliente', 'Ana García');
    const ruta = `/datos/admin/anuncios-internos/${ID}`;
    expect((await m.llamar('PUT', ruta, { apagado: true }, cliente.token)).estado).toBe(403);
    expect((await m.llamar('PUT', ruta, { apagado: true }, admin.token)).estado).toBe(200);
    expect((await m.llamar('GET', '/datos/anuncios-internos')).datos.vivos).toEqual([]);
    const lista = await m.llamar('GET', '/datos/admin/anuncios-internos', undefined, admin.token);
    expect(lista.datos.anuncios.find((a: { id: string }) => a.id === ID)).toMatchObject({
      apagado: true,
      vivo: false,
      metaAlcance: resto.metaAlcance,
    });
    // Apagado, ver el anuncio no escribe nada.
    await m.llamar('POST', `/datos/anuncios-internos/${ID}/alcance`, { persona: persona(1) });
    expect(await filas(m, 'anuncios_alcance')).toBe(0);
    expect((await m.llamar('PUT', ruta, { apagado: false }, admin.token)).estado).toBe(200);
    expect((await m.llamar('GET', '/datos/anuncios-internos')).datos.vivos).toEqual([ID]);
  });

  it('alcance: una sola fila por persona, aunque lo vea muchas veces; los robots no cuentan', async () => {
    const m = mundo();
    for (let i = 0; i < 5; i++) {
      const r = await m.llamar('POST', `/datos/anuncios-internos/${ID}/alcance`, {
        persona: persona(7),
      });
      expect(r.estado).toBe(200);
      expect(r.datos.contado).toBe(i === 0);
    }
    await m.llamar(
      'POST',
      `/datos/anuncios-internos/${ID}/alcance`,
      { persona: persona(8) },
      undefined,
      { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' },
    );
    expect(await filas(m, 'anuncios_alcance')).toBe(1);
    const e = await m.DB.prepare('SELECT alcanzados FROM anuncios_estado WHERE id = ?')
      .bind(ID)
      .first<{ alcanzados: number }>();
    expect(e?.alcanzados).toBe(1);
    // Un nombre o un correo no se guardan como «persona».
    expect(
      (
        await m.llamar('POST', `/datos/anuncios-internos/${ID}/alcance`, {
          persona: 'ana@correo.com',
        })
      ).estado,
    ).toBe(400);
  });

  it('meta de alcance: al llegar, se apaga solo y nadie más se cuenta', async () => {
    const m = mundo();
    await m.DB.prepare('INSERT INTO anuncios_estado (id, alcanzados) VALUES (?, ?)')
      .bind(ID, resto.metaAlcance - 1)
      .run();
    olvidarEstadoAnuncios();
    expect((await m.llamar('GET', '/datos/anuncios-internos')).datos.vivos).toEqual([ID]);
    const ultima = await m.llamar('POST', `/datos/anuncios-internos/${ID}/alcance`, {
      persona: persona(1),
    });
    expect(ultima.datos.contado).toBe(true);
    expect((await m.llamar('GET', '/datos/anuncios-internos')).datos.vivos).toEqual([]);
    const otra = await m.llamar('POST', `/datos/anuncios-internos/${ID}/alcance`, {
      persona: persona(2),
    });
    expect(otra.datos.contado).toBe(false);
    expect(await filas(m, 'anuncios_alcance')).toBe(1);
  });

  it('fecha de fin: el día de su fin ya no está vivo', async () => {
    vi.setSystemTime(new Date(`${resto.hasta}T12:00:00Z`));
    const m = mundo();
    expect((await m.llamar('GET', '/datos/anuncios-internos')).datos.vivos).toEqual([]);
  });

  it('preguntar qué anuncios hay no escribe nada en la base', async () => {
    const m = mundo();
    for (let i = 0; i < 5; i++) await m.llamar('GET', '/datos/anuncios-internos');
    expect(await filas(m, 'anuncios_estado')).toBe(0);
    expect(await filas(m, 'anuncios_alcance')).toBe(0);
  });
});
