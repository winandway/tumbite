import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { VisorPaginas } from './PaginaEnApp';
import { paseTurnstile } from './Turnstile';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  type Api,
  type Idioma,
  type Rol,
  type Usuario,
  borrarBorradoresDe,
  confirmarSesionConReintentos,
  cierreUnico,
  type MotivoCierre,
  crearApi,
  esIdioma,
  rutaFotoTamano,
  type TamanoFoto,
} from '@tumbite/compartido';
import { URL_SERVIDOR } from './servidor';
import { cierraPorSesionTerminada } from './sesionBorrado';
import { almacenTelefono } from './almacen';
import { llavero } from './llavero';
import {
  LLAVE_TOKEN,
  borrarSesionGuardada,
  guardarPersona,
  guardarSesion,
  leerSesionGuardada,
  olvidarUltimoCorreo,
  planDeArranque,
  recordarUltimoCorreo,
} from './sesionGuardada';
import { idAparato, prepararAparato } from './aparato';
import {
  darDeBajaAvisos,
  type EstadoAvisosCelular,
  useAvisosCelular,
  useAvisosWebSilencioso,
  usePanicoVisto,
} from './avisos';
import { LLAVE_MARCA, guardarLocal } from '@tumbite/compartido/src/avisosWeb';

/** El token guardado en el teléfono (para tareas en segundo plano que corren sin la pantalla). */
export async function leerTokenGuardado(): Promise<string | null> {
  try {
    return (await llavero.leer(LLAVE_TOKEN)) ?? null;
  } catch {
    return null;
  }
}
/**
 * C-SESION-ILEGIBLE-NO-APAGA (25 dic 2026): «no hay sesión» y «no se pudo leer el llavero» no son lo
 * mismo. Un fallo pasajero del llavero (Keystore) no puede leerse como «cerró sesión».
 */
export async function leerTokenConEstado(): Promise<{ token: string | null; ilegible: boolean }> {
  try {
    return { token: (await llavero.leer(LLAVE_TOKEN)) ?? null, ilegible: false };
  } catch {
    return { token: null, ilegible: true };
  }
}
const LLAVE_IDIOMA = 'tumbite.idioma';
// En la web, la app habla con el sitio que la sirvió (pruebas con pruebas, producción con
// producción); en el celular, con la dirección fijada al construir (C-ENTORNOS-SEPARADOS).
// Vive en su propio archivo sin dependencias (C-FRANJA-SOLO-EN-PRUEBAS): aquí, dentro de un
// círculo de importaciones, otros archivos la leían antes de que tuviera valor.
export { URL_SERVIDOR };

type Sesion = {
  cargando: boolean;
  /**
   * C-SESION-CON-LIMITE: la sesión guardada no se pudo confirmar (tiempo vencido, sin conexión o
   * fallo del servidor). NO cuenta como abierta: no hay usuario ni llave en la API, así que nada
   * protegido funciona; la sesión guardada se conserva para «Reintentar».
   */
  sinConfirmar: 'tiempo' | 'red' | 'servidor' | null;
  /** `silencioso`: reintento automático, sin pasar por la pantalla de carga (no parpadea). */
  reintentarSesion: (silencioso?: boolean) => Promise<void>;
  usarOtraCuenta: () => void;
  usuario: Usuario | null;
  api: Api;
  idioma: Idioma;
  cambiarIdioma: (i: Idioma) => void;
  alEntrar: (token: string, u: Usuario) => Promise<void>;
  salir: () => Promise<void>;
  rolesPermitidos: Rol[];
  /** C-PERMISOS-EXPLICADOS: la app todavía no explicó para qué pide los permisos a esta cuenta. */
  permisosPorExplicar: boolean;
  /** C-SESION-TERMINADA: la sesión venció o la cerraron en otro lado; la pantalla de entrar lo dice. */
  sesionTerminada: boolean;
  /** C-SESION-OTRO-TELEFONO: por qué la cerró el servidor (p. ej. entró en otro teléfono), si lo dijo. */
  motivoCierre: MotivoCierre | null;
  aceptarPermisos: () => void;
  /**
   * C-AVISOS-PARA-TODOS: el permiso de avisos de este teléfono (concedido, negado o sin preguntar) y
   * el botón que lo activa. Lo usan el aviso «Activa los avisos» y la hoja de Driver al conectarse.
   */
  avisos: EstadoAvisosCelular;
  /**
   * C-BORRAR-SIN-CARRERA: la app está borrando la cuenta (true antes de pedirlo; false si falló). Un
   * «sesión terminada» de esa llave mientras tanto es el efecto del borrado, no cierra la sesión.
   */
  borrandoCuenta: (si: boolean) => void;
};

