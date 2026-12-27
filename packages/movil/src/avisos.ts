import { capacidadesExtra } from './capacidadesExtra';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import type { NotificationResponse } from 'expo-notifications';
import {
  CANAL_AVISOS,
  CANAL_OFERTAS,
  CAPACIDAD_TIMBRE_BIENVENIDA,
  canalOfertas,
  capacidadesDeCanales,
  canalPedidos,
  type Api,
  type Usuario,
} from '@tumbite/compartido';
import {
  darDeBajaAvisosWeb,
  entornoActual,
  escucharToqueAvisoWeb,
  estadoAvisosWeb,
  suscribirAvisosWeb,
} from '@tumbite/compartido/src/avisosWeb';
import { cuandoEsteActiva } from './primerPlano';
import { almacenTelefono } from './almacen';
import {
  SIN_REGISTRO,
  accionActivar,
  debeContarPermiso,
  debePreguntarSolo,
  debeRegistrar,
  firmaPermiso,
  leerPermiso,
  registroDeCuenta,
  type PermisoAvisos,
  type UltimoRegistro,
} from './avisosPermisoLogica';

/**
 * C-AVISOS-WEB (13 nov 2026) — todos los países: la llave pública VAPID de la versión web, como
 * variable pública de compilación. Si falta, la app la pide al servidor; sin llave en ninguno de los
 * dos, los avisos web quedan apagados sin errores.
 */
export const LLAVE_VAPID_COMPILADA = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY || undefined;

/**
 * C-AVISOS-WEB: si el permiso ya estaba dado, la suscripción del navegador se renueva sola al abrir
 * sesión (sin ventanas). Solo escribe en el servidor si es nueva para esta cuenta.
 */
export function useAvisosWebSilencioso(api: Api, usuario: Usuario | null) {
  useEffect(() => {
    if (Platform.OS !== 'web' || !usuario) return;
    if (estadoAvisosWeb(entornoActual()) !== 'permitido') return;
    void suscribirAvisosWeb(api, usuario.id, LLAVE_VAPID_COMPILADA).catch((err: unknown) =>
      console.warn('avisos web: no se pudo renovar la suscripción', err),
    );
  }, [api, usuario]);
}

/**
 * Avisos al celular: pide permiso y registra el token del teléfono en el servidor.
 * Necesita el proyecto de EAS de la empresa (pendiente de Richard): sin él, no hace nada
 * y lo dice en consola. Las librerías se cargan tarde para que la app arranque igual sin ellas.
 */
/** Al cerrar sesión: el teléfono deja de recibir los avisos de esa cuenta. */
export async function darDeBajaAvisos(api: Api) {
  try {
    // C-AVISOS-WEB: en la versión web, se borra la suscripción del navegador.
    if (Platform.OS === 'web') return await darDeBajaAvisosWeb(api);
    const Notifications = await import('expo-notifications');
    const Constants = (await import('expo-constants')).default;
    const proyecto = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!proyecto) return;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: proyecto });
    await api.pedir('DELETE', '/datos/cuentas/dispositivo', { token, plataforma: Platform.OS });
  } catch (e) {
    console.warn('avisos: no se pudo dar de baja el teléfono', e);
  }
}

/** Lo que las apps saben de los avisos al celular (C-AVISOS-PARA-TODOS). */
export type EstadoAvisosCelular = {
  /** null: todavía no se leyó (o es la web, que tiene su propia tarjeta). */
  permiso: PermisoAvisos | null;
  /**
   * El botón «Activar avisos»: muestra la ventana del sistema si aún se puede preguntar; si no, abre
   * los ajustes del celular. Al volver de los ajustes, la vuelta a primer plano registra el token.
   */
  activar: () => Promise<void>;
};

/**
 * Por qué se revisa: `abrir` (al montar o al terminar la pantalla que explica: la ventana del sistema
 * puede salir sola si nunca se preguntó), `volver` (vuelta a primer plano: SOLO lee y registra, nunca
 * abre la ventana, C-UBICACION-SIN-BUCLE) y `tocar` (la persona tocó «Activar avisos»).
 */
type ModoRevision = 'abrir' | 'volver' | 'tocar';

