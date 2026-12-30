import type { Env } from '../env';
import { correosEquipo } from '../avisosEquipo';
import { enviarCorreo } from '../correo';
import { type CasoPublico, numeroDeCaso } from './publico';

/**
 * C-CASOS-SOPORTE-AVISO-AL-ABRIR (30 dic 2026, Richard aprobó la fase 0 del soporte) — todos los países.
 * El equipo se entera de un caso en el momento en que la gerencia lo abre, no a las 24 horas. Lo que abre
 * el propio equipo o una sesión de trabajo no avisa: ya lo sabe. Un aviso que falla no frena el caso.
 */
export const loAbrioLaGerencia = (quien: string) => quien === 'sistema' || quien === 'camila:casos';

export async function avisarApertura(env: Env, caso: CasoPublico, texto: string) {
  try {
    const destinos = await correosEquipo(env, 'sistema');
    await Promise.all(
      destinos.map((para) =>
        enviarCorreo(env, {
          de: 'avisos',
          para,
          asunto: `Caso nuevo ${numeroDeCaso(caso.numero)} · ${caso.ciudad || caso.codigo}`,
          texto: [
            `${caso.codigo} abrió el caso ${numeroDeCaso(caso.numero)}: ${caso.resumen}`,
            texto.trim() && texto.trim() !== caso.resumen ? texto.trim().slice(0, 1200) : '',
            'Está en el panel, en Casos, en el grupo «Sin responder».',
          ]
            .filter(Boolean)
            .join('\n\n'),
          idioma: 'es',
          prioridad: 'normal',
          tipo: 'caso_soporte_equipo',
          historial: false,
        }),
      ),
    );
  } catch (e) {
    console.error('casos de soporte: el aviso de caso nuevo no salió', String(e));
  }
}
