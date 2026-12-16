import { afterEach, describe, expect, it } from 'vitest';
import { COMPONENTES_ESTADO, type NivelEstado } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { usarTransporteCorreo } from './correo';
import {
  UMBRAL_COMPONENTE,
  decidirAviso,
  type Medicion,
  vueltaEstadoPublico,
} from './estadoPublico';

/**
 * C-ESTADO-AVISA-EQUIPO: cuando la página de estado entra en amarillo (dos mediciones seguidas) o en
 * rojo (una), el equipo recibe UN correo del tipo «sistema» (y SMS si es rojo) y un aviso en la
 * campana; otro al volver a verde. Nunca uno por medición. El aviso dice qué servicio y desde cuándo.
 */
const med = (
  en: string,
  niveles: Partial<Record<string, NivelEstado>>,
  aviso?: Medicion['aviso'],
) =>
  ({
    en,
    niveles: Object.fromEntries(
      COMPONENTES_ESTADO.map((c) => [c, niveles[c] ?? 'operativo']),
    ) as Medicion['niveles'],
    detalle: Object.fromEntries(
      COMPONENTES_ESTADO.map((c) => [
        c,
        niveles[c] ? `${c}: 12 errores de base ocupada en 5 min` : '',
      ]),
    ) as Medicion['detalle'],
    ...(aviso !== undefined ? { aviso } : {}),
  }) as Medicion;

describe('C-ESTADO-AVISA-EQUIPO · cuándo se avisa', () => {
  it('amarillo: no con una medición, sí con la segunda seguida, y nunca otra vez mientras siga', () => {
    const a = med('2026-12-16T13:05:00Z', { base: 'degradado' });
    expect(decidirAviso(med('2026-12-16T12:55:00Z', {}), true, a).transicion).toBeNull();
    const previa = { ...a, aviso: null };
    const b = {
      ...med('2026-12-16T13:15:00Z', { base: 'degradado' }),
      desde: '2026-12-16T13:05:00Z',
    };
    const r = decidirAviso(previa, true, b);
    expect(r.transicion).toMatchObject({
      tipo: 'entra',
      nivel: 'degradado',
      desde: '2026-12-16T13:05:00Z',
    });
    expect(r.transicion?.culpables).toEqual([
      {
        componente: 'base',
        nivel: 'degradado',
        detalle: 'base: 12 errores de base ocupada en 5 min',
      },
    ]);
    const c = med('2026-12-16T13:25:00Z', { base: 'degradado' });
    expect(decidirAviso({ ...b, aviso: r.aviso }, true, c).transicion).toBeNull();
    // Dos amarillas con un hueco (no seguidas) no cuentan.
    expect(decidirAviso(previa, false, b).transicion).toBeNull();
  });

  it('rojo: con una sola medición; si ya avisó amarillo, avisa el rojo; al volver a verde, un aviso', () => {
    const rojo = med('2026-12-16T13:05:00Z', { gps: 'caida' });
    expect(decidirAviso(med('2026-12-16T12:55:00Z', {}), true, rojo).transicion).toMatchObject({
      tipo: 'entra',
      nivel: 'caida',
    });
    expect(
      decidirAviso(med('2026-12-16T12:55:00Z', { gps: 'degradado' }, 'degradado'), true, rojo)
        .transicion?.nivel,
    ).toBe('caida');
    const vuelta = decidirAviso(
      { ...rojo, aviso: 'caida', desde: rojo.en },
      true,
      med('2026-12-16T13:45:00Z', {}),
    );
    expect(vuelta).toMatchObject({ aviso: null, transicion: { tipo: 'vuelve', nivel: 'caida' } });
    // Verde sin aviso previo: nada.
    expect(
      decidirAviso(med('2026-12-16T13:35:00Z', {}), true, med('2026-12-16T13:45:00Z', {}))
        .transicion,
    ).toBeNull();
  });
});

