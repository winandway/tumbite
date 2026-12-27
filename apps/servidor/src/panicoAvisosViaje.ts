import { avisoEmergenciaViaje } from './avisos';
import { smsEquipo } from './avisosEquipo';
import type { Env } from './env';
import { avisarAlertasZona } from './panicoAlertasZona';
import { type Correr, sacarAvisos } from './panicoSalida';
import {
  type Panico,
  avisarResponsableZona,
  panicoCorto,
  textoPanico,
  tipoDeSms,
} from './panicoZona';
import { type LugarPanico, textoLugar, textoOtra } from './ubicacionPanico';

/** Todos los avisos de la emergencia de un viaje. Nunca lanza: cada canal lleva su respaldo. */
export function avisarEmergenciaViaje(
  env: Env,
  db: D1Database,
  panico: Panico & { rol: 'pasajero' | 'conductor'; lugar: LugarPanico },
  operacionId: string,
  correr: Correr,
  /** El SMS al equipo cuando no es el de siempre («PIDE AYUDA»). */
  textoEquipo?: string,
): Promise<void> {
  const { lugar } = panico;
  return sacarAvisos(
    [
      // C-PANICO-CENTRAL (24 nov 2026): el pánico de un VIAJE también va por SMS al equipo (antes, solo
      // el del repartidor), como pánico: sale a cualquier país y cuenta en su tope diario. Sin montos.
      // C-PANICO-SMS-POR-PERSONA: quien toca el botón una y otra vez no gasta los SMS de todos.
      correr('equipo_sms', async () => {
        const tipo = await tipoDeSms(db, panico);
        if (!tipo) return 0;
        return textoEquipo
          ? smsEquipo(env, 'sistema', textoEquipo, tipo)
          : smsEquipo(
              env,
              'sistema',
              textoPanico(panico, 'un viaje'),
              tipo,
              panicoCorto(panico, 'un viaje'),
            );
      }),
      // C-PANICO-ZONA: SMS (y aviso al celular) a la persona responsable de la zona del viaje.
      avisarResponsableZona(env, db, panico, correr),
      // C-PANICO-ALERTAS-ZONA: WhatsApp, SMS y correo a quien atiende los pánicos de la ciudad (permiso
      // y consentimiento propio).
      correr('alertas', () =>
        avisarAlertasZona(env, db, {
          emergenciaId: panico.panicoId ?? null,
          zonaId: panico.zonaId ?? null,
          actorId: panico.usuarioId,
          nombre: panico.nombre,
          rol: panico.rol,
          pideAyuda: panico.pideAyuda,
        }),
      ),
    ],
    () =>
      correr('correo', () =>
        avisoEmergenciaViaje(env, {
          operacionId,
          rol: panico.rol,
          pideAyuda: panico.pideAyuda,
          nombre: panico.nombre,
          donde: [
            textoLugar(lugar),
            textoOtra(lugar),
            panico.panicoId ? '' : 'El caso no se pudo guardar: no aparece en el panel.',
          ]
            .filter(Boolean)
            .join('\n'),
        }),
      ),
  );
}
