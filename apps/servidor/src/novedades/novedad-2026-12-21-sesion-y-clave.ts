import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
// C-SESION-SOBREVIVE-ACTUALIZACION: la sesión ya no se pierde al actualizar y el teléfono guarda la clave.
export default {
  clave: 'novedad-2026-12-21-sesion-y-clave',
  desde: 'Sesión que dura y clave guardada (21 dic 2026)',
  tituloEs: 'Tu sesión se queda abierta al actualizar',
  cuerpoEs:
    'Desde esta versión, Divoox Driver abre directo con tu cuenta aunque la actualices, y tu sesión sigue abierta mientras uses la app. La próxima vez que entres con tu correo y tu contraseña, tu teléfono te ofrecerá guardar la contraseña: toca «Guardar». Si algún día tienes que volver a entrar, tu correo ya estará escrito y el teléfono pondrá la contraseña por ti. Actualiza Divoox Driver para tenerlo.',
  tituloEn: 'You stay signed in when you update',
  cuerpoEn:
    'Starting with this version, Divoox Driver opens straight into your account even after an update, and you stay signed in as long as you use the app. Next time you sign in with your email and password, your phone will offer to save the password: tap «Save». If you ever need to sign in again, your email will already be filled in and your phone will enter the password for you. Update Divoox Driver to get it.',
  boton: 'actualizar',
} satisfies NovedadConductores;
