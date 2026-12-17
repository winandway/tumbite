import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { puedeConectar } from '../../../../packages/movil/src/serviciosLogica';
import {
  destinoDePaso,
  detalleServicio,
  franjaPausa,
  hayConectables,
  iconoServicio,
  nombreServicio,
  ordenarServicios,
  serviciosDelVehiculo,
  textoConectadoATodo,
  textoLlevando,
  textoTrasDesconectar,
  tituloLlevando,
  unirLista,
  type ServicioPanel,
} from './logica';
import { textosServicios } from './textos';

// C-SERVICIOS-CONECTADOS (DRIVER.md §2 y §6): lo que dice el panel de servicios del Driver.
const s = (
  servicioId: ServicioPanel['servicioId'],
  estado: ServicioPanel['estado'],
  extra: Partial<ServicioPanel> = {},
): ServicioPanel => ({
  servicioId,
  nombre: servicioId,
  vehiculo: null,
  estado,
  motivo: 'habilitado',
  requisitosFaltantes: [],
  ...extra,
});

describe('texto de pausa según lo que lleva', () => {
  it('C-CARGA-PILOTO: llevando un flete se dice «carga», no «envío»', () => {
    expect(tituloLlevando('envio', 'es', 'carga')).toBe('Estás llevando una carga');
    expect(tituloLlevando('envio', 'en', 'carga')).toBe('You’re moving a load');
    expect(tituloLlevando('envio', 'es', 'envios')).toBe('Estás llevando un envío');
  });

  it('comida, envío y viaje tienen su título y su «hasta cuándo»', () => {
    expect(tituloLlevando('comida', 'es')).toBe('Estás llevando una comida');
    expect(tituloLlevando('envio', 'es')).toBe('Estás llevando un envío');
    expect(tituloLlevando('viaje', 'es')).toBe('Estás llevando un pasajero');
    expect(tituloLlevando('comida', 'en')).toBe('You’re delivering a food order');
    expect(textoLlevando('comida', 'es')).toBe(
      'Lo demás está en pausa. Vuelve solo cuando entregues.',
    );
    expect(textoLlevando('viaje', 'es')).toContain('termine el viaje');
  });

  it('la franja nombra los servicios en pausa y dice hasta cuándo', () => {
    const panel = {
      lleva: { servicioId: 'comida', tipo: 'comida' as const },
      servicios: [
        s('comida', 'haciendo'),
        s('envios', 'en_pausa', { vehiculo: 'moto' }),
        s('moto', 'en_pausa'),
        s('carro', 'desconectado'),
      ],
    };
    const f = franjaPausa(panel, 'es')!;
    expect(f.titulo).toBe('En pausa: Envíos en moto y Moto con pasajero');
    expect(f.texto).toBe('No te llegan ofertas hasta entregar esta comida.');
    expect(
      franjaPausa({ ...panel, lleva: { servicioId: 'envios', tipo: 'envio' } }, 'es')!.texto,
    ).toBe('No te llegan ofertas hasta entregar este envío.');
    expect(franjaPausa(panel, 'en')!.titulo).toBe('Paused: Deliveries by moto and Moto rides');
  });

  it('sin nada que lleve o sin servicios en pausa, no hay franja', () => {
    expect(franjaPausa({ lleva: null, servicios: [s('moto', 'en_pausa')] }, 'es')).toBeNull();
    expect(
      franjaPausa(
        { lleva: { servicioId: 'comida', tipo: 'comida' }, servicios: [s('comida', 'haciendo')] },
        'es',
      ),
    ).toBeNull();
  });
});

