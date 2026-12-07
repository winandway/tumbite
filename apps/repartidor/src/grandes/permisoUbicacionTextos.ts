/** C-GERENTE-VE-CON-PERMISO: los textos del aviso (los que pidió el auditor de tiendas). */
export const TEXTOS_PERMISO_UBICACION = {
  es: {
    titulo: '¿Tu Gerente de Zona puede ver dónde estás?',
    texto: (nombre: string) =>
      `Si lo permites, Divoox comparte tu ubicación con tu Gerente de Zona, ${nombre}, mientras estás conectado y sin viaje, para que te pase carreras de sus clientes. Desconectado no se comparte.`,
    yaVe: 'Como en todo equipo, ya ve tu nombre, tu teléfono, tu vehículo con su placa y si estás conectado o en viaje.',
    sinBloqueo: 'Si dices que no, sigues trabajando igual: solo deja de verte en el mapa.',
    permitir: 'Permitir',
    ahoraNo: 'Ahora no',
    interruptor: 'Mi Gerente ve mi ubicación',
    nota: (nombre: string) =>
      `${nombre} te ve en el mapa solo mientras estás conectado y sin viaje.`,
    fallo: 'No se pudo guardar. Revisa tu internet e intenta otra vez.',
  },
  en: {
    titulo: 'Can your Zone Manager see where you are?',
    texto: (nombre: string) =>
      `If you allow it, Divoox shares your location with your Zone Manager, ${nombre}, while you are online and not on a trip, so they can send you ride requests from their customers. Not shared when you are offline.`,
    yaVe: 'As on any team, they already see your name, phone, vehicle with its plate, and whether you are online or on a trip.',
    sinBloqueo: 'If you say no, you keep working as usual: they just won’t see you on the map.',
    permitir: 'Allow',
    ahoraNo: 'Not now',
    interruptor: 'My Zone Manager sees my location',
    nota: (nombre: string) =>
      `${nombre} sees you on the map only while you are online and not on a trip.`,
    fallo: 'Couldn’t save it. Check your internet and try again.',
  },
};
