// GENERADO por `node scripts/devex/novedades.mjs indice` desde apps/servidor/src/novedades/.
// NO SE EDITA A MANO: una novedad nueva es un archivo nuevo en esa carpeta
// (`node scripts/devex/novedades.mjs nueva novedad-AAAA-MM-DD-algo`). Las reglas del texto están en
// apps/servidor/src/novedades/tipo.ts (C-AVISOS-GENERALES, C-NOVEDADES-UN-ARCHIVO).
import type { NovedadConductores } from './novedades/tipo';
import novedad_2026_12_15_ubicacion_todo_el_tiempo from './novedades/novedad-2026-12-15-ubicacion-todo-el-tiempo';
import novedad_2026_12_15_sin_foto_al_conectar from './novedades/novedad-2026-12-15-sin-foto-al-conectar';
import novedad_2026_12_15_contacto_atencion from './novedades/novedad-2026-12-15-contacto-atencion';
import novedad_2026_12_15_atras_no_rechaza from './novedades/novedad-2026-12-15-atras-no-rechaza';
import novedad_2026_12_14_licencia_reverso from './novedades/novedad-2026-12-14-licencia-reverso';
import novedad_2026_12_13_recarga_pago_movil from './novedades/novedad-2026-12-13-recarga-pago-movil';
import novedad_2026_12_13_desconexion from './novedades/novedad-2026-12-13-desconexion';
import novedad_2026_12_10_foto_perfil from './novedades/novedad-2026-12-10-foto-perfil';

export type { NovedadConductores } from './novedades/tipo';

// prettier-ignore
export const NOVEDADES_CONDUCTORES: readonly NovedadConductores[] = [
  novedad_2026_12_15_ubicacion_todo_el_tiempo,
  novedad_2026_12_15_sin_foto_al_conectar,
  novedad_2026_12_15_contacto_atencion,
  novedad_2026_12_15_atras_no_rechaza,
  novedad_2026_12_14_licencia_reverso,
  novedad_2026_12_13_recarga_pago_movil,
  novedad_2026_12_13_desconexion,
  novedad_2026_12_10_foto_perfil,
];

/* NOVEDADES SUELTAS de una rama vieja: `node scripts/devex/novedades.mjs ordenar`
<<<novedad
  {
    clave: 'novedad-2026-12-16-un-solo-telefono',
    desde: 'Aviso al quedar fuera por entrar en otro teléfono (16 dic 2026)',
    tituloEs: 'Tu cuenta funciona en un solo teléfono',
    cuerpoEs:
      'Si entras con tu cuenta en otro teléfono, en el anterior se cierra la sesión y deja de recibir viajes. Ahora ese teléfono te dice por qué, para que sepas dónde sigues conectado. Usa un solo teléfono para trabajar y mantén Divoox Driver actualizado.',
    tituloEn: 'Your account works on one phone',
    cuerpoEn:
      'If you sign in on another phone, you’re signed out on the old one and it stops getting trips. Now that phone tells you why, so you know where you’re still online. Use one phone to drive and keep Divoox Driver up to date.',
    boton: 'actualizar',
  },
novedad>>>
*/