describe('la tarjeta según el servidor', () => {
  it('un servicio que no está aprobado nunca ofrece conectar', () => {
    for (const estado of ['en_revision', 'agregar', 'bloqueado_flex', 'en_pausa'] as const)
      expect(puedeConectar(estado), estado).toBe(false);
    expect(puedeConectar('desconectado')).toBe(true);
    expect(hayConectables([s('carro', 'en_revision'), s('envios', 'agregar')])).toBe(false);
    expect(hayConectables([s('comida', 'desconectado')])).toBe(true);
  });

  it('cada estado tiene su segunda línea', () => {
    expect(detalleServicio(s('comida', 'conectado'), 'es')).toBe('Esperando pedidos');
    expect(detalleServicio(s('envios', 'conectado'), 'es')).toBe('Esperando envíos');
    expect(detalleServicio(s('moto', 'conectado'), 'en')).toBe('Waiting for rides');
    expect(detalleServicio(s('carro', 'bloqueado_flex'), 'es')).toBe('Hasta terminar el bloque');
    expect(detalleServicio(s('carro', 'agregar'), 'es')).toBe('Agregar este servicio');
    expect(
      detalleServicio(
        s('carro', 'en_revision', { requisitosFaltantes: ['seguro', 'registro'] }),
        'es',
      ),
    ).toBe('Faltan 2 papeles');
  });

  it('Envíos dice con qué vehículo; lo conectado va arriba', () => {
    expect(nombreServicio(s('envios', 'conectado', { vehiculo: 'carro' }), 'es')).toBe(
      'Envíos en carro',
    );
    expect(nombreServicio(s('comida', 'conectado', { vehiculo: 'moto' }), 'es')).toBe('Comida');
    expect(
      ordenarServicios([
        s('carro', 'agregar'),
        s('moto', 'desconectado'),
        s('comida', 'conectado'),
      ]).map((x) => x.servicioId),
    ).toEqual(['comida', 'moto', 'carro']);
  });

  it('a igual estado, los viajes con pasajero primero: Moto, Carro, Comida y Envíos (tramo 1)', () => {
    expect(
      ordenarServicios([
        s('moto', 'conectado'),
        s('envios', 'conectado'),
        s('comida', 'conectado'),
      ]).map((x) => x.servicioId),
    ).toEqual(['moto', 'comida', 'envios']);
  });

  it('une listas en palabras', () => {
    expect(unirLista(['A'], 'es')).toBe('A');
    expect(unirLista(['A', 'B', 'C'], 'en')).toBe('A, B and C');
  });

  it('cada paso que falta lleva a la pantalla de alta que ya existe', () => {
    expect(destinoDePaso('carro', 'identidad', 'perfil')).toBe('identidad');
    expect(destinoDePaso('carro', 'seguro_vehiculo', 'vehiculo')).toBe('alta-carro');
    expect(destinoDePaso('moto', 'antecedentes_pasajeros', 'perfil')).toBe('alta-moto');
    expect(destinoDePaso('envios', 'seguro_vehiculo', 'vehiculo')).toBe('agregar-vehiculo');
    expect(destinoDePaso('envios', 'licencia', 'perfil')).toBe('datos-reparto');
    expect(destinoDePaso('envios', 'antecedentes', 'perfil')).toBe('identidad');
  });
});

describe('C-ULTIMO-SERVICIO: el aviso al desconectar dice la verdad', () => {
  it('si quedan otros conectados, «Lo demás sigue conectado»', () => {
    const lista = [s('comida', 'desconectado'), s('moto', 'conectado')];
    expect(textoTrasDesconectar(lista, 'comida', 'es')).toBe('Lo demás sigue conectado.');
  });
  it('al desconectar el ÚLTIMO, no dice que lo demás sigue conectado', () => {
    const lista = [
      s('comida', 'desconectado'),
      s('moto', 'conectado'),
      s('envios', 'no_disponible' as never),
    ];
    for (const idioma of ['es', 'en'] as const) {
      const t = textoTrasDesconectar(lista, 'moto', idioma);
      expect(t).not.toMatch(/sigue conectado|still on/);
    }
    expect(textoTrasDesconectar(lista, 'moto', 'es')).toBe('Ya no te llegan ofertas.');
  });
});

