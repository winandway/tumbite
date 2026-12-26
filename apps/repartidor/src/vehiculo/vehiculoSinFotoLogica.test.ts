import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  type VehiculoConDocs,
  faltaFotoFrente,
  lineaFaltaFoto,
  pasoFotosSolas,
  tieneVehiculoPorCompletar,
  vehiculoParaFotos,
  porQueNoTermina,
} from './vehiculoSinFotoLogica';

/**
 * C-VEHICULO-SIN-FOTOS (26 dic 2026, caso real: 103 conductores con el vehículo guardado y ninguna foto)
 * — todos los países. Quien cerró la app entre los datos y las fotos vuelve directo a las fotos de ESE
 * vehículo, lee qué le falta y nunca ve su vehículo como terminado sin la foto del frente.
 */
const v = (x: Partial<VehiculoConDocs> = {}): VehiculoConDocs => ({
  id: 'v1',
  tipo: 'moto',
  estado: 'registrado',
  documentos: [],
  ...x,
});
const frente = (estado: string) => [{ tipo: 'foto_frente', estado }];

describe('C-VEHICULO-SIN-FOTOS · a qué vehículo se le toman las fotos', () => {
  it('el registrado sin la foto del frente', () => {
    expect(vehiculoParaFotos([v()])).toEqual({ id: 'v1', tipo: 'moto' });
    // Solo la de la placa, o una del frente rechazada: sigue faltando.
    expect(
      vehiculoParaFotos([v({ documentos: [{ tipo: 'foto_placa', estado: 'pendiente' }] })]),
    ).not.toBeNull();
    expect(vehiculoParaFotos([v({ documentos: frente('rechazado') })])).not.toBeNull();
  });
  it('con la del frente pendiente o aprobada, ninguno', () => {
    expect(vehiculoParaFotos([v({ documentos: frente('pendiente') })])).toBeNull();
    expect(vehiculoParaFotos([v({ documentos: frente('aprobado') })])).toBeNull();
  });
  it('si ya tiene otro en revisión o aprobado, no se le interrumpe', () => {
    for (const estado of ['en_revision', 'aprobado'])
      expect(vehiculoParaFotos([v(), v({ id: 'v2', estado })]), estado).toBeNull();
    // Uno rechazado o suspendido no le sirve para trabajar: sí se le lleva.
    expect(vehiculoParaFotos([v(), v({ id: 'v2', estado: 'rechazado' })])?.id).toBe('v1');
  });
  it('con varios sin foto, el último que registró; sin vehículos, ninguno', () => {
    expect(vehiculoParaFotos([v(), v({ id: 'v2', tipo: 'carro' })])).toEqual({
      id: 'v2',
      tipo: 'carro',
    });
    expect(vehiculoParaFotos([])).toBeNull();
  });
  it('bicicleta y a pie no llevan fotos', () => {
    expect(vehiculoParaFotos([v({ tipo: 'bicicleta' })])).toBeNull();
    expect(vehiculoParaFotos([v({ tipo: 'a_pie' })])).toBeNull();
  });
  it('falta la foto del frente, aunque esté la de la placa', () => {
    expect(faltaFotoFrente([{ tipo: 'foto_placa', estado: 'aprobado' }])).toBe(true);
    expect(faltaFotoFrente(frente('pendiente'))).toBe(false);
  });
});

describe('C-VEHICULO-SIN-FOTOS · cuándo se abre solo', () => {
  const base = {
    interrumpido: false,
    cargado: true,
    faltas: [{ clave: 'vehiculo_sin_enviar', quien: 'conductor' as const, vehiculoId: 'v1' }],
  };
  it('en el inicio, cargado y con un vehículo por completar, se miran sus documentos', () => {
    expect(pasoFotosSolas(base)).toBe('mirar');
  });
  it('sin la falta `foto_vehiculo` también: esa solo existe en países con fecha de corte', () => {
    expect(tieneVehiculoPorCompletar(base.faltas)).toBe(true);
  });
  it('con otra pantalla, un enlace, un viaje u oferta: ya no en esta apertura', () => {
    expect(pasoFotosSolas({ ...base, interrumpido: true })).toBe('descartar');
    expect(pasoFotosSolas({ ...base, interrumpido: true, cargado: false })).toBe('descartar');
  });
  it('mientras carga, espera', () => {
    expect(pasoFotosSolas({ ...base, cargado: false })).toBe('esperar');
    expect(pasoFotosSolas({ ...base, faltas: null })).toBe('esperar');
  });
  it('sin nada del vehículo por hacer no se pide la lista (ninguna petición de más)', () => {
    expect(pasoFotosSolas({ ...base, faltas: [] })).toBe('descartar');
    expect(
      pasoFotosSolas({ ...base, faltas: [{ clave: 'sin_vehiculo', quien: 'conductor' }] }),
    ).toBe('descartar');
    expect(
      pasoFotosSolas({
        ...base,
        faltas: [{ clave: 'vehiculo_en_revision', quien: 'divoox', vehiculoId: 'v1' }],
      }),
    ).toBe('descartar');
  });
});

