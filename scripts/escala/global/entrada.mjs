import servidor from './worker.mjs';
import { agrupar } from './lecturas.mjs';
export default {
  async fetch(req, env, ctx) {
    try {
      return await servidor.fetch(req, { ...env, DB: agrupar(env.DB) }, ctx);
    } catch(e) {
      const mensaje = String(e?.message);
      const codigo = /different request|I\/O|context/i.test(mensaje) ? 'contexto' :
        /overload|busy/i.test(mensaje) ? 'saturacion' : /D1/i.test(mensaje) ? 'base' : 'excepcion';
      return new Response(null, {status:500,headers:{'x-f13-fallo':codigo}});
    }
  },
};
