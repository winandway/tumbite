import servidor from './worker.mjs';
import { agrupar, recoger } from './lecturas.mjs';
export default {
  async fetch(req, env, ctx) {
    try {
      const breve = req.method === 'GET' && new URL(req.url).pathname.startsWith('/datos/');
      const res = await servidor.fetch(req, { ...env, DB: agrupar(env.DB, breve) }, ctx);
      if (res.status !== 403) res.headers.set("x-f13-d1", recoger(env.DB));
      return res;
    } catch(e) {
      const mensaje = String(e?.message);
      const codigo = /different request|I\/O|context/i.test(mensaje) ? 'contexto' :
        /overload|busy/i.test(mensaje) ? 'saturacion' : /D1/i.test(mensaje) ? 'base' : 'excepcion';
      return new Response(null, {status:500,headers:{'x-f13-fallo':codigo}});
    }
  },
};
