import { useCallback } from 'react';
import { router } from 'expo-router';
import { useAvisosPrimerPlano, useToqueAviso } from '@tumbite/movil';
import { alTocarAvisoDeLlamada } from '@tumbite/movil/src/timbreLlamada';
import { rutaDeAvisoDeCamiones } from './camiones/rutaDeAviso';
import { rutaDelViaje } from './viajes/rutaDelViaje';

/**
 * Al tocar un aviso se abre lo que corresponde: un pedido de comida va a su seguimiento y un paquete
 * de Divoox Flex a «Mis paquetes» (C-AVISO-PAQUETE) y un viaje (Moto, Carro o Envíos) a ESE viaje
 * (C-AVISOS-VIAJE: `datos.viajeId`). Un tipo que no conoce se ignora: solo se abre la app. No dibuja nada.
 * C-AVISOS-PRIMER-PLANO (24 nov 2026): con la app abierta, un aviso (tu conductor llegó, mensaje,
 * viaje cancelado) sale arriba y suena; antes se descartaba en silencio.
 */
export function AbrirAvisos() {
  const alTocar = useCallback((datos: Record<string, unknown>) => {
    // C-LLAMADA-SUENA: primero esto, antes de abrir el viaje: el timbre de la app no se suma al del aviso.
    alTocarAvisoDeLlamada(datos);
    const viaje = typeof datos.viajeId === 'string' ? rutaDelViaje(datos) : null;
    // C-CAMIONES-CLASIFICADOS: un precio, un mensaje, un acuerdo o un paso del flete abren su carga.
    const camiones = rutaDeAvisoDeCamiones(datos);
    if (camiones) router.push(camiones);
    // C-LLAMADA-WEB: con el viaje ya abierto no se apila otro igual: sonarían dos ventanas de llamada.
    else if (viaje?.params.llamada) router.navigate(viaje);
    else if (viaje) router.push(viaje);
    // C-FLEX-COMPRADOR: el aviso del paquete (etapa, mensaje o llamada) abre su ficha.
    else if (datos.tipo === 'flex_paquete')
      router.push(
        typeof datos.envioId === 'string' && /^[\w-]{6,64}$/.test(datos.envioId)
          ? `/package/${datos.envioId}`
          : '/packages',
      );
    else if (typeof datos.pedidoId === 'string' && /^[\w-]{8,64}$/.test(datos.pedidoId))
      router.push(`/order/${datos.pedidoId}`);
  }, []);
  useToqueAviso(alTocar);
  useAvisosPrimerPlano('cliente');
  return null;
}
