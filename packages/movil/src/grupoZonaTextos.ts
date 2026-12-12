import { type Idioma, type RespuestaGrupoZona, enIdioma } from '@tumbite/compartido';

/** C-BIENVENIDA-GRUPO-ZONA (9 dic 2026): los textos de la bienvenida y de «Grupo de tu zona». */
export type RolGrupo = 'cliente' | 'repartidor';

export const TEXTOS_GRUPO_ZONA = {
  es: {
    titulo: (ciudad: string) => `Te damos la bienvenida a Divoox en ${ciudad}`,
    texto: (ciudad: string, rol: RolGrupo) =>
      rol === 'repartidor'
        ? `Divoox está abriendo en ${ciudad} y está sumando conductores a su equipo. Únete al grupo de Divoox en ${ciudad}: ahí el Gerente de Zona te explica cómo empezar a recibir viajes.`
        : `Divoox está abriendo en ${ciudad}. Únete al grupo de Divoox en ${ciudad}: ahí te explicamos cómo empezar.`,
    entrar: 'Entrar al grupo',
    ahoraNo: 'Ahora no',
    despues: 'Lo tienes siempre en tu cuenta, en «Grupo de tu zona».',
    fila: 'Grupo de tu zona',
    filaDetalle: (ciudad: string) => `Divoox en ${ciudad}, en WhatsApp`,
    // C-GRUPO-SOPORTE-ZONA: cuando el equipo le puso nombre al grupo (el de soporte de la ciudad).
    soporteTexto: 'Únete para recibir ayuda y novedades.',
    unirme: 'Unirme al grupo de WhatsApp',
    despuesNombrado: 'Lo tienes siempre en tu cuenta.',
  },
  en: {
    titulo: (ciudad: string) => `Welcome to Divoox in ${ciudad}`,
    texto: (ciudad: string, rol: RolGrupo) =>
      rol === 'repartidor'
        ? `Divoox is opening in ${ciudad} and adding drivers to its team. Join the Divoox ${ciudad} group: that is where the Zone Manager explains how to start getting trips.`
        : `Divoox is opening in ${ciudad}. Join the Divoox ${ciudad} group: that is where we explain how to get started.`,
    entrar: 'Join the group',
    ahoraNo: 'Not now',
    despues: 'You always have it in your account, under "Your zone group".',
    fila: 'Your zone group',
    filaDetalle: (ciudad: string) => `Divoox ${ciudad}, on WhatsApp`,
    soporteTexto: 'Join to get help and news.',
    unirme: 'Join the WhatsApp group',
    despuesNombrado: 'You always have it in your account.',
  },
};

/**
 * C-GRUPO-SOPORTE-ZONA (11 dic 2026, Richard para Valencia): si el equipo le puso nombre al grupo
 * («Grupo de soporte de Valencia · Gerente de Operaciones»), la tarjeta dice ese nombre, «Únete para
 * recibir ayuda y novedades» y «Unirme al grupo de WhatsApp». Sin nombre, los textos de siempre.
 */
export function textosDelGrupo(
  datos: Pick<RespuestaGrupoZona, 'grupoNombre' | 'grupoNombreEn'> & { ciudad: string },
  idioma: Idioma,
  rol: RolGrupo,
) {
  const t = enIdioma(TEXTOS_GRUPO_ZONA, idioma);
  const nombre = (idioma === 'en' ? datos.grupoNombreEn : null) || datos.grupoNombre || '';
  if (nombre)
    return {
      titulo: nombre,
      texto: t.soporteTexto,
      boton: t.unirme,
      fila: nombre,
      filaDetalle: t.soporteTexto,
      despues: t.despuesNombrado,
    };
  return {
    titulo: t.titulo(datos.ciudad),
    texto: t.texto(datos.ciudad, rol),
    boton: t.entrar,
    fila: t.fila,
    filaDetalle: t.filaDetalle(datos.ciudad),
    despues: t.despues,
  };
}
