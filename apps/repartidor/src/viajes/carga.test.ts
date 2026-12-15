import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { enIdioma } from '@tumbite/compartido';
import { TEXTOS_VIAJE } from './textos';
import {
  DIBUJO_VEHICULO_CARGA,
  detalleCarga,
  esServicioConEnvio,
  etiquetaServicioViaje,
  textosOfertaDe,
  textosActivoDe,
} from './carga';

/**
 * C-CARGA (8 dic 2026, orden de Richard: «que quede funcional dentro de la aplicación… todo lo de los
 * camiones») — todos los países. En Driver, un pedido de Carga va por el mismo ciclo que un envío
 * (foto de la carga para iniciar, PIN de quien recibe) y la oferta dice qué vehículo pidió el
 * cliente y cuántos ayudantes. Ningún texto de un pedido de carga habla de «paquete».
 */
const raiz = join(import.meta.dirname, '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');

describe('C-CARGA · lo que dice la oferta y el viaje', () => {
  it('Envíos y Carga van por el circuito del envío; Moto y Carro, no', () => {
    expect(esServicioConEnvio('carga')).toBe(true);
    expect(esServicioConEnvio('envios')).toBe(true);
    expect(esServicioConEnvio('carro')).toBe(false);
    expect(esServicioConEnvio(undefined)).toBe(false);
  });

  it('el vehículo pedido, su capacidad y los ayudantes, en los dos idiomas', () => {
    expect(
      detalleCarga({ servicio: 'carga', categoria: 'camion_350', ayudantes: 2 }, 'es'),
    ).toEqual({
      vehiculo: 'camion_350',
      nombre: 'Camión 350',
      capacidad: 'Hasta 3.000 kg',
      ayudantes: '2 ayudantes',
      frio: null,
    });
    expect(detalleCarga({ servicio: 'carga', categoria: 'van', ayudantes: 1 }, 'en')).toEqual({
      vehiculo: 'van',
      nombre: 'Cargo van',
      capacidad: 'Up to 2,200 lb',
      ayudantes: '1 helper',
      frio: null,
    });
    expect(
      detalleCarga({ servicio: 'carga', categoria: 'pickup', ayudantes: 1 }, 'es')?.ayudantes,
    ).toBe('1 ayudante');
    expect(
      detalleCarga({ servicio: 'carga', categoria: 'pickup', ayudantes: 3 }, 'en')?.ayudantes,
    ).toBe('3 helpers');
  });

  it('sin ayudantes no se dice nada de ayudantes', () => {
    expect(
      detalleCarga({ servicio: 'carga', categoria: 'pickup', ayudantes: 0 }, 'es')?.ayudantes,
    ).toBeNull();
    expect(detalleCarga({ servicio: 'carga', categoria: 'pickup' }, 'en')?.ayudantes).toBeNull();
  });

  it('fuera de Carga, o con un vehículo que no existe, no hay detalle', () => {
    expect(detalleCarga({ servicio: 'envios', categoria: 'van', ayudantes: 1 }, 'es')).toBeNull();
    expect(
      detalleCarga({ servicio: 'carga', categoria: 'estandar', ayudantes: 1 }, 'es'),
    ).toBeNull();
    expect(detalleCarga({ servicio: 'carga', categoria: null }, 'es')).toBeNull();
  });

  it('la etiqueta del viaje en curso dice Carga y el vehículo', () => {
    expect(etiquetaServicioViaje({ servicio: 'carga', categoria: 'camion_mudanza' }, 'es')).toBe(
      'Carga · Mudanza',
    );
    expect(etiquetaServicioViaje({ servicio: 'carga', categoria: 'van' }, 'en')).toBe(
      'Cargo · Cargo van',
    );
    expect(etiquetaServicioViaje({ servicio: 'carga' }, 'es')).toBe('Carga');
    expect(etiquetaServicioViaje({ servicio: 'envios' }, 'en')).toBe('Package delivery');
    expect(etiquetaServicioViaje({ servicio: 'moto' }, 'es')).toBe('Viaje · Moto');
    expect(etiquetaServicioViaje({ servicio: 'carro' }, 'en')).toBe('Ride · Car');
  });

  it('en un pedido de carga ningún texto de la oferta ni del viaje dice «paquete» o «package»', () => {
    for (const idioma of ['es', 'en'] as const) {
      const textos = enIdioma(TEXTOS_VIAJE, idioma);
      const oferta = textosOfertaDe(textos, 'carga');
      const activo = textosActivoDe(textos, 'carga');
      // Solo lo que se lee en pantalla (los valores), no los nombres de las claves.
      const todo = JSON.stringify([...Object.values(oferta), ...Object.values(activo)]);
      expect(todo, idioma).not.toMatch(/paquete|package/i);
      // Sigue siendo el ciclo del envío: quien envía, foto al recoger y PIN de entrega.
      expect(activo.fotoPaquete).toMatch(idioma === 'es' ? /carga/ : /cargo/);
      expect(activo.entregar).toMatch(idioma === 'es' ? /carga/ : /cargo/);
      expect(oferta.titulo).toMatch(idioma === 'es' ? /carga/i : /cargo/i);
    }
  });

  it('un envío sigue hablando del paquete y un viaje, del pasajero', () => {
    const textos = enIdioma(TEXTOS_VIAJE, 'es');
    expect(textosOfertaDe(textos, 'envios').titulo).toBe('Nuevo envío de paquete');
    expect(textosActivoDe(textos, 'envios').fotoPaquete).toBe('Tomar la foto del paquete');
    expect(textosActivoDe(textos, 'moto').irARecoger).toBe('Ve a recoger a');
    expect(textosOfertaDe(textos, 'moto').titulo).toBe('Nuevo viaje en Moto');
  });

  it('los dibujos de los vehículos son los del cliente, byte a byte', () => {
    const huella = (r: string) =>
      createHash('sha256')
        .update(readFileSync(join(raiz, '..', '..', '..', r)))
        .digest('hex');
    const nombres: Record<string, string> = {
      pickup: 'carga-pickup.png',
      van: 'carga-van.png',
      camion_350: 'carga-350.png',
      camion_cerrado: 'carga-cava.png',
      // C-CARGA-REFRIGERADA (13 dic 2026).
      camion_refrigerado: 'carga-refrigerado.png',
      camion_mudanza: 'carga-mudanza.png',
      // C-MOTOCARGA (13 dic 2026).
      motocarga: 'carga-motocarga.png',
    };
    for (const [v, archivo] of Object.entries(nombres)) {
      expect(DIBUJO_VEHICULO_CARGA.has(v), v).toBe(true);
      expect(huella(`apps/repartidor/assets/carga/${archivo}`), v).toBe(
        huella(`apps/cliente/assets/inicio-nuevo/${archivo}`),
      );
    }
  });
});

