import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { celularVisible, mensajeWhatsApp, queLeFalta, soloDigitos } from './equipoLiderTextos';
import { seccionesEquipo } from './seccionesEquipo';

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
      'Hola Ana, soy tu Gerente de Zona en Divoox. Para empezar a trabajar te falta recargar saldo. ¿Te ayudo?',
    );
    expect(soloDigitos('+58 412-181')).toBe('58412181');
  });
});

describe('C-FICHA-FALTA · el número a la vista junto a WhatsApp y Llamar', () => {
  it('se lee por grupos, con su código de país', () => {
    expect(celularVisible('12485551234')).toBe('+1 248 555 1234');
    expect(celularVisible('+58 412-181-2345')).toBe('+58 412 181 2345');
    expect(celularVisible('51987654321')).toBe('+51 987 654 321');
    expect(celularVisible('573001234567')).toBe('+57 300 123 4567');
    expect(celularVisible('')).toBe('');
  });
  it('la tarjeta lo muestra al lado de los botones', () => {
    const s = readFileSync(join(import.meta.dirname, 'EquipoDelLider.tsx'), 'utf8');
    expect(s).toContain('testID={`equipo-celular-${p.id}`}');
    expect(s).toContain('celularVisible(digitos)');
  });
});

describe('C-EQUIPO-LIDER-REYES · la pantalla', () => {
  const s = readFileSync(join(import.meta.dirname, 'EquipoDelLider.tsx'), 'utf8');
  const equipo = readFileSync(join(import.meta.dirname, 'MiEquipo.tsx'), 'utf8');
  it('C-FICHA-FALTA: los cuatro contadores arriba (conectados, trabajando, registrados, directos) y el resumen', () => {
    for (const id of [
      'equipo-conectados',
      'equipo-trabajando',
      'equipo-registrados',
      'equipo-directos',
    ])
      expect(s).toContain(`'${id}'`);
    expect(s).toContain('testID="equipo-resumen"');
  });
  it('C-FICHA-FALTA: «Pueden trabajar» arriba y «Le falta a mi equipo» abajo, con la ficha única y sin «+N»', () => {
    expect(s).toContain('testID="equipo-pueden"');
    expect(s).toContain('testID="equipo-le-falta"');
    expect(s.indexOf('testID="equipo-pueden"')).toBeLessThan(s.indexOf('testID="equipo-le-falta"'));
    // La ficha es la pieza única del paquete compartido (la misma del buscador público).
    expect(s).toMatch(/fichasDe\(/);
    expect(s).toMatch(/mensajeFaltas\(/);
    expect(s).not.toMatch(/`\+\$\{/);
  });
  it('cada persona: conectado, luz, WhatsApp y llamar', () => {
    expect(s).toMatch(/https:\/\/wa\.me\/\$\{digitos\}/);
    expect(s).toMatch(/tel:\+\$\{digitos\}/);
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

describe('C-FICHA-FALTA · las secciones de «Mi equipo»', () => {
  const p = (id: string, puede: boolean, estado: 'miembro' | 'solicitud' = 'miembro') => ({
    id,
    puede,
    estado,
  });
  it('quien pasa a verde sale de «Le falta» y sube a «Pueden trabajar»; abajo solo los pendientes', () => {
    const antes = seccionesEquipo([p('a', false), p('b', true), p('c', false)]);
    expect(antes.pueden.map((x) => x.id)).toEqual(['b']);
    expect(antes.pendientes.map((x) => x.id)).toEqual(['a', 'c']);
    const despues = seccionesEquipo([p('a', true), p('b', true), p('c', false)]);
    expect(despues.pueden.map((x) => x.id)).toEqual(['a', 'b']);
    expect(despues.pendientes.map((x) => x.id)).toEqual(['c']);
  });
  it('C-EQUIPO-SIN-ACEPTAR: una «solicitud» vieja es un miembro más (nadie espera que lo acepten)', () => {
    const s = seccionesEquipo([p('a', false, 'solicitud'), p('b', false)]);
    expect(s.pendientes.map((x) => x.id)).toEqual(['a', 'b']);
  });
});

/**
 * C-EQUIPO-SIN-ACEPTAR (1 dic 2026, Richard: «¿para qué va a aceptarlo? Es su equipo… con 300 Gerentes y
 * 2.000 personas no podemos depender de que alguien acepte») — todos los países. «Mi equipo» del Gerente
 * no tiene «Por aceptar», ni «Aceptar», ni «Rechazar». Comprobado en ROJO con la pantalla vieja.
 */
describe('C-EQUIPO-SIN-ACEPTAR · Mi equipo sin aceptar', () => {
  const s = readFileSync(join(import.meta.dirname, 'EquipoDelLider.tsx'), 'utf8');
  it('no hay botón ni lista de aceptar en «Mi equipo»', () => {
    expect(s).not.toMatch(/linea\/solicitudes/);
    expect(s).not.toMatch(/Por aceptar|To accept|'Aceptar'|'Accept'|Rechazar|Decline/);
    expect(s).not.toMatch(/equipo-por-aceptar|equipo-aceptar-/);
  });
});
