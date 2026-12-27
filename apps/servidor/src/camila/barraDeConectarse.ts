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

/**
 * Lo manda a la barra o al botón de conectarse: lo que se desliza o se toca es ESO, no otra cosa («toca Saldo;
 * sin saldo no te deja conectar», «toca Conectar cuenta bancaria» no cuentan). Contarle lo que hizo («deslizas
 * y no pasa nada») no es mandarlo.
 */
const A_CONECTARSE = [
  /(?<!\bno |\bse |[«"“])\b(?:desliza|deslice|solo deslizas|con eso deslizas)\b[^.;\n]{0,60}(?:\bconect|\ben línea\b)/iu,
  /\b(?:puedes|podrás|debes|tienes que|hay que|vas a|solo) deslizar\b[^.;\n]{0,60}(?:\bconect|\ben línea\b)/iu,
  /\bpara conectarte\b[^.;\n]{0,60}(?<![«"“])\bdesliza\b/iu,
  /\b(?:toca|pulsa|presiona|oprime|aprieta|dale a|dale al|clic en|toca en|toca el botón|toca el botón de|toca el botón para|toca la barra para) [«"“']?conectar(?:me|te|se)\b(?! con\b)/iu,
  /\b(?:toca|pulsa|presiona|oprime|dale a) [«"“']?conectar(?:[»"”'.,;:!]|$| y )/iu,
  /\bconéctate\b(?! (?:a|al|con|desde|cerca|por|en un)\b)/iu,
  /(?<!\bnot )\b(?:swipe|slide)\b[^.;\n]{0,40}\b(?:online|connect)\b/iu,
  /\b(?:tap|press|hit)(?: on)?(?: the)? ?[«"“']?(?:go online|connect(?=[»"”'.,;:!]|$| and ))/iu,
  /(?:^|\bthen |\band |, )go online\b/iu,
];
/** Le habla del día en que su ciudad abra, o de conectarse en OTRA ciudad: eso sí le sirve. */
const CUANDO_ABRA =
  /\b(?:cuando|apenas|once|when|as soon as)\b.{0,60}\b(?:abra|abran|abramos|haya servicio|haya viajes|opens?)\b/iu;
const EN_OTRA = /(?:conect\p{L}*|online|en línea) (?:allá|there\b|(?:en|in) (\p{Lu}\p{L}+))/u;
const loManda = (frase: string, ciudad: string) => {
  if (!A_CONECTARSE.some((r) => r.test(frase)) || CUANDO_ABRA.test(frase)) return false;
  const otra = EN_OTRA.exec(frase);
  return !otra || Boolean(otra[1] && ciudad.startsWith(otra[1]));
};

/** Abrir la app, «ya estás listo» o «cuando te aprueben», pegado a la barra: era solo el camino hacia ella. */
const LLEVABA_A_ELLA =
  /^(?:y |entonces |primero |después |luego )*(?:ya )?(?:abre|ábrela|entra a|vuelve a|estás listo|listo|open|cuando|apenas|en cuanto|una vez|para|si|when|once|if|to)\b(?!.*(?:actualiz|update))/iu;
/** Un motivo o algo que tiene que hacer: aunque venga detrás de la barra, se queda. */
const NO_SE_PIERDE =
  /\b(?:recuerda|olvides|pag[au]|págal|deb[eo]|deuda|sub[eai]|súbel|recarg|actualiz|revis|venc|rechaz|pausa|bloque|suspend|falta|remember|pay|owe|upload|update|top up|check|expired|rejected|paused|blocked|missing)/iu;

/**
 * De la oración sale SOLO el trozo que lo manda a la barra, con el camino hacia ella y lo que prometía después
 * («y te llegan carreras»). Lo de antes se queda, se reconozca o no: ahí van su deuda, su pausa o su cédula.
 */
const loDemas = (frase: string, ciudad: string) => {
  const partes = frase
    .replace(/[.!…]+$/, '')
    .split(/([;:,] (?:y |and |then |luego |después )?| (?:y|and|then|luego|después) )/);
  const primera = partes.findIndex((x, i) => i % 2 === 0 && loManda(x, ciudad));
  if (primera < 0) return '';
  let antes = primera;
  while (antes >= 2 && LLEVABA_A_ELLA.test(partes.at(antes - 2) ?? '')) antes -= 2;
  let queda = partes.slice(0, Math.max(0, antes - 1)).join('');
  for (let i = primera + 2; i < partes.length; i += 2) {
    const parte = partes.at(i) ?? '';
    if (!loManda(parte, ciudad) && NO_SE_PIERDE.test(parte))
      queda += queda ? `${partes.at(i - 1) ?? ''}${parte}` : parte;
  }
  queda = queda.trim();
  return queda ? `${queda.charAt(0).toUpperCase()}${queda.slice(1)}.` : '';
};

/** Lo que hay que decirle si hoy no tiene nada que conectar en su ciudad; `null` si sí tiene, o si no se sabe. */
export const sinBarraDeConectarse = async (
  db: D1Database,
  usuarioId: string | null,
  idioma: IdiomaCamila,
): Promise<string | null> => {
  return (await verdadDeSuBarra(db, usuarioId, idioma))?.texto ?? null;
};

type Verdad = { ciudad: string; texto: string };
async function verdadDeSuBarra(
  db: D1Database,
  usuarioId: string | null,
  idioma: IdiomaCamila,
): Promise<Verdad | null> {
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
      ? {
          ciudad: f.ciudad,
          texto: `Your work area right now is ${f.ciudad}, and there are no rides or orders to take there yet. That is why the slider to connect does not show up.`,
        }
      : {
          ciudad: f.ciudad,
          texto: `Tu zona de trabajo ahora es ${f.ciudad}, y ahí todavía no hay viajes ni pedidos para tomar. Por eso no te sale la barra para conectarte.`,
        };
  } catch (e) {
    console.error('camila/barraDeConectarse: no se pudo leer lo que tiene para conectar', e);
    return null;
  }
}

/**
 * Todo lo que Camila escribe pasa por aquí. Se cambia SOLO la oración que lo manda a una barra que no tiene; las
 * demás salen como estaban. No se le asegura que su cuenta esté bien: aquí no se mira.
 */
export async function comprobarBarra(
  db: D1Database,
  usuarioId: string | null,
  texto: string,
  idioma: IdiomaCamila,
): Promise<string> {
  if (!A_CONECTARSE.some((r) => r.test(texto))) return texto;
  const v = await verdadDeSuBarra(db, usuarioId, idioma);
  if (!v) return texto;
  let dicha = texto.includes(v.texto);
  return texto
    .split('\n')
    .flatMap((renglon) => {
      const inicio = /^[\s\d.)•*-]*/.exec(renglon)?.[0] ?? '';
      const frases = renglon.slice(inicio.length).split(/(?<=[.!?…]) +/);
      if (!frases.some((x) => loManda(x, v.ciudad))) return [renglon];
      const salen = frases.flatMap((x) => {
        if (!loManda(x, v.ciudad)) return [x];
        const va = [loDemas(x, v.ciudad), dicha ? '' : v.texto].filter(Boolean);
        dicha = true;
        return va;
      });
      return salen.length ? [`${inicio}${salen.join(' ')}`] : [];
    })
    .join('\n');
}
