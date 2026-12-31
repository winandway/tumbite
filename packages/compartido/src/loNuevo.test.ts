import { describe, expect, it } from 'vitest';
import {
  type MinimaPuesta,
  type VersionesTienda,
  DESDE_SIEMPRE,
  decidirAviso,
  diaDelCorte,
  empiezaARegir,
  leerMinimas,
  madrugadaDelCorte,
  mejorasEntre,
  minimaVigente,
  ponerMinima,
  resumenEnTexto,
} from './index';

/** C-LO-NUEVO-EN-TU-APP (30 dic 2026) — todos los países · Divoox Driver. */
const VE = -240;
const utc = (f: string) => Date.parse(`${f}Z`);
const mejora = (version: string, orden: number, que = `${version}-${orden}`) => ({
  version,
  orden,
  que,
});

describe('C-LO-NUEVO-EN-TU-APP · las tres que salen', () => {
  const lista = [
    mejora('0.1.249', 2),
    mejora('0.1.249', 1),
    mejora('0.1.252', 3),
    mejora('0.1.255', 2),
    mejora('0.1.260', 1),
  ];
  const nombres = (d: string | null, h: string) => mejorasEntre(lista, d, h).map((m) => m.que);

  it('si se saltó varias versiones, un solo resumen con las tres más importantes', () => {
    expect(nombres('0.1.248', '0.1.255')).toEqual(['0.1.249-1', '0.1.255-2', '0.1.249-2']);
  });
  it('no cuenta lo que ya tenía ni lo que su versión todavía no trae', () => {
    expect(nombres('0.1.249', '0.1.255')).toEqual(['0.1.255-2', '0.1.252-3']);
    expect(nombres('0.1.252', '0.1.254')).toEqual([]);
  });
  it('compara por números, y sin versión anterior cuenta todo lo que trae', () => {
    expect(mejorasEntre([mejora('0.1.100', 1)], '0.1.99', '0.1.100')).toHaveLength(1);
    expect(nombres(null, '0.1.249')).toEqual(['0.1.249-1', '0.1.249-2']);
  });
  it('en texto, cada una con dónde está, en los dos idiomas', () => {
    const m = [{ que: 'Cambio.', donde: 'Aquí.' }];
    expect(resumenEnTexto(m, 'es')).toBe('Cambio.\nDónde está: Aquí.');
    expect(resumenEnTexto(m, 'en')).toBe('Cambio.\nWhere to find it: Aquí.');
  });
});

