import { useEffect, useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { FotoConLupa } from './KycPiezas';
import type { AdjuntoCaso, NotaPublica } from './casosTipos';
import './casos.css';

/**
 * C-CASOS-SOPORTE-DOS-CAPAS: la conversación pública de un caso, igual para quien la escribe (el
 * equipo) y para quien la recibe. Solo sabe pintar los campos públicos: si la respuesta trajera algo
 * de más, aquí no se dibuja.
 */
const T = {
  es: {
    autor: { equipo: 'Equipo de soporte', camila: 'Camila, del equipo de soporte' },
    gerente: 'Quien lo pidió',
    tu: 'Tú',
    gerencia: 'La gerencia',
    // Quien escribió desde otra dirección puede no ser la persona del caso: no se le pone su nombre.
    porCorreo: 'Por correo',
    desdeOtra: (d: string) => `Escribió desde otra dirección: ${d}`,
    noMovio: 'No movió el caso. Revisa si es la misma persona.',
    captura: (n: string) => (n ? `Captura del caso: ${n}` : 'Captura del caso'),
    cargandoCaptura: 'Cargando la captura…',
    sinCaptura: 'No pudimos abrir esta captura.',
    reintentar: 'Intentar otra vez',
    otras: 'Otras capturas del caso',
    entendimos: 'Lo que entendimos',
    hicimos: 'Lo que hicimos',
    falta: 'Lo que falta',
    teToca: 'Lo que te toca',
    leToca: 'Lo que le toca',
    correo: {
      enviado: 'Correo enviado',
      aplazado: 'Correo en espera: sale más tarde',
      fallido: 'El correo no salió',
      sin_correo: 'Sin correo: no se le envió',
    },
    vacio: 'Todavía no hay notas.',
  },
  en: {
    autor: { equipo: 'Support team', camila: 'Camila, from the support team' },
    gerente: 'Person who asked',
    tu: 'You',
    gerencia: 'Management',
    porCorreo: 'By email',
    desdeOtra: (d: string) => `Written from another address: ${d}`,
    noMovio: 'It didn’t move the case. Check whether it’s the same person.',
    captura: (n: string) => (n ? `Case screenshot: ${n}` : 'Case screenshot'),
    cargandoCaptura: 'Loading the screenshot…',
    sinCaptura: 'We couldn’t open this screenshot.',
    reintentar: 'Try again',
    otras: 'Other screenshots in this case',
    entendimos: 'What we understood',
    hicimos: 'What we did',
    falta: 'What’s left',
    teToca: 'What you need to do',
    leToca: 'What they need to do',
    correo: {
      enviado: 'Email sent',
      aplazado: 'Email on hold: it goes out later',
      fallido: 'The email didn’t go out',
      sin_correo: 'No email on file: nothing was sent',
    },
    vacio: 'No notes yet.',
  },
};

type VerFoto = (ruta: string) => Promise<string>;

/** Una captura, pedida con la sesión de quien mira; al tocarla se abre en grande con lupa. */
function Captura({
  a,
  ruta,
  verFoto,
  idioma,
}: {
  a: AdjuntoCaso;
  ruta: string;
  verFoto: VerFoto;
  idioma: Idioma;
}) {
  const t = enIdioma(T, idioma);
  const [src, setSrc] = useState('');
  const [fallo, setFallo] = useState(false);
  const [intento, setIntento] = useState(0);
  const direccion = `${ruta}/${encodeURIComponent(a.id)}`;
  useEffect(() => {
    let vivo = true;
    let url = '';
    verFoto(direccion)
      .then((u) => {
        url = u;
        if (vivo) setSrc(u);
        else URL.revokeObjectURL(u);
      })
      .catch(() => {
        if (vivo) setFallo(true);
      });
    return () => {
      vivo = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [direccion, verFoto, intento]);
  if (fallo)
    return (
      <p className="casos-suave">
        {t.sinCaptura}{' '}
        <button
          type="button"
          className="enlace"
          onClick={() => {
            setFallo(false);
            setIntento((n) => n + 1);
          }}
        >
          {t.reintentar}
        </button>
      </p>
    );
  if (!src) return <p className="casos-suave">{t.cargandoCaptura}</p>;
  return (
    <FotoConLupa
      className="casos-captura"
      src={src}
      alt={t.captura(a.nombre)}
      idioma={idioma}
      testId={`caso-captura-${a.id}`}
    />
  );
}

export function NotasDelCaso({
  notas,
  idioma,
  para,
  fecha,
  adjuntos = [],
  rutaCapturas,
  verFoto,
}: {
  notas: NotaPublica[];
  idioma: Idioma;
  /** Quién mira: el equipo ve además si salió el correo; la gerencia se lee en segunda persona;
   *  `ciudad`: el Gerente de Zona mira un caso que pidió otra gerencia. */
  para: 'equipo' | 'gerencia' | 'ciudad';
  fecha: (f: string) => string;
  adjuntos?: AdjuntoCaso[] | undefined;
  /** De dónde salen las imágenes: esta dirección más «/<id>». */
  rutaCapturas: string;
  /** Debe ser estable entre dibujados (una función del módulo, no una flecha nueva). */
  verFoto: VerFoto;
}) {
  const t = enIdioma(T, idioma);
  const correos = new Map(Object.entries(t.correo));
  const quienPidio = para === 'equipo' ? t.gerente : para === 'ciudad' ? t.gerencia : t.tu;
  const pintar = (lista: AdjuntoCaso[]) =>
    lista.length ? (
      <div className="casos-capturas">
        {lista.map((a) => (
          <Captura key={a.id} a={a} ruta={rutaCapturas} verFoto={verFoto} idioma={idioma} />
        ))}
      </div>
    ) : null;
  // El caso muestra sus últimas notas: una captura de una nota más vieja no se pierde, va al final.
  const conNota = new Set(notas.map((n) => n.id));
  const sueltas = adjuntos.filter((a) => !conNota.has(a.nota_id));
  if (notas.length === 0 && sueltas.length === 0) return <p className="casos-suave">{t.vacio}</p>;
  return (
    <ol className="casos-notas">
      {notas.map((n) => (
        <li key={n.id} className="casos-nota" data-autor={n.autor} data-testid="caso-nota">
          {n.desde_otra ? (
            <div data-testid="caso-desde-otra">
              <span className="casos-desde-otra">{t.desdeOtra(n.desde_otra)}</span>
              {para === 'equipo' ? <small className="casos-suave">{t.noMovio}</small> : null}
            </div>
          ) : null}
          <p className="casos-nota-cabeza">
            <strong>
              {n.autor !== 'gerente' ? t.autor[n.autor] : n.desde_otra ? t.porCorreo : quienPidio}
            </strong>{' '}
            · {fecha(n.creado_en)}
          </p>
          {(
            [
              [t.entendimos, n.entendimos],
              [t.hicimos, n.hicimos],
              [t.falta, n.falta],
            ] as const
          ).map(([rotulo, valor]) =>
            valor ? (
              <div key={rotulo} className="casos-parte">
                <span>{rotulo}</span>
                <p>{valor}</p>
              </div>
            ) : null,
          )}
          {n.te_toca ? (
            <div className="casos-parte casos-te-toca" data-testid="caso-te-toca">
              <span>{para === 'gerencia' ? t.teToca : t.leToca}</span>
              <p>{n.te_toca}</p>
            </div>
          ) : null}
          {n.texto ? <p className="casos-texto">{n.texto}</p> : null}
          {pintar(adjuntos.filter((a) => a.nota_id === n.id))}
          {para === 'equipo' && correos.has(n.correo) ? (
            <small className={n.correo === 'fallido' ? 'casos-correo-mal' : 'casos-suave'}>
              {correos.get(n.correo)}
            </small>
          ) : null}
        </li>
      ))}
      {sueltas.length ? (
        <li className="casos-nota">
          <p className="casos-nota-cabeza">{t.otras}</p>
          {pintar(sueltas)}
        </li>
      ) : null}
    </ol>
  );
}