describe('C-ESTADO-AVISA-EQUIPO · el aviso llega', () => {
  afterEach(() => usarTransporteCorreo(null));

  it('rojo: UN correo «sistema» con el servicio y la hora, el aviso en la campana, y otro al volver', async () => {
    const enviados: { to: string; subject: string; text: string }[] = [];
    usarTransporteCorreo(async (_e, init) => {
      const c = JSON.parse(String(init.body)) as {
        to: { address: string }[];
        subject: string;
        text?: string;
      };
      enviados.push({ to: c.to[0]!.address, subject: c.subject, text: c.text ?? '' });
      return new Response('{"ok":true}', { status: 200 });
    });
    const m = mundo({ YAD_TOKEN: 'x'.repeat(40), ADMIN_CORREOS: 'equipo@ejemplo.com' });
    const admin = await m.cuenta('admin');
    enviados.length = 0;
    for (let i = 0; i < UMBRAL_COMPONENTE.caida; i++)
      await m.DB.prepare(
        "INSERT INTO errores_servidor (metodo, ruta, mensaje, pila) VALUES ('GET', '/datos/repartidor/estado', 'x', 'p')",
      ).run();
    const ahora = Date.now();
    const r = await vueltaEstadoPublico(m.DB, ahora, undefined, m.extra as never);
    expect(r.cambios).toContain('aviso al equipo: entra caida');
    const alEquipo = enviados.filter((e) => e.to === 'equipo@ejemplo.com');
    expect(alEquipo).toHaveLength(1);
    expect(alEquipo[0]?.subject).toMatch(/ROJO/);
    expect(alEquipo[0]?.subject).toMatch(/Divoox Driver/);
    expect(alEquipo[0]?.text).toMatch(/desde las \d{4}-\d\d-\d\d \d\d:\d\d UTC/);
    // Diez minutos después, sigue en rojo: ningún correo más.
    await vueltaEstadoPublico(m.DB, ahora + 10 * 60_000, undefined, m.extra as never);
    expect(enviados.filter((e) => e.to === 'equipo@ejemplo.com')).toHaveLength(1);
    // La campana del superadmin lo muestra y lleva a «Estado público».
    const campana = await m.llamar('GET', '/datos/panel/avisos', undefined, admin.token);
    const aviso = (campana.datos.campana.avisos as { tipo: string; resuelto: boolean }[]).find(
      (a) => a.tipo === 'estado',
    );
    expect(aviso).toMatchObject({ tipo: 'estado', resuelto: false });
    // Vuelve a verde: un aviso más, y el de la campana queda resuelto.
    await m.DB.prepare('DELETE FROM errores_servidor').run();
    await vueltaEstadoPublico(m.DB, ahora + 20 * 60_000, undefined, m.extra as never);
    const todos = enviados.filter((e) => e.to === 'equipo@ejemplo.com');
    expect(todos).toHaveLength(2);
    expect(todos[1]?.subject).toMatch(/VERDE/);
    const despues = await m.llamar('GET', '/datos/panel/avisos', undefined, admin.token);
    const estados = (despues.datos.campana.avisos as { tipo: string; resuelto: boolean }[]).filter(
      (a) => a.tipo === 'estado',
    );
    expect(estados).toHaveLength(2);
    expect(estados.every((a) => a.resuelto)).toBe(true);
  });

  it('mirar la página no escribe: sin cambio de estado, cero filas de aviso', async () => {
    const m = mundo({ YAD_TOKEN: 'x'.repeat(40), ADMIN_CORREOS: 'equipo@ejemplo.com' });
    await m.cuenta('admin');
    const ahora = Date.now();
    await vueltaEstadoPublico(m.DB, ahora, undefined, m.extra as never);
    await vueltaEstadoPublico(m.DB, ahora + 10 * 60_000, undefined, m.extra as never);
    const fila = await m.DB.prepare(
      "SELECT valor FROM config WHERE clave = 'estado_avisos'",
    ).first();
    expect(fila).toBeNull();
  });
});
