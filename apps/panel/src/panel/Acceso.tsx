import { useEffect, useState } from 'react';
import { PaisTelefono } from './PaisTelefono';
import {
  correoEjemplo,
  correoLimpio,
  filasParaRevisar,
  pareceCorreo,
  ErrorApi,
  datosPais,
  soloNumerosTelefono,
  textosRevisar,
  validarRegistro,
  accionDeError,
  resumenFallos,
  textoAccionAcceso,
  type CasillaRegistro,
  type FalloCasilla,
  type IdiomaFlex,
  type Usuario,
  almacenNavegador,
  enIdiomaFlex,
  idiomaBase,
  useBorrador,
  enIdiomaDireccion,
  lugarDeBorrador,
  LUGAR_OTRO_PAIS,
} from '@tumbite/compartido';
import { SelectorLugar } from '../SelectorLugar';
import { api } from './api';
import { ir } from '../ruta';
import { Campo, CampoClave } from './CampoClave';
import { Turnstile, reiniciarTurnstile } from './Turnstile';
import { TEXTOS_PANEL } from './textos';
import { CasillaSms } from './CasillaSms';
import { RevisaTusDatos } from './RevisaTusDatos';

// C-TELEFONO-E164: `paisTelefono`, el país del celular (arranca en el país desde donde se abre).
// C-REGISTRO-TODO-EL-PAIS: `lugar`, dónde está (País → Estado → Ciudad), como texto JSON del lugar.
const INICIAL = {
  nombre: '',
  correo: '',
  telefono: '',
  clave: '',
  sms: false,
  paisTelefono: '',
  lugar: '',
  // C-MIS-COMERCIOS: el código del equipo del Gerente de Zona que lo invitó (opcional).
  invitacion: '',
};
/** Las casillas del registro web, en el orden de la pantalla y de «Revisa tus datos». */
const CASILLAS: CasillaRegistro[] = ['nombre', 'lugar', 'correo', 'telefono', 'clave'];

/**
 * Entrar y crear cuenta de restaurante o, desde el panel de empresas (C-FLEX-CUENTA-EMPRESA), de
 * empresa de logística. Lo escrito nunca se pierde (menos la contraseña).
 */
