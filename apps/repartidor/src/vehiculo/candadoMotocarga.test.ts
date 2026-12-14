import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { enIdioma } from '@tumbite/compartido';
import {
  opcionDeVehiculo,
  opcionesDeVehiculo,
  serviciosParaActivar,
  tipoDeOpcion,
  tiposDisponibles,
} from './tiposVehiculo';
import {
  detalleServicio,
  nombreServicio,
  serviciosDelVehiculo,
  tituloLlevando,
} from '../servicios/logica';
import type { ServicioPanel } from '../servicios/logica';
import { textosServicios } from '../servicios/textos';
import {
  DIBUJO_VEHICULO_CARGA,
  detalleCarga,
  esServicioConEnvio,
  etiquetaServicioViaje,
  textosActivoDe,
  textosOfertaDe,
} from '../viajes/carga';
import { TEXTOS_VIAJE } from '../viajes/textos';

/**
 * C-MOTOCARGA (13 dic 2026, orden de Richard por Gerencia) — Venezuela. La motocarga (moto de tres
 * ruedas con cajón de carga) es una tarjeta propia en «Agrega tu vehículo», justo después de Moto y
 * Motocarro donde el país la ofrece. Se guarda como moto con `carroceria = 'motocarga'`, hace el
 * servicio Motocarga (un envío de carga) y NUNCA viajes de pasajeros de Moto.
 */
const raiz = join(import.meta.dirname, '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');

const s = (
  servicioId: ServicioPanel['servicioId'],
  estado: ServicioPanel['estado'],
  extra: Partial<ServicioPanel> = {},
): ServicioPanel => ({
  servicioId,
  nombre: servicioId,
  vehiculo: null,
  estado,
  motivo: '',
  requisitosFaltantes: [],
  ...extra,
});

