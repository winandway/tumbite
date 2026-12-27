import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CARROCERIAS_CAMION,
  ErrorApi,
  FOTOS_POR_CAMION,
  type Idioma,
  enIdioma,
} from '@tumbite/compartido';
import { BotonCamara } from './camara';
import { reducirFoto } from './SubirFoto';
import { api, pedir } from './api';
import { usePermisos } from './permisosPanel';
import type { VehiculoFicha } from './FichaVehiculoEquipo';

/**
 * C-CAMIONES-GALERIA (26 dic 2026, orden de Richard por Gerencia) — Venezuela. Las fotos del aviso de un
 * camión en su ficha: el equipo las ve y, si el conductor las mandó por otro lado, las sube en su nombre.
 * Son las que ve el público; las del registro (placa, papeles) van aparte y siguen privadas. Cada foto
 * que el equipo sube o borra queda en la auditoría.
 */
const T = {
  es: {
    titulo: 'Fotos de su aviso en Camiones',
    pista: `El cliente ve las publicadas; las que subes tú salen enseguida. Hasta ${FOTOS_POR_CAMION}; la primera es la portada. Revisa que no se vea la placa, un teléfono ni la cara de nadie.`,
    estado: { aprobado: 'Publicada', pendiente: 'Por revisar', rechazado: 'Le pedimos otra' },
    vacia: 'Todavía no tiene fotos: el cliente ve el dibujo de su tipo de camión.',
    subir: 'Subir fotos',
    subiendo: (n: number, total: number) => `Subiendo la foto ${n} de ${total}…`,
    lista: (n: number) => (n === 1 ? 'Listo, 1 foto subida.' : `Listo, ${n} fotos subidas.`),
    borrar: (n: number) => `Borrar la foto ${n}`,
    seguro: (n: number) => `¿Borrar la foto ${n}?`,
    si: 'Borrar',
    no: 'Volver',
    foto: (n: number) => `Foto ${n} del camión`,
    sinConexion: 'No hay conexión. Revisa tu internet y vuelve a intentar.',
  },
  en: {
    titulo: 'Photos on its Trucks listing',
    pista: `Customers see the published ones; the ones you upload go live right away. Up to ${FOTOS_POR_CAMION}; the first one is the cover. Check that no plate, phone number, or face shows.`,
    estado: { aprobado: 'Published', pendiente: 'To review', rechazado: 'Asked for another' },
    vacia: 'No photos yet: customers see the drawing for its truck type.',
    subir: 'Upload photos',
    subiendo: (n: number, total: number) => `Uploading photo ${n} of ${total}…`,
    lista: (n: number) => (n === 1 ? 'Done, 1 photo uploaded.' : `Done, ${n} photos uploaded.`),
    borrar: (n: number) => `Delete photo ${n}`,
    seguro: (n: number) => `Delete photo ${n}?`,
    si: 'Delete',
    no: 'Back',
    foto: (n: number) => `Truck photo ${n}`,
    sinConexion: 'No connection. Check your internet and try again.',
  },
};

type Fotos = {
  fotos: { id: string; url: string; estado?: 'pendiente' | 'aprobado' | 'rechazado' }[];
};

export function GaleriaCamionEquipo({ v, idioma }: { v: VehiculoFicha; idioma: Idioma }) {
  const esCamion =
    v.tipo === 'carro' &&
    v.estado !== 'retirado' &&
    CARROCERIAS_CAMION.includes(v.carroceria ?? '');
  return esCamion ? <Galeria id={v.id} idioma={idioma} /> : null;
}

function Galeria({ id, idioma }: { id: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const puede = usePermisos().puedeVer('repartidores.editar');
  const ruta = `/datos/admin/vehiculos/${encodeURIComponent(id)}/galeria`;
  const [fotos, setFotos] = useState<Fotos['fotos'] | null>(null);
  const [subiendo, setSubiendo] = useState<{ n: number; total: number } | null>(null);
  const [borrar, setBorrar] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const entrada = useRef<HTMLInputElement>(null);
  const falla = useCallback(
    (x: unknown) => setError(x instanceof ErrorApi ? x.message : t.sinConexion),
    [t],
  );
  const cargar = useCallback(
    () => pedir<Fotos>('GET', ruta).then((r) => setFotos(r.fotos), falla),
    [ruta, falla],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function subir(archivos: File[]) {
    setError('');
    setOk('');
    let listas = 0;
    try {
      for (const [i, a] of archivos.entries()) {
        setSubiendo({ n: i + 1, total: archivos.length });
        await api.subirFoto(await reducirFoto(a), `${ruta}?subida=${crypto.randomUUID()}`);
        listas++;
      }
    } catch (x) {
      falla(x);
    } finally {
      setSubiendo(null);
      if (listas) setOk(t.lista(listas));
      await cargar();
    }
  }
  async function quitar(foto: string) {
    setError('');
    setOk('');
    setBorrar(null);
    try {
      await pedir('DELETE', `${ruta}/${encodeURIComponent(foto)}`);
    } catch (x) {
      falla(x);
    }
    await cargar();
  }

  return (
    <div className="vehiculo-fotos-equipo" data-testid={`galeria-camion-${id}`}>
      <h3>{t.titulo}</h3>
      <p className="pista">{t.pista}</p>
      {fotos && !fotos.length ? <p>{t.vacia}</p> : null}
      {fotos?.length ? (
        <ul className="lista">
          {fotos.map((f, i) => (
            <li key={f.id}>
              <a href={f.url} target="_blank" rel="noopener noreferrer">
                <img
                  src={f.url}
                  alt={t.foto(i + 1)}
                  loading="lazy"
                  width={120}
                  height={80}
                  style={{ objectFit: 'cover', borderRadius: 8, display: 'block' }}
                />
              </a>
              {f.estado ? <span className="suave">{t.estado[f.estado]}</span> : null}
              {puede ? (
                <div className="fila-botones">
                  {borrar === f.id ? (
                    <>
                      <span>{t.seguro(i + 1)}</span>
                      <button
                        type="button"
                        className="boton peligro"
                        onClick={() => void quitar(f.id)}
                      >
                        {t.si}
                      </button>
                      <button
                        type="button"
                        className="boton secundario"
                        onClick={() => setBorrar(null)}
                      >
                        {t.no}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="boton secundario"
                      onClick={() => setBorrar(f.id)}
                    >
                      {t.borrar(i + 1)}
                    </button>
                  )}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {puede && fotos && fotos.length < FOTOS_POR_CAMION ? (
        <>
          <button
            type="button"
            className="boton secundario"
            disabled={subiendo !== null}
            onClick={() => entrada.current?.click()}
          >
            {subiendo ? t.subiendo(subiendo.n, subiendo.total) : t.subir}
          </button>
          <BotonCamara
            idioma={idioma}
            alTomar={(archivo) => void subir([archivo])}
            alFallar={setError}
            deshabilitado={subiendo !== null}
          />
          <input
            ref={entrada}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            aria-label={t.subir}
            className="oculto"
            onChange={(e) => {
              const a = [...(e.target.files ?? [])].slice(0, FOTOS_POR_CAMION - fotos.length);
              e.target.value = '';
              if (a.length) void subir(a);
            }}
          />
        </>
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
