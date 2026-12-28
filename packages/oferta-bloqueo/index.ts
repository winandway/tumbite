import { requireOptionalNativeModule } from 'expo';

/**
 * C-OFERTA-SOBRE-BLOQUEO (21 dic 2026): la oferta de Driver a pantalla completa encima de la
 * pantalla bloqueada, como una llamada que entra. En iPhone, en la web o en una compilación vieja
 * sin el módulo es null, y la oferta sigue llegando como aviso normal.
 */
type OfertaBloqueoNativo = {
  /** ¿Android deja abrir la oferta a pantalla completa? (Android 14+: lo activa el conductor). */
  puedePantallaCompleta(): boolean;
  /** Abre el ajuste del sistema para activarlo. */
  abrirAjuste(): boolean;
  /** Muestra el aviso de la oferta con pantalla completa; false si no se pudo. */
  mostrar(id: string, titulo: string, cuerpo: string, segundos: number, canal: string): boolean;
  /** Quita el aviso de una oferta, o de todas con null. */
  quitar(id: string | null): void;
  /** Volumen multimedia y de notificaciones, de 0 a 1. Falta en las compilaciones anteriores. */
  volumenes?(): { multimedia: number; avisos: number } | null;
  /** ¿El aviso de esta oferta sigue puesto? Falta en las compilaciones anteriores. */
  avisoPuesto?(id: string): boolean;
  /** ¿Driver está abierto ahora encima del bloqueo por una oferta? */
  sobreBloqueo(): boolean;
  /** ¿El teléfono está bloqueado? */
  bloqueado(): boolean;
  /** Vuelve el bloqueo (rechazó, venció o ya no está). */
  soltar(): void;
  /** Aceptó: pide desbloquear para seguir con el viaje. */
  pedirDesbloqueo(): boolean;
  /**
   * C-CAMILA-ANDROID-SIN-PERMISO (27 dic 2026): con true, el teclado no sube la ventana (la pantalla se
   * acomoda sola); con false vuelve el modo de `app.json` (`pan`). Falta en las compilaciones anteriores.
   */
  ventanaQuietaConTeclado?(quieta: boolean): boolean;
  /**
   * C-SERVICIO-NO-TUMBA (28 dic 2026): si el servicio de ubicación vive en este proceso y, si Android
   * lo negó, por qué. null = nunca arrancó. Falta en las compilaciones anteriores.
   */
  servicioUbicacion?(): {
    vivo: boolean;
    motivo: string | null;
    detalle: string | null;
    en: number;
  } | null;
};

export const OfertaBloqueo = requireOptionalNativeModule<OfertaBloqueoNativo>('OfertaBloqueo');
