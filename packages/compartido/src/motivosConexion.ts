import type { Idioma } from './idiomas';

/**
 * C-CONEXION-INTENTOS (26 dic 2026, Richard por Gerencia) — todos los países. LA lista cerrada de por qué
 * el servidor no deja conectarse a un conductor, con su texto en palabras. La guarda
 * `conexion_intentos.motivo`; la leen el panel, el Gerente de Zona, Camila y su auditor. Solo están los
 * motivos que el servidor comprueba de verdad AL CONECTARSE: el saldo, el permiso de ubicación y estar
 * fuera de la zona no frenan la conexión, así que no aparecen aquí. Un motivo nuevo entra aquí o no compila.
 */
export const MOTIVOS_RECHAZO_CONEXION = {
  cuenta_sin_aprobar: {
    es: 'Su identidad todavía no está aprobada',
    en: 'Their identity isn’t approved yet',
  },
  cara: { es: 'Le falta la foto de la cara', en: 'Face photo missing' },
  documento_pendiente: {
    es: 'Le falta un documento por subir o por aprobar',
    en: 'A document is missing or not approved yet',
  },
  documento_vencido: {
    es: 'Tiene un documento vencido (la licencia, el seguro u otro)',
    en: 'An expired document (license, insurance or another one)',
  },
  foto_vehiculo: { es: 'Le falta la foto de su vehículo', en: 'Vehicle photo missing' },
  vehiculo_sin_aprobar: {
    es: 'Su vehículo no está aprobado o no sirve para el servicio',
    en: 'Vehicle not approved or not valid for the service',
  },
  servicio_sin_aprobar: {
    es: 'El servicio no está aprobado para su cuenta',
    en: 'The service isn’t approved for their account',
  },
  cuenta_bloqueada: { es: 'Su cuenta está en pausa', en: 'Their account is on hold' },
  version_vieja: {
    es: 'Tiene que actualizar Divoox Driver',
    en: 'They need to update Divoox Driver',
  },
  ubicacion_vieja: {
    es: 'El celular mandó una ubicación vieja',
    en: 'The phone sent an old location',
  },
  zona_sin_servicio: {
    es: 'Su ciudad o el servicio todavía no está abierto',
    en: 'Their city or the service isn’t open yet',
  },
  sin_restaurantes: {
    es: 'Quiso conectar Comida y en su ciudad no hay restaurantes',
    en: 'Tried to connect Food and there are no restaurants in their city',
  },
  celular_sin_confirmar: {
    es: 'Tiene que confirmar su celular con el código',
    en: 'They need to confirm their phone with the code',
  },
  terminos_sin_aceptar: {
    es: 'Tiene que aceptar los términos nuevos',
    en: 'They need to accept the new terms',
  },
  foto_de_control: {
    es: 'Le falta la foto de control que pide la app',
    en: 'The security selfie is still pending',
  },
  bloque_flex: { es: 'Está haciendo un bloque de Flex', en: 'They’re on a Flex block' },
  fallo_servidor: {
    es: 'Fallo nuestro al conectarlo; no es culpa del conductor',
    en: 'An error on our side; not the driver’s fault',
  },
  otro: { es: 'Otro motivo', en: 'Another reason' },
} as const satisfies Record<string, Record<Idioma, string>>;

export type MotivoRechazoConexion = keyof typeof MOTIVOS_RECHAZO_CONEXION;

/** El motivo en palabras; uno que esta versión no conoce se dice como «otro», nunca su clave. */
export function textoRechazoConexion(motivo: string, idioma: Idioma): string {
  const t = Object.hasOwn(MOTIVOS_RECHAZO_CONEXION, motivo)
    ? MOTIVOS_RECHAZO_CONEXION[motivo as MotivoRechazoConexion]
    : MOTIVOS_RECHAZO_CONEXION.otro;
  return idioma === 'en' ? t.en : t.es;
}
