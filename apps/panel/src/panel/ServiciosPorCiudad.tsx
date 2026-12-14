import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { MenuTresPuntos } from './MenuTresPuntos';
import { pedir } from './api';
import { Insignia } from './diseno/Insignia';

/**
 * C-SERVICIO-POR-CIUDAD (14 dic 2026, Gerencia: encender el agua en Guayana sin escribir en la base)
 * — todos los países. En Sistema y configuración → Países y servicios: se elige un servicio y una
 * ciudad, y se enciende o se apaga ahí, con una confirmación en línea. Si el servicio estaba apagado
 * en general, se enciende también (el estado efectivo exige los dos). Nunca toca otra ciudad. Las
 * compuertas siguen en el servidor (pasajeros por país, comisión por moneda, lo no programado), y el
 * cliente solo ve el servicio donde hay quien lo atienda (C-SERVICIO-SIN-OFERTA).
 */
const T = {
  es: {
    titulo: 'Servicios por ciudad',
    ayuda:
      'Enciende o apaga un servicio en una sola ciudad. Los clientes lo ven solo cuando en esa ciudad hay un comercio o un conductor listo para atenderlo.',
    servicio: 'Servicio en la ciudad',
    ciudad: 'Ciudad donde cambia',
    eligeServicio: 'Elige un servicio',
    eligeCiudad: 'Elige una ciudad',
    encendido: 'Encendido',
    apagado: 'Apagado',
    encender: 'Encender en esta ciudad',
    apagar: 'Apagar en esta ciudad',
    opciones: 'Opciones del servicio en esta ciudad',
    confirmarEncender: (s: string, c: string) =>
      `Se enciende ${s} en ${c}. Las demás ciudades quedan como están.`,
    confirmarApagar: (s: string, c: string) =>
      `Se apaga ${s} en ${c}. Los clientes de esa ciudad dejan de verlo.`,
    siEncender: 'Sí, encender',
    siApagar: 'Sí, apagar',
    cancelar: 'Cancelar',
    encendidoOk: (s: string, c: string) => `${s} quedó encendido en ${c}.`,
    apagadoOk: (s: string, c: string) => `${s} quedó apagado en ${c}.`,
    error: 'No pudimos traer los servicios. Revisa tu conexión.',
  },
  en: {
    titulo: 'Services by city',
    ayuda:
      'Turn a service on or off in a single city. Customers see it only when that city has a store or a driver ready to serve it.',
    servicio: 'Service in the city',
    ciudad: 'City where it changes',
    eligeServicio: 'Choose a service',
    eligeCiudad: 'Choose a city',
    encendido: 'On',
    apagado: 'Off',
    encender: 'Turn on in this city',
    apagar: 'Turn off in this city',
    opciones: 'Options for the service in this city',
    confirmarEncender: (s: string, c: string) =>
      `${s} turns on in ${c}. Other cities stay as they are.`,
    confirmarApagar: (s: string, c: string) =>
      `${s} turns off in ${c}. Customers in that city stop seeing it.`,
    siEncender: 'Yes, turn on',
    siApagar: 'Yes, turn off',
    cancelar: 'Cancel',
    encendidoOk: (s: string, c: string) => `${s} is now on in ${c}.`,
    apagadoOk: (s: string, c: string) => `${s} is now off in ${c}.`,
    error: 'We couldn’t load the services. Check your connection.',
  },
};

type Servicio = {
  id: string;
  nombre_es: string;
  nombre_en: string;
  estado: string;
  implementado: number;
  zonas: { zona_id: string; estado: string }[];
};
type Zona = { id: string; nombre: string; pais: string; activa: boolean };

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));

