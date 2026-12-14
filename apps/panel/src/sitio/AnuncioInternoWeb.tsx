import { useEffect, useState } from 'react';
import {
  ANUNCIOS_INTERNOS,
  type AnuncioInterno,
  FOTOS_ANUNCIO,
  type Idioma,
  anuncioParaMostrar,
  anunciosDelServidor,
  diaDelAnuncio,
  llaveAnuncioVisto,
  servicioAbierto,
  textosAnuncio,
} from '@tumbite/compartido';

function leer(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}

/**
 * C-ANUNCIO-INTERNO (9 dic 2026) — todos los países. El anuncio interno en la portada de la web: una
 * ventana encima que se cierra con un toque (la X, «Cerrar», tocar afuera o Escape). Lo decide la pieza
 * única `anunciosInternos.ts` (público «clientes»); el día visto va en ESTE navegador, nunca en la base.
 *
 * C-ANUNCIO-RESTAURANTES (14 dic 2026): la lista la manda el servidor (`/datos/anuncios-internos`); sin
 * respuesta, vale la que trae la web. A los clientes les sale el de restaurantes, que abre el registro
 * de comercio del panel.
 */
export function AnuncioInternoWeb({ idioma, ahora }: { idioma: Idioma; ahora?: Date }) {
  const [anuncio, setAnuncio] = useState<AnuncioInterno | null>(null);
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    if (!anuncio?.servicio) return;
    const id = anuncio.servicio;
    // La portada no sabe la ciudad: pregunta al servidor; sin respuesta, no promete pedidos.
    fetch('/datos/servicios')
      .then((r) => r.json())
      .then((d: unknown) => setAbierto(servicioAbierto(d, id)))
      .catch(() => setAbierto(false));
  }, [anuncio]);
  useEffect(() => {
    // Después de pintar la portada (nunca al compilarla en el servidor: allá no hay navegador).
    let vivo = true;
    const espera = setTimeout(() => {
      void fetch('/datos/anuncios-internos?publico=clientes')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
        .then((d: unknown) => {
          if (vivo) mostrar(anunciosDelServidor(d) ?? ANUNCIOS_INTERNOS);
        });
    }, 0);
    const mostrar = (lista: readonly AnuncioInterno[]) => {
      const hoy = diaDelAnuncio(ahora ?? new Date());
      const a = anuncioParaMostrar({ publico: 'clientes', hoy, visto: leer, lista });
      if (!a) return;
      try {
        localStorage.setItem(llaveAnuncioVisto(a.id), hoy);
      } catch {
        // Navegador sin almacén (modo privado estricto): sale igual, una vez por visita.
      }
      setAnuncio(a);
    };
    return () => {
      vivo = false;
      clearTimeout(espera);
    };
  }, [ahora]);
  useEffect(() => {
    if (!anuncio) return;
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setAnuncio(null);
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [anuncio]);
  if (!anuncio) return null;
  const t = textosAnuncio(anuncio, idioma, abierto);
  const cerrar = () => setAnuncio(null);
  return (
    <div className="ld-anuncio-fondo" onClick={cerrar} data-testid="anuncio-interno">
      <div
        className="ld-anuncio"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ld-anuncio-titulo"
        data-testid={`anuncio-interno-${anuncio.id}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ld-anuncio-foto">
          <img
            src={anuncio.fotoUrl ?? FOTOS_ANUNCIO[anuncio.foto]}
            alt=""
            width={640}
            height={477}
          />
          <button
            type="button"
            className="ld-anuncio-x"
            aria-label={t.cerrar}
            onClick={cerrar}
            data-testid="anuncio-interno-cerrar"
          >
            ×
          </button>
        </div>
        <div className="ld-anuncio-texto">
          <h2 id="ld-anuncio-titulo">{t.titulo}</h2>
          <p>{t.cuerpo}</p>
          <a className="ld-anuncio-boton" href={anuncio.enlace} data-testid="anuncio-interno-boton">
            {t.boton}
          </a>
          <button
            type="button"
            className="ld-anuncio-cerrar"
            onClick={cerrar}
            data-testid="anuncio-interno-ahora-no"
          >
            {t.cerrar}
          </button>
        </div>
      </div>
    </div>
  );
}
