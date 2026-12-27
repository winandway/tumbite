import { useCallback } from 'react';
import { router } from 'expo-router';
import { useAvisosPrimerPlano, useToqueAviso } from '@tumbite/movil';
import { alTocarAvisoDeLlamada } from '@tumbite/movil/src/timbreLlamada';
import { rutaDelViaje } from '../viajes/rutaDelViaje';

/**
 * C-IPHONE-SOLO-VIAJES: al tocar un aviso se abre ESE viaje (C-AVISOS-VIAJE). Un aviso que no es de
 * un viaje en moto o en carro solo abre la app: en esta variante no hay otra pantalla a la que ir.
 */
export function AbrirAvisosViajes() {
  const alTocar = useCallback((datos: Record<string, unknown>) => {
    // C-LLAMADA-SUENA: el timbre de la app no se suma al del aviso (ver AbrirAvisos).
    alTocarAvisoDeLlamada(datos);
    const viaje = typeof datos.viajeId === 'string' ? rutaDelViaje(datos) : null;
    if (viaje && (viaje.params.servicio === 'moto' || viaje.params.servicio === 'carro'))
      router.push(viaje);
  }, []);
  useToqueAviso(alTocar);
  useAvisosPrimerPlano('cliente');
  return null;
}