/** C-AVISOS-PARA-TODOS: lo último que se le dijo al servidor del permiso, por cuenta. */
const llavePermisoContado = (usuarioId: string) => `divoox.avisos.permiso.${usuarioId}`;

/**
 * Avisos al celular: crea los canales, lee el permiso, lo pide si toca y registra el token del
 * teléfono en el servidor. C-AVISOS-PARA-TODOS (6 dic 2026): corre al abrir y CADA vez que la app
 * vuelve a primer plano (así se registra apenas la persona activa el permiso en los ajustes, y un
 * registro que falló se reintenta), con el freno de `debeRegistrar` para no gastar escrituras.
 *
 * `preguntar` en false: no muestra la ventana del sistema todavía (la app primero explica para qué
 * los quiere, C-PERMISOS-EXPLICADOS); si el permiso ya estaba dado, se registra igual.
 */
export function useAvisosCelular(
  api: Api,
  usuario: Usuario | null,
  preguntar = true,
  /** C-AVISOS-IDIOMA: el idioma de la app (el elegido o el del teléfono); al cambiar, se vuelve a registrar. */
  idioma?: 'es' | 'en',
): EstadoAvisosCelular {
  // Con su cuenta: al cambiar de cuenta (o salir), lo leído de la anterior no vale.
  const [leido, setLeido] = useState<{ uid: string; p: PermisoAvisos } | null>(null);
  const permiso = usuario && Platform.OS !== 'web' && leido?.uid === usuario.id ? leido.p : null;
  // Lo último registrado bien desde este teléfono (por cuenta: al cambiar de cuenta, de cero).
  const registro = useRef<UltimoRegistro & { usuarioId: string | null }>({
    ...SIN_REGISTRO,
    usuarioId: null,
  });
  // Una revisión a la vez: la siguiente espera a que termine la anterior (no se pierde la que pregunta).
  const enCurso = useRef<Promise<void>>(Promise.resolve());
  const canalesListos = useRef(false);
  // La revisión del momento, para que el botón del aviso la use con los datos al día.
  const revisarRef = useRef<(modo: ModoRevision) => Promise<void>>(async () => undefined);

  useEffect(() => {
    // Revisor (6 dic 2026): al salir se olvida lo registrado (salir() dio de baja el token); si la
    // misma cuenta vuelve a entrar, se registra enseguida en vez de esperar el freno.
    registro.current = registroDeCuenta(registro.current, usuario?.id ?? null);
    if (!usuario || Platform.OS === 'web') return;
    let vivo = true;
    // C-PERMISOS-PRIMER-PLANO: la espera del primer plano se suelta al desmontar.
    let espera: ReturnType<typeof cuandoEsteActiva> | null = null;

    const revisar = (modo: ModoRevision) => {
      const turno = enCurso.current.then(() => revisarYa(modo));
      enCurso.current = turno;
      return turno;
    };
    const revisarYa = async (modo: ModoRevision) => {
      if (!vivo) return;
      try {
        const Notifications = await import('expo-notifications');
        const Device = await import('expo-device');
        const Constants = (await import('expo-constants')).default;
        const extra = Constants.expoConfig?.extra;
        // Android 13 o más: el canal tiene que existir ANTES de pedir el permiso para que salga la
        // ventana del sistema (guía de expo-notifications). Se crean siempre, una vez por apertura.
        const ofertas = canalOfertas(extra, Notifications.AndroidImportance.MAX);
        const canales = capacidadesDeCanales(extra, Platform.OS, {
          max: Notifications.AndroidImportance.MAX,
          normal: Notifications.AndroidImportance.DEFAULT,
        });
        if (Platform.OS === 'android' && !canalesListos.current) {
          await Notifications.setNotificationChannelAsync(
            CANAL_AVISOS,
            canalPedidos(extra, Notifications.AndroidImportance.MAX),
          );
          // C-OFERTA-SUENA-EN-BUCLE: la app que trae el tono largo de ofertas (Driver) crea su canal
          // propio y se lo dice al servidor; las que no lo traen siguen recibiendo por «pedidos».
          if (ofertas) await Notifications.setNotificationChannelAsync(CANAL_OFERTAS, ofertas);
          // C-CANALES-AVISOS: los canales propios de la app (pánico, dinero, pedido nuevo, llegó tu
          // conductor, lo común) con su sonido; el servidor solo los usa si la app se lo dice.
          for (const canal of canales.crear) {
            const { id, ...ajustes } = canal;
            await Notifications.setNotificationChannelAsync(id, ajustes);
          }
          canalesListos.current = true;
        }
        let leido = leerPermiso(await Notifications.getPermissionsAsync());
        if (
          (modo === 'tocar' && leido.estado !== 'concedido' && leido.puedePreguntar) ||
          (modo === 'abrir' && debePreguntarSolo(leido, preguntar))
        ) {
          // C-PERMISOS-PRIMER-PLANO: la pantalla del permiso solo con la app a la vista.
          espera = cuandoEsteActiva();
          if (!(await espera.lista) || !vivo) return;
          leido = leerPermiso(await Notifications.requestPermissionsAsync());
        }
        if (!vivo) return;
        setLeido({ uid: usuario.id, p: leido });
        void contarPermiso(api, usuario.id, leido);
        if (leido.estado !== 'concedido') return;
        const proyecto = extra?.eas?.projectId ?? Constants.easConfig?.projectId;
        if (!proyecto) {
          console.warn('avisos: falta el proyecto de EAS; los avisos al celular esperan.');
          return;
        }
        const capacidades = [
          ...(ofertas ? ['ofertas-bucle', CAPACIDAD_TIMBRE_BIENVENIDA] : []),
          ...canales.capacidades,
          ...capacidadesExtra(),
        ];
        // El freno va ANTES de pedir el token (cada pedido del token va a los servidores de Expo).
        const firma = `${idioma ?? ''}|${capacidades.join(',')}`;
        if (!debeRegistrar(registro.current, firma, Date.now())) return;
        const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: proyecto });
        if (!vivo) return;
        await api.pedir('POST', '/datos/cuentas/dispositivo', {
          token,
          plataforma: Platform.OS,
          ...(idioma ? { idioma } : {}),
          ...(capacidades.length ? { capacidades } : {}),
          // C-RASTREO-NO-SE-APAGA: marca y modelo, para medir las desconexiones por fabricante.
          ...(Device.manufacturer ? { fabricante: Device.manufacturer } : {}),
          ...(Device.modelName ? { modelo: Device.modelName } : {}),
        });
        registro.current = { exitoEn: Date.now(), firma, fallo: false, usuarioId: usuario.id };
      } catch (e) {
        // Nunca en silencio para siempre: queda marcado y se reintenta al volver a la app.
        registro.current = { ...registro.current, fallo: true };
        console.warn(
          'avisos: no se pudo registrar el teléfono; se reintenta al volver a la app',
          e,
        );
      }
    };
    revisarRef.current = revisar;
    void revisar('abrir');
    // C-AVISOS-PARA-TODOS: cada vuelta a primer plano revisa (permiso cambiado en los ajustes, token
    // que falló, token nuevo). Solo LEE el permiso: la ventana del sistema no sale desde aquí si ya
    // se respondió (C-PERMISOS-PRIMER-PLANO).
    const sub = AppState.addEventListener('change', (e) => {
      if (e === 'active') void revisar('volver');
    });
    return () => {
      vivo = false;
      sub.remove();
      espera?.cancelar();
      revisarRef.current = async () => undefined;
    };
  }, [api, usuario, preguntar, idioma]);

  const activar = useCallback(async () => {
    if (accionActivar(permiso) === 'ajustes') {
      // Ajustes de Divoox en el teléfono (Linking.openSettings, como C-ABRIR-AJUSTES).
      await Linking.openSettings().catch((e: unknown) =>
        console.warn('avisos: no se pudieron abrir los ajustes', e),
      );
      return;
    }
    await revisarRef.current('tocar');
  }, [permiso]);

  return { permiso, activar };
}

