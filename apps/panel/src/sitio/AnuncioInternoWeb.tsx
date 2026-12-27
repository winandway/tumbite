import { useEffect, useState } from 'react';
import {
  type AnuncioInterno,
  type ConteoAnuncio,
  type Idioma,
  LLAVE_PERSONA_ANUNCIOS,
  PERSONA_ANUNCIO_VALIDA,
  anuncioParaMostrar,
  anunciosVivosDe,
  conteoTrasCerrarlo,
  conteoTrasVerlo,
  diaDelAnuncio,
  guardarConteoAnuncio,
  leerConteoAnuncio,
  llaveAnuncioVisto,
  nuevaPersonaAnuncio,
  servicioAbierto,
  textosAnuncio,
} from '@tumbite/compartido';
import { alAbrirChat, chatSeAbrio } from './chatAbierto';

/** La foto de cada anuncio: la del restaurante es la captura real de Divoox Merchant, en su idioma. */
const foto = (a: AnuncioInterno, idioma: Idioma) =>
  a.foto === 'restaurante'
    ? { src: `/portada/merchant-${idioma === 'en' ? 'en' : 'es'}.webp`, ancho: 432, alto: 880 }
    : { src: '/marca/anuncios/camion-mudanza.webp', ancho: 640, alto: 477 };

function leer(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function guardar(k: string, v: string): boolean {
  try {
    localStorage.setItem(k, v);
    return localStorage.getItem(k) === v;
  } catch {
    return false;
  }
}

/** El número al azar de este navegador (para contar el alcance sin nombres); null si no se guarda. */
function personaDeEsteNavegador(): string | null {
  const ya = leer(LLAVE_PERSONA_ANUNCIOS);
  if (ya && PERSONA_ANUNCIO_VALIDA.test(ya)) return ya;
  const nueva = nuevaPersonaAnuncio();
  return guardar(LLAVE_PERSONA_ANUNCIOS, nueva) ? nueva : null;
}

/**
 * C-ANUNCIO-INTERNO (9 dic 2026) y C-ANUNCIOS-CON-TOPE (16 dic 2026, Richard) — todos los países. El
 * anuncio interno de la portada: una ventana encima que se cierra con un toque (la X, «Cerrar», tocar
 * afuera o Escape). Sale solo si el servidor lo dice vivo (`/datos/anuncios-internos`: interruptor,
 * meta de alcance y fecha de fin) y si a esta persona le toca (`anunciosInternos.ts`: dos veces como
 * mucho, nunca dos días seguidos; cerrarlo o tocar el botón = no vuelve). El conteo va en ESTE
 * navegador; solo la primera vez se avisa al servidor, para contar el alcance. Si el navegador no
 * deja guardar el conteo, no sale: sin conteo no hay tope.
 *
 * C-ANUNCIO-NO-TAPA-CHAT (26 dic 2026): si el chat de soporte se abrió en esta carga, no sale ni cuenta;
 * si se abre con el anuncio puesto, se quita sin darlo por cerrado (ya contó como visto).
 */
export function AnuncioInternoWeb({ idioma, ahora }: { idioma: Idioma; ahora?: Date }) {
  const [anuncio, setAnuncio] = useState<AnuncioInterno | null>(null);
  const [conteo, setConteo] = useState<ConteoAnuncio | null>(null);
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
    let vivo = true;
    const dejarDeOir = alAbrirChat(() => setAnuncio(null));
    // Después de pintar la portada (nunca al compilarla en el servidor: allá no hay navegador).
    const espera = setTimeout(() => {
      fetch('/datos/anuncios-internos')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
        .then((d: unknown) => {
          // El chat pudo abrirse mientras el servidor contestaba: se mira aquí, antes de contar.
          if (!vivo || chatSeAbrio()) return;
          const hoy = diaDelAnuncio(ahora ?? new Date());
          const a = anuncioParaMostrar({
            superficie: 'web',
            hoy,
            vivos: anunciosVivosDe(d),
            visto: leer,
          });
          if (!a) return;
          const persona = personaDeEsteNavegador();
          const { conteo: nuevo, primera } = conteoTrasVerlo(
            leerConteoAnuncio(leer(llaveAnuncioVisto(a.id))),
            hoy,
          );
          if (!persona || !guardar(llaveAnuncioVisto(a.id), guardarConteoAnuncio(nuevo))) return;
          // Solo la primera vez de esta persona: una fila en la base (el alcance). Nunca más.
          if (primera)
            void fetch(`/datos/anuncios-internos/${encodeURIComponent(a.id)}/alcance`, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ persona }),
            }).catch(() => undefined);
          setConteo(nuevo);
          setAnuncio(a);
        });
    }, 0);
    return () => {
      vivo = false;
      dejarDeOir();
      clearTimeout(espera);
    };
  }, [ahora]);
  useEffect(() => {
    if (!anuncio) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (conteo)
        guardar(llaveAnuncioVisto(anuncio.id), guardarConteoAnuncio(conteoTrasCerrarlo(conteo)));
      setAnuncio(null);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [anuncio, conteo]);
  if (!anuncio) return null;
  const t = textosAnuncio(anuncio, idioma, abierto);
  const f = foto(anuncio, idioma);
  // Cerrarlo o tocar el botón: no vuelve más a esta persona.
  const cerrar = () => {
    if (conteo)
      guardar(llaveAnuncioVisto(anuncio.id), guardarConteoAnuncio(conteoTrasCerrarlo(conteo)));
    setAnuncio(null);
  };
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
        <div className={`ld-anuncio-foto ld-anuncio-foto-${anuncio.foto}`}>
          <img src={f.src} alt="" width={f.ancho} height={f.alto} />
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
          <a
            className="ld-anuncio-boton"
            href={anuncio.enlace}
            onClick={cerrar}
            data-testid="anuncio-interno-boton"
          >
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
