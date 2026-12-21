// Solo para el artefacto de Global. La biblioteca normal no reconoce este servidor.
export * from '../../../packages/compartido/src/index';
import { entornoDeHost as original } from '../../../packages/compartido/src/entornos';
export const esHostVistaPrevia = (host: string) =>
  host.toLowerCase() === 'divoox-preview-f13-global.divoox-global.workers.dev';
export const entornoDeHost = (host: string) =>
  esHostVistaPrevia(host) ? ('pruebas' as const) : original(host);