describe('C-MOTOCARGA · registro del vehículo', () => {
  it('va justo después de Moto (y de Motocarro) solo si el país la ofrece; los cinco siguen siempre', () => {
    expect(opcionesDeVehiculo(true, true)).toEqual([
      'moto',
      'motocarro',
      'motocarga',
      'carro',
      'scooter',
      'bicicleta',
      'a_pie',
    ]);
    expect(opcionesDeVehiculo(false, true)).toEqual([
      'moto',
      'motocarga',
      'carro',
      'scooter',
      'bicicleta',
      'a_pie',
    ]);
    expect(opcionesDeVehiculo(false, false)).toEqual(tiposDisponibles());
    expect(opcionesDeVehiculo(false)).toEqual(tiposDisponibles());
  });

  it('se guarda como moto y un vehículo guardado vuelve a su tarjeta', () => {
    expect(tipoDeOpcion('motocarga')).toBe('moto');
    expect(opcionDeVehiculo({ tipo: 'moto', carroceria: 'motocarga' })).toBe('motocarga');
    // C-MOTOCARRO: un motorratón viejo es una moto.
    expect(opcionDeVehiculo({ tipo: 'moto', carroceria: 'motorraton' })).toBe('moto');
    expect(opcionDeVehiculo({ tipo: 'moto', carroceria: 'motocarro' })).toBe('motocarro');
    expect(opcionDeVehiculo({ tipo: 'moto' })).toBe('moto');
    // Un carro nunca es motocarga.
    expect(opcionDeVehiculo({ tipo: 'carro', carroceria: 'motocarga' })).toBe('carro');
  });

  it('ofrece encender Motocarga (nunca Moto con pasajero)', () => {
    expect(serviciosParaActivar('moto', ['carro'], 'motocarga')).toEqual(['motocarga']);
    expect(serviciosParaActivar('moto', ['moto'], 'motocarga')).toEqual(['motocarga']);
    expect(serviciosParaActivar('moto', ['envios'], 'motocarga')).toEqual(['motocarga']);
    expect(serviciosParaActivar('moto', ['motocarga'], 'motocarga')).toEqual([]);
    expect(serviciosParaActivar('moto', undefined, 'motocarga')).toEqual([]);
    // Una moto normal sigue igual.
    expect(serviciosParaActivar('moto', ['carro'])).toEqual(['moto']);
  });

  it('«Agrega tu vehículo» muestra su tarjeta con imagen y aviso, y la manda como moto con su marca', () => {
    const agregar = leer('vehiculo/AgregarVehiculo.tsx');
    expect(agregar).toMatch(
      /opcionesDeVehiculo\(\s*Boolean\(papeles\?\.perfil\.motocarro\),\s*Boolean\(papeles\?\.perfil\.motocarga\),?\s*\)/,
    );
    expect(agregar).toContain("motocarga: 'Motocarga'");
    expect(agregar).toContain("motocarga: 'Cargo trike'");
    expect(agregar).toContain('IMG.flotaMotocarga');
    expect(agregar).toContain('testID="vehiculo-aviso-motocarga"');
    expect(agregar).toContain('ayudaMotocarga(idioma)');
    expect(agregar).toMatch(/opcion === 'motocarga' \? \{ carroceria: MOTOCARGA \}/);
    // Lo que se ofrece encender sale de la motocarga, no de la carrocería del carro.
    expect(agregar.replace(/\s+/g, ' ')).toContain(
      "serviciosParaActivar( tipo, suyos, opcion === 'motocarga' ? MOTOCARGA : opcion === 'motocarro' ? MOTOCARRO : carroceria, )",
    );
    expect(leer('piezas/recursos.ts')).toContain('flotaMotocarga');
    expect(existsSync(join(raiz, '..', 'assets', 'driver', 'flota-motocarga.webp'))).toBe(true);
  });

  it('«Mi vehículo» la nombra «Mi motocarga» con su imagen y la completa en «Agrega tu vehículo»', () => {
    const perfil = leer('servicios/PerfilAcordeon.tsx');
    expect(perfil).toContain("esMotocarga(v) ? 'motocarga' : esMotocarro(v) ? 'motocarro'");
    expect(perfil).toContain('IMG.flotaMotocarga');
    expect(perfil.replace(/\s+/g, ' ')).toContain("esMotocarga(v) || esMotocarro(v) ? 'agregar'");
    expect(leer('servicios/textos.ts')).toContain("motocarga: 'Mi motocarga'");
    expect(leer('servicios/textos.ts')).toContain("motocarga: 'My cargo trike'");
  });

  it('una motocarga (ni un motocarro) no se ofrece para el alta de Moto con pasajeros', () => {
    const sin = (r: string) => leer(r).replace(/\s+/g, ' ');
    expect(sin('viajes/AltaPasajeros.tsx')).toContain(
      'esMc ? esMotocarro(x) : !esMotocarga(x) && !esMotocarro(x)',
    );
    expect(sin('servicios/AgregarServicio.tsx')).toContain(
      'x.tipo === servicio && !esMotocarga(x) && !esMotocarro(x)',
    );
  });
});

