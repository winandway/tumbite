import { describe, expect, it } from 'vitest';
import { ESTILO_MAPA_NOCHE, estiloMapaDe, estiloMapaManejoDe } from './estiloMapaDivoox';

/**
 * C-MAPA-GOOGLE-AL-MANEJAR (Richard, 21 dic 2026; todos los países). Con su Android en la mano, en
 * Novi: «yo sigo sin ver el mapa en 3D… usted tiene seleccionado un mapa plano». La cámara sí iba
 * inclinada: lo que faltaba eran los edificios y los locales, que nuestro estilo apagaba. En los
 * mapas de manejo de Driver va el mapa de Google como viene: edificios en relieve y locales.
 * En rojo antes: `estiloMapaManejoDe` no existía y el manejo usaba el estilo plano de siempre.
 */
const apaga = (regla: { stylers: Record<string, string | number>[] }) =>
  regla.stylers.some((s) => s.visibility === 'off');

describe('C-MAPA-GOOGLE-AL-MANEJAR: el estilo de manejo no apaga edificios ni locales', () => {
  it('de día va el mapa de Google sin ningún estilo encima', () => {
    expect(estiloMapaManejoDe('dia')).toEqual([]);
  });

  it('de noche sigue oscuro (la paleta de noche), pero con edificios y locales a la vista', () => {
    const noche = estiloMapaManejoDe('noche');
    expect(noche.length).toBeGreaterThan(5);
    // El suelo de manejo se aclara sin cambiar el tema nocturno del resto de la app.
    expect(noche[0]).not.toEqual(ESTILO_MAPA_NOCHE[0]);
    expect(noche[0]?.stylers[0]?.color).toBe('#31444B');
    const via = (tipo: string) =>
      noche.find((r) => r.featureType === tipo && r.elementType === 'geometry.fill')?.stylers[0]
        ?.color;
    expect(via('road.local')).toBe('#A1AEBB');
    expect(via('road.arterial')).toBe('#C6D0DA');
    expect(via('road.highway')).toBe('#E6EBF0');
    expect(
      noche.find((r) => r.featureType === 'poi.park' && r.elementType === 'geometry')?.stylers,
    ).toContainEqual({ color: '#133E36' });
    for (const regla of noche) {
      const tipo = regla.featureType ?? '';
      if (tipo.startsWith('poi') || tipo.startsWith('landscape.man_made'))
        expect(apaga(regla), `${tipo} ${regla.elementType ?? ''}`).toBe(false);
      // Los íconos de los locales tampoco se apagan de golpe.
      if (!regla.featureType && regla.elementType === 'labels.icon')
        expect(apaga(regla)).toBe(false);
    }
  });

  it('el estilo de siempre (ofertas, cliente, web) no cambia: sigue sin locales', () => {
    for (const tema of ['dia', 'noche'] as const)
      expect(
        estiloMapaDe(tema).some((r) => r.featureType === 'poi' && apaga(r)),
        tema,
      ).toBe(true);
  });
});