/**
 * C-AVISOS-PARA-TODOS: el servidor guarda el estado del permiso de cada cuenta y app, solo cuando
 * cambia (lo último dicho queda en el teléfono). Nunca frena nada.
 */
async function contarPermiso(api: Api, usuarioId: string, p: PermisoAvisos) {
  try {
    const llave = llavePermisoContado(usuarioId);
    const ultima = await almacenTelefono.leer(llave);
    if (!debeContarPermiso(ultima ?? null, p)) return;
    await api.pedir('POST', '/datos/cuentas/avisos-permiso', {
      estado: p.estado,
      puedePreguntar: p.puedePreguntar,
      plataforma: Platform.OS,
    });
    await almacenTelefono.guardar(llave, firmaPermiso(p));
  } catch (e) {
    console.warn('avisos: no se pudo guardar el estado del permiso', e);
  }
}

/** Los toques ya atendidos, por quien los atiende. Vive fuera de React: volver a montar no los repite. */
const atendidos = new Set<string>();

/**
 * Al tocar un aviso (con la app abierta, en segundo plano o cerrada): entrega sus datos para abrir
 * la pantalla que corresponde (por ejemplo, Flex abre «Mi ruta» en esa ruta). Fase 3 de Flex.
 *
 * C-AVISO-ARRANQUE-FRIO (26 dic 2026): el módulo guarda el último toque mientras viva el proceso, y dos
 * piezas lo leen (`quien`: la pantalla y el pánico). Cada una lo atiende UNA vez, aunque se vuelva a
 * montar, cambie de idioma o entre otra cuenta. No se borra del módulo a propósito: la que todavía no
 * está lista (`listo` en false, sin sesión) lo encuentra guardado cuando le toca.
 */