export function Acceso({
  idioma,
  alEntrar,
  tipo = 'restaurante',
  correoInicial,
  modoInicial = 'entrar',
}: {
  /** C-FLEX-IDIOMA-CHINO: el panel de empresas de Divoox Flex también entra en chino. */
  idioma: IdiomaFlex;
  alEntrar: (u: Usuario) => void;
  tipo?: 'restaurante' | 'empresa';
  /** C-FLEX-ALTA-POR-EQUIPO: el correo de la invitación de dueño, ya escrito. */
  correoInicial?: string;
  /** C-FLEX-ALTA-POR-EQUIPO: si la persona invitada todavía no tiene cuenta, arranca en «Crear cuenta». */
  modoInicial?: 'entrar' | 'registro';
}) {
  const base = enIdiomaFlex(TEXTOS_PANEL, idioma);
  const empresa = tipo === 'empresa';
  const t = empresa ? { ...base, ...base.empresa } : base;
  const [modo, setModo] = useState<'entrar' | 'registro'>(modoInicial);
  const b = useBorrador({
    formulario: `panel-${modo}`,
    inicial: INICIAL,
    almacen: almacenNavegador,
    sensibles: ['clave'],
  });
  const [error, setError] = useState<{ mensaje: string; campo?: string; codigo?: unknown } | null>(
    null,
  );
  // C-REVISA-TUS-DATOS: al crear la cuenta hay dos pasos, el formulario y «Revisa tus datos». La
  // cuenta solo se crea desde el segundo, con el toque en «Crear mi cuenta».
  const [paso, setPaso] = useState<'formulario' | 'revisar'>('formulario');
  const [enfocar, setEnfocar] = useState<CasillaRegistro | null>(null);
  const [fallos, setFallos] = useState<FalloCasilla[]>([]);
  const [enviando, setEnviando] = useState(false);
  // Casilla de aceptación de los términos al crear la cuenta (pedido de Richard, 27 oct 2026).
  const [acepto, setAcepto] = useState(false);
  const [turnstileSitio, setTurnstileSitio] = useState('');
  const v = b.valores;
  const r = textosRevisar(idioma);
  // Escudo anti-robots (F5): la clave pública la publica el servidor; vacía = apagado.
  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ turnstileSitio?: string }>('GET', '/datos/publico')
      .then((p) => {
        if (vivo) setTurnstileSitio(p.turnstileSitio ?? '');
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);

  /** Si falla, lo escrito se queda en pantalla; el error de una casilla se ve a su lado. */
  function alFallar(x: unknown) {
    // C-MIS-COMERCIOS: un código de Gerente que no vale también vuelve a su casilla.
    if (
      x instanceof ErrorApi &&
      x.campo &&
      (CASILLAS.some((c) => c === x.campo) || x.campo === 'invitacion')
    )
      setPaso('formulario');
    setError(
      x instanceof ErrorApi
        ? { mensaje: x.message, campo: x.campo, codigo: x.datos?.codigo }
        : { mensaje: String(x) },
    );
  }

  /**
   * C-MENSAJES-ACCESO (24 nov 2026): el botón que acompaña al error. Correo sin cuenta → «Crear
   * cuenta» con el correo puesto; contraseña mala o cuenta pausada → «¿Olvidaste tu contraseña?»;
   * al crear con un correo que ya tiene cuenta → «Entrar».
   */
  const accion = accionDeError(error?.codigo, modo);
  function hacerAccion() {
    if (accion === 'olvide') {
      ir('/forgot-password?desde=panel');
      return;
    }
    if (!accion) return;
    const correo = v.correo;
    setError(null);
    setFallos([]);
    setPaso('formulario');
    setModo(accion === 'crear' ? 'registro' : 'entrar');
    setCorreoQueSigue(correo);
  }
  const [correoQueSigue, setCorreoQueSigue] = useState(correoInicial ?? '');
  useEffect(() => {
    if (!correoQueSigue) return;
    if (!b.valores.correo || correoQueSigue === correoInicial) b.cambiar('correo', correoQueSigue);
    setCorreoQueSigue('');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando cambia de modo
  }, [modo, correoQueSigue]);

  /** El formulario: al entrar, entra; al crear la cuenta, solo lleva a «Revisa tus datos». */
  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (modo === 'registro') {
      continuar();
      return;
    }
    if (!pareceCorreo(v.correo)) {
      setError({ mensaje: t.correoInvalido, campo: 'correo' });
      return;
    }
    setEnviando(true);
    try {
      const sesion = await api.entrar({ correo: v.correo, clave: v.clave });
      await b.limpiar();
      alEntrar(sesion.usuario);
    } catch (x) {
      alFallar(x);
    } finally {
      // C-MENSAJES-ACCESO: el pase del escudo sirve una sola vez; se pide otro ya.
      reiniciarTurnstile();
      setEnviando(false);
    }
  }

  /** C-REVISA-TUS-DATOS: valida cada casilla y abre «Revisa tus datos». NUNCA crea la cuenta. */
  function continuar() {
    const malos = validarRegistro(v, idioma, CASILLAS);
    setFallos(malos);
    if (malos.length) return;
    if (!acepto) {
      setError({ mensaje: t.faltaAceptar });
      return;
    }
    setEnfocar(null);
    setPaso('revisar');
  }

  /** «Editar» en la revisión: de vuelta al formulario, con lo escrito y esa casilla abierta. */
  function editar(campo: CasillaRegistro | null) {
    setError(null);
    setEnfocar(campo);
    setPaso('formulario');
  }

  /**
   * Crea la cuenta. La llama SOLO el botón «Crear mi cuenta» de «Revisa tus datos» (candado
   * C-REVISA-TUS-DATOS): ni la tecla Enter, ni la última casilla, ni un efecto.
   */
  async function crearCuenta() {
    setError(null);
    setEnviando(true);
    try {
      const sesion = await api.registro({
        nombre: v.nombre.trim(),
        correo: correoLimpio(v.correo),
        clave: v.clave,
        telefono: v.telefono || undefined,
        ...(v.telefono && v.paisTelefono ? { paisTelefono: v.paisTelefono } : {}),
        // La empresa de logística es una cuenta de cliente que crea su empresa en el panel.
        rol: empresa ? 'cliente' : 'restaurante',
        // El servidor sabe español e inglés: la cuenta en chino se guarda en inglés.
        idioma: idiomaBase(idioma),
        // C-MIS-COMERCIOS: con el código de su Gerente de Zona, el comercio entra a su equipo.
        ...(!empresa && v.invitacion.trim() ? { invitacion: v.invitacion.trim() } : {}),
        // C-SMS-CONSENTIMIENTO: la casilla de SMS, aparte y sin marcar.
        smsConsentimiento: v.sms,
        canal: 'web',
        // C-REGISTRO-TODO-EL-PAIS: la cuenta se crea SIEMPRE, su ciudad tenga servicio o no.
        ...(lugarDeBorrador(v.lugar) ? { lugar: lugarDeBorrador(v.lugar) } : {}),
      });
      await b.limpiar();
      alEntrar(sesion.usuario);
    } catch (x) {
      alFallar(x);
    } finally {
      // C-MENSAJES-ACCESO: el pase del escudo sirve una sola vez; se pide otro ya.
      reiniciarTurnstile();
      setEnviando(false);
    }
  }

  const errorDe = (campo: CasillaRegistro) =>
    fallos.find((f) => f.campo === campo)?.mensaje ??
    (error?.campo === campo ? error.mensaje : undefined);
  // El error de una casilla se va en cuanto la persona la corrige.
  const cambiar = (
    campo: 'nombre' | 'correo' | 'telefono' | 'clave' | 'lugar' | 'invitacion',
    valor: string,
  ) => {
    b.cambiar(campo, valor);
    setError((x) => (x?.campo === campo ? null : x));
    setFallos((f) => f.filter((x) => x.campo !== campo));
  };
  const revisar = modo === 'registro' && paso === 'revisar';
  // Es la cuenta de un negocio: se pregunta dónde está el negocio (el mismo catálogo del país).
  const etiquetaLugar = enIdiomaFlex(
    { es: 'Ciudad de tu negocio', en: 'Your business’s city', zh: '企业所在城市' },
    idioma,
  );

  return (
    <main className="acceso">
      <h1>{modo === 'entrar' ? t.tituloEntrar : t.registrarse}</h1>
      {b.recuperado && (
        <p className="aviso-borrador">
          {t.recuperado}{' '}
          <button type="button" className="enlace" onClick={() => void b.empezarDeNuevo()}>
            {t.empezarDeNuevo}
          </button>
        </p>
      )}
      {revisar ? (
        <RevisaTusDatos
          idioma={idioma}
          correo={v.correo}
          filas={filasParaRevisar(v, idioma, CASILLAS)}
          enviando={enviando}
          error={error && !error.campo ? error.mensaje : null}
          alEditar={editar}
          alEditarDatos={() => editar(null)}
          alCrear={() => void crearCuenta()}
          aceptarCorreo={(x) => cambiar('correo', x)}
        >
          <Turnstile sitio={turnstileSitio} idioma={idioma} />
        </RevisaTusDatos>
      ) : (
        <form onSubmit={enviar} noValidate>
          {modo === 'registro' && (
            <Campo
              etiqueta={t.nombre}
              valor={v.nombre}
              cambiar={(x) => cambiar('nombre', x)}
              casilla="nombreCompleto"
              idioma={idioma}
              enfocar={enfocar === 'nombre'}
              placeholder={t.nombre}
              error={errorDe('nombre')}
            />
          )}
          {modo === 'registro' && (
            <SelectorLugar
              valor={lugarDeBorrador(v.lugar)}
              alElegir={(l) => cambiar('lugar', JSON.stringify(l))}
              otroPais={v.lugar === LUGAR_OTRO_PAIS}
              alElegirOtroPais={() => cambiar('lugar', LUGAR_OTRO_PAIS)}
              idioma={idioma}
              paisSugerido={v.paisTelefono}
              etiqueta={etiquetaLugar}
              error={errorDe('lugar')}
            />
          )}
          <Campo
            etiqueta={t.correo}
            tipo="email"
            casilla="correo"
            // C-SESION-SOBREVIVE-ACTUALIZACION: al entrar, el navegador la toma como la cuenta de la
            // clave guardada (la misma que rellenan las apps por divoox.com).
            autoComplete={modo === 'entrar' ? 'username' : 'email'}
            idioma={idioma}
            valor={v.correo}
            cambiar={(x) => cambiar('correo', x)}
            enfocar={modo === 'registro' && enfocar === 'correo'}
            placeholder={correoEjemplo(idiomaBase(idioma))}
            error={errorDe('correo')}
            sugerencia={modo === 'registro'}
          />
          {modo === 'registro' && (
            <PaisTelefono
              pais={v.paisTelefono}
              alCambiar={(x) => b.cambiar('paisTelefono', x)}
              idioma={idioma}
            />
          )}
          {modo === 'registro' && (
            <Campo
              etiqueta={t.telefono}
              tipo="tel"
              valor={v.telefono}
              // Solo números (y el + del país): las letras no entran.
              cambiar={(x) => cambiar('telefono', soloNumerosTelefono(x))}
              casilla="celular"
              idioma={idioma}
              pais={v.paisTelefono}
              enfocar={enfocar === 'telefono'}
              placeholder={datosPais(v.paisTelefono)?.ejemploCelular ?? t.telefono}
              error={errorDe('telefono')}
            />
          )}
          {modo === 'registro' && !empresa && (
            <Campo
              etiqueta={t.codigoGerente}
              valor={v.invitacion}
              cambiar={(x) => cambiar('invitacion', x.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              idioma={idioma}
              placeholder={t.codigoGerenteAyuda}
              error={error?.campo === 'invitacion' ? error.mensaje : undefined}
            />
          )}
          <CampoClave
            etiqueta={t.clave}
            valor={v.clave}
            cambiar={(x) => cambiar('clave', x)}
            textoVer={t.verClave}
            textoOcultar={t.ocultarClave}
            autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
            error={errorDe('clave')}
          />
          {error && !error.campo && (
            <p className="error-general" role="alert">
              {error.mensaje}
            </p>
          )}
          {/* C-SIN-EXITO-FALSO: junto al botón, qué casillas faltan. */}
          {modo === 'registro' && fallos.length ? (
            <p className="error-general" role="alert" data-testid="registro-revisar-casillas">
              {resumenFallos(fallos, idioma)}
            </p>
          ) : null}
          {modo === 'registro' && (
            <label className="nota-legal casilla-acepto">
              <input
                type="checkbox"
                checked={acepto}
                onChange={(x) => setAcepto(x.target.checked)}
              />{' '}
              {t.aceptas}{' '}
              <a href="/terms" target="_blank" rel="noopener noreferrer">
                {t.terminos}
              </a>
              {empresa ? (
                ' '
              ) : (
                <>
                  ,{' '}
                  <a href="/restaurant-terms" target="_blank" rel="noopener noreferrer">
                    {t.terminosRestaurantes}
                  </a>{' '}
                </>
              )}
              {t.yLa}{' '}
              <a href="/privacy" target="_blank" rel="noopener noreferrer">
                {t.privacidad}
              </a>
              .
            </label>
          )}
          {modo === 'registro' && (
            <CasillaSms idioma={idioma} marcada={v.sms} cambiar={(x) => b.cambiar('sms', x)} />
          )}
          {/* En el registro, el escudo va en «Revisa tus datos», donde se crea la cuenta. */}
          {modo === 'entrar' && <Turnstile sitio={turnstileSitio} idioma={idioma} />}
          {/* C-REVISA-TUS-DATOS: al crear la cuenta, el botón lleva a revisar; todavía no la crea. */}
          <button
            type="submit"
            className="boton ancho"
            disabled={enviando}
            data-testid={modo === 'registro' ? 'registro-continuar' : undefined}
          >
            {enviando ? t.enviando : modo === 'entrar' ? t.entrar : r.continuar}
          </button>
          {accion ? (
            <button
              type="button"
              className="boton secundario ancho"
              data-testid={`accion-${accion}`}
              onClick={hacerAccion}
            >
              {textoAccionAcceso(accion, idioma)}
            </button>
          ) : null}
        </form>
      )}
      <button
        type="button"
        className="enlace"
        onClick={() => {
          setError(null);
          setFallos([]);
          setPaso('formulario');
          setModo(modo === 'entrar' ? 'registro' : 'entrar');
        }}
      >
        {modo === 'entrar' ? t.noTengo : t.yaTengo}
      </button>
      {modo === 'entrar' && (
        <button type="button" className="enlace" onClick={() => ir('/forgot-password?desde=panel')}>
          {t.olvide}
        </button>
      )}
      {/* C-AYUDA-A-LA-VISTA: soporte sin tener que iniciar sesión. */}
      <a
        className="enlace"
        href={enIdiomaDireccion('/support', idiomaBase(idioma))}
        data-testid="acceso-ayuda"
      >
        {enIdiomaFlex({ es: '¿Necesitas ayuda?', en: 'Need help?', zh: '需要帮助？' }, idioma)}
      </a>
    </main>
  );
}