const Contexto = createContext<Sesion | null>(null);

/** El inglés es el principal: español solo si el teléfono está en español (hasta que la persona elija). */
function idiomaDelTelefono(): Idioma {
  try {
    const local = Intl.DateTimeFormat().resolvedOptions().locale ?? '';
    return local.toLowerCase().startsWith('es') ? 'es' : 'en';
  } catch {
    return 'en';
  }
}

/** Versión de la app instalada (app.json → version), para la cabecera x-tumbite-app. */
export function versionApp(): string {
  return Constants.expoConfig?.version ?? '0.0.0';
}

export function SesionProvider({
  roles,
  children,
  explicarPermisos = false,
  visorSoloLaPagina = false,
}: {
  roles: Rol[];
  children: ReactNode;
  /**
   * C-IPHONE-SOLO-VIAJES: la app pide que el visor de páginas muestre solo la página abierta (los
   * términos, la privacidad, la configuración sin menú) y que cualquier otro enlace salga afuera.
   */
  visorSoloLaPagina?: boolean;
  /**
   * C-PERMISOS-EXPLICADOS: la app muestra primero para qué pide los permisos. `true` (Driver): la
   * primera vez de cada cuenta. `'avisos'` (clientes y Merchant, C-AVISOS-PARA-TODOS): solo si el
   * permiso de avisos nunca se preguntó en este teléfono (a quien ya lo dio no se le muestra).
   */
  explicarPermisos?: boolean | 'avisos';
}) {
  const [token, setToken] = useState<string | null>(null);
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);
  const [sinConfirmar, setSinConfirmar] = useState<Sesion['sinConfirmar']>(null);
  const [idioma, setIdioma] = useState<Idioma>(idiomaDelTelefono);
  // C-SESION-TERMINADA: un 401 con sesión la cierra UNA vez, sin volver a llamar al servidor con la
  // llave vencida. Al quedar sin usuario, las pantallas con sondeos y la ubicación de fondo se
  // desmontan (Driver apaga su tarea al desmontar el inicio) y se ve la pantalla de entrar.
  const [sesionTerminada, setSesionTerminada] = useState(false);
  const [motivoDeCierre, setMotivoDeCierre] = useState<MotivoCierre | null>(null);
  // La API anota con qué llave le dijeron 401; si es la llave de ahora, se sale una sola vez (una
  // respuesta vieja, de antes de volver a entrar, no cierra la sesión nueva).
  const [llaveVencida, setLlaveVencida] = useState<string | null>(null);
  // Varios 401 a la vez (estado, ofertas, panel): se cierra UNA vez por llave.
  const terminarSesion = useMemo(
    () =>
      cierreUnico((tokenUsado: string, motivo?: MotivoCierre) => {
        setLlaveVencida(tokenUsado);
        setMotivoDeCierre(motivo ?? null);
        // La llave guardada (y su persona) se borra solo si es la que venció.
        void Promise.resolve(llavero.leer(LLAVE_TOKEN))
          .then((g) => (g === tokenUsado ? borrarSesionGuardada(llavero) : undefined))
          .catch(() => undefined);
      }),
    [],
  );
  // C-BORRAR-SIN-CARRERA: mientras se borra la cuenta, el 401 de una consulta en el aire no la saca.
  const [borrandoLaCuenta, setBorrandoLaCuenta] = useState(false);
  const borrandoCuenta = useCallback((si: boolean) => setBorrandoLaCuenta(si), []);
  if (cierraPorSesionTerminada({ llaveVencida, token, borrandoCuenta: borrandoLaCuenta })) {
    console.warn('sesión: el servidor dijo que terminó; se pide entrar otra vez');
    setLlaveVencida(null);
    setSesionTerminada(true);
    setToken(null);
    setUsuario(null);
  }

  const api = useMemo(
    () =>
      crearApi({
        base: URL_SERVIDOR,
        token: () => token,
        idioma: () => idioma,
        pase: paseTurnstile,
        // C-RASTRO: la plataforma (android, ios o web) viaja al final; el servidor la lee del alta.
        app: () => `${roles[0] ?? 'cliente'}/${versionApp()} ${Platform.OS}`,
        aparato: idAparato,
        alSesionTerminada: terminarSesion,
      }),
    [token, idioma, roles, terminarSesion],
  );

  // La llave con la que la app está abierta ahora (una confirmación que vuelve tarde, de una llave
  // que ya no es la de ahora porque la persona salió o entró con otra cuenta, no toca nada).
  const tokenActual = useRef<string | null>(null);
  useEffect(() => {
    tokenActual.current = token;
  }, [token]);

  // Confirma con el servidor la sesión guardada, con tiempo máximo (C-SESION-CON-LIMITE). Antes no
  // había límite: si el servidor no contestaba, la app quedaba para siempre en la pantalla de carga.
  // C-SESION-SOBREVIVE-ACTUALIZACION (21 dic 2026): con `abierta`, la app ya abrió con la sesión
  // guardada (como Uber y DoorDash) y esto corre por detrás: si el servidor tarda o está ocupado
  // (justo después de una actualización abren todos a la vez), la sesión sigue abierta; solo un
  // «sesión terminada» la cierra.
  const confirmar = useCallback(
    async (guardado: string, abierta = false) => {
      const r = await confirmarSesionConReintentos(() =>
        crearApi({ base: URL_SERVIDOR, token: () => guardado }).yo(),
      );
      // Mientras tanto la persona salió o entró con otra cuenta: esta respuesta ya no cuenta.
      if (abierta && tokenActual.current !== guardado) return;
      if (r.estado === 'valida') {
        // Una sesión de otro papel (p. ej. un restaurante en la app del cliente) no se abre.
        if (!roles.includes(r.usuario.rol)) {
          await borrarSesionGuardada(llavero);
          setSinConfirmar(null);
          if (abierta) {
            setToken(null);
            setUsuario(null);
          }
          return;
        }
        setToken(guardado);
        setUsuario(r.usuario);
        setSinConfirmar(null);
        await guardarPersona(llavero, r.usuario);
      } else if (r.estado === 'invalida') {
        // El servidor la rechazó: se borra y se pide entrar (antes se quedaba guardada).
        // C-SESION-OTRO-TELEFONO (16 dic 2026): y la pantalla de entrar dice por qué. Antes, si la
        // sesión se cerraba con la app cerrada (p. ej. el conductor entró en otro teléfono), al
        // abrirla solo se veía «Entrar», sin ninguna explicación.
        console.warn('sesión: el servidor ya no la acepta', r.motivo ?? 'sin motivo');
        await borrarSesionGuardada(llavero);
        setMotivoDeCierre(r.motivo ?? null);
        setSesionTerminada(true);
        setSinConfirmar(null);
        if (abierta) {
          setToken(null);
          setUsuario(null);
        }
      } else if (abierta) {
        // Abierta con lo guardado: sigue abierta. Las pantallas reintentan solas lo suyo y un
        // «sesión terminada» de cualquier petición la cierra (C-SESION-TERMINADA).
        console.warn('sesión: no se pudo confirmar por ahora; sigue abierta', r.motivo);
      } else {
        console.warn('sesión: no se pudo confirmar', r.motivo);
        setSinConfirmar(r.motivo);
      }
    },
    // Los papeles permitidos de cada app no cambian.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // C-CUPON-DIVOOX: la huella del aparato se prepara al abrir (las peticiones la llevan en cuanto está).
  useEffect(() => {
    void prepararAparato();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const i = await almacenTelefono.leer(LLAVE_IDIOMA);
        if (esIdioma(i)) setIdioma(i);
        // C-SESION-SOBREVIVE-ACTUALIZACION: con la persona guardada, la app abre ya y confirma por
        // detrás; sin ella (la guardó una versión anterior), confirma primero, como antes.
        const plan = planDeArranque(await leerSesionGuardada(llavero), roles);
        if (plan.tipo === 'abrir') {
          tokenActual.current = plan.token;
          setToken(plan.token);
          setUsuario(plan.usuario);
          setCargando(false);
          void confirmar(plan.token, true).catch((e: unknown) =>
            console.warn('sesión: confirmación por detrás', e),
          );
        } else if (plan.tipo === 'confirmar') await confirmar(plan.token);
      } catch (e) {
        console.error('sesión: no se pudo arrancar; se muestra la pantalla de entrar', e);
      } finally {
        setCargando(false);
      }
    })();
    // Solo al abrir la app: los papeles permitidos de cada app no cambian.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmar]);

  const reintentarSesion = useCallback(
    async (silencioso = false) => {
      if (!silencioso) setCargando(true);
      try {
        const guardada = await leerSesionGuardada(llavero);
        if (guardada) await confirmar(guardada.token);
        else setSinConfirmar(null);
      } finally {
        if (!silencioso) setCargando(false);
      }
    },
    [confirmar],
  );

  // Entrar con otra cuenta: se muestra la pantalla de entrar; la sesión guardada se reemplaza al entrar.
  const usarOtraCuenta = useCallback(() => setSinConfirmar(null), []);

  const alEntrar = useCallback(async (t: string, u: Usuario) => {
    setSesionTerminada(false);
    setMotivoDeCierre(null);
    // C-AVISOS-WEB: sesión nueva = la suscripción del navegador se vuelve a mandar con ella.
    if (Platform.OS === 'web') guardarLocal(LLAVE_MARCA, null);
    tokenActual.current = t;
    setToken(t);
    // C-SESION-SOBREVIVE-ACTUALIZACION: la llave con su persona (la próxima vez abre al instante) y
    // el correo, por si algún día hay que volver a entrar.
    await guardarSesion(llavero, t, u);
    void recordarUltimoCorreo(almacenTelefono, u.correo);
    setUsuario(u);
  }, []);

  const salir = useCallback(async () => {
    await darDeBajaAvisos(api);
    try {
      await api.salir();
    } catch (e) {
      console.warn('salir: el servidor no respondió, se sale igual', e);
    }
    const id = usuario?.id;
    // Una confirmación que vuelva tarde ya no abre esta sesión.
    tokenActual.current = null;
    setToken(null);
    await borrarSesionGuardada(llavero);
    // Al borrar la cuenta, el teléfono también olvida su correo (al salir, lo conserva).
    if (borrandoLaCuenta) await olvidarUltimoCorreo(almacenTelefono);
    if (id) await borrarBorradoresDe(almacenTelefono, id);
    setUsuario(null);
    // La cuenta borrada ya salió: la próxima sesión vuelve a cerrarse sola si vence.
    setBorrandoLaCuenta(false);
  }, [api, usuario, borrandoLaCuenta]);

  // C-PERMISOS-EXPLICADOS (31 oct 2026, como DoorDash): con `explicarPermisos`, la ventana del
  // sistema para los avisos sale después de la pantalla que explica para qué son.
  const llavePermisos = usuario ? `divoox.permisos.${usuario.id}` : '';
  // Lo leído del teléfono para cada cuenta (llave → visto); sin leer todavía = undefined.
  const [permisosLeidos, setPermisosLeidos] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!llavePermisos) return;
    let vivo = true;
    void Promise.resolve(almacenTelefono.leer(llavePermisos))
      .then((v) => v === '1')
      .catch(() => true)
      .then((visto) => {
        if (vivo) setPermisosLeidos((x) => ({ ...x, [llavePermisos]: visto }));
      });
    return () => {
      vivo = false;
    };
  }, [llavePermisos]);
  const permisosVistos = llavePermisos
    ? new Map(Object.entries(permisosLeidos)).get(llavePermisos)
    : undefined;
  const aceptarPermisos = useCallback(() => {
    if (!llavePermisos) return;
    setPermisosLeidos((x) => ({ ...x, [llavePermisos]: true }));
    void almacenTelefono.guardar(llavePermisos, '1');
  }, [llavePermisos]);
  const avisos = useAvisosCelular(
    api,
    usuario,
    !explicarPermisos || permisosVistos === true,
    idioma,
  );
  const permisosPorExplicar = Boolean(
    explicarPermisos &&
    usuario &&
    permisosVistos === false &&
    (explicarPermisos !== 'avisos' || avisos.permiso?.estado === 'sin_preguntar'),
  );
  // C-PANICO-INSISTE: abrir un aviso de pánico lo marca visto (deja de repetirse).
  usePanicoVisto(api, usuario);
  // C-AVISOS-WEB: en la versión web, renueva la suscripción si el permiso ya estaba dado.
  useAvisosWebSilencioso(api, usuario);

  const cambiarIdioma = useCallback(
    (i: Idioma) => {
      setIdioma(i);
      void almacenTelefono.guardar(LLAVE_IDIOMA, i);
      // F16: el idioma elegido también vive en la cuenta (los avisos y correos salen en ese idioma).
      if (token)
        void api.pedir('PUT', '/datos/cuentas/idioma', { idioma: i }).catch(() => undefined);
    },
    [api, token],
  );

  const valor: Sesion = {
    cargando,
    sinConfirmar,
    reintentarSesion,
    usarOtraCuenta,
    usuario,
    api,
    idioma,
    cambiarIdioma,
    alEntrar,
    salir,
    rolesPermitidos: roles,
    permisosPorExplicar,
    aceptarPermisos,
    avisos,
    sesionTerminada,
    motivoCierre: motivoDeCierre,
    borrandoCuenta,
  };
  return (
    <Contexto.Provider value={valor}>
      {children}
      <VisorPaginas idioma={idioma} soloLaPagina={visorSoloLaPagina} />
    </Contexto.Provider>
  );
}

/** La sesión si hay una (las piezas sueltas, como `Campo`, también se usan fuera de ella). */
export function useSesionOpcional(): Sesion | null {
  return useContext(Contexto);
}

export function useSesion(): Sesion {
  const s = useContext(Contexto);
  if (!s) throw new Error('useSesion fuera de SesionProvider');
  return s;
}

/**
 * Las fotos se guardan con su ruta («/media/fotos/…»); la app necesita la dirección completa.
 * C-FOTOS-LIVIANAS (NXT-7): cada pantalla pide su tamaño (miniatura en las listas, tarjeta en las
 * tarjetas, completa en la ficha); una foto vieja sin tamaños llega completa igual.
 */
export function urlFoto(
  ruta: string | null | undefined,
  tam: TamanoFoto = 'completa',
): string | null {
  if (!ruta) return null;
  return ruta.startsWith('/') ? `${URL_SERVIDOR}${rutaFotoTamano(ruta, tam)}` : null;
}
