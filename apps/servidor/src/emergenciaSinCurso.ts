/**
 * C-EMERGENCIA-CONDUCTOR-SE-ATIENDE (26 dic 2026, orden de Gerencia) — todos los países. Alguien tocó
 * «emergencia» sin ningún viaje, pedido ni ruta en curso. Con la app de hoy sale UN SMS que lo dice, a
 * quien responde por la zona (o al equipo, si la zona no tiene a nadie), y nada más: ni correo, ni aviso
 * al celular, ni repeticiones. Con la app que ya abrió la llamada (`llamadaAbierta`), ni eso: solo el
 * panel. El caso queda en la lista «por atender» en los dos.
 */
import { smsEquipo } from './avisosEquipo';
import type { Env } from './env';
import { type Panico, TIPO_SMS_PANICO, destinosPanico, smsDePanicoPermitido } from './panicoZona';
import { zonaPara } from './rutas/zonas';
import { enviarSms } from './sms';
import { cortoToqueSinCurso } from './smsVenezuelaTextos';
import { textoLugar } from './ubicacionPanico';

export async function avisarToqueSinCurso(
  env: Env,
  db: D1Database,
  p: Panico,
  llamadaAbierta: boolean,
): Promise<void> {
  if (llamadaAbierta) return;
  if (!(await smsDePanicoPermitido(db, p.usuarioId))) return;
  const zonaId =
    p.zonaId ??
    (p.lugar?.lat != null && p.lugar.lng != null
      ? ((await zonaPara(db, p.lugar.lat, p.lugar.lng, false))?.id ?? null)
      : null);
  const d = await destinosPanico(env, db, zonaId);
  // Todo lo que importa va ANTES del enlace: en Venezuela, lo que sigue al primer enlace se pierde.
  const corto = cortoToqueSinCurso(p, d.zona ?? '');
  const largo = `Divoox${d.zona ? ` ${d.zona}` : ''}: ${p.rol} ${p.nombre || 'sin nombre'} (tel. ${p.telefono ?? 'sin teléfono'}) tocó emergencia sin viaje en curso, puede ser un toque sin querer. Llámalo.`;
  if (!d.telefono) {
    await smsEquipo(env, 'sistema', corto, TIPO_SMS_PANICO);
    return;
  }
  await enviarSms(env, db, {
    usuarioId: p.usuarioId,
    pedidoId: null,
    tipo: TIPO_SMS_PANICO,
    telefono: d.telefono,
    texto: p.lugar ? `${largo} ${textoLugar(p.lugar)}` : largo,
    textoCorto: corto,
  });
}
