import { type Idioma, type RespuestaGrupoZona, SOLO_VIAJES, enIdioma } from '@tumbite/compartido';

/**
 * C-BIENVENIDA-GRUPO-ZONA (9 dic 2026): los textos de la bienvenida y de «Grupo de tu zona».
 * C-GRUPOS-POR-PUBLICO (14 dic 2026): cada app muestra SOLO el grupo de su público (el servidor lo
 * decide): Driver el de conductores, la app Divoox y su web el de clientes, Merchant el de comercios.
 */
export type RolGrupo = 'cliente' | 'repartidor' | 'restaurante';

export const TEXTOS_GRUPO_ZONA = {
  es: {
    titulo: (ciudad: string) => `Te damos la bienvenida a Divoox en ${ciudad}`,
    texto: (ciudad: string, rol: RolGrupo) =>
      !SOLO_VIAJES && rol === 'repartidor'
        ? `Divoox está abriendo en ${ciudad} y está sumando conductores a su equipo. Únete al grupo de Divoox en ${ciudad}: ahí el Gerente de Zona te explica cómo empezar a recibir viajes.`
        : !SOLO_VIAJES && rol === 'restaurante'
          ? `Únete al Grupo de comercios de Divoox en ${ciudad}: ahí el Gerente de Zona te ayuda a vender más y te cuenta las novedades.`
          : `Únete al grupo de clientes de Divoox en ${ciudad}: ahí el Gerente de Zona responde tus preguntas y te cuenta las novedades.`,
    entrar: 'Entrar al grupo',
    ahoraNo: 'Ahora no',
    despues: 'Lo tienes siempre en tu cuenta, en «Grupo de tu zona».',
    despuesPor: {
      repartidor: 'Lo tienes siempre en tu cuenta, en «Grupo de tu zona».',
      cliente: 'Lo tienes siempre en tu cuenta, en «Grupo de clientes».',
      restaurante: SOLO_VIAJES ? '' : 'Lo tienes siempre en «Más», en «Grupo de comercios».',
    } satisfies Record<RolGrupo, string>,
    fila: 'Grupo de tu zona',
    filaPor: {
      repartidor: 'Grupo de tu zona',
      cliente: 'Grupo de clientes',
      restaurante: SOLO_VIAJES ? '' : 'Grupo de comercios',
    } satisfies Record<RolGrupo, string>,
    filaDetalle: (ciudad: string) => `Divoox en ${ciudad}, en WhatsApp`,
    // C-GRUPO-SOPORTE-ZONA: cuando el equipo le puso nombre al grupo (el de soporte de la ciudad).
    soporteTexto: 'Únete para recibir ayuda y novedades.',
    unirme: 'Unirme al grupo de WhatsApp',
    despuesNombrado: 'Lo tienes siempre en tu cuenta.',
  },
  en: {
    titulo: (ciudad: string) => `Welcome to Divoox in ${ciudad}`,
    texto: (ciudad: string, rol: RolGrupo) =>
      !SOLO_VIAJES && rol === 'repartidor'
        ? `Divoox is opening in ${ciudad} and adding drivers to its team. Join the Divoox ${ciudad} group: that is where the Zone Manager explains how to start getting trips.`
        : !SOLO_VIAJES && rol === 'restaurante'
          ? `Join the Divoox ${ciudad} Merchants group: that is where the Zone Manager helps you sell more and shares what’s new.`
          : `Join the Divoox ${ciudad} customer group: that is where the Zone Manager answers your questions and shares what’s new.`,
    entrar: 'Join the group',
    ahoraNo: 'Not now',
    despues: 'You always have it in your account, under "Your zone group".',
    despuesPor: {
      repartidor: 'You always have it in your account, under "Your zone group".',
      cliente: 'You always have it in your account, under "Customer group".',
      restaurante: SOLO_VIAJES ? '' : 'You always have it under "More", in "Merchants group".',
    } satisfies Record<RolGrupo, string>,
    fila: 'Your zone group',
    filaPor: {
      repartidor: 'Your zone group',
      cliente: 'Customer group',
      restaurante: SOLO_VIAJES ? '' : 'Merchants group',
    } satisfies Record<RolGrupo, string>,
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
    fila:
      rol === 'cliente'
        ? t.filaPor.cliente
        : rol === 'restaurante'
          ? t.filaPor.restaurante
          : t.filaPor.repartidor,
    filaDetalle: t.filaDetalle(datos.ciudad),
    despues:
      rol === 'cliente'
        ? t.despuesPor.cliente
        : rol === 'restaurante'
          ? t.despuesPor.restaurante
          : t.despuesPor.repartidor,
  };
}
