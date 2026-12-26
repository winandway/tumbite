import { requireOptionalNativeModule } from 'expo';

/**
 * C-ACTUALIZAR-OBLIGATORIO (16 dic 2026): el flujo inmediato de Google Play dentro de la app. En
 * iPhone, en la web o en una compilación vieja sin el módulo es null, y «Actualizar» abre la tienda.
 */
type ActualizarPlayNativo = {
  /** true si Google Play tomó la pantalla para actualizar; false si no hay nada que ofrecer. */
  inmediato(): Promise<boolean>;
  /**
   * C-ACTUALIZAR-COMO-LOS-GRANDES (26 dic 2026): cómo va la descarga dentro de la app. `aMedias`: una
   * actualización que empezó y no terminó (Google pide retomarla).
   */
  estado(): Promise<{
    descarga: 'ninguna' | 'descargando' | 'descargada' | 'instalando' | 'fallida';
    bajados: number;
    total: number;
    aMedias: boolean;
  }>;
  /** Descarga flexible: pide permiso y baja mientras la persona sigue usando la app. */
  flexible(): Promise<'aceptada' | 'cancelada' | 'no-disponible'>;
  /** Instala lo ya bajado. Con la app a la vista la reinicia: solo se llama si no corta nada. */
  completar(): Promise<boolean>;
};

export const ActualizarPlay = requireOptionalNativeModule<ActualizarPlayNativo>('ActualizarPlay');
