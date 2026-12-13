/**
 * C-SENAL-NO-DESCONECTA (12 dic 2026, emergencia de Venezuela, orden de Richard: «nada de
 * desconexión silenciosa») — todos los países. Si el sistema desconectó al conductor (no él), Driver
 * lo dice grande, con el motivo real y un botón para volver. Como Uber Driver («You went offline»).
 * Una desconexión del propio conductor no muestra nada. Se descarta con la X o al volver a conectarse.
 */
export type DesconexionAjena = { motivo: 'sin_senal' | 'ofertas_sin_respuesta'; en: string };

/** La desconexión que hay que mostrar (o null): desconectado, con motivo del sistema y sin descartar. */
export function desconexionPorMostrar(o: {
  cargado: boolean;
  conectado: boolean;
  desconexion?: DesconexionAjena | null;
  descartada: string | null;
}): DesconexionAjena | null {
  if (!o.cargado || o.conectado || !o.desconexion) return null;
  return o.desconexion.en === o.descartada ? null : o.desconexion;
}

export const TEXTOS_DESCONEXION = {
  es: {
    titulo: 'Estás desconectado',
    motivo: {
      sin_senal:
        'Pasamos 2 horas sin recibir tu ubicación y te desconectamos. Perder la señal un rato ya no te desconecta: esto solo pasa si la app queda cerrada mucho tiempo.',
      ofertas_sin_respuesta:
        'Te llegaron varias solicitudes seguidas y ninguna tuvo respuesta, así que te desconectamos para no hacer esperar a los clientes.',
    },
    volver: 'Volver a conectarme',
    cerrar: 'Cerrar este aviso',
  },
  en: {
    titulo: 'You’re offline',
    motivo: {
      sin_senal:
        'We went 2 hours without your location and took you offline. Losing signal for a while no longer takes you offline: this only happens when the app stays closed for a long time.',
      ofertas_sin_respuesta:
        'Several requests in a row got no answer, so we took you offline to keep customers from waiting.',
    },
    volver: 'Go back online',
    cerrar: 'Dismiss this message',
  },
} as const;

/**
 * En el navegador no hay servicio en segundo plano: el navegador pausa la página al cambiar de
 * pestaña, abrir otra app o apagar la pantalla, y ahí dejamos de recibir la ubicación. Se dice claro
 * mientras está conectado (solo en la web; en la app de Android no hace falta).
 */
export const TEXTOS_WEB_SEGUNDO_PLANO = {
  es: 'En el navegador sigues recibiendo viajes solo con esta página abierta y la pantalla encendida. Para trabajar con la pantalla apagada o usando otras apps, usa la app Divoox Driver de Android.',
  en: 'In the browser you only get requests while this page is open and the screen is on. To work with the screen off or while using other apps, use the Divoox Driver app for Android.',
} as const;

export function avisoWebSegundoPlano(o: { plataforma: string; conectado: boolean }): boolean {
  return o.plataforma === 'web' && o.conectado;
}
