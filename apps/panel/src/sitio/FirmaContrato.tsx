import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { TablaContrato } from './TablaContrato';
import {
  ErrorApi,
  type Idioma,
  alEscribir,
  almacenNavegador,
  bloquesContrato,
  correoEjemplo,
  errorCasilla,
  useBorrador,
} from '@tumbite/compartido';
import { api } from '../panel/api';
import { SugerenciaCorreo } from '../panel/SugerenciaCorreo';
import { Icono } from './Icono';

/**
 * C-CONTRATO-FIRMA (6 dic 2026, orden de Richard por Gerencia) — todos los países. La página privada
 * donde el Gerente de Zona lee y firma su contrato (/contract/<enlace> y /es/contract/<enlace>):
 *
 * - Muestra el contrato completo con su nombre. Al abrirla por primera vez queda «visto».
 * - Para firmar: nombre y apellido, cédula, correo y celular (cada casilla con su tipo), la firma
 *   dibujada con el dedo o el mouse («Borrar firma») y «Leí y acepto».
 * - Lo escrito se guarda solo en este navegador mientras se escribe (la firma dibujada no: se vuelve a
 *   dibujar) y se borra al firmar con éxito (reglas-formularios).
 * - Después de firmar: «Descargar PDF firmado». Siempre: «Descargar para firmar a mano».
 */

type Contrato = {
  estado: 'enviado' | 'visto' | 'firmado' | 'contrafirmado';
  idioma: Idioma;
  gerenteNombre: string;
  paisIso: string;
  texto: string;
  huella: string;
  firmadoEn: string | null;
  firmaNombre: string | null;
  contrafirmadoEn: string | null;
};

const T = {
  es: {
    cargando: 'Cargando el contrato…',
    noExiste: 'Este enlace de contrato no existe o ya no está activo.',
    error: 'No pudimos cargar el contrato. Revisa tu conexión y vuelve a intentarlo.',
    etiqueta: 'Contrato privado',
    para: (n: string) => `Preparado para ${n}`,
    otroIdioma: (i: Idioma) =>
      i === 'en'
        ? 'Este contrato está redactado en inglés.'
        : 'Este contrato está redactado en español.',
    leer: 'Lee el contrato completo antes de firmar.',
    firmar: 'Firmar el contrato',
    firmarAyuda:
      'Escribe tus datos tal como aparecen en tu documento de identidad y dibuja tu firma.',
    nombre: 'Nombre y apellido',
    cedula: 'Cédula o documento de identidad',
    cedulaEjemplo: 'V-12345678',
    empresa: 'Empresa que firma contigo (opcional)',
    empresaAyuda: 'Si firmas también con tu empresa, escribe su nombre y su RIF.',
    empresaEjemplo: 'Nombre de la empresa',
    rif: 'RIF de la empresa',
    rifEjemplo: 'J-12345678-9',
    sinRif: 'Escribe el RIF de la empresa.',
    correo: 'Correo',
    celular: 'Celular',
    celularEjemplo: '+58 412 0000000',
    firma: 'Tu firma',
    firmaAyuda: 'Dibuja tu firma dentro del recuadro con el dedo o con el mouse.',
    borrar: 'Borrar firma',
    sinFirma: 'Dibuja tu firma en el recuadro antes de firmar.',
    acepto:
      'Leí el contrato completo y acepto sus cláusulas. Entiendo que mi firma electrónica vale igual que mi firma a mano.',
    noAcepta: 'Marca «Leí y acepto» para firmar.',
    boton: 'Firmar',
    firmando: 'Firmando…',
    revisa: 'Revisa las casillas marcadas en rojo.',
    recuperado: 'Recuperamos lo que estabas escribiendo.',
    empezar: 'Empezar de nuevo',
    listo: 'Contrato firmado',
    listoTexto: (n: string, f: string) =>
      `Firmado por ${n} el ${f}. Divoox te enviará por correo el PDF final cuando lo contrafirme.`,
    contrafirmado: (f: string) =>
      `Contrafirmado por Windoce LLC el ${f}. El contrato está completo.`,
    pdf: 'Descargar PDF firmado',
    aMano: 'Descargar para firmar a mano',
    aManoAyuda:
      '¿Prefieres firmar en papel? Descarga la versión para firmar a mano, imprímela, fírmala y entrégala a Divoox.',
    huella: 'Huella del texto (SHA-256)',
    privado: 'Este enlace es privado. No lo compartas.',
  },
  en: {
    cargando: 'Loading the agreement…',
    noExiste: 'This agreement link does not exist or is no longer active.',
    error: 'We couldn’t load the agreement. Check your connection and try again.',
    etiqueta: 'Private agreement',
    para: (n: string) => `Prepared for ${n}`,
    otroIdioma: (i: Idioma) =>
      i === 'es'
        ? 'This agreement is written in Spanish.'
        : 'This agreement is written in English.',
    leer: 'Read the full agreement before signing.',
    firmar: 'Sign the agreement',
    firmarAyuda: 'Enter your details exactly as they appear on your ID and draw your signature.',
    nombre: 'Full name',
    cedula: 'ID number',
    cedulaEjemplo: 'ID number',
    empresa: 'Company signing with you (optional)',
    empresaAyuda: 'If you also sign on behalf of your company, enter its name and tax ID.',
    empresaEjemplo: 'Company name',
    rif: 'Company tax ID',
    rifEjemplo: 'Tax ID',
    sinRif: 'Enter the company tax ID.',
    correo: 'Email',
    celular: 'Mobile number',
    celularEjemplo: '+1 248 000 0000',
    firma: 'Your signature',
    firmaAyuda: 'Draw your signature inside the box with your finger or your mouse.',
    borrar: 'Clear signature',
    sinFirma: 'Draw your signature in the box before signing.',
    acepto:
      'I have read the full agreement and accept its clauses. I understand my electronic signature is as valid as my handwritten signature.',
    noAcepta: 'Check “I have read and accept” to sign.',
    boton: 'Sign',
    firmando: 'Signing…',
    revisa: 'Check the fields marked in red.',
    recuperado: 'We restored what you were typing.',
    empezar: 'Start over',
    listo: 'Agreement signed',
    listoTexto: (n: string, f: string) =>
      `Signed by ${n} on ${f}. Divoox will email you the final PDF once it countersigns.`,
    contrafirmado: (f: string) =>
      `Countersigned by Windoce LLC on ${f}. The agreement is complete.`,
    pdf: 'Download signed PDF',
    aMano: 'Download to sign by hand',
    aManoAyuda:
      'Prefer to sign on paper? Download the print-and-sign version, print it, sign it and deliver it to Divoox.',
    huella: 'Text fingerprint (SHA-256)',
    privado: 'This link is private. Don’t share it.',
  },
} as const;

