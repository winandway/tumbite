import { colombiaEnsayo } from './servidores';
export default {
  fetch: (r: Request, e: Parameters<typeof colombiaEnsayo>[1]) => colombiaEnsayo(r, e),
};
