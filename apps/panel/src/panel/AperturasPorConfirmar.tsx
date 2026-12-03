import { useCallback, useEffect, useState } from 'react';
import { type Idioma, ErrorApi, enIdioma } from '@tumbite/compartido';
import { Bike, Car, Megaphone, Phone, Store } from 'lucide-react';
import { pedir } from './api';

/**
 * C-ESPERA-APERTURA (2 dic 2026, Richard por Gerencia: «el aviso sale solo después de que el equipo
 * confirme la apertura, nunca sin querer») — todos los países. Arriba de «Ciudades por abrir»: cada
 * zona recién abierta con la gente que esperaba ahí. El aviso de apertura sale solo con dos toques
 * («Avisar a…» y después «Sí, confirmar la apertura y avisar»), y los negocios y conductores quedan
 * como pendientes para contactar hasta que alguien los marca.
 */
export type Apertura = {
  zonaId: string;
  zona: string;
  porAvisar: number;
  avisados: number;
  fallidos: number;
  porContactar: number;
};
type Contacto = {
  id: string;
  tipo: 'conductor' | 'negocio';
  nombre: string;
  telefono: string;
  correo: string;
  negocio: string;
  rubro: string;
  direccion: string;
  telefonoNegocio: string;
  vehiculo: string;
  contacto: 'pendiente' | 'contactado';
};

const T = {
  es: {
    titulo: 'Ciudades recién abiertas',
    ayuda:
      'Al abrir una zona, quienes esperaban ahí quedan aquí. Nadie recibe el aviso de apertura hasta que lo confirmes.',
    porAvisar: (n: number) => (n === 1 ? '1 persona por avisar' : `${n} personas por avisar`),
    porContactar: (n: number) => (n === 1 ? '1 por contactar' : `${n} por contactar`),
    avisar: (n: number) => (n === 1 ? 'Avisar a 1 persona' : `Avisar a ${n} personas`),
    confirmarTexto: (zona: string, n: number) =>
      `¿Ya está abierta ${zona}? Se le manda el aviso de apertura a ${n} ${n === 1 ? 'persona' : 'personas'} por correo, por la app y por WhatsApp a quien dio su permiso. No se puede deshacer.`,
    confirmar: 'Sí, confirmar la apertura y avisar',
    cancelar: 'Cancelar',
    avisando: 'Avisando…',
    resultado: (a: number, f: number, q: number) =>
      `Avisados: ${a}.${f ? ` No se pudo avisar a ${f}.` : ''}${q ? ` Quedan ${q}: toca otra vez para seguir.` : ''}`,
    verContactos: 'Ver a quién contactar',
    ocultar: 'Ocultar',
    negocio: 'Negocio',
    conductor: 'Conductor',
    contactado: 'Contactado',
    marcar: 'Marcar contactado',
    desmarcar: 'Volver a pendiente',
    tel: 'Celular',
    telNegocio: 'Teléfono del negocio',
    vehiculos: { moto: 'Moto', carro: 'Carro', bicicleta: 'Bicicleta', otro: 'Otro' } as Record<
      string,
      string
    >,
    sinContactos: 'No hay negocios ni conductores para contactar en esta zona.',
  },
  en: {
    titulo: 'Recently opened cities',
    ayuda:
      'When you open a zone, the people who were waiting there show up here. Nobody gets the opening notice until you confirm it.',
    porAvisar: (n: number) => (n === 1 ? '1 person to notify' : `${n} people to notify`),
    porContactar: (n: number) => `${n} to contact`,
    avisar: (n: number) => (n === 1 ? 'Notify 1 person' : `Notify ${n} people`),
    confirmarTexto: (zona: string, n: number) =>
      `Is ${zona} open now? The opening notice goes to ${n} ${n === 1 ? 'person' : 'people'} by email, in the app and by WhatsApp to those who gave permission. This can’t be undone.`,
    confirmar: 'Yes, confirm the opening and notify',
    cancelar: 'Cancel',
    avisando: 'Notifying…',
    resultado: (a: number, f: number, q: number) =>
      `Notified: ${a}.${f ? ` ${f} could not be notified.` : ''}${q ? ` ${q} left: click again to continue.` : ''}`,
    verContactos: 'See who to contact',
    ocultar: 'Hide',
    negocio: 'Business',
    conductor: 'Driver',
    contactado: 'Contacted',
    marcar: 'Mark as contacted',
    desmarcar: 'Back to pending',
    tel: 'Phone',
    telNegocio: 'Business phone',
    vehiculos: { moto: 'Motorcycle', carro: 'Car', bicicleta: 'Bicycle', otro: 'Other' } as Record<
      string,
      string
    >,
    sinContactos: 'There are no businesses or drivers to contact in this zone.',
  },
};