const INICIAL = {
  nombre: '',
  cedula: '',
  correo: '',
  celular: '',
  empresa: '',
  rif: '',
  acepta: '',
};
type Campo = keyof typeof INICIAL | 'firma';

/** La fecha de la base («2026-12-06 20:31:00», UTC) en la hora y el idioma de quien mira. */
function fechaLocal(utc: string, idioma: Idioma): string {
  const d = new Date(`${utc.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return utc;
  return d.toLocaleString(idioma === 'en' ? 'en-US' : 'es-ES', {
    dateStyle: 'long',
    timeStyle: 'short',
  });
}

/** El lienzo de la firma: dedo, lápiz o mouse; avisa si ya hay trazo. */
function LienzoFirma({
  id,
  etiqueta,
  borrar,
  invalido,
  descrito,
  alCambiar,
  lienzoRef,
}: {
  id: string;
  etiqueta: string;
  borrar: string;
  invalido: boolean;
  descrito?: string;
  alCambiar: (hayTrazo: boolean) => void;
  lienzoRef: React.RefObject<HTMLCanvasElement | null>;
}) {
  const dibujando = useRef(false);
  const ultimo = useRef<{ x: number; y: number } | null>(null);

  const preparar = useCallback(() => {
    const c = lienzoRef.current;
    if (!c) return;
    const escala = window.devicePixelRatio || 1;
    const r = c.getBoundingClientRect();
    c.width = Math.max(1, Math.round(r.width * escala));
    c.height = Math.max(1, Math.round(r.height * escala));
    const g = c.getContext('2d');
    if (!g) return;
    g.setTransform(escala, 0, 0, escala, 0, 0);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = 2.4;
    g.strokeStyle = '#101010';
  }, [lienzoRef]);

  useEffect(() => {
    preparar();
  }, [preparar]);

  const punto = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const bajar = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dibujando.current = true;
    ultimo.current = punto(e);
    const g = e.currentTarget.getContext('2d');
    if (g && ultimo.current) {
      g.beginPath();
      g.arc(ultimo.current.x, ultimo.current.y, 1.1, 0, Math.PI * 2);
      g.fillStyle = '#101010';
      g.fill();
    }
    alCambiar(true);
  };
  const mover = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dibujando.current) return;
    const g = e.currentTarget.getContext('2d');
    const p = punto(e);
    if (g && ultimo.current) {
      g.beginPath();
      g.moveTo(ultimo.current.x, ultimo.current.y);
      g.lineTo(p.x, p.y);
      g.stroke();
    }
    ultimo.current = p;
  };
  const subir = () => {
    dibujando.current = false;
    ultimo.current = null;
  };
  const limpiar = () => {
    const c = lienzoRef.current;
    c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    preparar();
    alCambiar(false);
  };

  return (
    <div className="contrato-firma">
      <canvas
        ref={lienzoRef}
        id={id}
        className="contrato-lienzo"
        role="img"
        aria-label={etiqueta}
        aria-invalid={invalido}
        aria-describedby={descrito}
        tabIndex={0}
        onPointerDown={bajar}
        onPointerMove={mover}
        onPointerUp={subir}
        onPointerCancel={subir}
        onPointerLeave={subir}
      />
      <button type="button" className="contrato-boton-borde contrato-borrar" onClick={limpiar}>
        {borrar}
      </button>
    </div>
  );
}

export function FirmaContrato({ token, idioma }: { token: string; idioma: Idioma }) {
  const t = T[idioma === 'en' ? 'en' : 'es'];
  const id = useId();
  const [contrato, setContrato] = useState<Contrato | null>(null);
  const [carga, setCarga] = useState<'cargando' | 'listo' | 'error'>('cargando');
  const [mensaje, setMensaje] = useState('');
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({});
  const [general, setGeneral] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [hayFirma, setHayFirma] = useState(false);
  const lienzo = useRef<HTMLCanvasElement | null>(null);
  // Lo escrito no se pierde (la firma dibujada no se guarda: se vuelve a dibujar).
  const b = useBorrador({
    formulario: `firma-contrato:${token}`,
    cuenta: 'publico',
    inicial: INICIAL,
    almacen: almacenNavegador,
  });
  const v = b.valores;

  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ contrato: Contrato }>('GET', `/datos/contratos/${encodeURIComponent(token)}`)
      .then((r) => {
        if (!vivo) return;
        setContrato(r.contrato);
        setCarga('listo');
      })
      .catch((e: unknown) => {
        if (!vivo) return;
        setMensaje(e instanceof ErrorApi && e.estado === 404 ? t.noExiste : t.error);
        setCarga('error');
      });
    return () => {
      vivo = false;
    };
  }, [token, t.noExiste, t.error]);

  const errorDe = (campo: Campo) => new Map(Object.entries(errores)).get(campo);
  const cambiar = (campo: keyof typeof INICIAL, valor: string) => {
    // El celular se queda solo con números (y el «+»), como en el resto de los formularios: quien lo
    // pega con espacios o guiones no recibe «solo números» por algo que nunca puede ir.
    b.cambiar(campo, campo === 'celular' ? alEscribir('celular', valor) : valor);
    if (errorDe(campo)) setErrores((e) => ({ ...e, [campo]: undefined }));
  };

  if (carga === 'cargando')
    return (
      <main className="legal contrato" aria-busy="true">
        <p role="status">{t.cargando}</p>
      </main>
    );
  if (carga === 'error' || !contrato)
    return (
      <main className="legal contrato">
        <h1>{t.etiqueta}</h1>
        <p className="error-general" role="alert">
          {mensaje}
        </p>
      </main>
    );

  const pais = contrato.paisIso;
  const revisar = (): Partial<Record<Campo, string>> => {
    const e: Partial<Record<Campo, string>> = {};
    const poner = (c: Campo, m: string | null) => {
      // eslint-disable-next-line security/detect-object-injection -- c es una de las casillas fijas del formulario
      if (m) e[c] = m;
    };
    poner('nombre', errorCasilla('nombreCompleto', v.nombre, { idioma }));
    poner('cedula', errorCasilla('documento', v.cedula, { idioma, pais }));
    poner('correo', errorCasilla('correo', v.correo, { idioma }));
    poner('celular', errorCasilla('celular', v.celular, { idioma, pais }));
    if (v.empresa.trim() && !v.rif.trim()) e.rif = t.sinRif;
    if (!hayFirma) e.firma = t.sinFirma;
    if (v.acepta !== 'si') e.acepta = t.noAcepta;
    return e;
  };

  async function firmar(ev: React.FormEvent) {
    ev.preventDefault();
    if (!contrato) return;
    setGeneral('');
    const locales = revisar();
    setErrores(locales);
    const orden: Campo[] = [
      'nombre',
      'cedula',
      'correo',
      'celular',
      'empresa',
      'rif',
      'firma',
      'acepta',
    ];
    const primero = orden.find((c) => new Map(Object.entries(locales)).get(c));
    if (primero) {
      setGeneral(t.revisa);
      document.getElementById(`${id}-${primero}`)?.focus();
      return;
    }
    setEnviando(true);
    try {
      const r = await api.pedir<{ contrato: Contrato }>(
        'POST',
        `/datos/contratos/${encodeURIComponent(token)}/firmar`,
        {
          nombre: v.nombre,
          cedula: v.cedula,
          correo: v.correo,
          celular: v.celular,
          empresa: v.empresa,
          rif: v.rif,
          acepta: true,
          huella: contrato.huella,
          firma: lienzo.current?.toDataURL('image/png') ?? '',
        },
      );
      // Solo con la confirmación del servidor se borra lo escrito.
      await b.limpiar();
      setContrato(r.contrato);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (x) {
      if (x instanceof ErrorApi && x.campo && orden.includes(x.campo as Campo)) {
        setErrores({ [x.campo]: x.message });
        setGeneral(t.revisa);
        document.getElementById(`${id}-${x.campo}`)?.focus();
      } else setGeneral(x instanceof ErrorApi ? x.message : t.error);
    } finally {
      setEnviando(false);
    }
  }

  const firmado = contrato.estado === 'firmado' || contrato.estado === 'contrafirmado';
  const base = `/datos/contratos/${encodeURIComponent(token)}`;
  const aviso = (campo: Campo) =>
    errorDe(campo) ? (
      <p className="error-campo" id={`${id}-${campo}-error`}>
        {errorDe(campo)}
      </p>
    ) : null;
  const props = (campo: keyof typeof INICIAL) => ({
    id: `${id}-${campo}`,
    name: campo,
    value: String(new Map(Object.entries(v)).get(campo) ?? ''),
    'aria-invalid': Boolean(errorDe(campo)),
    'aria-describedby': errorDe(campo) ? `${id}-${campo}-error` : undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => cambiar(campo, e.target.value),
  });

  return (
    <main className="legal contrato">
      <p className="contrato-etiqueta">
        <Icono nombre="proteccion" tamano={16} /> {t.etiqueta}
      </p>
      <p className="contrato-para">{t.para(contrato.gerenteNombre)}</p>
      {contrato.idioma !== idioma && (
        <p className="contrato-nota">{t.otroIdioma(contrato.idioma)}</p>
      )}

      {firmado && (
        <section className="contrato-listo" role="status">
          <Icono nombre="listo" tamano={28} />
          <div>
            <h2>{t.listo}</h2>
            <p>
              {t.listoTexto(
                contrato.firmaNombre ?? contrato.gerenteNombre,
                fechaLocal(contrato.firmadoEn ?? '', idioma),
              )}
            </p>
            {contrato.contrafirmadoEn && (
              <p>{t.contrafirmado(fechaLocal(contrato.contrafirmadoEn, idioma))}</p>
            )}
            <a className="boton" href={`${base}/pdf`} download>
              {t.pdf}
            </a>
          </div>
        </section>
      )}

      {!firmado && <p className="contrato-leer">{t.leer}</p>}
      <article className="contrato-texto" lang={contrato.idioma}>
        {bloquesContrato(contrato.texto).map((bl, i) =>
          bl.tipo === 'titulo' ? (
            <h1 key={i}>{bl.texto}</h1>
          ) : bl.tipo === 'clausula' ? (
            <h2 key={i}>{bl.texto}</h2>
          ) : bl.tipo === 'tabla' ? (
            <TablaContrato key={i} filas={bl.filas} />
          ) : (
            <p key={i}>{bl.texto}</p>
          ),
        )}
        <p className="contrato-huella">
          <span>{t.huella}</span>
          <code>{contrato.huella}</code>
        </p>
      </article>

      {!firmado && (
        <form className="contrato-form" onSubmit={firmar} noValidate aria-label={t.firmar}>
          <h2>{t.firmar}</h2>
          <p className="contrato-ayuda">{t.firmarAyuda}</p>
          {b.recuperado && (
            <p className="aviso-borrador">
              {t.recuperado}{' '}
              <button type="button" className="enlace" onClick={() => void b.empezarDeNuevo()}>
                {t.empezar}
              </button>
            </p>
          )}
          <div className="campo">
            <label htmlFor={`${id}-nombre`}>{t.nombre}</label>
            <input
              {...props('nombre')}
              autoComplete="name"
              autoCapitalize="words"
              placeholder={t.nombre}
            />
            {aviso('nombre')}
          </div>
          <div className="contrato-dos">
            <div className="campo">
              <label htmlFor={`${id}-cedula`}>{t.cedula}</label>
              <input
                {...props('cedula')}
                autoCapitalize="characters"
                placeholder={t.cedulaEjemplo}
              />
              {aviso('cedula')}
            </div>
            <div className="campo">
              <label htmlFor={`${id}-celular`}>{t.celular}</label>
              <input
                {...props('celular')}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder={t.celularEjemplo}
              />
              {aviso('celular')}
            </div>
          </div>
          <div className="campo">
            <label htmlFor={`${id}-correo`}>{t.correo}</label>
            <input
              {...props('correo')}
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              placeholder={correoEjemplo(idioma)}
            />
            <SugerenciaCorreo
              correo={v.correo}
              idioma={idioma}
              aceptar={(c) => cambiar('correo', c)}
            />
            {aviso('correo')}
          </div>
          <div className="contrato-dos">
            <div className="campo">
              <label htmlFor={`${id}-empresa`}>{t.empresa}</label>
              <small className="contrato-ayuda">{t.empresaAyuda}</small>
              <input
                {...props('empresa')}
                autoComplete="organization"
                placeholder={t.empresaEjemplo}
              />
              {aviso('empresa')}
            </div>
            <div className="campo">
              <label htmlFor={`${id}-rif`}>{t.rif}</label>
              <input {...props('rif')} autoCapitalize="characters" placeholder={t.rifEjemplo} />
              {aviso('rif')}
            </div>
          </div>
          <div className="campo">
            <label htmlFor={`${id}-firma`}>{t.firma}</label>
            <small className="contrato-ayuda">{t.firmaAyuda}</small>
            <LienzoFirma
              id={`${id}-firma`}
              etiqueta={t.firma}
              borrar={t.borrar}
              invalido={Boolean(errorDe('firma'))}
              descrito={errorDe('firma') ? `${id}-firma-error` : undefined}
              lienzoRef={lienzo}
              alCambiar={(si) => {
                setHayFirma(si);
                if (si && errorDe('firma')) setErrores((e) => ({ ...e, firma: undefined }));
              }}
            />
            {aviso('firma')}
          </div>
          <div className="campo contrato-acepta">
            <label>
              <input
                type="checkbox"
                id={`${id}-acepta`}
                checked={v.acepta === 'si'}
                aria-invalid={Boolean(errorDe('acepta'))}
                onChange={(e) => cambiar('acepta', e.target.checked ? 'si' : '')}
              />
              <span>{t.acepto}</span>
            </label>
            {aviso('acepta')}
          </div>
          {general && (
            <p className="error-general" role="alert">
              {general}
            </p>
          )}
          <button type="submit" className="boton ancho" disabled={enviando}>
            {enviando ? t.firmando : t.boton}
          </button>
        </form>
      )}

      <section className="contrato-mano">
        <p>{t.aManoAyuda}</p>
        <a className="contrato-boton-borde" href={`${base}/pdf-a-mano`} download>
          {t.aMano}
        </a>
      </section>
      <p className="contrato-privado">{t.privado}</p>
    </main>
  );
}