// C-CAMBIAR-VEHICULO (robot, 18 nov 2026): la tarjeta decía «Falta 1 papel» cuando lo que faltaba
// era usar el otro vehículo (el Corolla tenía todo).
describe('la tarjeta dice con qué vehículo funciona el servicio', () => {
  it('«Usa tu Toyota Corolla» en vez de «Falta 1 papel»', () => {
    const carro = s('carro', 'en_revision', {
      motivo: 'requisitos_faltantes',
      requisitosFaltantes: ['inspeccion_vehiculo'],
      cambiarA: { id: 'v1', nombre: 'Toyota Corolla', tipo: 'carro' },
    });
    expect(detalleServicio(carro, 'es')).toBe('Usa tu Toyota Corolla');
    expect(detalleServicio(carro, 'en')).toBe('Use your Toyota Corolla');
  });
});

/**
 * C-CARGA (8 dic 2026) — todos los países. «Carga y mudanzas» en el panel de servicios del Driver:
 * su nombre, lo que dice conectado, su ícono, su lugar en la lista y adónde lleva lo que falta.
 */
describe('C-CARGA en el panel de servicios', () => {
  it('se llama «Carga y mudanzas» / «Cargo & moving», sin agregarle el vehículo', () => {
    expect(nombreServicio(s('carga', 'conectado', { vehiculo: 'carro' }), 'es')).toBe(
      'Carga y mudanzas',
    );
    expect(nombreServicio(s('carga', 'conectado'), 'en')).toBe('Cargo & moving');
  });

  it('conectado dice que espera cargas', () => {
    expect(detalleServicio(s('carga', 'conectado'), 'es')).toBe('Esperando cargas');
    expect(detalleServicio(s('carga', 'conectado'), 'en')).toBe('Waiting for cargo jobs');
  });

  it('el aviso al desconectar concuerda («Carga y mudanzas desconectadas» / «is offline»)', () => {
    const es = textosServicios('es');
    const en = textosServicios('en');
    expect(es.avisoTitulo('Carga y mudanzas', 'carga')).toBe('Carga y mudanzas desconectadas.');
    expect(en.avisoTitulo('Cargo & moving', 'carga')).toBe('Cargo & moving is offline.');
  });

  it('va después de Carro en la lista y su paso de vehículo abre «Agrega tu vehículo»', () => {
    expect(
      ordenarServicios([
        s('envios', 'conectado'),
        s('carga', 'conectado'),
        s('carro', 'conectado'),
      ]).map((x) => x.servicioId),
    ).toEqual(['carro', 'carga', 'envios']);
    expect(destinoDePaso('carga', 'registro', 'vehiculo')).toBe('agregar-vehiculo');
  });

  it('lleva su propio dibujo (el camión del cliente) y un ícono de respaldo de camión', () => {
    expect(iconoServicio('carga')).toBe('bus-outline');
    const icono = readFileSync(join(import.meta.dirname, 'IconoServicio.tsx'), 'utf8');
    expect(icono).toMatch(/\['carga', carga\]/);
  });
});

describe('C-CARGA: para qué sirve cada vehículo en «Mi perfil»', () => {
  const todos = [
    s('moto', 'conectado'),
    s('carro', 'conectado'),
    s('carga', 'conectado'),
    s('comida', 'conectado'),
    s('envios', 'conectado'),
  ];
  const ids = (tipo: string, carroceria?: string) =>
    serviciosDelVehiculo(todos, tipo, carroceria).map((x) => x.servicioId);
  it('una moto nunca dice Carro ni Carga', () => {
    expect(ids('moto')).toEqual(['moto', 'comida', 'envios']);
  });
  it('un auto no dice Carga; un camión no dice Carro; una van dice los dos', () => {
    expect(ids('carro', 'auto')).toEqual(['carro', 'comida', 'envios']);
    expect(ids('carro')).toEqual(['carro', 'comida', 'envios']);
    expect(ids('carro', 'camion_350')).toEqual(['carga', 'comida', 'envios']);
    expect(ids('carro', 'van')).toEqual(['carro', 'carga', 'comida', 'envios']);
    expect(ids('carro', 'pickup_doble')).toEqual(['carro', 'carga', 'comida', 'envios']);
  });
  it('bicicleta, scooter y a pie: solo Comida y Envíos', () => {
    expect(ids('bicicleta')).toEqual(['comida', 'envios']);
  });
});

