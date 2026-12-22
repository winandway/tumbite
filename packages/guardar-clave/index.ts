import { requireOptionalNativeModule } from 'expo';

/**
 * C-SESION-SOBREVIVE-ACTUALIZACION (21 dic 2026): el módulo nativo de Android que le dice al sistema
 * «la persona entró bien» para que el Administrador de contraseñas ofrezca guardar la clave. En
 * iPhone, en la web o en una compilación vieja sin el módulo es null (el iPhone lo ofrece solo).
 */
type GuardarClaveNativo = {
  /** true si Android recibió el aviso; false si no hay servicio de autocompletar. */
  confirmar(): boolean;
};

export const GuardarClave = requireOptionalNativeModule<GuardarClaveNativo>('GuardarClave');
