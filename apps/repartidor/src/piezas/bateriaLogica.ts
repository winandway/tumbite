/**
 * C-BATERIA-AL-CONECTAR (6 dic 2026, Gerencia; Guayana) — todos los países, Android. Con el ahorro
 * de batería encendido para Driver, Xiaomi, Tecno, Infinix y Samsung cortan la ubicación con la
 * pantalla apagada: el conductor queda «conectado» sin mandar ubicación y deja de recibir viajes.
 * Como Uber Driver y DoorDash Dasher, al CONECTARSE (no en el alta, que sigue igual) se le pide
 * dejar Divoox Driver «sin restricción»: una explicación y el botón a los ajustes del celular. Si
 * dice «Ahora no», vuelve a salir al conectarse al día siguiente.
 */
export const LLAVE_BATERIA = 'divoox.bateria-ahora-no';
const UN_DIA = 24 * 60 * 60 * 1000;

export function debePedirBateria(o: {
  plataforma: string;
  optimizada: boolean;
  ahoraNoEn: string | null;
  ahora: number;
}): boolean {
  if (o.plataforma !== 'android' || !o.optimizada) return false;
  const antes = o.ahoraNoEn ? Number(o.ahoraNoEn) : NaN;
  return !(Number.isFinite(antes) && o.ahora - antes < UN_DIA);
}

export const TEXTOS_BATERIA = {
  es: {
    titulo: 'Que el celular no te desconecte',
    cuerpo:
      'Tu celular ahorra batería apagando Divoox Driver con la pantalla apagada. Así dejamos de recibir tu ubicación y no te llegan viajes.',
    pasos: [
      'Toca «Abrir ajustes».',
      'Busca Divoox Driver en la lista (si no sale, elige «Todas las apps»).',
      'Elige «No optimizar» o «Sin restricciones».',
    ],
    abrir: 'Abrir ajustes',
    ahoraNo: 'Ahora no',
  },
  en: {
    titulo: 'Keep your phone from logging you off',
    cuerpo:
      'Your phone saves battery by shutting Divoox Driver down when the screen is off. Then we stop getting your location and you don’t get requests.',
    pasos: [
      'Tap “Open settings.”',
      'Find Divoox Driver in the list (if it isn’t there, choose “All apps”).',
      'Choose “Don’t optimize” or “Unrestricted.”',
    ],
    abrir: 'Open settings',
    ahoraNo: 'Not now',
  },
} as const;
