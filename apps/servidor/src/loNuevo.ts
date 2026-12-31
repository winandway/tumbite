import {
  type AvisoGeneralConductor,
  type MejoraDeApp,
  type RespuestaLoNuevo,
  mejorasEntre,
  resumenEnTexto,
  textosLoNuevo,
  versionMayor,
  versionMenor,
} from '@tumbite/compartido';
import { DIAS_BANDEJA_AVISOS } from './avisosGenerales';
import { zonaRealDe } from './cuentaPais';
import { NOVEDADES_CONDUCTORES, type NovedadConductores } from './novedadesConductores';

/**
 * C-LO-NUEVO-EN-TU-APP (30 dic 2026, Richard: un conductor pidió saber qué mejora trae cada actualización)
 * — todos los países · Divoox Driver. El contenido sale de las novedades con `enApp` (`novedades/tipo.ts`)
 * y se calcula al leer: aquí nada escribe en la base ni manda avisos al celular.
 */
type Plataforma = 'android' | 'ios';
type Mejora = MejoraDeApp & { fecha: string; pais: string | null };

const enSuPlataforma = (
  plataforma: Plataforma,
  lista: readonly NovedadConductores[] = NOVEDADES_CONDUCTORES,
): Mejora[] =>
  lista.flatMap((n) => {
    const version = plataforma === 'ios' ? n.enApp?.versionIos : n.enApp?.version;
    if (!n.enApp || !version) return [];
    return [
      {
        version,
        orden: n.enApp.orden,
        es: { que: n.enApp.queEs, donde: n.enApp.dondeEs },
        en: { que: n.enApp.queEn, donde: n.enApp.dondeEn },
        fecha: n.clave.slice('novedad-'.length, 'novedad-AAAA-MM-DD'.length),
        pais: n.pais ?? null,
      },
    ];
  });

/** Las que cuentan para ese país. Sin saberlo, solo las de todos. */
const delPais = (lista: Mejora[], pais: string | null) =>
  lista.filter((m) => !m.pais || m.pais === pais);

/** Para la tarjeta de actualizar (pública, sin saber el país): lo que trae hasta esa versión. */
export const mejorasDeDriver = (
  plataforma: Plataforma,
  hasta: string,
  lista?: readonly NovedadConductores[],
): MejoraDeApp[] =>
  delPais(enSuPlataforma(plataforma, lista), null)
    .filter((m) => !versionMenor(hasta, m.version))
    .map(({ version, orden, es, en }) => ({ version, orden, es, en }));

/** El país del conductor, solo si alguna novedad depende de él. */
async function paisSiHaceFalta(db: D1Database, lista: Mejora[], usuarioId: string) {
  return lista.some((m) => m.pais) ? ((await zonaRealDe(db, usuarioId))?.pais ?? null) : null;
}

/** El resumen de la ventana: de la versión que tenía (`desde`) a la instalada. */
export async function loNuevoParaConductor(
  db: D1Database,
  p: {
    usuarioId: string;
    plataforma: string | null;
    instalada: string;
    desde: string | null;
    idioma: 'es' | 'en';
  },
  novedades?: readonly NovedadConductores[],
): Promise<RespuestaLoNuevo> {
  if (p.plataforma === 'web') return { version: p.instalada, mejoras: [] };
  const lista = enSuPlataforma(p.plataforma === 'ios' ? 'ios' : 'android', novedades);
  const suyas = delPais(lista, await paisSiHaceFalta(db, lista, p.usuarioId));
  return {
    version: p.instalada,
    mejoras: mejorasEntre(suyas, p.desde, p.instalada).map((m) =>
      p.idioma === 'en' ? m.en : m.es,
    ),
  };
}

/** Una entrada por versión: el resumen de cada una, de la más nueva a la más vieja. */
function porVersion(lista: Mejora[], hasta: string, idioma: 'es' | 'en', ahora: number) {
  const limite = new Date(ahora - DIAS_BANDEJA_AVISOS * 86_400_000).toISOString().slice(0, 10);
  const versiones = [...new Set(lista.map((m) => m.version))].filter(
    (v) => !versionMenor(hasta, v),
  );
  return versiones
    .map((version) => {
      const suyas = lista.filter((m) => m.version === version);
      const fecha = suyas.reduce((f, m) => (m.fecha > f ? m.fecha : f), '');
      const mejoras = mejorasEntre(suyas, null, version).map((m) =>
        idioma === 'en' ? m.en : m.es,
      );
      return { version, fecha, mejoras };
    })
    .filter((x) => x.fecha >= limite)
    .sort((a, b) => (versionMenor(a.version, b.version) ? 1 : -1));
}

/**
 * Lo mismo, guardado en «Avisos» de Driver: una entrada por versión ya instalada. No hay fila en la base:
 * nace abierta para que la app no intente anotar que la abrió.
 */
export async function loNuevoEnAvisos(
  db: D1Database,
  p: {
    usuarioId: string;
    plataforma: string | null;
    instalada: string | null;
    idioma: 'es' | 'en';
    ahora?: number;
  },
  novedades?: readonly NovedadConductores[],
): Promise<AvisoGeneralConductor[]> {
  if (!p.instalada || p.plataforma === 'web') return [];
  const lista = enSuPlataforma(p.plataforma === 'ios' ? 'ios' : 'android', novedades);
  const suyas = delPais(lista, await paisSiHaceFalta(db, lista, p.usuarioId));
  return porVersion(suyas, p.instalada, p.idioma, p.ahora ?? Date.now()).map((x) => ({
    id: `lo-nuevo-${x.version.replaceAll('.', '-')}`,
    titulo: textosLoNuevo(p.idioma).aviso(x.version),
    cuerpo: resumenEnTexto(x.mejoras, p.idioma),
    imagen: null,
    boton: null,
    textoBoton: null,
    urgente: false,
    // Inicio del día: con las 12:00, abrirlo antes de mediodía dejaba la campana sin vaciarse.
    en: `${x.fecha} 00:00:00`,
    abierto: true,
  }));
}

export type LoNuevoDelGerente = { version: string; texto: string } | null;

/**
 * El mismo texto para el Gerente de Zona, listo para copiar a su grupo. Solo de una versión que ya está en
 * Google Play (la «última» del servidor): nunca anuncia algo que su equipo todavía no puede bajar.
 */
export async function loNuevoParaGerente(
  db: D1Database,
  p: { pais: string | null; idioma: 'es' | 'en'; ahora?: number },
  novedades?: readonly NovedadConductores[],
): Promise<LoNuevoDelGerente> {
  const f = await db
    .prepare("SELECT ultima FROM versiones_app WHERE app = 'repartidor'")
    .first<{ ultima: string | null }>();
  const ultima = versionMayor(f?.ultima, null);
  if (!ultima) return null;
  const lista = delPais(enSuPlataforma('android', novedades), p.pais);
  const [x] = porVersion(lista, ultima, p.idioma, p.ahora ?? Date.now());
  if (!x) return null;
  return {
    version: x.version,
    texto: `${textosLoNuevo(p.idioma).grupo(x.version)}\n\n${resumenEnTexto(x.mejoras, p.idioma)}`,
  };
}
