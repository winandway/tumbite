import servidor from './worker.mjs';
import { agrupar } from './lecturas.mjs';
export default {
  fetch(req, env, ctx) {
    return servidor.fetch(req, { ...env, DB: agrupar(env.DB) }, ctx);
  },
};
