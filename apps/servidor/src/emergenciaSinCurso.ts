/**
 * C-EMERGENCIA-CONDUCTOR-SE-ATIENDE (26 dic 2026, orden de Gerencia) — todos los países. Alguien tocó
 * «emergencia» sin ningún viaje, pedido ni ruta en curso. Con la app de hoy sale UN SMS que lo dice, a
 * quien responde por la zona (o al equipo, si la zona no tiene a nadie): ni correo, ni aviso al celular.
 * Con la app que ya abrió la llamada (`llamadaAbierta`), ni eso: solo el panel. El caso queda en la lista
 * «por atender» en los dos.
 *
 * C-TOQUE-SIN-CURSO-SUBE (27 dic 2026): no se queda ahí. Si en 5 minutos nadie lo toma ni lo cierra, ni la
 * persona dice «fue sin querer», el reloj manda la tanda completa (`panicoAvisosCaso.ts`); si toca otra vez,
 * sale en ese momento, también cuando ya pasaron 5 minutos y nace otro caso (`esPrimerToqueSinCurso`). Una por caso. Este SMS no lleva marca: que haya salido o no, no la frena.
 */
import { EN_CURSO } from './emergenciaEnCurso';
import { smsEquipo } from './avisosEquipo';
import type { Env } from './env';
import { sinFrenar } from './panicoSalida';
import { type Panico, TIPO_SMS_PANICO, destinosPanico, smsDePanicoPermitido } from './panicoZona';
import { zonaPara } from './rutas/zonas';
import { enviarSms } from './sms';
import { cortoToqueSinCurso } from './smsVenezuelaTextos';
import { textoLugar } from './ubicacionPanico';

/**
 * ¿Es su primer toque sin nada en curso? Solo ese se calla. Si ya tiene otro caso abierto de la última hora
 * está tocando OTRA VEZ, y si no se pudo saber tampoco se calla. Los de antes de publicar (`en_curso` vacío)
 * no cuentan. Con algo en curso no se mira nada.
 */
export async function esPrimerToqueSinCurso(
  db: D1Database,
  tabla: 'emergencias_viaje' | 'incidentes_repartidor',
  actorId: string,
  panicoId: string,
  enCurso: number,
): Promise<boolean> {
  if (enCurso !== EN_CURSO.no) return false;
  const actor = tabla === 'emergencias_viaje' ? 'actor_id' : 'repartidor_id';
  const otros = await sinFrenar('si ya había tocado hace poco', () =>
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM ${tabla}
          WHERE ${actor} = ? AND id <> ? AND atendida_en IS NULL AND en_curso IS NOT NULL
            AND creado_en >= datetime('now', '-60 minutes')`,
      )
      .bind(actorId, panicoId)
      .first<number>('n'),
  );
  return otros === 0;
}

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
