/**
 * C-TERRITORIOS-VE: la lista única de los 25 territorios vive en el paquete compartido
 * (`packages/compartido/src/pais/territoriosVE.ts`), para que el servidor, el panel y los guiones usen
 * la misma. Aquí solo se reexporta.
 */
export {
  TERRITORIOS_VE,
  territorioDeRegion,
  type CeldaVE,
  type TerritorioVE,
} from '@tumbite/compartido';
