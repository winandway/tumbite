/** A dónde lleva un aviso de Camiones: al chat si es un mensaje o un acuerdo por aceptar; si no, a la carga. */
export function rutaDeAvisoDeCamiones(datos: Record<string, unknown>) {
  if (typeof datos.tipo !== 'string' || !datos.tipo.startsWith('camiones_')) return null;
  const id = (x: unknown) => (typeof x === 'string' && /^[\w-]{6,64}$/.test(x) ? x : null);
  const carga = id(datos.cargaId);
  if (!carga) return '/trucks' as const;
  const conductor = id(datos.conductorId);
  if (conductor && (datos.tipo === 'camiones_mensaje' || datos.tipo === 'camiones_acuerdo'))
    return { pathname: '/haul/chat', params: { carga, conductor } } as const;
  return `/haul/${carga}` as const;
}
