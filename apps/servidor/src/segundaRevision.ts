import { enviarCorreo } from './correo';
import { esCorreoDeNegocio } from './cuentaUnica';
import { direccionDeHilo, hiloDeCorreo, anotarErrorDeCorreo } from './camila/correoHilo';
import {
  canalesParaElModelo,
  mensajePermitido,
  personaPorId,
  sentenciaMensaje,
} from './camila/memoria';
import { vigente } from './consultaRevision';
import type { Env } from './env';
import { z } from 'zod';

type Revision = {
  caso: string;
  pregunta_id: string;
  ultimo: string;
  persona: string;
  cuenta: string;
  destino: string;
  respuesta: string;
  canal: string;
  marca: string | null;
  fresca: number;
  datos: number;
};
export async function despacharRevisiones(env: Env, db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT r.*,m.canal,m.herramienta marca,r.creado_en>=datetime('now','-2 hours') fresca FROM revision_gerencia r LEFT JOIN camila_mensajes m ON m.id=r.pregunta_id WHERE r.estado='pendiente' ORDER BY r.creado_en LIMIT 5`,
    )
    .all<Revision>();
  for (const r of results) {
    const ids = [r.caso, r.pregunta_id];
    // Reserva antes de la red. Una caída después de aceptar el correo requiere conciliación manual.
    const toma = await db
      .prepare(
        "UPDATE revision_gerencia SET estado='enviando',destino='',respuesta='' WHERE caso=? AND pregunta_id=? AND ultimo=? AND estado='pendiente'",
      )
      .bind(...ids, r.ultimo)
      .run();
    if (!toma.meta.changes) continue;
    const marcar = (estado: string) =>
      db
        .prepare('UPDATE revision_gerencia SET estado=? WHERE caso=? AND pregunta_id=?')
        .bind(estado, ...ids);
    try {
      const p = await personaPorId(db, r.persona);
      const hilo = await hiloDeCorreo(db, r.persona);
      const responderA = await direccionDeHilo(env, r.persona);
      if (
        !r.fresca ||
        !p ||
        !mensajePermitido(canalesParaElModelo(p), { canal: r.canal, herramienta: r.marca }) ||
        !z.email().safeParse(r.destino).success ||
        esCorreoDeNegocio(r.destino) ||
        !r.respuesta.trim() ||
        r.respuesta.length > 3000 ||
        !(await db
          .prepare(vigente)
          .bind(...ids, r.ultimo, r.persona, r.cuenta, r.destino, r.datos)
          .first())
      ) {
        await marcar('descartado').run();
        continue;
      }
      const texto = r.respuesta.trim() + '\n\nGerencia General de Divoox';
      const mismo = r.canal === 'correo' && hilo?.para?.toLowerCase() === r.destino.toLowerCase();
      const envio = await enviarCorreo(env, {
        de: 'soporte',
        intentoUnico: true,
        para: r.destino,
        asunto:
          (mismo && hilo?.asunto) ||
          (p.idioma === 'en' ? 'Divoox support' : 'Tu consulta en Divoox'),
        texto,
        idioma: p.idioma === 'en' ? 'en' : 'es',
        historial: false,
        prioridad: 'momento',
        ...(responderA ? { responderA } : {}),
        ...(mismo && hilo?.cabeceras ? { cabeceras: hilo.cabeceras } : {}),
      });
      if (!envio.ok || envio.id === 'omitido-de-prueba') throw new Error('Entrega no confirmada');
      await db.batch([
        sentenciaMensaje(db, {
          personaId: p.id,
          canal: 'correo',
          autor: 'equipo',
          autorId: 'puerta:gerencia-general',
          texto,
        }),
        marcar('enviado'),
      ]);
    } catch {
      await marcar('error').run();
      await anotarErrorDeCorreo(
        db,
        'Segunda revisión de Gerencia sin confirmar. Conciliar antes de reenviar.',
      );
    }
  }
}
