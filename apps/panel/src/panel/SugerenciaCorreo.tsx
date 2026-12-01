import {
  correoConErrata,
  sugerirCorreo,
  textoSugerenciaCorreo,
  type Idioma,
} from '@tumbite/compartido';

/**
 * C-CORREO-SUGERENCIA: «¿Quisiste decir …@gmail.com?» debajo de la casilla del correo. Se toca y
 * se corrige; si no, no pasa nada (solo sugiere). C-CORREO-ERRATA: va DENTRO de toda casilla común
 * de correo (`Campo`), así ninguna pantalla se queda sin él; la errata segura además frena el envío.
 */
export function SugerenciaCorreo({
  correo,
  idioma,
  aceptar,
}: {
  correo: string;
  idioma: Idioma;
  aceptar: (correo: string) => void;
}) {
  const sugerido = correoConErrata(correo) ?? sugerirCorreo(correo);
  if (!sugerido) return null;
  return (
    <p className="pista" role="status" data-testid="sugerencia-correo">
      <button type="button" className="enlace" onClick={() => aceptar(sugerido)}>
        {textoSugerenciaCorreo(idioma === 'en' ? 'en' : 'es', sugerido)}
      </button>
    </p>
  );
}