export function AperturasPorConfirmar({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [aperturas, setAperturas] = useState<Apertura[] | null>(null);
  const cargar = useCallback(() => {
    pedir<{ aperturas: Apertura[] }>('GET', '/datos/admin/aperturas')
      .then((r) => setAperturas(Array.isArray(r.aperturas) ? r.aperturas : []))
      .catch(() => setAperturas([]));
  }, []);
  useEffect(cargar, [cargar]);
  if (!aperturas?.length) return null;
  return (
    <section className="aperturas" data-testid="aperturas">
      <h2>{t.titulo}</h2>
      <p className="pista">{t.ayuda}</p>
      {aperturas.map((a) => (
        <TarjetaApertura key={a.zonaId} a={a} idioma={idioma} alCambiar={cargar} />
      ))}
    </section>
  );
}

function TarjetaApertura({
  a,
  idioma,
  alCambiar,
}: {
  a: Apertura;
  idioma: Idioma;
  alCambiar: () => void;
}) {
  const t = enIdioma(T, idioma);
  const [confirmando, setConfirmando] = useState(false);
  const [avisando, setAvisando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [verContactos, setVerContactos] = useState(false);

  async function avisar() {
    setAvisando(true);
    setError('');
    try {
      const r = await pedir<{ avisados: number; fallidos: number; quedan: number }>(
        'POST',
        `/datos/admin/aperturas/${encodeURIComponent(a.zonaId)}/avisar`,
        { confirmo: true },
      );
      setAviso(t.resultado(r.avisados, r.fallidos, r.quedan));
      setConfirmando(false);
      alCambiar();
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : String(e));
    } finally {
      setAvisando(false);
    }
  }

  return (
    <article className="apertura" data-testid={`apertura-${a.zonaId}`}>
      <header>
        <strong>{a.zona}</strong>
        <span className="suave">
          {a.porAvisar ? t.porAvisar(a.porAvisar) : null}
          {a.porAvisar && a.porContactar ? ' · ' : null}
          {a.porContactar ? t.porContactar(a.porContactar) : null}
        </span>
      </header>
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
      {a.porAvisar && !confirmando ? (
        <button
          type="button"
          className="boton"
          data-testid="apertura-avisar"
          onClick={() => setConfirmando(true)}
        >
          <Megaphone size={16} aria-hidden="true" /> {t.avisar(a.porAvisar)}
        </button>
      ) : null}
      {confirmando ? (
        <div className="apertura-confirmar" role="group" data-testid="apertura-confirmar">
          <p>{t.confirmarTexto(a.zona, a.porAvisar)}</p>
          <div className="fila-botones">
            <button
              type="button"
              className="boton"
              disabled={avisando}
              onClick={() => void avisar()}
            >
              {avisando ? t.avisando : t.confirmar}
            </button>
            <button
              type="button"
              className="boton secundario"
              disabled={avisando}
              onClick={() => setConfirmando(false)}
            >
              {t.cancelar}
            </button>
          </div>
        </div>
      ) : null}
      {a.porContactar || verContactos ? (
        <button
          type="button"
          className="enlace-boton"
          aria-expanded={verContactos}
          onClick={() => setVerContactos((v) => !v)}
        >
          {verContactos ? t.ocultar : t.verContactos}
        </button>
      ) : null}
      {verContactos ? <Contactos zonaId={a.zonaId} idioma={idioma} alCambiar={alCambiar} /> : null}
    </article>
  );
}

function Contactos({
  zonaId,
  idioma,
  alCambiar,
}: {
  zonaId: string;
  idioma: Idioma;
  alCambiar: () => void;
}) {
  const t = enIdioma(T, idioma);
  const [lista, setLista] = useState<Contacto[] | null>(null);
  const [error, setError] = useState('');
  const cargar = useCallback(() => {
    pedir<{ contactos: Contacto[] }>(
      'GET',
      `/datos/admin/aperturas/${encodeURIComponent(zonaId)}/contactos?idioma=${idioma}`,
    )
      .then((r) => setLista(Array.isArray(r.contactos) ? r.contactos : []))
      .catch((e: unknown) => setError(e instanceof ErrorApi ? e.message : String(e)));
  }, [zonaId, idioma]);
  useEffect(cargar, [cargar]);
  async function marcar(c: Contacto, contactado: boolean) {
    setError('');
    try {
      await pedir('PATCH', `/datos/admin/aperturas/pendientes/${encodeURIComponent(c.id)}`, {
        contactado,
      });
      cargar();
      alCambiar();
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : String(e));
    }
  }
  if (error)
    return (
      <p className="error-general" role="alert">
        {error}
      </p>
    );
  if (!lista) return <p role="status">…</p>;
  if (!lista.length) return <p className="pista">{t.sinContactos}</p>;
  return (
    <ul className="apertura-contactos" data-testid="apertura-contactos">
      {lista.map((c) => (
        <li key={c.id} className={c.contacto === 'contactado' ? 'hecho' : undefined}>
          <span className="apertura-icono" aria-hidden="true">
            {c.tipo === 'negocio' ? (
              <Store size={18} />
            ) : c.vehiculo === 'carro' ? (
              <Car size={18} />
            ) : (
              <Bike size={18} />
            )}
          </span>
          <div>
            <strong>{c.tipo === 'negocio' && c.negocio ? c.negocio : c.nombre}</strong>{' '}
            <span className="insignia">{c.tipo === 'negocio' ? t.negocio : t.conductor}</span>
            {c.tipo === 'negocio' && c.rubro ? <span className="insignia">{c.rubro}</span> : null}
            {c.tipo === 'conductor' && c.vehiculo ? (
              <span className="insignia">
                {new Map(Object.entries(t.vehiculos)).get(c.vehiculo) ?? c.vehiculo}
              </span>
            ) : null}
            <small>
              {c.tipo === 'negocio' ? `${c.nombre} · ` : ''}
              {c.direccion ? `${c.direccion} · ` : ''}
              <Phone size={12} aria-hidden="true" /> {t.tel}: {c.telefono || '—'}
              {c.telefonoNegocio ? ` · ${t.telNegocio}: ${c.telefonoNegocio}` : ''}
              {c.correo ? ` · ${c.correo}` : ''}
            </small>
          </div>
          {c.contacto === 'contactado' ? (
            <span className="apertura-hecho">
              <span className="ticket-cuenta-ok">{t.contactado}</span>
              <button type="button" className="enlace-boton" onClick={() => void marcar(c, false)}>
                {t.desmarcar}
              </button>
            </span>
          ) : (
            <button type="button" className="boton secundario" onClick={() => void marcar(c, true)}>
              {t.marcar}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
