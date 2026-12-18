import { useEffect, useMemo, useRef, useState } from 'react';
import {
  type Idioma,
  almacenNavegador,
  casillaSeguro,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { AyudaAqui } from './AyudaAqui';
import { BotonCamara } from './camara';
import { LuzTrabajo, type Luz } from './KycSimple';
import { SelectorCiudad, useCiudadesPiloto } from './SuperFichas';
import { CargarSaldoConductor } from './SuperSaldoConductores';
import { usePermisos } from './permisosPanel';
import { ir } from '../ruta';
import './registrarConductor.css';

/**
 * C-ALTA-EQUIPO (29 nov 2026, prueba piloto) — todos los países. «Registrar conductor»: el equipo
 * escribe lo que la persona le mandó por WhatsApp y sube sus fotos; la cuenta queda aprobada en una sola
 * operación (`POST /datos/admin/kyc/alta-conductor`). Lo escrito se guarda solo (borrador en este
 * navegador) para no perderlo si se cierra la pestaña; las fotos se vuelven a elegir.
 */
export const T_REGISTRAR = {
  es: {
    abrir: 'Registrar conductor',
    titulo: 'Registrar conductor',
    intro:
      'Escribe los datos que la persona te mandó por WhatsApp y sube sus fotos. La cuenta queda aprobada al terminar y le llega un mensaje para entrar con su celular.',
    persona: 'La persona',
    nombre: 'Nombre y apellido (como en la cédula)',
    telefono: 'Celular',
    ciudad: 'Ciudad',
    nacimiento: 'Fecha de nacimiento',
    cedula: 'Número de cédula',
    correo: 'Correo (opcional)',
    correoAyuda: 'Si no tiene, déjalo vacío: entra con su celular.',
    moto: 'La moto',
    marca: 'Marca',
    modelo: 'Modelo (opcional)',
    color: 'Color',
    anio: 'Año',
    placa: 'Placa',
    placaEstado: 'Estado que emitió la placa',
    fotos: 'Las fotos',
    doc_frente: 'Cédula (frente)',
    doc_reverso: 'Cédula (reverso, opcional)',
    cara: 'Foto de la cara',
    moto_frente: 'Moto de frente',
    moto_placa: 'Placa de la moto',
    registro: 'Título o carnet de circulación',
    registroPiloto: 'Título o carnet de circulación (opcional en ciudad piloto)',
    seguro: 'Seguro (opcional)',
    opcional: 'opcional',
    elegir: 'Elegir foto',
    cambiar: 'Cambiar',
    consentimiento:
      'La persona aceptó los términos de Divoox, que la registremos con estos datos y recibir mensajes de Divoox por WhatsApp.',
    guardar: 'Registrar y aprobar',
    guardando: 'Registrando…',
    cancelar: 'Cancelar',
    borrador: 'Lo escrito se guarda solo en este navegador.',
    listo: 'Cuenta creada y aprobada',
    cargarSaldo: 'Cargar saldo',
    whatsappSalio: 'Le llegó el WhatsApp para entrar con su celular.',
    whatsappNo: 'Mándale el aviso desde tu WhatsApp con el botón de abajo.',
    mandar: 'Mandarle el aviso por WhatsApp',
    copiar: 'Copiar el mensaje',
    copiado: 'Mensaje copiado',
    verFicha: 'Ver su ficha',
    otro: 'Registrar otro',
    yaExiste: 'Abrir esa cuenta',
    codigo: 'ID del conductor',
    noSe: 'No se pudo registrar. Inténtalo otra vez.',
    sinConexion: 'Sin conexión. Revisa tu internet e inténtalo otra vez.',
  },
  en: {
    abrir: 'Register driver',
    titulo: 'Register driver',
    intro:
      'Enter the details the person sent you on WhatsApp and upload their photos. The account is approved when you finish and they get a message to sign in with their phone.',
    persona: 'The person',
    nombre: 'First and last name (as on the ID)',
    telefono: 'Cell phone',
    ciudad: 'City',
    nacimiento: 'Date of birth',
    cedula: 'ID number',
    correo: 'Email (optional)',
    correoAyuda: 'If they have none, leave it empty: they sign in with their phone.',
    moto: 'The motorcycle',
    marca: 'Make',
    modelo: 'Model (optional)',
    color: 'Color',
    anio: 'Year',
    placa: 'Plate',
    placaEstado: 'State that issued the plate',
    fotos: 'The photos',
    doc_frente: 'ID (front)',
    doc_reverso: 'ID (back, optional)',
    cara: 'Photo of their face',
    moto_frente: 'Motorcycle, front',
    moto_placa: 'Motorcycle plate',
    registro: 'Title or registration card',
    registroPiloto: 'Title or registration card (optional in a pilot city)',
    seguro: 'Insurance (optional)',
    opcional: 'optional',
    elegir: 'Choose photo',
    cambiar: 'Change',
    consentimiento:
      'The person accepted the Divoox terms, agreed to be registered with these details and to get messages from Divoox on WhatsApp.',
    guardar: 'Register and approve',
    guardando: 'Registering…',
    cancelar: 'Cancel',
    borrador: 'What you type is saved in this browser.',
    listo: 'Account created and approved',
    cargarSaldo: 'Top up balance',
    whatsappSalio: 'They got the WhatsApp to sign in with their phone.',
    whatsappNo: 'Send them the message from your WhatsApp with the button below.',
    mandar: 'Send the message on WhatsApp',
    copiar: 'Copy the message',
    copiado: 'Message copied',
    verFicha: 'Open their profile',
    otro: 'Register another',
    yaExiste: 'Open that account',
    codigo: 'Driver ID',
    noSe: 'We couldn’t register them. Try again.',
    sinConexion: 'No connection. Check your internet and try again.',
  },
};

export const FOTOS_REGISTRO = [
  ['doc_frente', true, 'environment'],
  ['doc_reverso', false, 'environment'],
  ['cara', true, 'user'],
  ['moto_frente', true, 'environment'],
  ['moto_placa', true, 'environment'],
  ['registro', true, 'environment'],
  ['seguro', false, 'environment'],
] as const;
type CampoFoto = (typeof FOTOS_REGISTRO)[number][0];

const CAMPOS = [
  'nombre',
  'telefono',
  'fechaNacimiento',
  'cedula',
  'correo',
  'marca',
  'modelo',
  'color',
  'anio',
  'placa',
  'placaEstado',
] as const;
type Campo = (typeof CAMPOS)[number] | 'zonaId';
const VACIO: Record<Campo, string> = {
  nombre: '',
  telefono: '',
  fechaNacimiento: '',
  cedula: '',
  correo: '',
  marca: '',
  modelo: '',
  color: '',
  anio: '',
  placa: '',
  placaEstado: '',
  zonaId: '',
};

type Resultado = {
  id: string;
  codigo: string | null;
  luz: Luz;
  aviso: { whatsappEnviado: boolean; texto: string; telefono: string };
  /** C-FICHA-CARGAR-SALDO: la moneda de su ciudad y lo máximo que se carga de una vez. */
  saldo?: { moneda: string; cargaMaxima: number };
  /** El nombre que se escribió (el borrador se limpia al terminar). */
  nombre?: string;
};

export function RegistrarConductor({ base, idioma }: { base: string; idioma: Idioma }) {
  const t = enIdioma(T_REGISTRAR, idioma);
  const [abierto, setAbierto] = useState(false);
  // C-BORRADOR: lo escrito se guarda solo (la pieza única de los formularios); las fotos se eligen de nuevo.
  const b = useBorrador({
    formulario: 'registrar-conductor',
    inicial: VACIO,
    almacen: almacenNavegador,
    noBastan: ['zonaId'],
  });
  const datos = b.valores;
  const zona = datos.zonaId;
  const setZona = (z: string) => b.cambiar('zonaId', z);
  const [fotos, setFotos] = useState<Partial<Record<CampoFoto, File>>>({});
  const [acepto, setAcepto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<{ texto: string; campo?: string; cuenta?: string } | null>(
    null,
  );
  const [hecho, setHecho] = useState<Resultado | null>(null);
  const pilotos = useCiudadesPiloto();
  const puedeCargar = usePermisos().puedeVer('dinero.reembolsar');
  const [cargando, setCargando] = useState(false);
  const [avisoSaldo, setAvisoSaldo] = useState('');
  const [copiado, setCopiado] = useState(false);

  const cambiar = (c: Campo, v: string) => b.cambiar(c, v);
  const reiniciar = () => {
    void b.limpiar();
    setFotos({});
    setAcepto(false);
    setError(null);
    setHecho(null);
  };

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const f = new FormData();
      // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
      for (const c of CAMPOS) if (datos[c]) f.set(c, String(datos[c]).trim());
      f.set('zonaId', zona);
      f.set('idioma', idioma);
      if (acepto) f.set('consentimiento', 'si');
      for (const [c, archivo] of Object.entries(fotos)) if (archivo) f.set(c, archivo);
      const r = await fetch('/datos/admin/kyc/alta-conductor', {
        method: 'POST',
        credentials: 'same-origin',
        body: f,
      });
      const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
      if (!r.ok) {
        const cuenta = (j.cuenta as { id?: string } | undefined)?.id;
        setError({
          texto: typeof j.error === 'string' && j.error ? j.error : t.noSe,
          campo: typeof j.campo === 'string' ? j.campo : undefined,
          cuenta,
        });
        return;
      }
      setHecho({ ...(j as unknown as Resultado), nombre: datos.nombre.trim() });
      void b.limpiar();
    } catch {
      setError({ texto: t.sinConexion });
    } finally {
      setEnviando(false);
    }
  }

  if (!abierto)
    return (
      <button
        type="button"
        className="boton"
        data-testid="abrir-registrar-conductor"
        onClick={() => setAbierto(true)}
      >
        {t.abrir}
      </button>
    );

  const casilla = (c: Campo, etiqueta: string, extra: Record<string, unknown> = {}) => (
    <label className={`campo${error?.campo === c ? ' con-error' : ''}`}>
      <span>{etiqueta}</span>
      <input
        name={c}
        // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
        value={datos[c] ?? ''}
        onChange={(e) => cambiar(c, e.target.value)}
        aria-invalid={error?.campo === c}
        {...extra}
      />
    </label>
  );

  if (hecho) {
    const wa = `https://wa.me/${hecho.aviso.telefono.replace(/\D/g, '')}?text=${encodeURIComponent(hecho.aviso.texto)}`;
    return (
      <section className="registrar-conductor" data-testid="registro-hecho">
        <h2>{t.listo}</h2>
        {hecho.codigo && (
          <p>
            {t.codigo}: <strong>{hecho.codigo}</strong>
          </p>
        )}
        <LuzTrabajo luz={hecho.luz} idioma={idioma} />
        <p className={hecho.aviso.whatsappEnviado ? 'aviso-ok' : 'aviso'} role="status">
          {hecho.aviso.whatsappEnviado ? t.whatsappSalio : t.whatsappNo}
        </p>
        <pre className="registrar-mensaje">{hecho.aviso.texto}</pre>
        <div className="fila-botones">
          <a className="boton" href={wa} target="_blank" rel="noopener noreferrer">
            {t.mandar}
          </a>
          <button
            type="button"
            className="boton secundario"
            onClick={() => {
              void navigator.clipboard?.writeText(hecho.aviso.texto).then(() => setCopiado(true));
            }}
          >
            {copiado ? t.copiado : t.copiar}
          </button>
          <button
            type="button"
            className="boton secundario"
            onClick={() => ir(`${base}/drivers/${hecho.id}`)}
          >
            {t.verFicha}
          </button>
          {hecho.saldo && puedeCargar && !cargando ? (
            <button
              type="button"
              className="boton secundario"
              data-testid="registro-cargar-saldo"
              onClick={() => {
                setAvisoSaldo('');
                setCargando(true);
              }}
            >
              {t.cargarSaldo}
            </button>
          ) : null}
          <button type="button" className="boton secundario" onClick={reiniciar}>
            {t.otro}
          </button>
        </div>
        {/* C-FICHA-CARGAR-SALDO: «Le falta: recargar saldo» se resuelve aquí mismo. */}
        {cargando && hecho.saldo ? (
          <CargarSaldoConductor
            conductor={{ id: hecho.id, nombre: hecho.nombre ?? '' }}
            moneda={hecho.saldo.moneda}
            tope={hecho.saldo.cargaMaxima}
            idioma={idioma}
            alTerminar={(m) => {
              setCargando(false);
              setAvisoSaldo(m);
            }}
            alCancelar={() => setCargando(false)}
          />
        ) : null}
        {avisoSaldo ? (
          <p className="texto-exito" role="status">
            {avisoSaldo}
          </p>
        ) : null}
      </section>
    );
  }

  // C-CIUDAD-PILOTO: en una ciudad en modo piloto (de un país con plazo) el título queda para el plazo.
  const tituloOpcional = pilotos.ciudades.some((p) => p.zonaId === zona && p.tituloOpcional);
  // C-SEGURO-NO-CERTIFICADO: el nombre claro del seguro, con el de su país (en Venezuela, la RCV).
  const seguroDeLaCiudad = casillaSeguro(zona.slice(0, 2), idioma === 'en');
  const obligatoriaAqui = (c: CampoFoto, obligatoria: boolean) =>
    obligatoria && !(c === 'registro' && tituloOpcional);
  const faltaFoto = FOTOS_REGISTRO.some(
    // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
    ([c, obligatoria]) => obligatoriaAqui(c, obligatoria) && !fotos[c],
  );
  return (
    <form className="registrar-conductor" onSubmit={(e) => void enviar(e)} noValidate>
      <h2>
        {t.titulo} <AyudaAqui guia="register-driver-team" idioma={idioma} />
      </h2>
      <p className="suave">{t.intro}</p>
      <fieldset>
        <legend>{t.persona}</legend>
        {casilla('nombre', t.nombre, { autoComplete: 'off', maxLength: 80 })}
        {casilla('telefono', t.telefono, { type: 'tel', inputMode: 'tel', maxLength: 20 })}
        <div className={`campo${error?.campo === 'zonaId' ? ' con-error' : ''}`}>
          <span>{t.ciudad}</span>
          <SelectorCiudad zona={zona} cambiar={setZona} idioma={idioma} />
        </div>
        {casilla('fechaNacimiento', t.nacimiento, { type: 'date' })}
        {casilla('cedula', t.cedula, { inputMode: 'numeric', maxLength: 20 })}
        {casilla('correo', t.correo, { type: 'email', autoComplete: 'off', maxLength: 120 })}
        <small className="suave">{t.correoAyuda}</small>
      </fieldset>
      <fieldset>
        <legend>{t.moto}</legend>
        {casilla('marca', t.marca, { maxLength: 40 })}
        {casilla('modelo', t.modelo, { maxLength: 40 })}
        {casilla('color', t.color, { maxLength: 30 })}
        {casilla('anio', t.anio, { inputMode: 'numeric', maxLength: 4 })}
        {casilla('placa', t.placa, { maxLength: 10, style: { textTransform: 'uppercase' } })}
        {zona.startsWith('US-') && casilla('placaEstado', t.placaEstado, { maxLength: 2 })}
      </fieldset>
      <fieldset>
        <legend>{t.fotos}</legend>
        <div className="registrar-fotos">
          {FOTOS_REGISTRO.map(([c, , camara]) => (
            <CasillaFoto
              key={c}
              etiqueta={
                c === 'registro' && tituloOpcional
                  ? t.registroPiloto
                  : c === 'seguro'
                    ? `${seguroDeLaCiudad.nombre} · ${t.opcional}`
                    : // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
                      t[c]
              }
              // C-SEGURO-NO-CERTIFICADO: qué papel va en el seguro y cuál no.
              ayuda={c === 'seguro' ? seguroDeLaCiudad.ayuda : undefined}
              // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
              archivo={fotos[c]}
              conError={error?.campo === c}
              idioma={idioma}
              camara={camara}
              textos={{ elegir: t.elegir, cambiar: t.cambiar }}
              cambiar={(a) => setFotos((f) => ({ ...f, [c]: a }))}
              alFallar={(m) => setError({ texto: m })}
            />
          ))}
        </div>
      </fieldset>
      <label className={`casilla${error?.campo === 'consentimiento' ? ' con-error' : ''}`}>
        <input type="checkbox" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} />
        <span>{t.consentimiento}</span>
      </label>
      {error && (
        <p className="error-campo" role="alert">
          {error.texto}{' '}
          {error.cuenta && (
            <button
              type="button"
              className="enlace"
              onClick={() => ir(`${base}/drivers/${error.cuenta}`)}
            >
              {t.yaExiste}
            </button>
          )}
        </p>
      )}
      <small className="suave">{t.borrador}</small>
      <div className="fila-botones">
        <button
          type="submit"
          className="boton"
          disabled={enviando || !acepto || faltaFoto || !zona}
        >
          {enviando ? t.guardando : t.guardar}
        </button>
        <button type="button" className="boton secundario" onClick={() => setAbierto(false)}>
          {t.cancelar}
        </button>
      </div>
    </form>
  );
}

