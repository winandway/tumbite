import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

/**
 * C-SESION-SOBREVIVE-ACTUALIZACION (21 dic 2026): al entrar (o crear la cuenta) con éxito, Android
 * ofrece «¿Guardar contraseña?» en el Administrador de contraseñas de Google; la próxima vez la
 * rellena sola. Lo hace el módulo nativo `@tumbite/guardar-clave` que traen las tres apps. En el
 * iPhone no hace falta (el llavero lo ofrece solo al cerrar la pantalla de entrar) y en la web lo
 * hace el navegador. Una compilación vieja sin el módulo sigue igual. Nunca tumba la entrada.
 */
type Nativo = { confirmar(): boolean };

let nativo: Nativo | null | undefined;

export function ofrecerGuardarClave(): void {
  if (Platform.OS !== 'android') return;
  try {
    nativo ??= requireOptionalNativeModule<Nativo>('GuardarClave');
    nativo?.confirmar();
  } catch (e) {
    console.warn('guardar clave: Android no recibió el aviso', e);
  }
}
