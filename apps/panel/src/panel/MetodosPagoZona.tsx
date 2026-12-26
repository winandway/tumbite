import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';

/**
 * C-METODOS-PAGO-POR-ZONA (26 dic 2026, Richard por Gerencia) — todos los países. En la pantalla de
 * Zonas, qué formas de pago ofrece un viaje en esa ciudad. Salen las de su país; aquí se puede apagar
 * una (por ejemplo, la tarjeta mientras no esté probada allí). Siempre queda al menos una encendida:
 * el servidor lo exige y lo dice en palabras.
 */
type Fila = { metodo: string; activo: boolean };
type Respuesta = { zonaId: string; pais: string; metodos: Fila[] };

const T = {
  es: {
    titulo: 'Formas de pago de los viajes',
    ayuda:
      'Las de su país. Apaga una si en esta ciudad todavía no debe ofrecerse; el pasajero deja de verla y no puede pedir con ella. Siempre queda al menos una encendida.',
    cargando: 'Cargando…',
    encendido: 'Encendido',
    apagado: 'Apagado',
    guardado: (m: string, on: boolean) =>
      on ? `${m}: encendido en esta ciudad.` : `${m}: apagado en esta ciudad.`,
    nombres: {
      efectivo: 'Efectivo',
      tarjeta: 'Tarjeta',
      pago_movil: 'Pago Móvil',
      yape: 'Yape',
      plin: 'Plin',
    },
  },
  en: {
    titulo: 'Ride payment methods',
    ayuda:
      'The ones for its country. Turn one off if this city should not offer it yet; riders stop seeing it and cannot request with it. At least one always stays on.',
    cargando: 'Loading…',
    encendido: 'On',
    apagado: 'Off',
    guardado: (m: string, on: boolean) =>
      on ? `${m}: turned on in this city.` : `${m}: turned off in this city.`,
    nombres: {
      efectivo: 'Cash',
      tarjeta: 'Card',
      pago_movil: 'Pago Móvil',
      yape: 'Yape',
      plin: 'Plin',
    },
  },
};

export function MetodosPagoZona({ zonaId, idioma }: { zonaId: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [ocupado, setOcupado] = useState('');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const ruta = `/datos/admin/zonas/${encodeURIComponent(zonaId)}/metodos-pago`;
  useEffect(() => {
    let vivo = true;
    pedir<Respuesta>('GET', ruta)
      .then((d) => vivo && setDatos(d))
      .catch((x: unknown) => vivo && setError(x instanceof ErrorApi ? x.message : String(x)));
    return () => {
      vivo = false;
    };
  }, [ruta]);
  const nombres = new Map(Object.entries(t.nombres));
  async function cambiar(f: Fila) {
    setOcupado(f.metodo);
    setError('');
    setAviso('');
    try {
      setDatos(await pedir<Respuesta>('PUT', ruta, { metodo: f.metodo, activo: !f.activo }));
      setAviso(t.guardado(nombres.get(f.metodo) ?? f.metodo, !f.activo));
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado('');
    }
  }
  return (
    <div
      className="formulario"
      style={{ flexBasis: '100%' }}
      data-testid={`metodos-pago-${zonaId}`}
    >
      <strong>
        {t.titulo} <AyudaAqui guia="zone-payment-methods" parrafo={0} idioma={idioma} />
      </strong>
      <span className="pista">{t.ayuda}</span>
      {!datos && !error ? <span className="pista">{t.cargando}</span> : null}
      {/* Una respuesta sin la lista (servidor más viejo) no rompe la pantalla de Zonas. */}
      {(datos?.metodos ?? []).map((f) => {
        const nombre = nombres.get(f.metodo) ?? f.metodo;
        return (
          <div key={f.metodo} className="metodos-pago-fila">
            <span>{nombre}</span>
            <button
              type="button"
              role="switch"
              aria-checked={f.activo}
              aria-label={nombre}
              disabled={ocupado !== ''}
              className={f.activo ? 'pg-interruptor encendido' : 'pg-interruptor'}
              onClick={() => void cambiar(f)}
              data-testid={`metodo-pago-${zonaId}-${f.metodo}`}
            >
              <span className="pg-riel" aria-hidden="true">
                <span className="pg-perilla" />
              </span>
              <span className="pg-estado">{f.activo ? t.encendido : t.apagado}</span>
            </button>
          </div>
        );
      })}
      {aviso ? (
        <small className="campo-bien" role="status">
          ✓ {aviso}
        </small>
      ) : null}
      {error ? (
        <small className="campo-error" role="alert">
          {error}
        </small>
      ) : null}
    </div>
  );
}
