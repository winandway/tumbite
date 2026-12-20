import { globalEnsayo } from './servidores';
export default { fetch: (r: Request, e: Parameters<typeof globalEnsayo>[1]) => globalEnsayo(r, e) };