describe('C-MOTOCARGA · servicios del conductor', () => {
  it('se llama «Motocarga» / «Cargo trike», espera cargas y se desconecta en femenino', () => {
    expect(nombreServicio(s('motocarga', 'conectado'), 'es')).toBe('Motocarga');
    expect(nombreServicio(s('motocarga', 'conectado'), 'en')).toBe('Cargo trike');
    expect(detalleServicio(s('motocarga', 'conectado'), 'es')).toBe('Esperando cargas');
    expect(detalleServicio(s('motocarga', 'conectado'), 'en')).toBe('Waiting for cargo jobs');
    expect(textosServicios('es').avisoTitulo('Motocarga', 'motocarga')).toBe(
      'Motocarga desconectada.',
    );
    expect(tituloLlevando('envio', 'es', 'motocarga')).toBe('Estás llevando una carga');
  });

  it('sin motocarga dice qué falta y ofrece agregarla con la Motocarga ya elegida', () => {
    const sin = s('motocarga', 'en_revision', { motivo: 'vehiculo_incompatible' });
    expect(detalleServicio(sin, 'es')).toBe('Necesitas una motocarga');
    expect(detalleServicio(sin, 'en')).toBe('You need a cargo trike');
    const f = leer('servicios/AgregarServicio.tsx');
    expect(f).toContain('testID="motocarga-sin-vehiculo"');
    expect(f).toContain("motocargaInicial={servicio.servicioId === 'motocarga'}");
    expect(leer('vehiculo/AgregarVehiculo.tsx').replace(/\s+/g, ' ')).toContain(
      "tipo: carroceriaInicial ? 'carro' : motocargaInicial ? 'motocarga' : motocarroInicial ? 'motocarro' : ''",
    );
  });

  it('una motocarga sirve para Motocarga, Comida y Envíos; una moto normal, nunca para Motocarga', () => {
    const todos = [
      s('moto', 'conectado'),
      s('motocarga', 'conectado'),
      s('carro', 'conectado'),
      s('carga', 'conectado'),
      s('comida', 'conectado'),
      s('envios', 'conectado'),
    ];
    const ids = (tipo: string, c?: string) =>
      serviciosDelVehiculo(todos, tipo, c).map((x) => x.servicioId);
    expect(ids('moto', 'motocarga')).toEqual(['motocarga', 'comida', 'envios']);
    expect(ids('moto')).toEqual(['moto', 'comida', 'envios']);
    expect(ids('moto', 'motorraton')).toEqual(['moto', 'comida', 'envios']);
    // C-MOTOCARRO: un motocarro hace Motocarro y Motocarga, nunca Moto con pasajero.
    expect(ids('moto', 'motocarro')).toEqual(['motocarga', 'comida', 'envios']);
  });

  it('su ícono es el dibujo de la motocarga del cliente, byte a byte', () => {
    expect(leer('servicios/IconoServicio.tsx')).toMatch(/\['motocarga', motocarga\]/);
    const huella = (r: string) =>
      createHash('sha256')
        .update(readFileSync(join(raiz, '..', '..', '..', r)))
        .digest('hex');
    expect(huella('apps/repartidor/assets/carga/carga-motocarga.png')).toBe(
      huella('apps/cliente/assets/inicio-nuevo/carga-motocarga.png'),
    );
  });
});

describe('C-MOTOCARGA · oferta, viaje e historial', () => {
  it('va por el circuito del envío y se muestra como «Motocarga» con su dibujo', () => {
    expect(esServicioConEnvio('motocarga')).toBe(true);
    expect(detalleCarga({ servicio: 'motocarga' }, 'es')).toEqual({
      vehiculo: 'motocarga',
      nombre: 'Motocarga',
      capacidad: 'Moto de tres ruedas con cajón de carga',
      ayudantes: null,
      frio: null,
    });
    expect(detalleCarga({ servicio: 'motocarga' }, 'en')?.nombre).toBe('Cargo trike');
    expect(DIBUJO_VEHICULO_CARGA.has('motocarga')).toBe(true);
    expect(etiquetaServicioViaje({ servicio: 'motocarga' }, 'es')).toBe('Motocarga');
    expect(etiquetaServicioViaje({ servicio: 'motocarga' }, 'en')).toBe('Cargo trike');
  });

  it('los textos son los de la carga (nunca «paquete» ni «viaje»), con su título propio', () => {
    for (const idioma of ['es', 'en'] as const) {
      const textos = enIdioma(TEXTOS_VIAJE, idioma);
      const oferta = textosOfertaDe(textos, 'motocarga');
      const activo = textosActivoDe(textos, 'motocarga');
      expect(oferta.titulo).toBe(
        idioma === 'es' ? 'Nuevo pedido de Motocarga' : 'New Cargo trike job',
      );
      expect(oferta.aceptar).toMatch(idioma === 'es' ? /carga/ : /cargo/);
      expect(activo.iniciar).toMatch(idioma === 'es' ? /carga/ : /cargo/);
      expect(activo.terminado).toMatch(idioma === 'es' ? /Carga/ : /Cargo/);
    }
  });

  it('«Mis viajes» y «Clientes fijos» la nombran en los dos idiomas', () => {
    for (const r of ['viajes/MisViajesConductor.tsx', 'viajes/ClientesFijos.tsx']) {
      const f = leer(r);
      expect(f, r).toMatch(/motocarga: 'Motocarga'/);
      expect(f, r).toMatch(/motocarga: 'Cargo trike'/);
    }
  });
});
