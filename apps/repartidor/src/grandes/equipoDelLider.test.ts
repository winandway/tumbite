import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mensajeWhatsApp, queLeFalta, soloDigitos } from './equipoLiderTextos';

/**
 * C-EQUIPO-LIDER-REYES (29 nov 2026) — todos los países. «Mi equipo» del líder en Driver (celular y
 * web, el mismo código): contadores, su gente con la luz «Puede trabajar», qué le falta separado entre
 * lo que hace la persona y lo que revisa Divoox, y WhatsApp y llamar.
 */
describe('C-EQUIPO-LIDER-REYES · qué le falta, en palabras', () => {
  it('separa lo que hace la persona de lo que revisa Divoox', () => {
    const f = queLeFalta(
      [
        { clave: 'telefono', quien: 'conductor' },
        { clave: 'documento', quien: 'conductor' },
        { clave: 'identidad', quien: 'equipo' },
        { clave: 'vehiculo_aprobado', quien: 'equipo' },
        { clave: 'vehiculo_activo', quien: 'sistema' },
      ],
      'es',
    );
    expect(f.tieneQue).toBe('Tiene que confirmar su celular y subir su documento de identidad.');
    expect(f.revisaDivoox).toBe('Divoox está revisando su identidad y su vehículo.');
    const en = queLeFalta([{ clave: 'saldo', quien: 'conductor' }], 'en');
    expect(en).toEqual({ tieneQue: 'Needs to add balance.', revisaDivoox: '' });
  });
  it('sin faltas no dice nada; el mensaje de WhatsApp saluda por el nombre y dice qué falta', () => {
    expect(queLeFalta([], 'es')).toEqual({ tieneQue: '', revisaDivoox: '' });
    expect(mensajeWhatsApp('Ana María Pérez', 'Tiene que recargar saldo.', 'es')).toBe(
      'Hola Ana, soy tu líder del equipo en Divoox. Para empezar a trabajar te falta recargar saldo. ¿Te ayudo?',
    );
    expect(soloDigitos('+58 412-181')).toBe('58412181');
  });
});

describe('C-EQUIPO-LIDER-REYES · la pantalla', () => {
  const s = readFileSync(join(import.meta.dirname, 'EquipoDelLider.tsx'), 'utf8');
  const equipo = readFileSync(join(import.meta.dirname, 'MiEquipo.tsx'), 'utf8');
  it('los cuatro contadores arriba y el resumen', () => {
    for (const id of ['equipo-registrados', 'equipo-listos', 'equipo-conectados', 'equipo-falta'])
      expect(s).toContain(`'${id}'`);
    expect(s).toContain('testID="equipo-resumen"');
  });
  it('cada persona: conectado, luz, WhatsApp y llamar; aceptar o rechazar la solicitud', () => {
    expect(s).toMatch(/https:\/\/wa\.me\/\$\{digitos\}/);
    expect(s).toMatch(/tel:\+\$\{digitos\}/);
    expect(s).toMatch(/\/datos\/repartidor\/linea\/solicitudes\//);
    expect(s).toContain("conectado: 'Conectado ahora'");
    expect(s).toContain("puede: 'Puede trabajar'");
  });
  it('dice «equipo», nunca «línea», y no muestra nada sensible', () => {
    const textos = s.slice(s.indexOf('const T = {'), s.indexOf('export type PersonaEquipo'));
    expect(textos).not.toMatch(/línea|\bline\b/i);
    const persona = s.slice(
      s.indexOf('export type PersonaEquipo'),
      s.indexOf('export type ContadoresEquipo'),
    );
    for (const prohibido of ['correo', 'cedula', 'documento', 'foto', 'saldo'])
      expect(persona).not.toContain(prohibido);
  });
  it('«Mi equipo» usa la vista del líder', () => {
    expect(equipo).toMatch(/<EquipoDelLider/);
    expect(equipo).toMatch(/ayudaLider:\s+'Tu gente desde que se registra/);
  });
});
