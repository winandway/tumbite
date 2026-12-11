import { useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  montoATexto,
  textoAMonto,
  textosRecarga,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { pedir } from './api';

type Tamano = {
  id: string;
  nombreEs: string;
  nombreEn: string;
  precio: number | null;
  disponible: boolean;
};
type Datos = {
  esAgua: boolean;
  modo: 'recarga' | 'venta';
  modos: ('recarga' | 'venta')[];
  moneda: string;
  tamanos: Tamano[];
};

/**
 * C-AGUA-RECARGA (9 dic 2026) — todos los países; los modos y tamaños salen del país del comercio.
 * En «Mi negocio» del panel, la recargadora elige cómo vende (recarga de ida y vuelta o venta
 * directa) y el precio de cada botellón. Lo mismo que en Configuración de la app Merchant.
 */
export function ConfigAgua({ idioma }: { idioma: Idioma }) {
  const t = textosRecarga(idioma);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  // C-BORRADOR-TODOS: el modo y los precios escritos no se pierden si se cierra la pestaña.
  const b = useBorrador({
    formulario: 'agua-botellon',
    inicial: {
      modo: 'recarga' as 'recarga' | 'venta',
      precios: {} as Record<string, string>,
      activos: {} as Record<string, boolean>,
    },
    almacen: almacenNavegador,
  });
  const { cargarBase } = b;
  const { modo, precios, activos } = b.valores;

  useEffect(() => {
    pedir<Datos>('GET', '/datos/mi-restaurante/agua')
      .then((r) => {
        setDatos(r);
        cargarBase({
          modo: r.modo,
          precios: Object.fromEntries(
            r.tamanos.map((x) => [x.id, x.precio ? montoATexto(x.precio, r.moneda) : '']),
          ),
          activos: Object.fromEntries(r.tamanos.map((x) => [x.id, x.disponible])),
        });
      })
      // Un comercio que no es de agua no ve esta tarjeta: el fallo se anota.
      .catch((x: unknown) => console.warn('agua: no se pudo leer la configuración', x));
  }, [cargarBase]);

  if (!datos?.esAgua) return null;
  return (
    <form
      className="formulario tarjeta-form"
      data-testid="config-agua"
      onSubmit={(ev) => {
        ev.preventDefault();
        setError('');
        setAviso('');
        pedir('PUT', '/datos/mi-restaurante/agua', {
          modo,
          tamanos: datos.tamanos.map((x) => {
            const precio = textoAMonto(precios[x.id] ?? '', datos.moneda);
            return {
              id: x.id,
              precio: Number.isFinite(precio) && precio > 0 ? precio : 0,
              disponible: Boolean(activos[x.id]),
            };
          }),
        })
          .then(() => {
            b.cargar(b.valores);
            setAviso(t.guardado);
          })
          .catch((e: unknown) => setError(e instanceof ErrorApi ? e.message : String(e)));
      }}
      noValidate
    >
      <h2>{t.modo}</h2>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      {datos.modos.map((m) => (
        <label key={m} className="campo" style={{ flexDirection: 'row', gap: 8 }}>
          <input
            type="radio"
            name="modo-agua"
            checked={modo === m}
            onChange={() => b.cambiar('modo', m)}
            data-testid={`agua-modo-${m}`}
          />
          <span>
            <strong>{m === 'recarga' ? t.modoRecarga : t.modoVenta}</strong>
            <br />
            <span className="suave">{m === 'recarga' ? t.modoRecargaAyuda : t.modoVentaAyuda}</span>
          </span>
        </label>
      ))}
      <h2>{t.tamanos}</h2>
      {datos.tamanos.map((x) => {
        const nombre = idioma === 'en' ? x.nombreEn : x.nombreEs;
        return (
          <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input
              type="checkbox"
              checked={Boolean(activos[x.id])}
              onChange={(e) => b.cambiar('activos', { ...activos, [x.id]: e.target.checked })}
              aria-label={nombre}
            />
            <span style={{ flex: 1 }}>{nombre}</span>
            <input
              inputMode="decimal"
              value={precios[x.id] ?? ''}
              onChange={(e) =>
                b.cambiar('precios', {
                  ...precios,
                  [x.id]: e.target.value.replace(/[^\d.,]/g, ''),
                })
              }
              placeholder={montoATexto(0, datos.moneda)}
              aria-label={`${nombre} · ${datos.moneda}`}
              data-testid={`agua-precio-${x.id}`}
              style={{ width: 110 }}
            />
            <span className="suave">{datos.moneda}</span>
          </div>
        );
      })}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {aviso ? (
        <p className="ok" role="status">
          {aviso}
        </p>
      ) : null}
      <button type="submit" className="boton" data-testid="agua-guardar">
        {t.guardar}
      </button>
    </form>
  );
}
