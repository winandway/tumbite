import { useCallback, useEffect, useState } from 'react';
import {
  type CarreraDeConductor,
  ErrorApi,
  type Idioma,
  textoNoCarrera,
  textoResultadoCarrera,
} from '@tumbite/compartido';
import { haceCuanto } from './armazon/Campana';
import { pedir as pedirAdmin } from './api';
import { usePermisos } from './permisosPanel';

/**
 * C-CARRERA-DE-PRUEBA (26 dic 2026, Richard) — todos los países. El botón «Mandar carrera de prueba» y
 * cómo salió la última: una sola pieza para «Cuentas trabadas», la ficha del conductor y el seguimiento
 * del Gerente de Zona. Si no se puede mandar, el motivo se ve al lado, nunca un botón apagado y mudo. Una
 * prueba bien NO cierra el caso: lo decide la persona. Mirar no escribe.
 */
type Pedir = <T>(metodo: 'GET' | 'POST', ruta: string) => Promise<T>;

const T = {
  es: {
    boton: 'Mandar carrera de prueba',
    enviando: 'Mandando…',
    mirar: 'Volver a mirar',
    automatica: 'automática',
    error: 'No pudimos mandar la prueba. Intenta otra vez en un momento.',
  },
  en: {
    boton: 'Send test ride',
    enviando: 'Sending…',
    mirar: 'Check again',
    automatica: 'automatic',
    error: 'We couldn’t send the test. Try again in a moment.',
  },
};

/** Cuándo se vuelve a leer una prueba abierta: a media ventana y cuando ya se cerró. */
const SEGUNDOS_DE_FABRICA = 35;

export function CarreraDePrueba({
  carrera: inicial,
  ruta,
  pedir,
  idioma,
  puede = true,
}: {
  /** null o ausente: el servidor no la ofrece (sin permiso o versión vieja) y no se dibuja nada. */
  carrera?: CarreraDeConductor | null;
  ruta: string;
  pedir: Pedir;
  idioma: Idioma;
  /** Sin permiso para mandarla, se ve solo el resultado. */
  puede?: boolean;
}) {
  const t = idioma === 'en' ? T.en : T.es;
  const [carrera, setCarrera] = useState(inicial);
  const [visto, setVisto] = useState(inicial);
  const [segundos, setSegundos] = useState(SEGUNDOS_DE_FABRICA);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  // La lista se volvió a leer: manda lo nuevo.
  if (visto !== inicial) {
    setVisto(inicial);
    setCarrera(inicial);
  }
  const mirar = useCallback(
    () =>
      pedir<CarreraDeConductor>('GET', ruta)
        .then(setCarrera)
        // Se queda lo que había en pantalla, con el botón «Volver a mirar» a la mano.
        .catch((x: unknown) => console.error('carrera de prueba: no se pudo leer', x)),
    [pedir, ruta],
  );
  const abierta = carrera?.ultima?.estado === 'en_curso' ? carrera.ultima.id : '';
  useEffect(() => {
    if (!abierta) return;
    const citas = [15, segundos + 3].map((s) => window.setTimeout(() => void mirar(), s * 1000));
    return () => citas.forEach((c) => window.clearTimeout(c));
  }, [abierta, segundos, mirar]);

  if (!carrera) return null;
  async function mandar() {
    setOcupado(true);
    setError('');
    try {
      const r = await pedir<{ segundos: number; carrera: CarreraDeConductor }>('POST', ruta);
      setSegundos(r.segundos);
      setCarrera(r.carrera);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : t.error);
      // Lo que cambió desde que se abrió la pantalla (se desconectó, tomó un viaje) se ve enseguida.
      await mirar();
    } finally {
      setOcupado(false);
    }
  }
  const { motivoNo, ultima } = carrera;
  // La que está abierta ya se cuenta en el resultado: no se dice dos veces.
  const motivo = motivoNo && motivoNo !== 'en_curso' ? textoNoCarrera(motivoNo, idioma) : '';
  return (
    <span className="carrera-prueba" data-testid="carrera-prueba">
      {puede ? (
        <button
          type="button"
          className="boton secundario chico"
          disabled={ocupado || motivoNo !== null}
          onClick={() => void mandar()}
        >
          {ocupado ? t.enviando : t.boton}
        </button>
      ) : null}
      {ultima ? (
        <small
          role="status"
          className={`carrera-prueba-${ultima.estado}`}
          data-testid="carrera-prueba-resultado"
        >
          {textoResultadoCarrera(ultima, idioma)}{' '}
          <span className="suave">
            {haceCuanto(ultima.enviadaEn, idioma)}
            {ultima.origen === 'automatica' ? ` · ${t.automatica}` : ''}
          </span>
        </small>
      ) : null}
      {puede && motivo && motivo !== error ? (
        <small className="suave" data-testid="carrera-prueba-motivo">
          {motivo}{' '}
          <button type="button" className="enlace" onClick={() => void mirar()}>
            {t.mirar}
          </button>
        </small>
      ) : null}
      {error ? (
        <span className="error-campo" role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}

const rutaDe = (id: string) => `/datos/admin/repartidores/${encodeURIComponent(id)}/prueba-timbre`;

/** En la ficha del conductor del superadmin: lee su estado al abrirla y dibuja la misma pieza. */
export function CarreraDePruebaFicha({ id, idioma }: { id: string; idioma: Idioma }) {
  const { puedeVer } = usePermisos();
  const [carrera, setCarrera] = useState<CarreraDeConductor | null>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    let vivo = true;
    pedirAdmin<CarreraDeConductor>('GET', rutaDe(id))
      .then((r) => vivo && setCarrera(r))
      .catch(() => vivo && setFallo(true));
    return () => {
      vivo = false;
    };
  }, [id]);
  if (fallo)
    return (
      <small className="suave">
        {idioma === 'en'
          ? 'We couldn’t check the test ride. Reload the page to try again.'
          : 'No pudimos revisar la carrera de prueba. Recarga la página para intentar otra vez.'}
      </small>
    );
  return (
    <CarreraDePrueba
      carrera={carrera}
      ruta={rutaDe(id)}
      pedir={pedirAdmin}
      idioma={idioma}
      puede={puedeVer('repartidores.editar')}
    />
  );
}
