import { requireOptionalNativeModule } from 'expo';

/**
 * C-ACTUALIZAR-OBLIGATORIO (16 dic 2026): el flujo inmediato de Google Play dentro de la app. En
 * iPhone, en la web o en una compilación vieja sin el módulo es null, y «Actualizar» abre la tienda.
 */
type ActualizarPlayNativo = {
  /** true si Google Play tomó la pantalla para actualizar; false si no hay nada que ofrecer. */
  inmediato(): Promise<boolean>;
};

export const ActualizarPlay = requireOptionalNativeModule<ActualizarPlayNativo>('ActualizarPlay');
