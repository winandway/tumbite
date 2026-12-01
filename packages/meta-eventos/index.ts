import { requireOptionalNativeModule } from 'expo';

/**
 * C-META-MEDICION (30 nov 2026): el módulo nativo de Android con el núcleo del SDK de Meta. En
 * iPhone, en la web o en una compilación vieja sin el módulo, es null y nada se mide.
 */
type MetaEventosNativo = {
  evento(nombre: string, params?: Record<string, string | number>): void;
  compra(monto: number, moneda: string, params?: Record<string, string | number>): void;
};

export const MetaEventos = requireOptionalNativeModule<MetaEventosNativo>('MetaEventos');