describe('C-MOTOCARGA: Motocarga va justo después de Moto y solo con una motocarga', () => {
  const todos = [
    s('envios', 'conectado'),
    s('motocarga', 'conectado'),
    s('carro', 'conectado'),
    s('moto', 'conectado'),
  ];
  it('en la lista, Motocarga sigue a Moto', () => {
    expect(ordenarServicios(todos).map((x) => x.servicioId)).toEqual([
      'moto',
      'motocarga',
      'carro',
      'envios',
    ]);
  });
  it('una motocarga no hace Moto con pasajero; una moto no hace Motocarga', () => {
    const ids = (c?: string) => serviciosDelVehiculo(todos, 'moto', c).map((x) => x.servicioId);
    expect(ids('motocarga')).toEqual(['motocarga', 'envios']);
    expect(ids()).toEqual(['moto', 'envios']);
  });
});

describe('C-CARGA: sin vehículo de carga se dice qué falta (nunca «en revisión» a secas)', () => {
  it('la tarjeta dice que hace falta una pick-up, van o camión', () => {
    const sin = s('carga', 'en_revision', { motivo: 'vehiculo_incompatible' });
    expect(detalleServicio(sin, 'es')).toBe('Necesitas una pick-up, van o camión');
    expect(detalleServicio(sin, 'en')).toBe('You need a pickup, van, or truck');
    // Si tiene otro vehículo que sí sirve, se le dice cuál (C-CAMBIAR-VEHICULO).
    const conOtro = { ...sin, cambiarA: { id: 'v2', nombre: 'Ford F-350', tipo: 'carro' } };
    expect(detalleServicio(conOtro, 'es')).toBe('Usa tu Ford F-350');
  });
  it('«Agregar un servicio» ofrece agregar el vehículo de carga en un toque', () => {
    const f = readFileSync(join(import.meta.dirname, 'AgregarServicio.tsx'), 'utf8');
    expect(f).toContain('testID="carga-sin-vehiculo"');
    expect(f).toContain("setAbierto('agregar-vehiculo')");
    expect(f).toContain('t.agregaVehiculoCarga');
  });
});

describe('C-CONECTAR-TODO (Richard, 17 dic 2026): el aviso de «te conectaste a todo»', () => {
  it('conectado a todo lo de su zona lo dice con sus palabras (y a los mandados los nombra aparte)', () => {
    const todo = [
      s('moto', 'conectado'),
      s('comida', 'conectado'),
      s('envios', 'conectado'),
      s('carro', 'agregar'),
    ];
    expect(textoConectadoATodo(todo, 'es')).toBe(
      'Te conectaste a todo lo que hay en tu zona: viajes en moto, comida, envíos de A a B y compras en negocios. Si no quieres alguno, desliza su tarjeta → para apagarlo.',
    );
    expect(textoConectadoATodo(todo, 'en')).toBe(
      'You’re online for everything in your area: motorcycle rides, food, A-to-B deliveries and store shopping. Don’t want one? Swipe its card → to turn it off.',
    );
  });

  it('si apagó uno a mano, no dice «todo»: dice a qué sigue conectado y que vuelve al reconectarse', () => {
    const algo = [s('moto', 'conectado'), s('envios', 'desconectado')];
    expect(textoConectadoATodo(algo, 'es')).toBe(
      'Conectado a viajes en moto. Lo que apagaste vuelve a encenderse cuando te conectes de nuevo.',
    );
    expect(textoConectadoATodo(algo, 'en')).toContain('comes back on the next time you go online');
  });

  it('mientras lleva algo, los demás en pausa siguen contando; sin nada conectado, la pista de siempre', () => {
    expect(textoConectadoATodo([s('comida', 'haciendo'), s('envios', 'en_pausa')], 'es')).toContain(
      'comida, envíos de A a B y compras en negocios',
    );
    expect(textoConectadoATodo([s('moto', 'desconectado')], 'es')).toBe(
      textosServicios('es').pista,
    );
  });
});
