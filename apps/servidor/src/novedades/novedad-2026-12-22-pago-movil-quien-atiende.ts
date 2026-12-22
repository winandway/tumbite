import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
// C-PAGO-MOVIL-QUIEN-ATIENDE: borrador para los conductores de Venezuela; Gerencia decide si se manda.
export default {
  clave: 'novedad-2026-12-22-pago-movil-quien-atiende',
  desde: 'Pago móvil de quien te atiende (22 dic 2026)',
  tituloEs: 'Recarga tu saldo con quien te atiende',
  cuerpoEs:
    'En Cuenta → Mi equipo ahora ves el pago móvil de la persona de tu equipo que te atiende. Págale, toca «Ya pagué», escribe la referencia y adjunta la captura: el saldo te llega cuando confirma el pago. Si todavía no hay pago móvil, ahí mismo te decimos qué hacer.',
  tituloEn: 'Top up with the person who helps you',
  cuerpoEn:
    'In Account → My team you now see the mobile payment of the person on your team who helps you. Pay them, tap «I paid», type the reference and attach the screenshot: your balance arrives once they confirm the payment. If there is no mobile payment yet, we tell you what to do right there.',
  boton: 'actualizar',
  pais: 'VE',
} satisfies NovedadConductores;