export function ServiciosPorCiudad({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [zonas, setZonas] = useState<Zona[]>([]);
  const [servicioId, setServicioId] = useState('');
  const [zonaId, setZonaId] = useState('');
  const [confirmando, setConfirmando] = useState<'encender' | 'apagar' | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  const cargar = useCallback(() => {
    Promise.all([
      pedir<{ servicios: Servicio[] }>('GET', '/datos/admin/servicios'),
      pedir<{ zonas: Zona[] }>('GET', '/datos/admin/zonas'),
    ])
      .then(([s, z]) => {
        // Solo lo que este código atiende: lo demás no se puede encender.
        setServicios(s.servicios.filter((x) => Number(x.implementado) === 1));
        setZonas(z.zonas.filter((x) => x.activa));
      })
      .catch(() => setError(t.error));
  }, [t.error]);
  useEffect(cargar, [cargar]);

  const servicio = servicios.find((s) => s.id === servicioId) ?? null;
  const zona = zonas.find((z) => z.id === zonaId) ?? null;
  const nombreServicio = servicio
    ? idioma === 'en'
      ? servicio.nombre_en
      : servicio.nombre_es
    : '';
  const enZona = servicio?.zonas.find((z) => z.zona_id === zonaId)?.estado ?? 'proximamente';
  const encendido = servicio?.estado === 'disponible' && enZona === 'disponible';

  async function enviar(accion: 'encender' | 'apagar') {
    if (!servicio || !zona) return;
    setError('');
    setOk('');
    setEnviando(true);
    try {
      if (accion === 'encender' && servicio.estado !== 'disponible')
        await pedir('PUT', `/datos/admin/servicios/${servicio.id}`, { estado: 'disponible' });
      await pedir('PUT', `/datos/admin/servicios/${servicio.id}/zonas/${zona.id}`, {
        estado: accion === 'encender' ? 'disponible' : 'suspendido',
        motivo: '',
      });
      setConfirmando(null);
      setOk((accion === 'encender' ? t.encendidoOk : t.apagadoOk)(nombreServicio, zona.nombre));
      cargar();
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="tarjeta-form" data-testid="servicios-por-ciudad">
      <h2>{t.titulo}</h2>
      <p className="pista">{t.ayuda}</p>
      <div className="fila-campos">
        <label>
          {t.servicio}
          <select
            value={servicioId}
            onChange={(e) => {
              setServicioId(e.target.value);
              setConfirmando(null);
              setOk('');
            }}
          >
            <option value="">{t.eligeServicio}</option>
            {servicios.map((s) => (
              <option key={s.id} value={s.id}>
                {idioma === 'en' ? s.nombre_en : s.nombre_es}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.ciudad}
          <select
            value={zonaId}
            onChange={(e) => {
              setZonaId(e.target.value);
              setConfirmando(null);
              setOk('');
            }}
          >
            <option value="">{t.eligeCiudad}</option>
            {zonas.map((z) => (
              <option key={z.id} value={z.id}>
                {z.nombre}
              </option>
            ))}
          </select>
        </label>
      </div>
      {servicio && zona ? (
        <div className="pd-apilada">
          <p>
            <strong>
              {nombreServicio} · {zona.nombre}{' '}
            </strong>
            <Insignia tono={encendido ? 'hecho' : 'apagado'} testId="estado-servicio-ciudad">
              {encendido ? t.encendido : t.apagado}
            </Insignia>
          </p>
          {confirmando === null ? (
            encendido ? (
              <MenuTresPuntos
                etiqueta={t.opciones}
                opciones={[
                  { texto: t.apagar, peligro: true, alTocar: () => setConfirmando('apagar') },
                ]}
              />
            ) : (
              <div className="fila-botones">
                <button type="button" className="boton" onClick={() => setConfirmando('encender')}>
                  {t.encender}
                </button>
              </div>
            )
          ) : (
            <div className="pd-confirmar" role="group" aria-label={t.titulo}>
              <p>
                {(confirmando === 'encender' ? t.confirmarEncender : t.confirmarApagar)(
                  nombreServicio,
                  zona.nombre,
                )}
              </p>
              <div className="fila-botones">
                <button
                  type="button"
                  className="boton"
                  disabled={enviando}
                  onClick={() => void enviar(confirmando)}
                >
                  {confirmando === 'encender' ? t.siEncender : t.siApagar}
                </button>
                <button
                  type="button"
                  className="boton secundario"
                  disabled={enviando}
                  onClick={() => setConfirmando(null)}
                >
                  {t.cancelar}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
    </div>
  );
}
