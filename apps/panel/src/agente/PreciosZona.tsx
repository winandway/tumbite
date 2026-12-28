import { useState, useEffect } from 'react';
import { ErrorApi, formatearMonto, textoAMonto, type Idioma } from '@tumbite/compartido';
import { pedir } from './zonaPanel';

type Servicio = 'moto' | 'carro';
type Lista = {
  zona: { id: string; nombre: string; moneda: string };
  sectores: ({ lugar: string } & Record<Servicio, number | null>)[];
};

const ruta = '/datos/agent/tabulador';
async function obtener() {
  const { zonas } = await pedir<{ zonas: Lista[] }>('GET', ruta);
  if (zonas.length !== 1 || !zonas[0]) throw new Error('Zona');
  return zonas[0];
}

export function PreciosZona({ idioma }: { idioma: Idioma }) {
  const en = idioma === 'en';
  const [lista, cambiarLista] = useState<Lista | null>(null);
  const [lugar, elegir] = useState('');
  const [servicio, modo] = useState<Servicio>('moto');
  const [texto, escribir] = useState('');
  const [ocupado, ocupar] = useState(false);
  const [error, fallar] = useState('');
  const [aviso, avisar] = useState('');
  const falloCarga = en
    ? 'Could not load prices. Open Prices again.'
    : 'No se pudieron cargar los precios. Vuelve a abrir Precios.';
  useEffect(() => {
    let vivo = true;
    obtener()
      .then((d) => {
        if (vivo) cambiarLista(d);
      })
      .catch((e: unknown) => {
        if (vivo) fallar(e instanceof ErrorApi ? e.message : falloCarga);
      });
    return () => {
      vivo = false;
    };
  }, [falloCarga]);
  if (!lista)
    return error ? (
      <p role="alert">{error}</p>
    ) : (
      <p role="status">{en ? 'Loading prices…' : 'Cargando precios…'}</p>
    );
  const { zona, sectores } = lista;
  const actual = sectores.find((s) => s.lugar === lugar);
  const vigente = servicio === 'moto' ? actual?.moto : actual?.carro;
  const precio = textoAMonto(texto, zona.moneda);
  function limpiar() {
    escribir('');
    fallar('');
    avisar('');
  }
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (ocupado || vigente == null) return;
    fallar('');
    avisar('');
    if (
      !/^(?:\d+|\d+[.,]\d{1,2})$/.test(texto.trim()) ||
      !Number.isSafeInteger(precio) ||
      precio <= 0 ||
      precio === vigente
    ) {
      fallar(
        en ? 'Enter a different positive price.' : 'Escribe un precio positivo distinto al actual.',
      );
      return;
    }
    ocupar(true);
    try {
      const { propuesta } = await pedir<{ propuesta: { estado: string } }>(
        'POST',
        ruta + '/propuestas',
        { zona: zona.id, servicio, lugar, precio },
      );
      escribir('');
      avisar(
        propuesta.estado === 'aplicada'
          ? en
            ? 'Price updated.'
            : 'Precio actualizado.'
          : en
            ? 'Submitted for review. The current price still applies.'
            : 'Enviado a revisión. Se mantiene el precio actual.',
      );
      try {
        cambiarLista(await obtener());
      } catch {
        cambiarLista(null);
        fallar(
          en
            ? 'Saved. Reopen Prices to check the result.'
            : 'Guardado. Vuelve a abrir Precios para comprobar el resultado.',
        );
      }
    } catch (x) {
      if (x instanceof ErrorApi && (x.estado === 401 || x.estado === 403)) cambiarLista(null);
      fallar(
        x instanceof ErrorApi
          ? x.message
          : en
            ? 'Check the price before trying again.'
            : 'Comprueba el precio antes de volver a intentar.',
      );
    } finally {
      ocupar(false);
    }
  }
  return (
    <section className="agente-caja">
      <h1>
        {en ? 'Prices' : 'Precios'} · <strong>{zona.nombre}</strong>
      </h1>
      {!sectores.length ? (
        <p>{en ? 'There are no routes to edit.' : 'No hay recorridos para editar.'}</p>
      ) : (
        <form onSubmit={guardar}>
          <label className="campo">
            {en ? 'Area' : 'Sector'}
            <select
              disabled={ocupado}
              value={lugar}
              onChange={(e) => {
                limpiar();
                const nombre = e.target.value;
                elegir(nombre);
                modo(sectores.find((s) => s.lugar === nombre)?.moto != null ? 'moto' : 'carro');
              }}
            >
              <option value="">{en ? 'Choose an area' : 'Elige un sector'}</option>
              {sectores.map((s) => (
                <option key={s.lugar} value={s.lugar}>
                  {s.lugar}
                </option>
              ))}
            </select>
          </label>
          {actual && (
            <>
              <label className="campo">
                {en ? 'Service' : 'Servicio'}
                <select
                  disabled={ocupado}
                  value={servicio}
                  onChange={(e) => {
                    limpiar();
                    modo(e.target.value === 'moto' ? 'moto' : 'carro');
                  }}
                >
                  {actual.moto != null && <option value="moto">Moto</option>}
                  {actual.carro != null && <option value="carro">{en ? 'Car' : 'Carro'}</option>}
                </select>
              </label>
              {vigente != null && (
                <>
                  <p>
                    {en ? 'Current price' : 'Precio actual'}{' '}
                    <b>{formatearMonto(vigente, zona.moneda, en ? 'en' : 'es')}</b>
                  </p>
                  <label className="campo">
                    {en ? 'Price' : 'Precio'} ({zona.moneda})
                    <input
                      inputMode="decimal"
                      required
                      disabled={ocupado}
                      value={texto}
                      onChange={(e) => {
                        escribir(e.target.value);
                        fallar('');
                        avisar('');
                      }}
                    />
                  </label>
                  <button type="submit" className="boton ancho" disabled={ocupado}>
                    {ocupado
                      ? en
                        ? 'Saving…'
                        : 'Guardando…'
                      : en
                        ? 'Save price'
                        : 'Guardar precio'}
                  </button>
                </>
              )}
            </>
          )}
          {aviso && (
            <p role="status" data-testid="tabulador-aviso">
              {aviso}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
        </form>
      )}
    </section>
  );
}
