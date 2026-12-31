import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { celularVisible, mensajeWhatsApp, queLeFalta, soloDigitos } from './equipoLiderTextos';
import { filtrarEquipo, haceCuanto, ordenEquipo, seccionesEquipo } from './seccionesEquipo';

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
  it('C-ESTADO-MIEMBRO: arriba listos, con pendientes y conectados; registrados, trabajando y directos en el resumen', () => {
    for (const id of ['equipo-listos', 'equipo-con-pendientes', 'equipo-conectados'])
      expect(s).toContain(`'${id}'`);
    expect(s).toContain('testID="equipo-resumen"');
    expect(s).toContain('t.resumenEquipo(k.registrados, k.trabajando ?? 0, k.directos ?? 0)');
  });
  it('C-ESTADO-MIEMBRO: una sola lista ordenada, chulito o X, bombillo y la ficha al tocar, con la ficha única y sin «+N»', () => {
    expect(s).toContain('testID="equipo-gente"');
    expect(s).toMatch(/ordenEquipo\(\[\s*\.\.\.filtrarEquipo\(personas, filtro, busqueda\)/);
    expect(s).toContain("nombre={p.puede ? 'checkmark-circle' : 'close-circle'}");
    expect(s).toContain('testID={`equipo-bombillo-${p.id}`}');
    expect(s).toContain('testID={`equipo-ficha-${p.id}`}');
    expect(s).toContain('haceCuanto(p.vistoEn, idioma)');
    // La ficha es la pieza única del paquete compartido (la misma del buscador público).
    expect(s).toMatch(/fichasDe\(/);
    expect(s).toMatch(/mensajeFaltas\(/);
    expect(s).not.toMatch(/`\+\$\{/);
  });
  it('cada persona: conectado, luz, WhatsApp y llamar', () => {
    expect(s).toMatch(/https:\/\/wa\.me\/\$\{digitos\}/);
    expect(s).toMatch(/tel:\+\$\{digitos\}/);
    expect(s).toContain("conectado: 'Conectado ahora'");
    expect(s).toContain("listoTrabajar: 'Listo para trabajar'");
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

describe('C-ESTADO-MIEMBRO · el orden y la última conexión', () => {
  const p = (id: string, puede: boolean, conectado: boolean, trabajando = false) => ({
    id,
    puede,
    conectado,
    trabajando,
  });
  it('primero los pendientes (conectados antes), después los listos (conectados antes)', () => {
    const orden = ordenEquipo([
      p('listo-off', true, false),
      p('falta-off', false, false),
      p('listo-on', true, true),
      p('falta-on', false, true),
      p('falta-viaje', false, false, true),
    ]).map((x) => x.id);
    expect(orden).toEqual(['falta-on', 'falta-viaje', 'falta-off', 'listo-on', 'listo-off']);
  });
  it('«hace X» desde la fecha de la base, en los dos idiomas', () => {
    const ahora = Date.parse('2026-12-02T12:00:00Z');
    expect(haceCuanto('2026-12-02 11:59:40', 'es', ahora)).toBe('hace un momento');
    expect(haceCuanto('2026-12-02 11:45:00', 'es', ahora)).toBe('hace 15 min');
    expect(haceCuanto('2026-12-02 09:00:00', 'es', ahora)).toBe('hace 3 h');
    expect(haceCuanto('2026-12-01 10:00:00', 'es', ahora)).toBe('hace 1 día');
    expect(haceCuanto('2026-11-28 10:00:00', 'en', ahora)).toBe('4 days ago');
    expect(haceCuanto(null, 'es', ahora)).toBe('');
  });
});

describe('C-CLIENTES-GERENTE-OFICIAL · la sección de clientes', () => {
  const s = readFileSync(join(import.meta.dirname, 'EquipoDelLider.tsx'), 'utf8');
  it('solo con nombre, celular confirmado y primer viaje; sin dinero ni promesas de ganancia', () => {
    expect(s).toContain('testID="equipo-clientes"');
    const textos = s.slice(s.indexOf('// C-CLIENTES-GERENTE-OFICIAL\n'), s.indexOf('  en: {'));
    expect(textos).toContain('Clientes de tu ciudad');
    expect(textos).not.toMatch(/gan(a|á)|comisi|USD|saldo|dinero/i);
    const tipo = s.slice(
      s.indexOf('export type ClienteDeGerente'),
      s.indexOf('export type EquipoLider'),
    );
    for (const prohibido of ['telefono', 'correo', 'monto', 'saldo'])
      expect(tipo).not.toContain(prohibido);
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

/**
 * C-MI-EQUIPO-A-LA-VISTA (2 dic 2026, Rubén y Elensi, Gerentes de El Vigía, no encontraban su equipo: era
 * la fila diez de «Cuenta»). Para el Gerente, «Mi equipo» va arriba de todo en «Cuenta» y en una
 * tarjeta en Inicio.
 */
describe('C-MI-EQUIPO-A-LA-VISTA', () => {
  const cuenta = readFileSync(
    join(import.meta.dirname, '..', 'rediseno', 'CuentaDriver.tsx'),
    'utf8',
  );
  const inicio = readFileSync(join(import.meta.dirname, '..', 'Inicio.tsx'), 'utf8');
  it('en «Cuenta», la lista del Gerente va antes que todo lo de conductor y no se repite abajo', () => {
    const cuerpo = cuenta.slice(cuenta.indexOf('export function CuentaDriver'));
    expect(cuerpo.indexOf('testID="cuenta-lista-gerente"')).toBeGreaterThan(-1);
    expect(cuerpo.indexOf('testID="cuenta-lista-gerente"')).toBeLessThan(
      cuerpo.indexOf('testID="cuenta-lista-trabajo"'),
    );
    expect(cuerpo).toContain('{gerente ? null : (');
  });
  it('Inicio muestra «Mi equipo» al Gerente y «Cuenta» recibe si es Gerente', () => {
    expect(inicio).toContain('{estado?.lideraEquipo ? (');
    expect(inicio).toContain('testID="inicio-mi-equipo-abrir"');
    expect(inicio).toContain('gerente={Boolean(estado?.lideraEquipo)}');
  });
});

/**
 * C-EQUIPO-CONTACTAR (6 dic 2026, Richard: a Yusbaldo lo llaman pidiendo carros y no sabe cómo contactar a
 * su gente). Filtros (todos, conectados, carros, motos), búsqueda por nombre o placa, el vehículo y el
 * teléfono de cada uno a un toque, el mapa de los conectados y «Pedirle que se conecte».
 */
describe('C-EQUIPO-CONTACTAR', () => {
  const s = readFileSync(join(import.meta.dirname, 'EquipoDelLider.tsx'), 'utf8');
  const g = (id: string, nombre: string, extra: Record<string, unknown> = {}) => ({
    id,
    nombre,
    conectado: false,
    trabajando: false,
    vehiculo: null as { tipo: string; placa: string } | null,
    ...extra,
  });
  const gente = [
    g('a', 'Ana Pérez', { conectado: true, vehiculo: { tipo: 'carro', placa: 'AB123CD' } }),
    g('b', 'Beto Ruiz', { vehiculo: { tipo: 'moto', placa: 'XY-45' } }),
    g('c', 'Carla Díaz', { trabajando: true, vehiculo: { tipo: 'carro', placa: 'ZZ9' } }),
    g('d', 'Dora Sin Vehículo'),
  ];
  it('filtra por conectados (o en viaje), carros y motos', () => {
    const ids = (f: Parameters<typeof filtrarEquipo>[1]) =>
      filtrarEquipo(gente, f, '').map((p) => p.id);
    expect(ids('todos')).toEqual(['a', 'b', 'c', 'd']);
    expect(ids('conectados')).toEqual(['a', 'c']);
    expect(ids('carros')).toEqual(['a', 'c']);
    expect(ids('motos')).toEqual(['b']);
  });
  it('busca por nombre sin acentos y por placa sin guiones ni espacios', () => {
    expect(filtrarEquipo(gente, 'todos', 'diaz').map((p) => p.id)).toEqual(['c']);
    expect(filtrarEquipo(gente, 'todos', 'xy45').map((p) => p.id)).toEqual(['b']);
    expect(filtrarEquipo(gente, 'motos', 'ana')).toEqual([]);
  });
  it('la pantalla trae filtros, buscador, mapa, vehículo, teléfono a la vista y pedir conexión', () => {
    for (const id of [
      'testID={`equipo-filtro-${f}`}',
      'testID="equipo-buscar"',
      'testID="equipo-mapa"',
      'testID="equipo-mapa-ficha"',
      'testID={`equipo-vehiculo-${p.id}`}',
      'testID={`equipo-pedir-conexion-${p.id}`}',
    ])
      expect(s).toContain(id);
    expect(s).toContain('`/datos/repartidor/mi-equipo/${p.id}/pedir-conexion`');
    // El botón solo aparece para quien NO está conectado ni en un viaje.
    expect(s).toMatch(
      /\{!enLinea\(p\) \? \(\s*<View style=\{\{ gap: 4 \}\}>\s*<Boton\s*texto=\{t\.pedirConexion\}/,
    );
    // El mapa solo con quien trae ubicación (el servidor la manda solo de conectados y libres).
    expect(s).toContain('.filter((p) => p.ubicacion)');
  });
});

describe('C-EQUIPO-GRANDE-SE-BUSCA · Driver busca en todo el equipo', () => {
  const s = readFileSync(join(import.meta.dirname, 'EquipoDelLider.tsx'), 'utf8');
  it('con el equipo incompleto pregunta al servidor y junta lo que encuentra', () => {
    expect(s).toContain("'/datos/repartidor/mi-equipo/buscar'");
    expect(s).toContain('useBuscarEquipo(busqueda, Boolean(equipo.parcial), buscar, equipo)');
    expect(s).toMatch(/\.\.\.filtrarEquipo\(encontradas, filtro, ''\)/);
  });
  it('dice a quiénes cuentan los números y no dice «nadie» si hay más, si falla o si faltan letras', () => {
    expect(s).toContain('testID="equipo-solo-vistos"');
    expect(s).toMatch(
      /!lista\.length &&\s*!enTodo\.buscando &&\s*!enTodo\.fallo &&\s*!enTodo\.faltanLetras &&\s*!enTodo\.hayMas/,
    );
  });
  it('lo encontrado respeta el filtro elegido, y el nombre se busca en cualquier orden', () => {
    const p = {
      nombre: 'Jesús Márquez',
      conectado: false,
      vehiculo: { tipo: 'moto', placa: 'A1' },
    };
    expect(filtrarEquipo([p], 'carros', '')).toEqual([]);
    expect(filtrarEquipo([p], 'todos', 'marquez jesus')).toEqual([p]);
  });
});
