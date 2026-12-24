import { createContext, useContext } from 'react';

// Solo la pantalla de manejo proporciona esta paleta. El resto conserva los colores de día.
export const PETROLEO = {
  fondo: '#034E6D',
  letrero: '#015879',
  detalle: '#E5F5FA',
  boton: '#02070D',
  puntero: '#175E76',
  flecha: '#E5E5E5',
  ruta: '#00A8E0',
} as const;

export const ColoresViaje = createContext<typeof PETROLEO | null>(null);
export const useColoresViaje = () => useContext(ColoresViaje);
