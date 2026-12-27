import { ZONA_REAL_SQL } from '../cuentaPais';
import type { IdiomaCamila } from './identidad';

/**
 * C-CAMILA-CIUDAD-COMPROBADA (27 dic 2026) — todos los países, todos los canales. A un conductor con su moto
 * aprobada, trabajando donde Moto no está abierto, Camila le dijo «desliza para conectarte»: su pantalla no
 * tiene esa barra. Antes de mandar a alguien a conectarse se mira si en su ciudad hay algo que conectar, con
 * las MISMAS piezas con que Driver dibuja sus tarjetas; nunca con una lista escrita aquí. El día que su ciudad
 * abra, o que reciba los viajes de la ciudad vecina, esto cambia solo.
 */
export const MARCA_SIN_BARRA = 'ciudad_sin_barra';
export const GUIA_CONECTARSE = 'drivers/online-for-several-services';

/** Lo manda a conectarse. Contarle lo que hizo («deslizas y no pasa nada») no es mandarlo. */
const A_CONECTARSE =
  /\b(?:desliza|deslizar|deslice|toca|pulsa|presiona|oprime)\b[^.\n]{0,60}\bconect\p{L}+|\b(?:swipe|slide|tap)\b[^.\n]{0,40}\bonline\b/iu;

/** Lo que hay que decirle si hoy no tiene nada que conectar en su ciudad; `null` si sí tiene, o si no se sabe. */
export async function sinBarraDeConectarse(
  db: D1Database,
  usuarioId: string | null,
  idioma: IdiomaCamila,
): Promise<string | null> {
  if (!usuarioId) return null;
  try {
    const f = await db
      .prepare(
        `SELECT z.nombre AS ciudad, r.conectado FROM usuarios u
           JOIN repartidores r ON r.usuario_id = u.id JOIN zonas z ON z.id = ${ZONA_REAL_SQL}
          WHERE u.id = ? AND u.rol = 'repartidor'`,
      )
      .bind(usuarioId)
      .first<{ ciudad: string; conectado: number }>();
    if (!f || Number(f.conectado) === 1) return null;
    // Se cargan al usarlas: las rutas importan a Camila y Camila no puede importar las rutas al arrancar.
    const [{ SERVICIOS_AL_MOMENTO, estadoDelConductor }, { hayRestaurantesDelConductor }] =
      await Promise.all([import('../rutas/servicios'), import('../servicioSinOferta')]);
    const [{ servicios }, comida] = await Promise.all([
      estadoDelConductor(db, usuarioId, idioma === 'en', 9999),
      hayRestaurantesDelConductor(db, usuarioId),
    ]);
    const hay = servicios.some(
      (s) =>
        s.estadoServicio === 'disponible' &&
        (SERVICIOS_AL_MOMENTO as readonly string[]).includes(s.servicioId) &&
        (s.servicioId !== 'comida' || comida),
    );
    if (hay) return null;
    return idioma === 'en'
      ? `Your work area right now is ${f.ciudad}, and there are no rides or orders to take there yet. That is why the slider to connect does not show up: it is not a problem with your account.`
      : `Tu zona de trabajo ahora es ${f.ciudad}, y ahí todavía no hay viajes ni pedidos para tomar. Por eso no te sale la barra para conectarte: no es una falla de tu cuenta.`;
  } catch (e) {
    console.error('camila/barraDeConectarse: no se pudo leer lo que tiene para conectar', e);
    return null;
  }
}

/** Todo lo que Camila escribe pasa por aquí: el renglón que lo manda a una barra que no tiene se cambia. */
export async function comprobarBarra(
  db: D1Database,
  usuarioId: string | null,
  texto: string,
  idioma: IdiomaCamila,
): Promise<string> {
  if (!A_CONECTARSE.test(texto)) return texto;
  const verdad = await sinBarraDeConectarse(db, usuarioId, idioma);
  if (!verdad) return texto;
  let dicha = texto.includes(verdad);
  return texto
    .split('\n')
    .flatMap((renglon) => {
      if (!A_CONECTARSE.test(renglon)) return [renglon];
      if (dicha) return [];
      dicha = true;
      return [`${/^[\s\d.)•*-]*/.exec(renglon)?.[0] ?? ''}${verdad}`];
    })
    .join('\n');
}