export function useToqueAviso(
  alTocar: (datos: Record<string, unknown>) => void,
  { quien = 'pantalla', listo = true }: { quien?: string; listo?: boolean } = {},
) {
  const alDia = useRef(alTocar);
  useEffect(() => {
    alDia.current = alTocar;
  }, [alTocar]);
  useEffect(() => {
    if (!listo) return;
    const entregar = (datos: Record<string, unknown>) => alDia.current(datos);
    // C-AVISOS-WEB: en la versión web, el toque llega del trabajador de avisos.
    if (Platform.OS === 'web') return escucharToqueAvisoWeb(entregar, quien);
    let vivo = true;
    let quitar: (() => void) | null = null;
    (async () => {
      try {
        const Notifications = await import('expo-notifications');
        if (!vivo) return;
        const atender = (r: NotificationResponse) => {
          const { date, request } = r.notification;
          // Con la fecha: «viaje sin iniciar» repite siempre el mismo identificador.
          const clave = `${quien}|${request.identifier}|${date}|${r.actionIdentifier}`;
          if (atendidos.has(clave)) return;
          atendidos.add(clave);
          entregar(request.content.data ?? {});
        };
        // Primero se escucha y después se lee el que abrió la app: no queda un instante sin oír.
        const sub = Notifications.addNotificationResponseReceivedListener(atender);
        quitar = () => sub.remove();
        const inicial = Notifications.getLastNotificationResponse();
        if (inicial) atender(inicial);
      } catch (e) {
        console.warn('avisos: no se pudo escuchar el toque de los avisos', e);
      }
    })();
    return () => {
      vivo = false;
      quitar?.();
    };
  }, [quien, listo]);
}

/**
 * C-PANICO-INSISTE: quien abre (toca) un aviso de pánico lo marca visto en el servidor, que deja de
 * repetirlo. Solo para avisos de pánico; los demás toques los atiende cada app.
 */
export function panicoDelToque(datos: Record<string, unknown>): string | null {
  return datos.tipo === 'panico' && typeof datos.panicoId === 'string' ? datos.panicoId : null;
}

export function usePanicoVisto(api: Api, usuario: Usuario | null) {
  const alTocar = useCallback(
    (datos: Record<string, unknown>) => {
      const id = panicoDelToque(datos);
      if (!id || !usuario) return;
      void api
        .pedir('POST', `/datos/panico/${encodeURIComponent(id)}/visto`, {})
        .catch((e: unknown) => console.warn('pánico: no se pudo marcar visto', e));
    },
    [api, usuario],
  );
  // Sin sesión todavía, el toque espera guardado.
  useToqueAviso(alTocar, { quien: 'panico', listo: Boolean(usuario) });
}