describe('C-CARGA · las pantallas usan la pieza', () => {
  const oferta = leer('viajes/OfertaViaje.tsx');
  const activo = leer('viajes/ViajeActivo.tsx');

  it('la oferta muestra el vehículo, su capacidad y los ayudantes, y usa los textos de carga', () => {
    expect(oferta).toContain('detalleCarga(');
    expect(oferta).toContain('testID="oferta-carga"');
    expect(oferta).toContain('textosOfertaDe(');
    // Carga es logística: el botón va en azul petróleo, como Envíos.
    // C-ACEPTAR-CENTRO-VERDE (14 dic 2026): «Aceptar» es verde en TODAS las ofertas; lo logístico se
    // reconoce por la etiqueta del servicio, en azul petróleo.
    expect(oferta).toMatch(/tipo=\{esEnvio \? 'envio'/);
    expect(oferta).toContain('<BotonAceptarDriver');
    expect(oferta).not.toMatch(/servicioId === 'envios'/);
  });

  it('el viaje en curso pide la foto de la carga y el PIN de entrega (circuito del envío)', () => {
    expect(activo).toContain('esServicioConEnvio(viaje.servicio_id)');
    expect(activo).toContain('textosActivoDe(');
    expect(activo).toContain('etiquetaServicioViaje(');
    expect(activo).toContain('testID="viaje-carga"');
    expect(activo).not.toMatch(/servicio_id === 'envios'/);
  });
});

describe('C-CARGA · historial y clientes fijos', () => {
  it('«Mis viajes» y «Clientes fijos» nombran la Carga en los dos idiomas', () => {
    for (const r of ['viajes/MisViajesConductor.tsx', 'viajes/ClientesFijos.tsx']) {
      const f = leer(r);
      expect(f, r).toMatch(/carga: 'Carga'/);
      expect(f, r).toMatch(/carga: 'Cargo'/);
    }
    // En «Mis viajes» la carga dice con qué vehículo fue («Carga · Camión 350»).
    expect(leer('viajes/MisViajesConductor.tsx')).toContain("f.servicio === 'carga'");
  });

  it('C-CARGA-REFRIGERADA: la carga en frío dice su temperatura y su mercancía; la seca, no', () => {
    const frio = { rango: 'congelado', mercancia: 'pollo_pescado' };
    expect(
      detalleCarga({ servicio: 'carga', categoria: 'camion_refrigerado', frio }, 'es')?.frio,
    ).toBe('Congelado (−18 °C o menos) · Pollo y pescado');
    expect(
      detalleCarga({ servicio: 'carga', categoria: 'camion_refrigerado', frio }, 'en')?.frio,
    ).toContain('Frozen (0 °F or below)');
    // Un dato de frío en otro vehículo no se muestra.
    expect(detalleCarga({ servicio: 'carga', categoria: 'camion_cerrado', frio }, 'es')?.frio).toBe(
      null,
    );
    // La oferta y el viaje lo ponen a la vista.
    expect(leer('viajes/OfertaViaje.tsx')).toContain('testID="oferta-carga-frio"');
    expect(leer('viajes/ViajeActivo.tsx')).toContain('testID="viaje-carga-frio"');
  });
});
