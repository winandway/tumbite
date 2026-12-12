import { Dialogo } from './SuperRezagados';

/**
 * C-REVISION-EN-TARJETAS (12 dic 2026, Gerencia): la ventana que va ANTES de todo botón de una lista
 * que mueve dinero. Repite el monto y los nombres, y su botón de «sí» los vuelve a decir. Nada sale
 * al servidor hasta ese segundo toque; «Cancelar», Escape o tocar fuera no mandan nada.
 */
export function ConfirmarDinero({
  titulo,
  texto,
  si,
  cancelar,
  exito = true,
  ocupado = false,
  alConfirmar,
  alCerrar,
  testId = 'confirmar-dinero',
}: {
  titulo: string;
  /** La frase completa: cuánto, a quién y qué pasa con el dinero. */
  texto: string;
  /** El botón que mueve el dinero, con el monto o el nombre en el texto. */
  si: string;
  cancelar: string;
  /** Verde cuando paga o acredita; neutro cuando rechaza o devuelve. */
  exito?: boolean;
  ocupado?: boolean;
  alConfirmar: () => void;
  alCerrar: () => void;
  testId?: string;
}) {
  return (
    <Dialogo titulo={titulo} alCerrar={alCerrar} testId={testId}>
      <p>{texto}</p>
      <div className="fila-botones">
        <button
          type="button"
          className={exito ? 'boton exito' : 'boton'}
          disabled={ocupado}
          onClick={alConfirmar}
        >
          {si}
        </button>
        <button type="button" className="boton secundario" onClick={alCerrar}>
          {cancelar}
        </button>
      </div>
    </Dialogo>
  );
}
