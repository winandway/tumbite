import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { Insignia } from './diseno/Insignia';
import { Hora } from './horario';

/**
 * C-AMBULANCIA (17 dic 2026, Richard por Gerencia) — todos los países. En «Países y servicios»: el
 * interruptor de Ambulancia por zona y el registro de las solicitudes que mandan los clientes. Sin
 * tarifas: el precio lo acuerdan el dueño y el cliente por teléfono.
 */
const T = {
  es: {
    titulo: 'Ambulancia por zona',
    ayuda:
      'Directorio de ambulancias privadas: el dueño la sube desde Driver y el cliente la llama. Divoox no cobra. Encender una zona no muestra nada hasta que haya una ambulancia aprobada en ella.',
    zona: 'Zona',
    estado: 'Estado',
    aprobadas: 'Ambulancias aprobadas',
    encender: 'Encender',
    apagar: 'Apagar',
    encendida: 'Encendida',
    apagada: 'Apagada',
    error: 'No pudimos traer las ambulancias. Revisa tu conexión.',
    solicitudes: 'Solicitudes de ambulancia',
    sinSolicitudes: 'Todavía no hay solicitudes.',
    cuando: 'Cuándo',
    cliente: 'Cliente',
    celular: 'Celular',
    dueno: 'Dueño',
    placa: 'Placa',
    lugar: 'Lugar',
    verMapa: 'Ver en el mapa',
    revisar:
      'Las ambulancias nuevas se aprueban en Verificaciones, con su permiso sanitario y su seguro.',
  },
  en: {
    titulo: 'Ambulance by zone',
    ayuda:
      'Private ambulance directory: the owner uploads it from Driver and the customer calls. Divoox does not charge. Turning a zone on shows nothing until an approved ambulance exists in it.',
    zona: 'Zone',
    estado: 'Status',
    aprobadas: 'Approved ambulances',
    encender: 'Turn on',
    apagar: 'Turn off',
    encendida: 'On',
    apagada: 'Off',
    error: 'We could not load the ambulances. Check your connection.',
    solicitudes: 'Ambulance requests',
    sinSolicitudes: 'There are no requests yet.',
    cuando: 'When',
    cliente: 'Customer',
    celular: 'Phone',
    dueno: 'Owner',
    placa: 'Plate',
    lugar: 'Place',
    verMapa: 'View on the map',
    revisar:
      'New ambulances are approved in Verifications, with their health permit and insurance.',
  },
};

type ZonaFila = { id: string; nombre: string; estado: string; aprobadas: number };
type Solicitud = {
  id: string;
  creadoEn: string;
  zona: string;
  cliente: string;
  telefono: string;
  dueno: string;
  placa: string;
  direccion: string;
  lat: number;
  lng: number;
};

export function AmbulanciaZonas({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [zonas, setZonas] = useState<ZonaFila[] | null>(null);
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([]);
  const [error, setError] = useState('');
  const cargar = useCallback(() => {
    pedir<{ zonas: ZonaFila[]; solicitudes: Solicitud[] }>('GET', '/datos/admin/ambulancias')
      .then((r) => {
        setZonas(Array.isArray(r?.zonas) ? r.zonas : []);
        setSolicitudes(Array.isArray(r?.solicitudes) ? r.solicitudes : []);
      })
      .catch(() => setError(t.error));
  }, [t.error]);
  useEffect(cargar, [cargar]);

  async function cambiar(z: ZonaFila) {
    setError('');
    try {
      await pedir('PUT', `/datos/admin/ambulancias/zonas/${z.id}`, {
        activo: z.estado !== 'disponible',
      });
      cargar();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }

  return (
    <section className="tarjeta-form" data-testid="ambulancia-zonas">
      <h2>
        {t.titulo} <AyudaAqui guia="ambulance-service" idioma={idioma} />
      </h2>
      <p className="pista">{t.ayuda}</p>
      <p className="pista">{t.revisar}</p>
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : null}
      {zonas ? (
        <div className="tabla-ancha">
          <table className="tabla">
            <thead>
              <tr>
                <th>{t.zona}</th>
                <th>{t.estado}</th>
                <th>{t.aprobadas}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {zonas.map((z) => (
                <tr key={z.id} data-testid={`ambulancia-zona-${z.id}`}>
                  <th scope="row">{z.nombre}</th>
                  <td>
                    <Insignia tono={z.estado === 'disponible' ? 'hecho' : 'apagado'}>
                      {z.estado === 'disponible' ? t.encendida : t.apagada}
                    </Insignia>
                  </td>
                  <td>{z.aprobadas}</td>
                  <td>
                    <button type="button" onClick={() => void cambiar(z)}>
                      {z.estado === 'disponible' ? t.apagar : t.encender}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <h3>{t.solicitudes}</h3>
      {solicitudes.length ? (
        <div className="tabla-ancha">
          <table className="tabla" data-testid="ambulancia-solicitudes">
            <thead>
              <tr>
                <th>{t.cuando}</th>
                <th>{t.zona}</th>
                <th>{t.cliente}</th>
                <th>{t.celular}</th>
                <th>{t.dueno}</th>
                <th>{t.placa}</th>
                <th>{t.lugar}</th>
              </tr>
            </thead>
            <tbody>
              {solicitudes.map((s) => (
                <tr key={s.id}>
                  <td>
                    <Hora fecha={s.creadoEn} idioma={idioma} />
                  </td>
                  <td>{s.zona}</td>
                  <td>{s.cliente}</td>
                  <td>{s.telefono}</td>
                  <td>{s.dueno}</td>
                  <td>{s.placa}</td>
                  <td>
                    {s.direccion ? `${s.direccion} · ` : ''}
                    <a
                      href={`https://maps.google.com/?q=${s.lat},${s.lng}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t.verMapa}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="pista">{t.sinSolicitudes}</p>
      )}
    </section>
  );
}
