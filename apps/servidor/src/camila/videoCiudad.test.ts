import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { VIDEOS_PUBLICADOS, videoDeGuia } from '@tumbite/compartido';
import { conVideoRecomendado } from './redes';

/**
 * C-VIDEO-CIUDAD (2 dic 2026, Gerencia): el video de una ciudad (Tucaní con Heriberto, Guayana con
 * Yuswaldo) solo se ofrece a quien es de esa ciudad o a quien pregunta por ella; a los demás, el general.
 * Vale para Camila y para el video de cada guía de Docs (la misma pieza, `videoDeGuia`).
 */
const GUIA_MOTO = 'Ver la guía con capturas → https://divoox.com/es/docs/ordering/ride-moto';
const TUCANI = 'https://www.youtube.com/shorts/CszqeQLFHmU';
const GENERAL = 'https://www.youtube.com/shorts/G3A3HVCeaNM';

describe('C-VIDEO-CIUDAD · el video de una ciudad, solo para esa ciudad', () => {
  // C-FIN-BONO-12DIC: estas piezas prometen el regalo de bienvenida y dejan de ofrecerse el 12 dic
  // 2026; la regla de la ciudad se prueba con el reloj ANTES del corte.
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-06T12:00:00Z'));
  });
  afterAll(() => vi.useRealTimers());

  it('sin ciudad (Docs y quien no dijo dónde vive): el general, nunca el de Tucaní', () => {
    expect(videoDeGuia('ordering/ride-moto')?.id).toBe('first-ride-gift');
    expect(conVideoRecomendado(`Abre Moto.\n\n${GUIA_MOTO}`, 'es')).toContain(GENERAL);
  });

  it('quien es de Tucaní recibe el de Tucaní; de Guayana, el de Guayana; de El Vigía, el general', () => {
    expect(videoDeGuia('ordering/ride-moto', { zona: 'VE-MER-TUCANI' })?.id).toBe(
      'tucani-first-ride-gift',
    );
    // 6 dic 2026: Guayana ya tiene sus propios videos de cómo pedir la carrera.
    expect(videoDeGuia('ordering/ride-moto', { zona: 'VE-BOL-GUAYANA' })?.ciudad?.zona).toBe(
      'VE-BOL-GUAYANA',
    );
    for (const zona of ['VE-MER-ELVIGIA'])
      expect(
        conVideoRecomendado(`Abre Moto.\n\n${GUIA_MOTO}`, 'es', {
          zona,
          texto: '¿Cómo pido moto?',
        }),
      ).toContain(GENERAL);
    expect(
      conVideoRecomendado(`Abre Moto.\n\n${GUIA_MOTO}`, 'es', { zona: 'VE-MER-TUCANI' }),
    ).toContain(TUCANI);
  });

  it('quien pregunta por la ciudad la recibe aunque viva en otra (con o sin tilde)', () => {
    expect(
      videoDeGuia('ordering/ride-moto', { zona: 'VE-BOL-GUAYANA', texto: '¿Ya llegaron a Tucani?' })
        ?.id,
    ).toBe('tucani-first-ride-gift');
    expect(
      videoDeGuia('drivers/drive-moto-alta', {
        texto: 'Tengo moto en San Félix, ¿cómo me registro?',
      })?.id,
    ).toBe('hola-guayana-zone-team');
  });

  it('Guayana y Yuswaldo: a quien no es de ahí no le sale su video', () => {
    expect(videoDeGuia('drivers/drive-moto-alta')).toBeNull();
    expect(videoDeGuia('drivers/invite-drivers-and-teams', { zona: 'VE-MER-ELVIGIA' })).toBeNull();
    expect(videoDeGuia('drivers/invite-drivers-and-teams', { zona: 'VE-BOL-GUAYANA' })?.id).toBe(
      'guayana-taxi-join-yuswaldo-team',
    );
  });

  it('toda pieza que nombra una ciudad en su título lleva su ciudad (las que vengan, también)', () => {
    const CIUDADES =
      /Tucan[ií]|Guayana|Puerto Ordaz|San F[ée]lix|El Vig[ií]a|Upata|Ciudad Bol[ií]var/i;
    const sinCiudad = VIDEOS_PUBLICADOS.filter((v) => CIUDADES.test(v.es.titulo) && !v.ciudad).map(
      (v) => v.id,
    );
    expect(sinCiudad).toEqual([]);
  });
});