describe('C-LO-NUEVO-EN-TU-APP · la mínima de rutina empieza de madrugada', () => {
  it('puesta de día o de noche, empieza a las tres de la mañana de su ciudad', () => {
    // 3:00 p. m. en Venezuela → 3:00 a. m. del día siguiente.
    expect(empiezaARegir(utc('2026-12-30T19:00:00'), VE)).toBe(utc('2026-12-31T07:00:00'));
    // 1:00 a. m. → la misma noche.
    expect(empiezaARegir(utc('2026-12-31T05:00:00'), VE)).toBe(utc('2026-12-31T07:00:00'));
    // La misma subida, en Míchigan (UTC−5): a las tres de allá.
    expect(empiezaARegir(utc('2026-12-30T19:00:00'), -300)).toBe(utc('2026-12-31T08:00:00'));
  });
  it('puesta entre las tres y las cinco, ya; a las cinco en punto, la noche siguiente', () => {
    const a4 = utc('2026-12-31T08:00:00');
    expect(empiezaARegir(a4, VE)).toBe(a4);
    expect(empiezaARegir(utc('2026-12-31T09:00:00'), VE)).toBe(utc('2027-01-01T07:00:00'));
  });

  const v = (minimas: MinimaPuesta[] | undefined, extra: Partial<VersionesTienda> = {}) => ({
    ultima: '0.1.249',
    minima: '0.1.249',
    ...(minimas ? { minimas } : {}),
    tienda: { android: 'https://play.google.com/x', ios: null },
    ...extra,
  });
  const lista: MinimaPuesta[] = [
    { version: '0.1.240', desde: DESDE_SIEMPRE },
    { version: '0.1.249', desde: '2026-12-30 19:00:00' },
  ];
  const tarde = utc('2026-12-30T20:00:00');
  const manana = utc('2026-12-31T14:00:00');

  it('antes de su madrugada sigue mandando la anterior; después, la nueva a cualquier hora', () => {
    expect(minimaVigente(v(lista), VE, tarde)).toBe('0.1.240');
    expect(minimaVigente(v(lista), VE, manana)).toBe('0.1.249');
  });
  it('la crítica no espera', () => {
    expect(minimaVigente(v(lista, { critica: '0.1.249' }), VE, tarde)).toBe('0.1.249');
  });
  it('sin la lista (Divoox, Merchant, un servidor anterior) o con una fecha dañada, obliga ya', () => {
    expect(minimaVigente(v(undefined), VE, tarde)).toBe('0.1.249');
    expect(minimaVigente(v([{ version: '0.1.249', desde: 'basura' }]), VE, tarde)).toBe('0.1.249');
  });
  it('la app: de día es una versión nueva cualquiera; pasada la madrugada, obligatoria', () => {
    const aviso = (instalada: string, ahora: number) =>
      decidirAviso({
        instalada,
        versiones: v(lista),
        plataforma: 'android',
        desfaseMin: VE,
        ahora,
      })?.tipo;
    expect(aviso('0.1.248', tarde)).toBe('nueva');
    expect(aviso('0.1.248', manana)).toBe('obligatorio');
    // A quien ya estaba obligado por la anterior no se le suelta.
    expect(aviso('0.1.230', tarde)).toBe('obligatorio');
  });
  it('dice qué madrugada: la de lo puesto o la de lo anunciado', () => {
    expect(madrugadaDelCorte('0.1.248', v(lista), VE, tarde)).toBe(utc('2026-12-31T07:00:00'));
    expect(madrugadaDelCorte('0.1.248', v(lista), VE, manana)).toBeNull();
    const anunciada = v([lista[0] as MinimaPuesta], {
      minima: '0.1.240',
      pendiente: { version: '0.1.249', desde: '2026-12-31 12:00:00' },
    });
    expect(madrugadaDelCorte('0.1.248', anunciada, VE, tarde)).toBe(utc('2027-01-01T07:00:00'));
    expect(madrugadaDelCorte('0.1.249', anunciada, VE, tarde)).toBeNull();
    expect(madrugadaDelCorte('0.1.248', v(undefined), VE, tarde)).toBeNull();
    expect(diaDelCorte(new Date(2026, 11, 31, 3).getTime(), 'es')).toBe('jueves');
    expect(diaDelCorte(new Date(2026, 11, 31, 3).getTime(), 'en')).toBe('Thursday');
  });
});

describe('C-LO-NUEVO-EN-TU-APP · el historial de mínimas', () => {
  const ahora = '2026-12-30 19:00:00';
  it('la que ya estaba puesta sigue obligando; la nueva lleva su fecha', () => {
    expect(ponerMinima([], '0.1.240', '0.1.249', ahora)).toEqual([
      { version: '0.1.240', desde: DESDE_SIEMPRE },
      { version: '0.1.249', desde: ahora },
    ]);
  });
  it('subidas seguidas no aplazan sin fin: cada una conserva su fecha, y repetirla no la cambia', () => {
    const una = ponerMinima([], '0.1.240', '0.1.249', ahora);
    const dos = ponerMinima(una, '0.1.249', '0.1.250', '2026-12-31 02:00:00');
    expect(dos.map((m) => m.version)).toEqual(['0.1.240', '0.1.249', '0.1.250']);
    expect(dos[1]?.desde).toBe(ahora);
    expect(ponerMinima(dos, '0.1.250', '0.1.250', '2026-12-31 05:00:00')).toEqual(dos);
  });
  it('al bajarla, no suelta a quien ya estaba obligado; vacía, no obliga a nadie', () => {
    const lista = [{ version: '0.1.249', desde: DESDE_SIEMPRE }];
    expect(ponerMinima(lista, '0.1.249', '0.1.245', ahora)).toEqual([
      { version: '0.1.245', desde: DESDE_SIEMPRE },
    ]);
    expect(ponerMinima(lista, '0.1.249', null, ahora)).toEqual([]);
  });
  it('no crece: de las viejas queda la más nueva; lo dañado es una lista vacía', () => {
    let l: MinimaPuesta[] = [];
    for (let i = 1; i <= 30; i++)
      l = ponerMinima(l, null, `0.1.${i}`, `2026-11-${String(i).padStart(2, '0')} 12:00:00`);
    expect(l.length).toBeLessThanOrEqual(4);
    expect(l.at(-1)?.version).toBe('0.1.30');
    expect(leerMinimas('{roto')).toEqual([]);
    expect(leerMinimas(null)).toEqual([]);
    expect(leerMinimas('[{"version":1},{"version":"0.1.2","desde":"x"}]')).toHaveLength(1);
  });
});