describe('C-VEHICULO-SIN-FOTOS · la línea de arriba', () => {
  it('con el género de cada vehículo, en español', () => {
    expect(lineaFaltaFoto('moto', 'es')).toBe('Tu moto quedó guardada. Falta su foto.');
    expect(lineaFaltaFoto('carro', 'es')).toMatch(/^Tu carro quedó guardado\./);
    expect(lineaFaltaFoto('scooter', 'es')).toMatch(/^Tu scooter quedó guardado\./);
    expect(lineaFaltaFoto('motocarga', 'es')).toMatch(/^Tu motocarga quedó guardada\./);
    expect(lineaFaltaFoto('motocarro', 'es')).toMatch(/^Tu motocarro quedó guardado\./);
    expect(lineaFaltaFoto('otro', 'es')).toMatch(/^Tu vehículo quedó guardado\./);
  });
  it('no dice «solo»: Driver no sabe si además le falta otro paso', () => {
    expect(lineaFaltaFoto('moto', 'es')).not.toMatch(/solo/i);
    expect(lineaFaltaFoto('moto', 'en')).not.toMatch(/only/i);
  });
  it('en inglés', () => {
    expect(lineaFaltaFoto('carro', 'en')).toBe('Your car is saved. Its photo is still missing.');
  });
});

describe('C-VEHICULO-SIN-FOTOS · candado de las pantallas', () => {
  const leer = (r: string) => readFileSync(join(import.meta.dirname, '..', r), 'utf8');
  const inicio = leer('Inicio.tsx');
  const agregar = leer('vehiculo/AgregarVehiculo.tsx');
  const gancho = leer('vehiculo/useFotosSolas.ts');

  it('Inicio abre las fotos del vehículo guardado, sin pisar un viaje, una oferta ni un enlace', () => {
    const i = inicio.indexOf('useFotosSolas({');
    expect(i).toBeGreaterThan(0);
    const llamada = inicio.slice(i, inicio.indexOf('});', i));
    for (const x of [
      "vista !== 'inicio'",
      'enlaceEntrante',
      'viajeActivo',
      'hayOfertaAVista',
      'estado?.activo',
      'enBloque',
      'cierreAbierto',
      'hojaSinAvisos.abierta',
      'hayQueMostrarAvisoIa(papeles.v)',
    ])
      expect(llamada, x).toContain(x);
    // Un aviso tocado manda: en esta apertura ya no se abre solo.
    const toque = inicio.slice(
      inicio.indexOf('const alTocarAviso'),
      inicio.indexOf('ofertaDelToque(d)'),
    );
    expect(toque).toContain('fotosSolasVistas.current = true');
  });
  it('se abre una sola vez por apertura', () => {
    expect(gancho).toContain('if (vistasRef.current');
    expect(gancho).toMatch(/vistasRef\.current = true;\s+abrirRef\.current\(v\)/);
  });
  it('la pantalla recibe el vehículo exacto', () => {
    const p = inicio.slice(inicio.indexOf("if (vista === 'fotosVehiculo'"));
    expect(p.slice(0, 900)).toContain('vehiculoInicial={fotosDe}');
  });
  it('«Tomar la foto» lleva a las fotos de ese vehículo, no al alta ni a los datos', () => {
    const caso = inicio.slice(
      inicio.indexOf("case 'vehiculo':"),
      inicio.indexOf("case 'activar_vehiculo':"),
    );
    expect(caso).toMatch(/f\.clave === 'foto_vehiculo' && f\.vehiculoId/);
    expect(caso.indexOf('abrirFotosDe(')).toBeLessThan(caso.indexOf("setVista('vehiculo')"));
  });
  it('nace en el paso de fotos, con su propio borrador', () => {
    expect(agregar).toContain(
      "{ paso: 'fotos', tipo: vehiculoInicial.tipo, vehiculoId: vehiculoInicial.id }",
    );
    expect(agregar).toContain('driver-agregar-vehiculo-fotos-${vehiculoInicial.id}');
  });
  it('sin la foto del frente no se puede terminar, y se dice por qué', () => {
    // El botón se apaga por lo que diga la pieza pura, y cada motivo tiene su texto a la vista.
    expect(agregar).toContain(
      'const traba = porQueNoTermina({ cargado, conError: Boolean(error), sinFrente });',
    );
    expect(agregar).toMatch(/traba \? \(\s*<Pressable\s+disabled\b/);
    expect(agregar).toContain("const falta = traba === 'falta_frente';");
    expect(agregar).toContain('testID="agregar-vehiculo-fotos-sin-leer"');
    expect(agregar).toContain('testID="agregar-vehiculo-falta-frente"');
    expect(agregar).toContain("faltaFrente: 'Falta la foto del frente.'");
    const terminar = agregar.slice(agregar.indexOf('async function terminar()'));
    expect(terminar.indexOf('if (conMotor && sinFrente)')).toBeGreaterThan(0);
    expect(terminar.indexOf('if (conMotor && sinFrente)')).toBeLessThan(
      terminar.indexOf('/enviar`'),
    );
  });
});

describe('C-VEHICULO-SIN-FOTOS · por qué «Terminar» no se puede tocar', () => {
  it('antes de leer las fotos no dice que falta la del frente: dice que las está leyendo', () => {
    expect(porQueNoTermina({ cargado: false, conError: false, sinFrente: true })).toBe('leyendo');
  });
  it('si la lectura falló, lo dice (nunca un botón apagado sin su porqué)', () => {
    expect(porQueNoTermina({ cargado: false, conError: true, sinFrente: true })).toBe('sin_leer');
  });
  it('con las fotos leídas y sin la del frente, falta la del frente', () => {
    expect(porQueNoTermina({ cargado: true, conError: false, sinFrente: true })).toBe(
      'falta_frente',
    );
  });
  it('con la foto del frente subida se puede terminar, aunque antes hubiera fallado algo', () => {
    expect(porQueNoTermina({ cargado: true, conError: true, sinFrente: false })).toBeNull();
  });
});
