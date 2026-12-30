import { SOLO_VIAJES } from '../variante';
import type { VehiculoEspera } from './escenaBuscando';

/**
 * C-ESPERA-ADELANTE y C-ESPERA-VEHICULO (fase cero): los textos de la pantalla de espera, por
 * servicio (tabla de la sección 8 del sistema de diseño).
 */
type TextosEspera = {
  titulo: Record<VehiculoEspera, string>;
  calma: Record<VehiculoEspera, string>;
  recoger: string;
  entregar: string;
  queEnvias: string;
  parada: string;
  compartir: string;
  cancelarNota: string;
  envioEn: { moto: string; carro: string };
  /** C-INICIO-NUEVO (borrador aprobado): el precio fijo se dice en verde mientras busca. */
  precioFijo: string;
};

/** Los de un envío (no viajan en la app de iPhone: C-PAQUETE-SIN-PIEZAS-AJENAS). */
const DE_ENVIO = {
  es: {
    titulo: {
      'moto-envio': 'Buscando quién lleve tu envío',
      'carro-envio': 'Buscando quién lleve tu envío',
    },
    calma: {
      'moto-envio':
        'Les avisamos a los repartidores más cerca de ti. Suele tardar menos de un minuto.',
      'carro-envio':
        'Les avisamos a los repartidores más cerca de ti. Suele tardar menos de un minuto.',
    },
    sueltos: {
      recoger: 'Recoger',
      entregar: 'Entregar',
      queEnvias: 'Qué envías',
      envioEn: { moto: 'Envío en moto', carro: 'Envío en carro' },
    },
  },
  en: {
    titulo: {
      'moto-envio': 'Finding a courier',
      'carro-envio': 'Finding a courier',
    },
    calma: {
      'moto-envio': 'We’re letting the closest couriers know. It usually takes less than a minute.',
      'carro-envio':
        'We’re letting the closest couriers know. It usually takes less than a minute.',
    },
    sueltos: {
      recoger: 'Pick up',
      entregar: 'Drop off',
      queEnvias: 'Your package',
      envioEn: { moto: 'Delivery by motorcycle', carro: 'Delivery by car' },
    },
  },
};

export const TEXTOS_ESPERA: Record<'es' | 'en', TextosEspera> = {
  es: {
    titulo: {
      carro: 'Buscando tu conductor',
      'moto-pasajero': 'Buscando tu moto',
      ...((SOLO_VIAJES ? {} : DE_ENVIO.es.titulo) as typeof DE_ENVIO.es.titulo),
    },
    calma: {
      carro: 'Les avisamos a los conductores más cerca de ti. Suele tardar menos de un minuto.',
      'moto-pasajero':
        'Les avisamos a los Motodrivers más cerca de ti. Suele tardar menos de un minuto.',
      ...((SOLO_VIAJES ? {} : DE_ENVIO.es.calma) as typeof DE_ENVIO.es.calma),
    },
    ...((SOLO_VIAJES ? {} : DE_ENVIO.es.sueltos) as typeof DE_ENVIO.es.sueltos),
    parada: 'Parada',
    compartir: 'Compartir',
    cancelarNota: 'Cancelar es gratis mientras buscamos',
    precioFijo: 'El precio no cambia al llegar',
  },
  en: {
    titulo: {
      carro: 'Finding your driver',
      'moto-pasajero': 'Finding your motorcycle',
      ...((SOLO_VIAJES ? {} : DE_ENVIO.en.titulo) as typeof DE_ENVIO.en.titulo),
    },
    calma: {
      carro: 'We’re letting the closest drivers know. It usually takes less than a minute.',
      'moto-pasajero':
        'We’re letting the closest motorcycle drivers know. It usually takes less than a minute.',
      ...((SOLO_VIAJES ? {} : DE_ENVIO.en.calma) as typeof DE_ENVIO.en.calma),
    },
    ...((SOLO_VIAJES ? {} : DE_ENVIO.en.sueltos) as typeof DE_ENVIO.en.sueltos),
    parada: 'Stop',
    compartir: 'Share',
    cancelarNota: 'Canceling is free while we search',
    precioFijo: 'The price won’t change when you arrive',
  },
};
