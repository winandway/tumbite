import { useState } from 'react';
import { CIERRES_PANICO, ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir as pedirAdmin } from './api';
import { CasoPanico, type CasoPanicoDatos } from './CasoPanico';
import { Hora } from './horario';

/**
 * C-EMERGENCIA-CONDUCTOR-SE-ATIENDE (26 dic 2026, orden de Gerencia) — todos los países. Las emergencias
 * que tocó un conductor en Driver, con la MISMA tarjeta que las de un viaje. Arriba y a la vista, las que
 * están pasando (rojo) y las de hoy que quedaron sin cerrar de antes (ámbar). Aparte y plegadas, las de
 * hace más de un día, cada una con su fecha: se cierran a mano, sin rojo. Sin ninguna, no dibuja nada.
 */
const T = {
  es: {
    titulo: 'Emergencias de conductores',
    anteriores: (n: number) => `Anteriores sin cerrar (${n})`,
    anterioresAyuda:
      'No están pasando ahora: quedaron sin cerrar. Mira la fecha, habla con el conductor si hace falta y ciérralas eligiendo qué pasó.',
    verCerradas: 'Ver las emergencias de conductores ya cerradas',
    ocultarCerradas: 'Ocultar las cerradas',
    sinCerradas: 'Todavía no hay emergencias de conductores cerradas.',
    toco: 'Tocó',
    atendio: 'La cerró',
    nota: 'Nota',
  },
  en: {
    titulo: 'Driver emergencies',
    anteriores: (n: number) => `Earlier ones left open (${n})`,
    anterioresAyuda:
      'These are not happening now: they were left open. Check the date, talk to the driver if needed and close them by choosing what happened.',
    verCerradas: 'See closed driver emergencies',
    ocultarCerradas: 'Hide the closed ones',
    sinCerradas: 'There are no closed driver emergencies yet.',
    toco: 'Pressed',
    atendio: 'Closed by',
    nota: 'Note',
  },
};

/** De antes de publicar este cambio y de hace más de un día: va en «Anteriores sin cerrar». */
export const estaPlegada = (c: CasoPanicoDatos) => Number(c.plegada ?? 0) === 1;

type Pedir = React.ComponentProps<typeof CasoPanico>['pedir'];

export function EmergenciasConductores({
  casos,
  idioma,
  pedir,
  rutas,
  enlace,
  alCerrar,
}: {
  casos: CasoPanicoDatos[];
  idioma: Idioma;
  pedir: Pedir;
  rutas: (c: CasoPanicoDatos) => { chat: string; cerrar: string; tomar: string };
  enlace?: (c: CasoPanicoDatos) => React.ReactNode;
  alCerrar: () => void;
}) {
  const t = enIdioma(T, idioma);
  if (!casos.length) return null;
  const anteriores = casos.filter(estaPlegada);
  // Primero las que están pasando; después las de hoy sin cerrar.
  const alaVista = casos
    .filter((c) => !estaPlegada(c))
    .sort((a, b) => Number(a.anterior ?? 0) - Number(b.anterior ?? 0));
  const tarjeta = (c: CasoPanicoDatos) => {
    const r = rutas(c);
    return (
      <CasoPanico
        key={String(c.id)}
        caso={c}
        idioma={idioma}
        pedir={pedir}
        rutaChat={r.chat}
        rutaCerrar={r.cerrar}
        rutaTomar={r.tomar}
        enlaceViaje={enlace?.(c)}
        alCerrar={alCerrar}
      />
    );
  };
  return (
    <section data-testid="emergencias-conductores">
      <h3>{t.titulo}</h3>
      {alaVista.length ? <div className="casos-panico">{alaVista.map(tarjeta)}</div> : null}
      {anteriores.length ? (
        <details className="emergencias-anteriores" data-testid="emergencias-anteriores">
          <summary>{t.anteriores(anteriores.length)}</summary>
          <p>{t.anterioresAyuda}</p>
          <div className="casos-panico">{anteriores.map(tarjeta)}</div>
        </details>
      ) : null}
    </section>
  );
}

type Cerrada = {
  id: string;
  creado_en: string;
  atendida_en: string;
  atendida_por_nombre: string | null;
  cierre: string | null;
  nota: string | null;
  nombre: string;
  codigo: string | null;
  zona: string | null;
};

/** Quién atendió cada una, cuándo y cómo terminó (superadmin). Se lee solo al abrirla. */
export function EmergenciasCerradas({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [lista, setLista] = useState<Cerrada[] | null>(null);
  const [falla, setFalla] = useState('');
  async function alternar() {
    if (lista) {
      setLista(null);
      return;
    }
    setFalla('');
    try {
      const r = await pedirAdmin<{ cerradas?: Cerrada[] }>(
        'GET',
        '/datos/admin/seguridad/emergencias?cerradas=1',
      );
      setLista(r.cerradas ?? []);
    } catch (x) {
      setFalla(x instanceof ErrorApi ? x.message : String(x));
    }
  }
  return (
    <section data-testid="emergencias-cerradas">
      <button type="button" className="boton secundario" onClick={() => void alternar()}>
        {lista ? t.ocultarCerradas : t.verCerradas}
      </button>
      {falla ? (
        <p className="error-general" role="alert">
          {falla}
        </p>
      ) : null}
      {lista && !lista.length ? <p>{t.sinCerradas}</p> : null}
      {lista?.length ? (
        <ul>
          {lista.map((e) => {
            const cierre = CIERRES_PANICO.find((c) => c.clave === e.cierre);
            return (
              <li key={e.id}>
                <strong>{e.nombre}</strong>
                {e.codigo ? ` (${e.codigo})` : ''}
                {e.zona ? ` · ${e.zona}` : ''} · {t.toco}{' '}
                <Hora fecha={e.creado_en} idioma={idioma} /> · {t.atendio}{' '}
                {e.atendida_por_nombre ?? '—'}, <Hora fecha={e.atendida_en} idioma={idioma} />
                {cierre ? ` · ${enIdioma(cierre.nombreConductor ?? cierre.nombre, idioma)}` : ''}
                {e.nota ? ` · ${t.nota}: ${e.nota}` : ''}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
