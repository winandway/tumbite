/**
 * C-OFERTA-SOBRE-BLOQUEO (21 dic 2026, Richard en Novi): reglas puras de la oferta encima del bloqueo.
 * Sin react-native, para probarlas.
 */

/** La hoja que pide el permiso sale como mucho una vez cada siete días si dice «Ahora no». */
export const DIAS_ENTRE_PEDIDOS_PANTALLA = 7;
export const LLAVE_PEDIDO_PANTALLA = 'divoox-pedido-pantalla-completa';

export function debePedirPantallaCompleta(o: {
  plataforma: string;
  conModulo: boolean;
  puede: boolean;
  conectado: boolean;
  ahoraNoEn: string | null;
  ahora: number;
}): boolean {
  if (o.plataforma !== 'android' || !o.conModulo || o.puede || !o.conectado) return false;
  const antes = Number(o.ahoraNoEn);
  if (o.ahoraNoEn && Number.isFinite(antes))
    return o.ahora - antes >= DIAS_ENTRE_PEDIDOS_PANTALLA * 24 * 3600 * 1000;
  return true;
}

/**
 * Al cerrarse la oferta con Driver encima del bloqueo: si quedó con un viaje (aceptó), se pide
 * desbloquear para seguir; si no (rechazó, venció, la tomó otro), vuelve el bloqueo.
 */
export function pasoAlCerrarOferta(o: {
  sobreBloqueo: boolean;
  hayOferta: boolean;
  conViaje: boolean;
}): 'nada' | 'desbloquear' | 'soltar' {
  if (!o.sobreBloqueo || o.hayOferta) return 'nada';
  return o.conViaje ? 'desbloquear' : 'soltar';
}

/**
 * Avisos que sobran con la app a la vista: la oferta (la hoja ya la muestra) y los del viaje
 * («Esta carrera ya no es tuya, no vayas»): la pantalla del viaje ya dice lo que pasa. Se quedaba
 * pegado en la pantalla bloqueada (visto el 21 dic 2026 en Novi).
 */
export function avisoSobraConAppAbierta(datos: Record<string, unknown> | null | undefined) {
  const tipo = datos?.tipo;
  return typeof tipo === 'string' && (tipo.startsWith('oferta') || tipo === 'viaje');
}

export const TEXTOS_PANTALLA_COMPLETA = {
  es: {
    titulo: 'Ve las ofertas con el celular bloqueado',
    cuerpo:
      'Activa «Notificaciones a pantalla completa» para Divoox Driver. Así, cuando llegue una oferta, se abre sola encima del bloqueo, como una llamada, y la puedes aceptar a tiempo.',
    activar: 'Activar',
    ahoraNo: 'Ahora no',
  },
  en: {
    titulo: 'See offers while your phone is locked',
    cuerpo:
      'Turn on “Full-screen notifications” for Divoox Driver. When an offer arrives, it opens on top of the lock screen, like a call, so you can accept it in time.',
    activar: 'Turn on',
    ahoraNo: 'Not now',
  },
} as const;
