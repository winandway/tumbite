import { describe, expect, it } from 'vitest';
import { TICS_PARPADEO, cuadroCamila, elegirVozCamila, type VozSistema } from './camila';

const v = (name: string, language: string, identifier = name, quality?: string): VozSistema => ({
  name,
  language,
  identifier,
  quality,
});

describe('C-DIVOOX-ONE-CAMILA: Camila se mueve', () => {
  it('parpadea una vez cada tanto en reposo y abre y cierra la boca al hablar', () => {
    const reposo = Array.from({ length: TICS_PARPADEO }, (_, i) => cuadroCamila('reposo', i));
    expect(reposo.filter((c) => c === 'parpadeo')).toHaveLength(1);
    expect([cuadroCamila('hablando', 0), cuadroCamila('hablando', 1)]).toEqual(['habla', 'habla2']);
    expect(cuadroCamila('escuchando', 5)).toBe('escucha');
    expect(cuadroCamila('pensando', 5)).toBe('piensa');
  });
});

describe('C-DIVOOX-ONE-VOZ: la voz de Camila es de mujer', () => {
  it('en iPhone elige a Paulina y no a Jorge ni a Juan', () => {
    const voces = [
      v('Jorge', 'es-ES', 'com.apple.voice.compact.es-ES.Jorge'),
      v('Juan', 'es-MX', 'com.apple.voice.compact.es-MX.Juan'),
      v('Mónica', 'es-ES', 'com.apple.voice.compact.es-ES.Monica'),
      v('Paulina', 'es-MX', 'com.apple.voice.compact.es-MX.Paulina'),
    ];
    expect(elegirVozCamila(voces, 'es')?.name).toBe('Paulina');
  });

  it('las de Siri se reconocen por «female» y nunca por «male»', () => {
    const voces = [
      v('Voz 1', 'es-US', 'com.apple.ttsbundle.siri_male_es-US_compact'),
      v('Voz 2', 'es-US', 'com.apple.ttsbundle.siri_female_es-US_compact'),
    ];
    expect(elegirVozCamila(voces, 'es')?.name).toBe('Voz 2');
  });

  it('en el navegador elige la de Google o la de Microsoft de mujer', () => {
    expect(
      elegirVozCamila(
        [
          v('Microsoft Raul - Spanish (Mexico)', 'es-MX'),
          v('Google español de Estados Unidos', 'es-US'),
        ],
        'es',
      )?.name,
    ).toBe('Google español de Estados Unidos');
    expect(
      elegirVozCamila([v('Microsoft Sabina - Spanish (Mexico)', 'es-MX')], 'es')?.name,
    ).toMatch(/Sabina/);
  });

  it('en inglés elige a Samantha y no a Alex ni a Daniel; prefiere la mejorada', () => {
    const voces = [
      v('Alex', 'en-US'),
      v('Daniel', 'en-GB'),
      v('Samantha', 'en-US', 'com.apple.voice.compact.en-US.Samantha', 'Default'),
      v('Samantha (Enhanced)', 'en-US', 'com.apple.voice.enhanced.en-US.Samantha', 'Enhanced'),
    ];
    expect(elegirVozCamila(voces, 'en')?.identifier).toBe(
      'com.apple.voice.enhanced.en-US.Samantha',
    );
  });

  it('en una Mac elige «Paulina (mejorada)» y deja fuera las voces de juguete', () => {
    const voces = [
      v('Eddy (español (México))', 'es-MX'),
      v('Sandy (español (México))', 'es-MX'),
      v('Paulina', 'es-MX'),
      v('Mónica', 'es-ES'),
      v('Paulina (mejorada)', 'es-MX'),
    ];
    expect(elegirVozCamila(voces, 'es')?.name).toBe('Paulina (mejorada)');
  });

  it('en Android elige por el código de Google: es-us-x-esc o sfb, nunca esd ni esf', () => {
    const voces = [
      v('es-us-x-esd-local', 'es-US'),
      v('es-us-x-esf-network', 'es-US'),
      v('es-us-x-sfb-local', 'es-US'),
    ];
    expect(elegirVozCamila(voces, 'es')?.name).toBe('es-us-x-sfb-local');
    expect(
      elegirVozCamila([v('en-us-x-iol-local', 'en-US'), v('en-us-x-tpc-local', 'en-US')], 'en')
        ?.name,
    ).toBe('en-us-x-tpc-local');
  });

  it('nunca toma una voz de otro idioma ni falla si no hay voz de mujer: deja la del sistema', () => {
    expect(elegirVozCamila([v('Samantha', 'en-US')], 'es')).toBeNull();
    expect(
      elegirVozCamila([v('es-us-x-esd-local', 'es_US'), v('Jorge', 'es-ES')], 'es'),
    ).toBeNull();
    expect(elegirVozCamila([], 'es')).toBeNull();
  });
});
