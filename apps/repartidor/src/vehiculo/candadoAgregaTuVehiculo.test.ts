import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  carroceriasDelCarro,
  esDeCarga,
  plazasAlElegir,
  fotosQueFaltan,
  papelesDeAlta,
  serviciosParaActivar,
  tiposDisponibles,
} from './tiposVehiculo';

/**
 * C-AGREGA-TU-VEHICULO (27 nov 2026, Richard lo vio en su Android: «el paso de la moto es confuso: no
 * se entiende dónde está el perfil, ni cómo agregar la moto, ni cómo elegir el tipo») — todos los
 * países. Una sola entrada, «Agrega tu vehículo», para todo conductor: con qué vas a trabajar, datos
 * con el nombre arriba y fotos en el mismo recorrido, y al terminar el vehículo REAL queda guardado
 * (`/datos/conductor/vehiculos`). «Datos para Comida y Envíos» ya no escribe el vehículo (eran datos
 * sueltos que no creaban el vehículo y el panel decía que no había ninguno).
 */
const raiz = join(import.meta.dirname, '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');

describe('C-AGREGA-TU-VEHICULO', () => {
  const agregar = leer('vehiculo/AgregarVehiculo.tsx');
  const misDatos = leer('MisDatos.tsx');
  const perfil = leer('servicios/PerfilAcordeon.tsx');
  const textos = leer('servicios/textos.ts');
  const agregarServicio = leer('servicios/AgregarServicio.tsx');

  it('«Datos para Comida y Envíos» ya no tiene casillas del vehículo', () => {
    expect(misDatos).not.toMatch(/campo\('(marca|modelo|anio|color|placa)'/);
    expect(misDatos).not.toMatch(/t\.(marca|modelo|placa)\b/);
    expect(misDatos).toContain('<AgregarVehiculo');
    expect(misDatos).toContain('misdatos-tu-vehiculo');
    // El servidor sigue exigiendo el tipo: los campos del vehículo se mandan tal como vinieron.
    expect(misDatos).toContain("api.pedir('PUT', '/datos/repartidor/datos', v)");
    expect(textos).not.toContain('tu vehículo de reparto');
  });

  it('el perfil ofrece «Agrega tu vehículo» a todos, también a quien solo hace Comida', () => {
    expect(textos).toContain("agregaTuVehiculo: 'Agrega tu vehículo'");
    expect(perfil).toContain('t.agregaTuVehiculo');
    // Sin condición de «ofrece Moto o Carro»: el botón ya no depende del servicio.
    expect(perfil).not.toMatch(/ofrece\('(moto|carro)'\)/);
    expect(perfil).not.toContain('t.agregarMoto');
    expect(perfil).not.toContain('t.agregarCarro');
    expect(perfil).toContain('<AgregarVehiculo');
  });

  it('un vehículo en revisión se ve en gris con «En revisión»', () => {
    expect(perfil).toMatch(/v\.estado === 'en_revision' \? COLOR\.superficie/);
    expect(perfil).toContain('t.enRevisionVehiculo');
  });

  it('«Agregar servicio» abre el mismo recorrido para el vehículo', () => {
    expect(agregarServicio).toContain('<AgregarVehiculo');
  });

  it('el recorrido pide las fotos del frente y de la placa ANTES de terminar', () => {
    expect(agregar).toContain('fotosQueFaltan(');
    expect(agregar).toContain("'foto_frente'");
    // La validación va en el paso de fotos, antes de `return true` que dispara terminar.
    expect(agregar).toMatch(/fotosQueFaltan\([\s\S]{0,400}return false[\s\S]{0,200}return true/);
    expect(agregar).toContain('/documentos?tipo=');
  });

  it('el recorrido guarda el vehículo REAL en el servidor y lo envía a revisión', () => {
    expect(agregar).toContain("'/datos/conductor/vehiculos'");
    expect(agregar).toContain('/datos/conductor/vehiculos/${guardado.id}');
    expect(agregar).toContain('/enviar');
    expect(agregar).toContain('<FormularioPorPasos');
    expect(agregar).toContain('useBorrador');
    // El borrador solo se limpia cuando el servidor confirmó el envío.
    expect(agregar).toMatch(/\/enviar[\s\S]{0,600}await b\.limpiar\(\)/);
  });

  it('cada casilla lleva su nombre arriba y su tipo (año y placa)', () => {
    expect(agregar).toContain("tipo={campo === 'anio' ? 'anioVehiculo'");
    expect(agregar).toContain('etiqueta={etiqueta}');
  });
});

describe('tipos y fotos del recorrido', () => {
  // 29 nov 2026: Yuswaldo (Ciudad Guayana, solo mototaxi) veía solo Moto y Carro. Los cinco salen
  // SIEMPRE, sean cuales sean sus servicios (con la regla vieja, ['moto'] daba solo ['moto']).
  const cinco = ['moto', 'carro', 'scooter', 'bicicleta', 'a_pie'];
  const conServicios = tiposDisponibles as (s?: readonly string[]) => string[];
  it('los cinco vehículos se ofrecen siempre, también a quien solo hace Moto o Carro', () => {
    for (const s of [['moto'], ['carro'], ['moto', 'carro'], ['comida'], ['envios'], undefined])
      expect(conServicios(s)).toEqual(cinco);
  });

  it('si el vehículo no sirve para sus servicios, se ofrecen los que sí (nunca un callejón)', () => {
    expect(serviciosParaActivar('a_pie', ['moto'])).toEqual(['envios', 'comida']);
    expect(serviciosParaActivar('bicicleta', ['moto', 'carro'])).toEqual(['envios', 'comida']);
    expect(serviciosParaActivar('scooter', ['carro'])).toEqual(['envios', 'comida']);
    expect(serviciosParaActivar('moto', ['carro'])).toEqual(['moto']);
    // Ya le sirve: nada que activar.
    expect(serviciosParaActivar('moto', ['moto'])).toEqual([]);
    expect(serviciosParaActivar('a_pie', ['comida'])).toEqual([]);
    expect(serviciosParaActivar('carro', ['envios'])).toEqual([]);
    // Sin saber sus servicios, no se avisa nada.
    expect(serviciosParaActivar('a_pie', undefined)).toEqual([]);
  });

  it('la pantalla muestra los cinco en tarjetas de tamaño normal y el aviso con un toque', () => {
    const agregar = leer('vehiculo/AgregarVehiculo.tsx');
    // C-MOTOCARRO: la lista de tarjetas sale de `opcionesDeVehiculo`, que lleva SIEMPRE los cinco
    // (candadoMotocarga.test.ts) y suma «Motocarro» y «Motocarga» donde el país los ofrece.
    expect(agregar).toContain('opcionesDeVehiculo(');
    expect(agregar).toContain('serviciosParaActivar(');
    expect(agregar).toContain('testID="vehiculo-aviso-servicios"');
    expect(agregar).toContain('/datos/conductor/servicios/${s}/solicitar');
    // Candado visual: las tarjetas no vuelven a crecer (ni la última a todo el ancho).
    const tarjeta = agregar.slice(agregar.indexOf('testID={`vehiculo-tipo-${id}`}'));
    const desde = tarjeta.slice(tarjeta.indexOf('style={{'));
    const estilo = desde.slice(0, desde.indexOf('}}'));
    expect(estilo).not.toMatch(/flexGrow:\s*1/);
    const alto = Number(/minHeight:\s*(\d+)/.exec(estilo)?.[1] ?? 999);
    expect(alto).toBeLessThanOrEqual(104);
    expect(estilo).toMatch(/width: '31%'/);
  });

  it('las fotos del frente y la placa van primero y obligan a terminar', () => {
    expect(papelesDeAlta(['registro', 'foto_frente', 'seguro'], 'moto', []).slice(0, 3)).toEqual([
      'foto_frente',
      'foto_placa',
      'registro',
    ]);
    expect(papelesDeAlta(undefined, 'scooter', [])).toEqual([
      'foto_frente',
      'foto_placa',
      'registro',
      'seguro',
    ]);
    expect(fotosQueFaltan([])).toEqual(['foto_frente', 'foto_placa']);
    expect(fotosQueFaltan([{ tipo: 'foto_frente', estado: 'pendiente' }])).toEqual(['foto_placa']);
    expect(
      fotosQueFaltan([
        { tipo: 'foto_frente', estado: 'pendiente' },
        { tipo: 'foto_placa', estado: 'aprobado' },
      ]),
    ).toEqual([]);
    // Una foto rechazada no cuenta: hay que subir otra.
    expect(fotosQueFaltan([{ tipo: 'foto_frente', estado: 'rechazado' }])).toContain('foto_frente');
  });
});

/**
 * C-CAMIONETA (6 dic 2026, orden de Richard por Gerencia) — todos los países. Al elegir «Carro» se
 * elige su carrocería (auto, camioneta de pasajeros, van, pick-up y camiones) y sus plazas. La carga
 * se registra con sus papeles, pero no ofrece encender viajes de pasajeros.
 */
describe('C-CAMIONETA: carrocería del carro en «Agrega tu vehículo»', () => {
  const agregar = leer('vehiculo/AgregarVehiculo.tsx');

  // 7 dic 2026: en la captura salían cortados («Camioneta de pa…», «Camión de muda…»).
  it('el nombre de cada carrocería se lee entero: baja a dos renglones, nunca se corta', () => {
    const i = agregar.indexOf('testID="vehiculo-carrocerias"');
    const titulo = agregar.slice(i, agregar.indexOf('{ayudaCarroceria(c, idioma)}', i));
    expect(titulo).toContain('{etiquetaCarroceria(c, idioma)}\n');
    expect(titulo).not.toContain('numberOfLines={1}');
  });

  it('las diez carrocerías se ofrecen siempre dentro de Carro, sin quitar las cinco tarjetas', () => {
    expect(carroceriasDelCarro()).toEqual([
      'auto',
      'camioneta',
      'van',
      'pickup',
      'pickup_doble',
      'camion_350',
      'camion_cerrado',
      'camion_refrigerado',
      'camion_mudanza',
      'ambulancia',
    ]);
    expect(tiposDisponibles()).toEqual(['moto', 'carro', 'scooter', 'bicicleta', 'a_pie']);
  });

  it('elegir camioneta pone 6 plazas para pasajeros (y van 8) si no las había cambiado', () => {
    expect(plazasAlElegir('camioneta', '', 'auto')).toBe('6');
    expect(plazasAlElegir('van', '4', 'auto')).toBe('8'); // 4 era la del auto: se cambia
    expect(plazasAlElegir('camioneta', '5', 'auto')).toBe('5'); // la puso la persona: se respeta
    expect(plazasAlElegir('auto', '6', 'camioneta')).toBe('4');
  });

  it('un vehículo de carga no ofrece encender viajes de pasajeros: ofrece Carga y mudanzas', () => {
    // C-CARGA (8 dic 2026): antes no ofrecía nada («te avisamos cuando abra»); ahora Carga existe.
    expect(serviciosParaActivar('carro', ['moto'], 'camion_cerrado')).toEqual(['carga']);
    expect(serviciosParaActivar('carro', ['moto'], 'camioneta')).toEqual(['carro']);
    expect(serviciosParaActivar('carro', ['moto'])).toEqual(['carro']);
    expect(esDeCarga('pickup')).toBe(true);
    expect(esDeCarga('van')).toBe(false);
    // La pick-up doble cabina lleva pasajeros Y carga: ofrece encender Carro y Carga.
    expect(esDeCarga('pickup_doble')).toBe(false);
    expect(serviciosParaActivar('carro', ['moto'], 'pickup_doble')).toEqual(['carro', 'carga']);
    expect(esDeCarga(undefined)).toBe(false);
  });

  it('la pantalla manda la carrocería y las plazas, con sus tarjetas y el aviso de carga', () => {
    expect(agregar).toContain('testID={`vehiculo-carroceria-${c}`}');
    expect(agregar).toContain('testID="vehiculo-plazas"');
    expect(agregar).toContain('testID="vehiculo-aviso-carga"');
    expect(agregar).toMatch(/carroceria: v\.carroceria/);
    expect(agregar).toContain('etiquetaCarroceria(');
  });

  it('el alta de Carro con pasajeros también elige auto, camioneta o van y lo manda', () => {
    const alta = leer('viajes/AltaPasajeros.tsx');
    expect(alta).toContain('CARROCERIAS_PASAJEROS.map(');
    expect(alta).toMatch(/carroceria: esCarroceria\(v\.carroceria\)/);
    expect(alta).toContain('PLAZAS_GRANDES');
  });
});

/**
 * C-CARGA (8 dic 2026, orden de Richard: «todo lo de los camiones» funcional en la próxima versión) —
 * todos los países. Un conductor con pick-up, van o camión puede ACTIVAR «Carga y mudanzas» desde
 * «Agrega tu vehículo» (sin segundo registro, como Envíos). La pick-up doble cabina y la van sirven
 * para Carro Y para Carga; el auto y la camioneta de pasajeros, solo para Carro.
 */
describe('C-CARGA: activar Carga y mudanzas con un vehículo de carga', () => {
  const agregar = leer('vehiculo/AgregarVehiculo.tsx');

  it('pick-up y camiones ofrecen Carga; si ya la tiene, nada', () => {
    for (const c of ['pickup', 'camion_350', 'camion_cerrado', 'camion_mudanza'])
      expect(serviciosParaActivar('carro', ['comida'], c), c).toEqual(['carga']);
    expect(serviciosParaActivar('carro', ['carga'], 'camion_mudanza')).toEqual([]);
    expect(serviciosParaActivar('carro', ['envios', 'carga'], 'pickup')).toEqual([]);
  });

  it('van y pick-up doble cabina: Carro y Carga, y solo lo que le falte', () => {
    expect(serviciosParaActivar('carro', ['comida'], 'van')).toEqual(['carro', 'carga']);
    expect(serviciosParaActivar('carro', ['carro'], 'van')).toEqual(['carga']);
    expect(serviciosParaActivar('carro', ['carga'], 'pickup_doble')).toEqual(['carro']);
    expect(serviciosParaActivar('carro', ['carro', 'carga'], 'pickup_doble')).toEqual([]);
  });

  it('un auto o una camioneta de pasajeros nunca ofrecen Carga', () => {
    expect(serviciosParaActivar('carro', ['carro'], 'auto')).toEqual([]);
    expect(serviciosParaActivar('carro', ['moto'], 'auto')).toEqual(['carro']);
    expect(serviciosParaActivar('carro', ['carga'], 'camioneta')).toEqual(['carro']);
    expect(serviciosParaActivar('moto', ['carga'])).toEqual(['moto']);
  });

  it('sin saber sus servicios no se avisa nada (también con carga)', () => {
    expect(serviciosParaActivar('carro', undefined, 'camion_350')).toEqual([]);
    expect(serviciosParaActivar('carro', [], 'van')).toEqual([]);
  });

  it('la pantalla nombra «Carga y mudanzas» y ya no promete avisar cuando abra', () => {
    expect(agregar).toContain("carga: 'carga y mudanzas'");
    expect(agregar).toContain("carga: 'cargo and moving'");
    expect(agregar).not.toMatch(/Te avisamos apenas abramos los envíos de carga/);
    expect(agregar).not.toMatch(/as soon as cargo deliveries open/);
  });
});