export function CasillaFoto({
  etiqueta,
  ayuda,
  archivo,
  conError,
  idioma,
  camara,
  textos,
  cambiar,
  alFallar,
}: {
  etiqueta: string;
  /** Una línea debajo del nombre: qué papel va y cuál no. */
  ayuda?: string;
  archivo: File | undefined;
  conError: boolean;
  idioma: Idioma;
  camara: 'environment' | 'user';
  textos: { elegir: string; cambiar: string };
  cambiar: (a: File) => void;
  alFallar: (m: string) => void;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const vista = useMemo(() => (archivo ? URL.createObjectURL(archivo) : null), [archivo]);
  useEffect(
    () => () => {
      if (vista) URL.revokeObjectURL(vista);
    },
    [vista],
  );
  return (
    <div className={`registrar-foto${conError ? ' con-error' : ''}`}>
      <span>{etiqueta}</span>
      {ayuda ? <small className="registrar-foto-ayuda">{ayuda}</small> : null}
      <div className="registrar-foto-vista">{vista && <img src={vista} alt={etiqueta} />}</div>
      <div className="fila-botones">
        <button type="button" className="boton secundario" onClick={() => entrada.current?.click()}>
          {archivo ? textos.cambiar : textos.elegir}
        </button>
        <BotonCamara idioma={idioma} camara={camara} alTomar={cambiar} alFallar={alFallar} />
      </div>
      <input
        ref={entrada}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="oculto"
        onChange={(e) => {
          const a = e.target.files?.[0];
          if (a) cambiar(a);
          e.target.value = '';
        }}
      />
    </div>
  );
}
