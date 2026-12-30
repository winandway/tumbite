import { SOLO_VIAJES } from './variante';

/**
 * C-SOPORTE-UN-BUZON (1 nov 2026, orden de Richard): todo el soporte entra por un solo buzón de
 * Windoce, con una etiqueta por app. Una sola pieza para la web, los textos legales, Docs y los
 * correos del servidor. La dirección vieja (go@windoce.com) sigue recibiendo: nada se rompe.
 */
export const CORREOS_SOPORTE = {
  divoox: 'soporte+divoox@windoce.com',
  driver: 'soporte+divoox.driver@windoce.com',
  restaurantes: SOLO_VIAJES ? '' : 'soporte+divoox.restaurantes@windoce.com',
  /** C-CAMILA: las respuestas a los correos de Camila (el gerente de correo se los pasa a ella). */
  camila: 'soporte+divoox.camila@windoce.com',
} as const;
