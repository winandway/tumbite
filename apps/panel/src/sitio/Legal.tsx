import { type Idioma, FIN_BONO_BIENVENIDA_SQL, bonoBienvenidaVigente } from '@tumbite/compartido';
import { CIUDAD_BONO_LEGAL, FIN_BONO_LEGAL, type DocumentoLegal } from './legales';
import { fraseCiudadConRegalo, useCiudadesConRegalo, useFinBono } from './finBonoWeb';
import { Enlace } from '../Enlace';

/**
 * C-PROMOCIONES-PANEL: el párrafo de la fecha de fin del regalo de bienvenida, con la fecha que fija
 * Richard en el panel (la misma con que el servidor corta la entrega). Sin fecha, dice que sigue.
 */
export function textoFinBono(idioma: Idioma, fin: string | null, ahora = new Date()): string {
  if (!fin)
    return idioma === 'en'
      ? 'The welcome gift has no end date for now. If it ends, this page and the app will say so beforehand, and accounts created before that moment keep their right to it.'
      : 'El regalo de bienvenida no tiene fecha de fin por ahora. Si termina, esta página y la app lo dirán antes, y las cuentas creadas antes de ese momento conservan su derecho.';
  const d = new Date(`${fin.replace(' ', 'T')}Z`);
  const fecha = d.toLocaleString(idioma === 'en' ? 'en-US' : 'es-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: idioma === 'en',
    timeZone: 'America/Caracas',
  });
  const sigue = bonoBienvenidaVigente(ahora, fin);
  return idioma === 'en'
    ? `The $5 welcome gift ${sigue ? 'ends' : 'ended'} on ${fecha}, Venezuela time: accounts created from that moment on no longer receive it.`
    : `El regalo de bienvenida de 5 US$ ${sigue ? 'termina' : 'terminó'} el ${fecha}, hora de Venezuela: las cuentas creadas desde ese momento ya no lo reciben.`;
}

export function Legal({
  doc,
  volver,
  idioma = 'es',
}: {
  doc: DocumentoLegal;
  volver: string;
  idioma?: Idioma;
}) {
  const fin = useFinBono();
  const conRegalo = useCiudadesConRegalo();
  const porCiudad = conRegalo
    .map((c) => {
      const frase = fraseCiudadConRegalo(c, idioma);
      return idioma === 'en'
        ? `${frase} Only in ${c.ciudad}, for new accounts, one per person, phone number and device. It expires ${c.vigenciaDias} days after you receive it.`
        : `${frase} Solo en ${c.ciudad}, para cuentas nuevas, uno por persona, número y teléfono. Vence a los ${c.vigenciaDias} días de recibirlo.`;
    })
    .join(' ');
  const hoy = porCiudad
    ? `${idioma === 'en' ? 'Welcome gift in effect today:' : 'Regalo de bienvenida vigente hoy:'} ${porCiudad}`
    : '';
  const parrafo = (p: string) =>
    p === FIN_BONO_LEGAL
      ? textoFinBono(idioma, fin === undefined ? FIN_BONO_BIENVENIDA_SQL : fin)
      : p === CIUDAD_BONO_LEGAL
        ? hoy
        : p;
  return (
    <main className="legal">
      <Enlace a="/">{volver}</Enlace>
      <h1>{doc.titulo}</h1>
      <p className="fecha">{doc.actualizado}</p>
      {doc.idiomaQueRige ? <p className="legal-rige">{doc.idiomaQueRige}</p> : null}
      {doc.intro ? <p className="legal-intro">{doc.intro}</p> : null}
      {doc.accion ? (
        <p>
          <a className="boton" href={doc.accion.href}>
            {doc.accion.texto}
          </a>
        </p>
      ) : null}
      {doc.secciones.map((s) => (
        // El id permite enlazar directo a una sección (Google pide resaltar la de borrar datos).
        <section key={s.titulo} id={s.id}>
          <h2>{s.titulo}</h2>
          {s.parrafos.map((p) => (parrafo(p) ? <p key={p}>{parrafo(p)}</p> : null))}
        </section>
      ))}
    </main>
  );
}
