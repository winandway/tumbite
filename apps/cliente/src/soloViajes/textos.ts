import type { Idioma } from '@tumbite/compartido';

/** Textos de la variante «viajes» (C-IPHONE-SOLO-VIAJES). */
const T = {
  es: {
    titular: '¿A dónde vamos?',
    bajada: 'Pide tu viaje en moto o en carro y sigue a tu conductor en el mapa.',
    entrar: {
      titulo: 'Entra para pedir tu viaje',
      detalle: 'Para ver el precio y pedir tu viaje, entra o crea tu cuenta.',
      boton: 'Entrar',
      crear: '¿Eres nuevo? Crea tu cuenta',
    },
    servicios: {
      moto: ['Moto', 'Rápida y económica'],
      carro: ['Carro', 'Cómodo y con espacio'],
    } as { moto: [string, string]; carro: [string, string] },
    pedir: (nombre: string) => `Pedir ${nombre}`,
    // C-IPHONE-SOLO-VIAJES (30 dic 2026): lo que dice el botón si en su zona no hay ese servicio.
    sinServicio: {
      boton: 'Sin servicio',
      detalle: 'No hay en tu zona. Toca para elegir otra recogida.',
    },
    enPausa: {
      boton: 'En pausa',
      detalle: 'Por ahora, en tu zona. Toca para elegir otra recogida.',
    },
    otroServicio: {
      titulo: 'Eso no es un viaje en Moto o en Carro',
      detalle: 'Aquí pides y sigues tus viajes en Moto y en Carro. Tu cuenta sigue igual.',
    },
    tambien: 'También puedes',
    fijos: ['Viajes fijos', 'El mismo viaje, los días que elijas'],
    confianza: ['Conductores de confianza', 'Las personas con las que prefieres viajar'],
    misViajes: ['Mis viajes', 'Tus viajes anteriores y «Pedir la misma ruta»'],
    campana: 'Avisos',
    nav: { inicio: 'Inicio', viajes: 'Viajes', wallet: 'Wallet', cuenta: 'Mi cuenta' },
    avisosTitulo: 'Avisos',
    sinAvisos: 'No tienes avisos nuevos.',
    volver: 'Volver',
    cuenta: {
      titulo: 'Mi cuenta',
      tarjetas: 'Mis tarjetas',
      sinTarjetas: 'No tienes tarjetas guardadas. Al pagar puedes elegir guardar la tuya.',
      vence: 'vence',
      opciones: 'Opciones de la tarjeta',
      quitar: 'Quitar esta tarjeta',
      seguro: '¿Quitar esta tarjeta? Para volver a usarla tendrás que escribirla otra vez.',
      si: 'Sí, quitarla',
      no: 'No',
      datos: 'Mis datos',
      editarDatos: 'Cambiar nombre, correo o contraseña',
      ayuda: 'Ayuda',
    },
  },
  en: {
    titular: 'Where to?',
    bajada: 'Request a moto or car ride and follow your driver on the map.',
    entrar: {
      titulo: 'Sign in to request a ride',
      detalle: 'To see the price and request your ride, sign in or create an account.',
      boton: 'Sign in',
      crear: 'New here? Create your account',
    },
    servicios: {
      moto: ['Moto', 'Fast and affordable'],
      carro: ['Car', 'Comfortable, with room'],
    } as { moto: [string, string]; carro: [string, string] },
    pedir: (nombre: string) => `Request ${nombre}`,
    sinServicio: {
      boton: 'Unavailable',
      detalle: 'Not in your area. Tap to choose another pickup.',
    },
    enPausa: {
      boton: 'Paused',
      detalle: 'For now, in your area. Tap to choose another pickup.',
    },
    otroServicio: {
      titulo: 'That isn’t a Moto or Car ride',
      detalle: 'Here you request and follow your Moto and Car rides. Your account hasn’t changed.',
    },
    tambien: 'You can also',
    fijos: ['Regular rides', 'The same ride on the days you choose'],
    confianza: ['Trusted drivers', 'The people you prefer to ride with'],
    misViajes: ['My rides', 'Your past rides and “Request the same route”'],
    campana: 'Notifications',
    nav: { inicio: 'Home', viajes: 'Rides', wallet: 'Wallet', cuenta: 'Account' },
    avisosTitulo: 'Notifications',
    sinAvisos: 'You have no new notifications.',
    volver: 'Back',
    cuenta: {
      titulo: 'Account',
      tarjetas: 'My cards',
      sinTarjetas: 'You have no saved cards. You can choose to save yours when you pay.',
      vence: 'expires',
      opciones: 'Card options',
      quitar: 'Remove this card',
      seguro: 'Remove this card? To use it again you’ll have to enter it again.',
      si: 'Yes, remove it',
      no: 'No',
      datos: 'My details',
      editarDatos: 'Change name, email, or password',
      ayuda: 'Help',
    },
  },
};

export const textosViajes = (idioma: Idioma) => (idioma === 'en' ? T.en : T.es);
