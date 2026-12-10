import { useEffect, useState } from 'react';
import {
  ESTADOS_POSTULACION_GERENTE,
  type EstadoPostulacionGerente,
  type Idioma,
  enIdioma,
} from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { AyudaAqui } from './AyudaAqui';
import { Insignia } from './diseno/Insignia';
import type { Tono } from './diseno/estados';
import { pedir } from './api';

/**
 * C-POSTULACION-GERENTE (30 nov 2026): «Postulaciones de Gerente de Zona» en el superadmin. La lista
 * con sus cuatro estados (nueva, en revisión, aprobada, rechazada), la ficha completa y «Marcar como
 * prueba». Aprobar NO nombra a nadie: el cargo se da desde la ficha de la persona («Hacer Gerente de Zona»).
 */
type Postulacion = {
  id: string;
  nombre: string;
  documento: string;
  celular: string;
  correo: string;
  pais: string;
  zona: string;
  tieneLocal: boolean;
  localDireccion: string;
  dedicacion: string;
  experiencia: string;
  horas: string;
  comoConsigue: string;
  conoceLineas: boolean;
  lineasDetalle: string;
  redes: string;
  porque: string;
  idioma: string;
  estado: EstadoPostulacionGerente;
  esPrueba: boolean;
  nota: string;
  creadoEn: string;
};

const T = {
  es: {
    titulo: 'Postulaciones de Gerente de Zona',
    texto:
      'Las personas que se postularon desde divoox.com. Aprobar una postulación no nombra a nadie: el cargo se da desde su ficha en Verificaciones, en Repartidores o en Clientes, con «Hacer Gerente de Zona».',
    estados: {
      nueva: 'Nueva',
      en_revision: 'En revisión',
      aprobada: 'Aprobada',
      rechazada: 'Rechazada',
    } as Record<string, string>,
    todas: 'Todas',
    vacio: 'No hay postulaciones aquí.',
    prueba: 'Prueba',
    volver: '← Postulaciones de Gerente de Zona',
    noExiste: 'Esa postulación no existe.',
    campos: {
      documento: 'Cédula o RIF',
      celular: 'Celular',
      correo: 'Correo',
      zona: 'Ciudad o zona',
      local: '¿Local u oficina propia?',
      dedicacion: 'A qué se dedica hoy',
      experiencia: 'Experiencia dirigiendo gente o un negocio',
      horas: 'Horas al día',
      comoConsigue: 'Cómo conseguiría conductores, negocios y clientes',
      lineas: '¿Conoce líneas de taxi o mototaxi?',
      redes: 'Redes o página de su negocio',
      porque: 'Por qué quiere el cargo',
      recibida: 'Recibida',
      idioma: 'Idioma de la página',
    },
    horas: {
      '1-2': '1 a 2 horas',
      '3-4': '3 a 4 horas',
      '5-6': '5 a 6 horas',
      completo: 'Tiempo completo',
    } as Record<string, string>,
    si: 'Sí',
    no: 'No',
    nota: 'Nota interna',
    guardarNota: 'Guardar la nota',
    cambiarA: 'Pasar a',
    marcarPrueba: 'Marcar como prueba',
    quitarPrueba: 'Quitar la marca de prueba',
    guardado: 'Guardado.',
    aprobarAviso:
      'Aprobada: ahora conversa con la persona. Para darle el cargo, abre su ficha en Verificaciones, en Repartidores o en Clientes y toca «Hacer Gerente de Zona». Si todavía no tiene cuenta, que se registre primero en Divoox Driver.',
    espanol: 'Español',
    ingles: 'Inglés',
  },
  en: {
    titulo: 'Zone Manager applications',
    texto:
      'People who applied from divoox.com. Approving an application doesn’t appoint anyone: the role is given from their file in Verifications, Drivers or Customers, with “Make Zone Manager.”',
    estados: {
      nueva: 'New',
      en_revision: 'Under review',
      aprobada: 'Approved',
      rechazada: 'Rejected',
    } as Record<string, string>,
    todas: 'All',
    vacio: 'No applications here.',
    prueba: 'Test',
    volver: '← Zone Manager applications',
    noExiste: 'That application doesn’t exist.',
    campos: {
      documento: 'National ID or tax ID',
      celular: 'Mobile',
      correo: 'Email',
      zona: 'City or area',
      local: 'Own shop or office?',
      dedicacion: 'What they do today',
      experiencia: 'Experience leading people or a business',
      horas: 'Hours a day',
      comoConsigue: 'How they would bring in drivers, businesses and customers',
      lineas: 'Knows taxi or moto-taxi lines?',
      redes: 'Social media or website',
      porque: 'Why they want the role',
      recibida: 'Received',
      idioma: 'Page language',
    },
    horas: {
      '1-2': '1 to 2 hours',
      '3-4': '3 to 4 hours',
      '5-6': '5 to 6 hours',
      completo: 'Full time',
    } as Record<string, string>,
    si: 'Yes',
    no: 'No',
    nota: 'Internal note',
    guardarNota: 'Save note',
    cambiarA: 'Move to',
    marcarPrueba: 'Mark as test',
    quitarPrueba: 'Remove test mark',
    guardado: 'Saved.',
    aprobarAviso:
      'Approved: now talk to the person. To give them the role, open their file in Verifications, Drivers or Customers and tap “Make Zone Manager.” If they don’t have an account yet, they sign up in Divoox Driver first.',
    espanol: 'Spanish',
    ingles: 'English',
  },
};

