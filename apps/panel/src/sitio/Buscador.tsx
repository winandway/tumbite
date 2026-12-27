import { useState } from 'react';
import { CampoDireccion } from './CampoDireccion';
import { Icono } from './Icono';
import {
  type Idioma,
  type LlegadaPortada,
  almacenDeSesion,
  almacenNavegador,
  enIdioma,
  guardarLlegadaPortada,
  llegadaBloqueada,
  TEXTO_SIN_SERVICIO_EN_LUGAR,
  useBorrador,
} from '@tumbite/compartido';

/**
 * C-DATOS-FUERA-DE-LA-CONSULTA: a la app se llega con «/app/» a secas. Dónde está la persona y la
 * dirección que escribió van por la sesión del navegador, no por la dirección de la página (esa
 * página se mide). Solo si el navegador no deja guardar se usa la consulta, como antes: el servidor
 * no mide esa carga y la app la limpia de la barra al llegar.
 */
export function direccionDeLaApp(datos: LlegadaPortada): string {
  // C-LUGARES-SANCIONADOS: un lugar sin servicio nunca viaja a la app, tampoco por la consulta.
  if (llegadaBloqueada(datos)) return '/app/';
  if (guardarLlegadaPortada(almacenDeSesion(), datos)) return '/app/';
  const q = new URLSearchParams();
  if (datos.lat !== undefined && datos.lng !== undefined) {
    q.set('lat', String(datos.lat));
    q.set('lng', String(datos.lng));
  }
  if (datos.direccion) q.set('direccion', datos.direccion);
  return `/app/?${q.toString()}`;
}

const T = {
  es: {
    placeholder: 'Ingresa tu dirección o código postal',
    ubicacion: 'Usar mi ubicación',
    buscar: 'Buscar',
    buscando: 'Buscando…',
    dentro: '¡Divoox llega a tu zona! Anótate abajo y te avisamos el día del lanzamiento.',
    fuera:
      'Todavía no llegamos a tu zona. Anótate abajo: cuando haya suficientes vecinos, llegamos.',
    escrito: 'Anótate abajo con tu ciudad y te avisamos cuando lleguemos.',
    sinPermiso: 'No pudimos ver tu ubicación. Escribe tu ciudad abajo y listo.',
    vacio: 'Escribe tu dirección o toca «Usar mi ubicación».',
  },
  en: {
    placeholder: 'Enter your address or ZIP code',
    ubicacion: 'Use my location',
    buscar: 'Search',
    buscando: 'Searching…',
    dentro: 'Divoox is coming to your area! Sign up below and we’ll let you know on launch day.',
    fuera: 'We’re not in your area yet. Sign up below: once enough neighbors join, we’ll be there.',
    escrito: 'Sign up below with your city and we’ll let you know when we arrive.',
    sinPermiso: 'We couldn’t get your location. Just type your city below.',
    vacio: 'Enter your address or tap “Use my location”.',
  },
};

/** Buscador de dirección estilo Uber Eats: dice si Divoox llega a tu zona y te lleva a anotarte. */
export function Buscador({ idioma, modo }: { idioma: Idioma; modo?: number }) {
  const t = enIdioma(T, idioma);
  // Lo escrito se guarda solo, como en todo formulario de la casa.
  const b = useBorrador({
    formulario: 'buscador',
    inicial: { texto: '' },
    almacen: almacenNavegador,
  });
  const texto = b.valores.texto;
  const setTexto = (x: string) => b.cambiar('texto', x);
  const [mensaje, setMensaje] = useState('');
  const [buscando, setBuscando] = useState(false);

  const irAlFormulario = () => {
    const destino = document.getElementById('customers');
    const grupo = destino?.closest('details');
    if (grupo) grupo.open = true;
    destino?.scrollIntoView({ behavior: 'smooth' });
  };

  /** Con un punto real (el GPS o una dirección sugerida): a la app si llegamos, o a anotarse. */
  async function irConPunto(lat: number, lng: number, direccion?: string) {
    if (llegadaBloqueada({ lat, lng, direccion })) {
      setBuscando(false);
      return setMensaje(enIdioma(TEXTO_SIN_SERVICIO_EN_LUGAR, idioma));
    }
    setBuscando(true);
    try {
      const r = await fetch(`/datos/restaurantes?lat=${lat}&lng=${lng}`);
      const d = (await r.json()) as { fueraDeZona?: boolean };
      if (!d.fueraDeZona) {
        // Dentro de la zona: directo a la app con la ubicación puesta.
        window.location.href = direccionDeLaApp({ lat, lng, direccion });
        return;
      }
      // C-SIN-LISTA-DE-CIUDADES: se le invita a anotarse, sin enumerar dónde funciona.
      setMensaje(t.fuera);
      irAlFormulario();
    } catch {
      setMensaje(t.escrito);
      irAlFormulario();
    } finally {
      setBuscando(false);
    }
  }

  function usarUbicacion() {
    if (!navigator.geolocation) return setMensaje(t.sinPermiso);
    setBuscando(true);
    navigator.geolocation.getCurrentPosition(
      (p) => void irConPunto(p.coords.latitude, p.coords.longitude),
      () => {
        setBuscando(false);
        setMensaje(t.sinPermiso);
      },
      { timeout: 10_000 },
    );
  }

  function buscar(e: React.FormEvent) {
    e.preventDefault();
    if (!texto.trim()) return setMensaje(t.vacio);
    if (llegadaBloqueada({ direccion: texto }))
      return setMensaje(enIdioma(TEXTO_SIN_SERVICIO_EN_LUGAR, idioma));
    // La dirección escrita viaja a la app, que la deja puesta en el pedido.
    window.location.href = direccionDeLaApp({ direccion: texto.trim() });
  }

  return (
    <div className="ld-buscador">
      <form onSubmit={buscar} role="search">
        <label className="ld-direccion">
          <Icono nombre="pin" tamano={20} />
          {/* C-DIRECCION-SUGERENCIAS: mientras se escribe salen direcciones reales. */}
          <CampoDireccion
            valor={texto}
            cambiar={setTexto}
            alElegir={(d) => void irConPunto(d.punto.lat, d.punto.lng, d.direccion)}
            placeholder={
              modo === undefined
                ? t.placeholder
                : ((idioma === 'en'
                    ? ['Where to?', 'Pickup location', 'Delivery address']
                    : ['¿A dónde vas?', 'Punto de recogida', 'Dirección de entrega']
                  ).at(modo) ?? t.placeholder)
            }
          />
        </label>
        <button type="submit" className="ld-buscar">
          {t.buscar}
        </button>
      </form>
      <button type="button" className="ld-ubicacion" onClick={usarUbicacion} disabled={buscando}>
        <Icono nombre="ubicacion" tamano={16} /> {buscando ? t.buscando : t.ubicacion}
      </button>
      {mensaje && (
        <p className="ld-mensaje" role="status">
          {mensaje}
        </p>
      )}
    </div>
  );
}
