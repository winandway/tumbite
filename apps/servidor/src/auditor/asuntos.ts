/** C-CAMILA-AUDITOR: lo mínimo para ver las pruebas de aceptación en rojo. El arreglo va en los commits siguientes. */
/** Un mensaje tal como está en `camila_mensajes` (`r` es su lugar en la tabla). */
export type Mensaje = {
  r: number;
  id: string;
  persona_id: string;
  canal: string;
  autor: 'persona' | 'camila' | 'equipo';
  autor_id: string | null;
  texto: string;
  herramienta: string | null;
  creado_en: string;
};

export type Asunto = {
  /** El id del primer mensaje de la persona: repasar el mismo tramo no crea otro asunto. */
  id: string;
  personaId: string;
  canal: string;
  inicio: number;
  fin: number;
  /** El último mensaje de la persona ya leído por la vuelta (nulo si todos son de más adelante). */
  ultimo: { id: string; en: string } | null;
  /** La última respuesta: de aquí corre el plazo de la señal. */
  respuesta: number | null;
  camila: boolean;
  equipo: boolean;
  temas: string[];
  diceSi: number | null;
  diceNo: number | null;
  /** Solo volvió a decir que ya quedó: eso no reabre nada. */
  soloConfirma: boolean;
};

export const armarAsuntos: (
  mensajes: readonly Mensaje[],
  opciones?: { desde?: number; limite?: number },
) => Asunto[] = () => [];
