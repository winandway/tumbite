/**
 * C-BORRADOR-ACCESO-SIN-AVISO (23 dic 2026) — todos los países, las tres apps. Los campos de «Entrar» y
 * «Crear cuenta» que la app llena sola (el país del celular, donde está la persona; el paso del registro
 * en el que va) o que son una elección sin texto (el sí a los SMS). Solos no hacen un borrador: no se
 * guardan ni se avisa «Recuperamos lo que estabas escribiendo». Con algo escrito, vuelven con ello.
 */
export const CAMPOS_SOLOS_ACCESO = ['paisTelefono', 'pasoRegistro', 'sms'] as const;
