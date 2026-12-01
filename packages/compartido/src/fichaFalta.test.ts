import { describe, expect, it } from 'vitest';
import { fichaFalta, fichasDe, mensajeFaltas, queParaLaPersona } from './fichaFalta';

/**
 * C-FICHA-FALTA (30 nov 2026, orden de Richard por Gerencia) — todos los países. La ficha de lo que le
 * falta a un conductor, UNA sola pieza para «Mi equipo» del Gerente de Zona y el buscador público.
 * Cada punto dice qué es, dónde se hace en la app y la frase lista para decírsela; nunca «+5».
 */
const PASOS = [
  'telefono',
  'cara',
  'documento',
  'identidad',
  'vehiculo',
  'vehiculo_aprobado',
  'vehiculo_activo',
  'servicio',
  'zona',
  'saldo',
  'papeles',
  'papeles_pais',
  'requisitos',
  'pago_movil',
];
const FALTAS = [
  'cara',
  'telefono',
  'sin_vehiculo',
  'sin_placa',
  'vehiculo_rechazado',
  'vehiculo_sin_enviar',
  'vehiculo_en_revision',
  'vehiculo_sin_activar',
  'servicio_no_disponible',
  'sin_habilitacion',
  'sin_servicio_encendido',
  'sin_saldo',
  'sin_pago_movil',
  'ubicacion_vieja',
  'papeles_sin_enviar',
  'sin_restaurantes',
];

describe('C-FICHA-FALTA', () => {
  it('todo paso y toda falta tienen qué es, dónde y la frase, en los dos idiomas', () => {
    for (const idioma of ['es', 'en'] as const)
      for (const quien of ['conductor', 'equipo'] as const) {
        for (const clave of PASOS) {
          const f = fichaFalta({ clave, quien }, idioma);
          expect(f.que, `${clave} ${quien} ${idioma}`).toBeTruthy();
          expect(f.donde, `${clave} ${quien} ${idioma}`).toBeTruthy();
          expect(f.frase, `${clave} ${quien} ${idioma}`).toBeTruthy();
        }
        for (const falta of FALTAS) {
          const f = fichaFalta({ clave: 'vehiculo', quien, falta }, idioma);
          expect(f.que, `${falta} ${quien} ${idioma}`).toBeTruthy();
          expect(f.frase, `${falta} ${quien} ${idioma}`).toBeTruthy();
        }
      }
  });

  it('lo del conductor dice el botón exacto de Divoox Driver; lo de Divoox no le pide nada', () => {
    const cara = fichaFalta({ clave: 'cara', quien: 'conductor' }, 'es');
    expect(cara.donde).toContain('«Tomar mi foto»');
    expect(cara.loHaceDivoox).toBe(false);
    const placa = fichaFalta({ clave: 'vehiculo', quien: 'conductor', falta: 'sin_placa' }, 'es');
    expect(placa.que).toBe('Placa del vehículo');
    expect(placa.donde).toContain('«Completar la placa»');
    const revision = fichaFalta({ clave: 'identidad', quien: 'equipo' }, 'es');
    expect(revision.loHaceDivoox).toBe(true);
    expect(revision.frase).toMatch(/no tienes que hacer nada/);
    // C-LUZ-VEHICULO-CLARA / C-VEHICULO-SE-ENVIA-SOLO: el vehículo se termina con dos fotos.
    expect(fichaFalta({ clave: 'vehiculo_aprobado', quien: 'conductor' }, 'es').que).toBe(
      'Terminar su vehículo (fotos del frente y la placa)',
    );
    expect(fichaFalta({ clave: 'vehiculo', quien: 'conductor' }, 'es').donde).toContain(
      '«Agrega tu vehículo»',
    );
    expect(fichaFalta({ clave: 'saldo', quien: 'conductor' }, 'en').donde).toContain(
      '“Add balance”',
    );
  });

  it('la lista sale entera y en orden, sin «+N», y sin repetir el mismo punto', () => {
    const lista = fichasDe(
      [
        { clave: 'cara', quien: 'conductor' },
        { clave: 'vehiculo', quien: 'conductor', falta: 'sin_vehiculo' },
        { clave: 'saldo', quien: 'conductor' },
        { clave: 'saldo', quien: 'conductor' },
        { clave: 'identidad', quien: 'equipo' },
        { clave: 'conectado', quien: 'conductor' },
      ],
      'es',
    );
    expect(lista.map((f) => f.que)).toEqual([
      'Foto de la cara',
      'Registrar su vehículo',
      'Recargar saldo',
      'Revisión de su identidad',
    ]);
  });

  it('el WhatsApp lleva las frases de lo que le toca a la persona, numeradas', () => {
    const m = mensajeFaltas(
      'Ana María Pérez',
      fichasDe(
        [
          { clave: 'cara', quien: 'conductor' },
          { clave: 'identidad', quien: 'equipo' },
          { clave: 'saldo', quien: 'conductor' },
        ],
        'es',
      ),
      'es',
    );
    expect(m).toMatch(/^Hola Ana, soy tu Gerente de Zona en Divoox\./);
    expect(m).toContain('1) Abre Divoox Driver');
    expect(m).toContain('2) ');
    expect(m).not.toContain('3) ');
    expect(mensajeFaltas('Ana', [], 'en')).toBe(
      'Hi Ana, I’m your Zone Manager on Divoox. Can I help you?',
    );
  });
});

describe('C-CAMILA-FORMULARIO · la ficha dicha a la persona', () => {
  it('«su» pasa a «tu» y «their» a «your», sin tocar lo demás', () => {
    expect(queParaLaPersona('Enviar su identidad', 'es')).toBe('Enviar tu identidad');
    expect(queParaLaPersona('Sus papeles', 'es')).toBe('Tus papeles');
    expect(queParaLaPersona('Terminar su vehículo (fotos del frente y la placa)', 'es')).toBe(
      'Terminar tu vehículo (fotos del frente y la placa)',
    );
    expect(queParaLaPersona('Foto de la cara', 'es')).toBe('Foto de la cara');
    expect(queParaLaPersona('Confirm their phone', 'en')).toBe('Confirm your phone');
    expect(queParaLaPersona('Their documents', 'en')).toBe('Your documents');
  });
});
