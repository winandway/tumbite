import { useCallback, useEffect, useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { api, pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { EtiquetaPrueba } from './CuentasPrueba';
import { FotoConLupa } from './KycPiezas';
import { miniaturaWebp } from './SubirFoto';
import { fechaSuper } from './horario';
import { avisarDecision } from './sonarEvento';
import './verificaciones.css';
import { ListaCasos, TarjetaCaso, useFiltroCiudad } from './armazon/Piezas';

/**
 * C-CAMBIAR-FOTO-PERFIL (10 dic 2026, Richard) — todos los países. Las fotos de perfil nuevas que
 * mandaron los conductores: la de hoy y la nueva lado a lado. Aprobar o rechazar con motivo. Si no
 * hay ninguna, no se dibuja nada.
 */
const T = {
  es: {
    titulo: 'Fotos de perfil nuevas',
    detalle:
      'Compara las dos. Aprueba solo si es la misma persona y la foto se ve bien. Mientras tanto el conductor trabaja con la de hoy.',
    hoy: 'Foto de hoy',
    nueva: 'Foto nueva',
    pedida: 'Pedida',
    aprobar: (quien: string) => `Aprobar la foto de ${quien}`,
    rechazar: (quien: string) => `Rechazar la foto de ${quien}`,
    motivo: 'Motivo',
    confirmar: 'Confirmar rechazo',
    cancelar: 'Cancelar',
    faltaMotivo: 'Escribe el motivo: le llega al conductor.',
    sinMiniatura: 'Este navegador no pudo preparar la foto. Prueba en Chrome o Safari al día.',
    error: 'No pudimos cargar las fotos nuevas.',
    reintentar: 'Reintentar',
  },
  en: {
    titulo: 'New profile photos',
    detalle:
      'Compare both. Approve only if it’s the same person and the photo looks right. Meanwhile the driver keeps working with the current one.',
    hoy: 'Current photo',
    nueva: 'New photo',
    pedida: 'Requested',
    aprobar: (quien: string) => `Approve ${quien}’s photo`,
    rechazar: (quien: string) => `Reject ${quien}’s photo`,
    motivo: 'Reason',
    confirmar: 'Confirm rejection',
    cancelar: 'Cancel',
    faltaMotivo: 'Write the reason: the driver receives it.',
    sinMiniatura: 'This browser couldn’t prepare the photo. Try an up-to-date Chrome or Safari.',
    error: 'We couldn’t load the new photos.',
    reintentar: 'Retry',
  },
};

/** Motivos de un toque, en el idioma del CONDUCTOR (a él le llega el texto). */
const MOTIVOS = {
  es: [
    'Es otra persona.',
    'Se ve sin camisa. Tómala con camisa.',
    'La foto está oscura o borrosa.',
    'No se ve bien la cara: sin gorra ni lentes oscuros.',
  ],
  en: [
    'That’s a different person.',
    'No shirt. Please retake it wearing one.',
    'The photo is dark or blurry.',
    'Your face isn’t clear: no cap or sunglasses.',
  ],
};

type Cambio = {
  cambioId: string;
  id: string;
  nombre: string;
  codigo: string | null;
  idioma: string | null;
  /** C-TARJETA-POR-CASO: la ciudad del conductor. */
  ciudad?: string | null;
  pedidaEn: string;
  esPrueba: boolean;
  /** C-FOTO-CON-CAMISA: la lectura tiene la duda de que salió sin camisa. */
  posibleSinCamisa?: boolean;
};

const enBase64 = (b: Blob) =>
  new Promise<string>((ok, mal) => {
    const lector = new FileReader();
    lector.onload = () => ok(String(lector.result).split(',')[1] ?? '');
    lector.onerror = () => mal(lector.error ?? new Error('lectura'));
    lector.readAsDataURL(b);
  });

function Tarjeta({
  cambio,
  idioma,
  alDecidir,
}: {
  cambio: Cambio;
  idioma: Idioma;
  alDecidir: () => void;
}) {
  const t = enIdioma(T, idioma);
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  // «?c=» distingue cada solicitud: el navegador no enseña la foto de una anterior.
  const foto = (cual: 'anterior' | 'nueva') =>
    `/datos/admin/kyc/${cambio.id}/cambio-foto/${cual}?c=${cambio.cambioId}`;

  async function enviar(cuerpo: Record<string, string>) {
    await api.pedir('POST', `/datos/admin/kyc/${cambio.id}/cambio-foto`, {
      cambioId: cambio.cambioId,
      ...cuerpo,
    });
    avisarDecision();
    alDecidir();
  }

  async function decidir(que: () => Promise<void>) {
    setError('');
    setOcupado(true);
    try {
      await que();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setOcupado(false);
    }
  }

  const aprobar = () =>
    decidir(async () => {
      const r = await fetch(foto('nueva'), { credentials: 'same-origin' });
      const mini = r.ok ? await miniaturaWebp(await r.blob()) : null;
      if (!mini) throw new Error(t.sinMiniatura);
      await enviar({ decision: 'aprobar', miniatura: await enBase64(mini) });
    });

  const rechazar = () => {
    if (motivo.trim().length < 5) return setError(t.faltaMotivo);
    void decidir(() => enviar({ decision: 'rechazar', motivo: motivo.trim() }));
  };

  return (
    <TarjetaCaso
      testId={`cambio-foto-${cambio.id}`}
      quien={cambio.nombre}
      ciudad={cambio.ciudad}
      detalle={[cambio.codigo, `${t.pedida}: ${fechaSuper(cambio.pedidaEn, idioma)}`]
        .filter(Boolean)
        .join(' · ')}
      acciones={
        rechazando ? (
          <div className="cambio-foto-rechazo">
            <div className="fila-botones">
              {MOTIVOS[cambio.idioma === 'en' ? 'en' : 'es'].map((m) => (
                <button
                  key={m}
                  type="button"
                  className="boton terciario chico"
                  onClick={() => setMotivo(m)}
                >
                  {m}
                </button>
              ))}
            </div>
            <label>
              {t.motivo}
              <input value={motivo} maxLength={300} onChange={(e) => setMotivo(e.target.value)} />
            </label>
            <div className="fila-botones">
              <button type="button" className="boton chico" onClick={rechazar} disabled={ocupado}>
                {t.confirmar}
              </button>
              <button
                type="button"
                className="boton secundario chico"
                onClick={() => setRechazando(false)}
              >
                {t.cancelar}
              </button>
            </div>
          </div>
        ) : (
          <>
            <button
              type="button"
              className="boton chico"
              onClick={() => void aprobar()}
              disabled={ocupado}
            >
              {t.aprobar(cambio.nombre)}
            </button>
            <button
              type="button"
              className="boton secundario chico"
              onClick={() => setRechazando(true)}
              disabled={ocupado}
            >
              {t.rechazar(cambio.nombre)}
            </button>
          </>
        )
      }
    >
      {cambio.esPrueba ? <EtiquetaPrueba idioma={idioma} /> : null}
      {cambio.posibleSinCamisa ? (
        <span className="kyc-doc-motivo" role="alert" data-testid={`sin-camisa-${cambio.id}`}>
          {idioma === 'es'
            ? 'Posible sin camisa: míralo antes de aprobar'
            : 'Possibly no shirt: check before approving'}
        </span>
      ) : null}
      <div className="cambio-foto-par">
        {(['anterior', 'nueva'] as const).map((cual) => (
          <figure key={cual}>
            <FotoConLupa
              src={foto(cual)}
              alt={`${cual === 'nueva' ? t.nueva : t.hoy} · ${cambio.nombre}`}
              idioma={idioma}
              testId={`foto-${cual}-${cambio.id}`}
            />
            <figcaption>{cual === 'nueva' ? t.nueva : t.hoy}</figcaption>
          </figure>
        ))}
      </div>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
    </TarjetaCaso>
  );
}

export function CambiosFoto({
  idioma,
  vuelta,
  alCambiar,
}: {
  idioma: Idioma;
  vuelta: number;
  alCambiar: () => void;
}) {
  const t = enIdioma(T, idioma);
  const [cambios, setCambios] = useState<Cambio[]>([]);
  const [fallo, setFallo] = useState(false);
  const { visibles, selector: filtroCiudad } = useFiltroCiudad(cambios, idioma);

  const cargar = useCallback(() => {
    pedir<{ cambios: Cambio[] }>('GET', '/datos/admin/cambios-foto')
      .then((r) => {
        setCambios(Array.isArray(r?.cambios) ? r.cambios : []);
        setFallo(false);
      })
      .catch(() => setFallo(true));
  }, []);
  useEffect(cargar, [cargar, vuelta]);

  if (fallo)
    return (
      <p className="error-general" role="alert">
        {t.error}{' '}
        <button type="button" className="enlace" onClick={cargar}>
          {t.reintentar}
        </button>
      </p>
    );
  if (!cambios.length) return null;
  return (
    <section className="cambios-foto" data-testid="cambios-foto">
      <h2>
        {t.titulo} ({cambios.length}) <AyudaAqui guia="driver-profile-photo" idioma={idioma} />
      </h2>
      <p className="suave">{t.detalle}</p>
      {filtroCiudad}
      <ListaCasos testId="cambios-foto">
        {visibles.map((c) => (
          <Tarjeta
            key={c.cambioId}
            cambio={c}
            idioma={idioma}
            alDecidir={() => {
              setCambios((x) => x.filter((y) => y.cambioId !== c.cambioId));
              alCambiar();
            }}
          />
        ))}
      </ListaCasos>
    </section>
  );
}