const fecha = (iso: string, idioma: Idioma) =>
  new Date(`${iso.replace(' ', 'T')}Z`).toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

export function SuperPostulacionesGerente({
  base,
  idioma,
  id,
}: {
  base: string;
  idioma: Idioma;
  id: string | null;
}) {
  return id ? (
    <FichaPostulacion base={base} idioma={idioma} id={id} />
  ) : (
    <ListaPostulaciones base={base} idioma={idioma} />
  );
}

/** C-PANEL-DISENO: nueva y en revisión esperan al equipo (ámbar); aprobada verde; rechazada roja. */
const TONO: Record<EstadoPostulacionGerente, Tono> = {
  nueva: 'pendiente',
  en_revision: 'pendiente',
  aprobada: 'hecho',
  rechazada: 'problema',
};
const tonoDe = (e: EstadoPostulacionGerente) => new Map(Object.entries(TONO)).get(e) ?? 'apagado';

/** El nombre de un estado o de unas horas, sin leer claves sueltas de un objeto. */
const nombreDe = (tabla: Record<string, string>, clave: string) =>
  new Map(Object.entries(tabla)).get(clave) ?? clave;

function ListaPostulaciones({ base, idioma }: { base: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const inicial = new URLSearchParams(window.location.search).get('estado') ?? 'nueva';
  const [estado, setEstado] = useState(inicial);
  const [lista, setLista] = useState<Postulacion[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let vivo = true;
    pedir<{ postulaciones: Postulacion[] }>(
      'GET',
      `/datos/admin/postulaciones-gerente${estado ? `?estado=${estado}` : ''}`,
    )
      .then((r) => vivo && setLista(r.postulaciones))
      .catch((e: unknown) => vivo && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      vivo = false;
    };
  }, [estado]);
  return (
    <section className="super">
      <h1>
        {t.titulo}
        <AyudaAqui guia="zone-manager-applications" idioma={idioma} />
      </h1>
      <p>{t.texto}</p>
      <div className="super-filtros" role="tablist">
        {[...ESTADOS_POSTULACION_GERENTE, ''].map((v) => (
          <button
            key={v || 'todas'}
            type="button"
            role="tab"
            aria-selected={estado === v}
            className={estado === v ? 'activa' : undefined}
            onClick={() => {
              setLista(null);
              setEstado(v);
            }}
          >
            {v ? nombreDe(t.estados, v) : t.todas}
          </button>
        ))}
      </div>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : lista === null ? (
        <p role="status">…</p>
      ) : lista.length === 0 ? (
        <p>{t.vacio}</p>
      ) : (
        <ul className="super-bandeja" data-testid="postulaciones-gerente">
          {lista.map((p) => (
            <li key={p.id}>
              <Enlace a={`${base}/zone-manager-applications/${p.id}`}>
                <Insignia tono={tonoDe(p.estado)}>{nombreDe(t.estados, p.estado)}</Insignia>{' '}
                {p.esPrueba ? <span className="insignia">{t.prueba}</span> : null}{' '}
                <strong>{p.nombre}</strong> · {p.zona}, {p.pais}
                <small>
                  {fecha(p.creadoEn, idioma)} · {p.dedicacion.slice(0, 100)}
                </small>
              </Enlace>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FichaPostulacion({ base, idioma, id }: { base: string; idioma: Idioma; id: string }) {
  const t = enIdioma(T, idioma);
  const [p, setP] = useState<Postulacion | null>(null);
  const [error, setError] = useState('');
  const [nota, setNota] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    pedir<{ postulacion: Postulacion }>('GET', `/datos/admin/postulaciones-gerente/${id}`)
      .then((r) => {
        setP(r.postulacion);
        setNota(r.postulacion.nota);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [id]);

  async function guardar(cambio: Partial<{ estado: string; esPrueba: boolean; nota: string }>) {
    setOcupado(true);
    setAviso('');
    setError('');
    try {
      const r = await pedir<{ postulacion: Postulacion }>(
        'PUT',
        `/datos/admin/postulaciones-gerente/${id}`,
        cambio,
      );
      setP(r.postulacion);
      setAviso(cambio.estado === 'aprobada' ? t.aprobarAviso : t.guardado);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  const volver = (
    <Enlace a={`${base}/zone-manager-applications`} className="docs-volver">
      {t.volver}
    </Enlace>
  );
  if (error && !p)
    return (
      <section className="super">
        {volver}
        <p className="error-general" role="alert">
          {error}
        </p>
      </section>
    );
  if (!p)
    return (
      <section className="super">
        <p role="status">…</p>
      </section>
    );
  const c = t.campos;
  const filas: [string, string][] = [
    [c.documento, p.documento],
    [c.celular, p.celular],
    [c.correo, p.correo],
    [c.zona, `${p.zona}, ${p.pais}`],
    [c.local, p.tieneLocal ? `${t.si} · ${p.localDireccion}` : t.no],
    [c.dedicacion, p.dedicacion],
    [c.horas, nombreDe(t.horas, p.horas)],
    [c.lineas, p.conoceLineas ? `${t.si}${p.lineasDetalle ? ` · ${p.lineasDetalle}` : ''}` : t.no],
    [c.redes, p.redes || '—'],
    [c.idioma, p.idioma === 'en' ? t.ingles : t.espanol],
    [c.recibida, fecha(p.creadoEn, idioma)],
  ];
  const largos: [string, string][] = [
    [c.experiencia, p.experiencia],
    [c.comoConsigue, p.comoConsigue],
    [c.porque, p.porque],
  ];
  return (
    <section className="super ficha-postulacion" data-testid="ficha-postulacion">
      {volver}
      <h1>
        {p.nombre} <Insignia tono={tonoDe(p.estado)}>{nombreDe(t.estados, p.estado)}</Insignia>{' '}
        {p.esPrueba ? <span className="insignia">{t.prueba}</span> : null}
        <AyudaAqui guia="zone-manager-applications" idioma={idioma} />
      </h1>
      <dl className="ficha-datos">
        {filas.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {largos.map(([k, v]) => (
        <div key={k} className="ficha-postulacion-texto">
          <h2>{k}</h2>
          <p>{v}</p>
        </div>
      ))}
      <div className="fila-botones">
        <span>{t.cambiarA}:</span>
        {ESTADOS_POSTULACION_GERENTE.filter((e) => e !== p.estado).map((e) => (
          <button
            key={e}
            type="button"
            className={e === 'rechazada' ? 'boton secundario' : 'boton'}
            disabled={ocupado}
            onClick={() => void guardar({ estado: e })}
          >
            {nombreDe(t.estados, e)}
          </button>
        ))}
      </div>
      <div className="campo">
        <label htmlFor="nota-postulacion">{t.nota}</label>
        <textarea
          id="nota-postulacion"
          rows={3}
          value={nota}
          onChange={(e) => setNota(e.target.value)}
        />
      </div>
      <div className="fila-botones">
        <button
          type="button"
          className="boton secundario"
          disabled={ocupado || nota === p.nota}
          onClick={() => void guardar({ nota })}
        >
          {t.guardarNota}
        </button>
        <button
          type="button"
          className="boton secundario"
          disabled={ocupado}
          onClick={() => void guardar({ esPrueba: !p.esPrueba })}
        >
          {p.esPrueba ? t.quitarPrueba : t.marcarPrueba}
        </button>
      </div>
      {aviso ? (
        <p className="ok" role="status">
          {aviso}
        </p>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
