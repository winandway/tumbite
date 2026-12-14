import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import {
  type Api,
  type AvisoGeneralConductor,
  type DestinoBotonAviso,
  type Idioma,
  destinoBotonAviso,
  formatearMonto,
  marcarCampanaVista,
} from '@tumbite/compartido';
import { DK, Icono, type NombreIcono, Text } from '@tumbite/movil';
import { textosGrandes } from './textos';

export type AvisoRep = {
  tipo: string;
  pedidoId: string | null;
  codigo: string | null;
  restaurante: string | null;
  detalle: string;
  centavos: number | null;
  /** C-MONEDA-RECORRIDO: la moneda del pedido de esa propina. */
  moneda?: string;
  en: string;
  /** C-CAMPANA-SE-VACIA: si ya lo vio (los servidores viejos no lo traen). */
  leido?: boolean;
  /** C-AVISOS-GENERALES: el aviso que manda Divoox a los conductores (título, texto, foto y botón). */
  general?: AvisoGeneralConductor;
};
export type RespuestaAvisosRep = { avisos: AvisoRep[]; pendientes: number; sinLeer?: number };

/**
 * La campana del repartidor: avisos reales de los últimos siete días, calculados al momento.
 * C-CAMPANA-SE-VACIA (23 nov 2026): abrirla deja el punto en cero y lo guarda en el servidor por
 * cuenta (una escritura como mucho). Lo nuevo lleva su punto rojo; lo leído queda apagado.
 */
export function Avisos({
  api,
  idioma,
  abrir,
  alBoton,
}: {
  api: Api;
  idioma: Idioma;
  /** C-AVISOS-GENERALES: el aviso general que se abre solo (el que tocó en el celular). */
  abrir?: string | null;
  /** Lo que hace el botón de un aviso general: abrir esa pantalla de Driver. */
  alBoton?: (destino: DestinoBotonAviso) => void;
}) {
  const t = textosGrandes(idioma).avisos;
  const [d, setD] = useState<RespuestaAvisosRep | null>(null);
  // C-AVISOS-GENERALES: el aviso general abierto (se ve entero, con su foto y su botón).
  const [abierto, setAbierto] = useState<string | null>(abrir ?? null);
  const [abiertos, setAbiertos] = useState<Set<string>>(() => new Set());
  // Abrirlo cuenta una vez («cuántos lo abrieron» del panel): una escritura por aviso y conductor.
  const yaMarcados = useRef(new Set<string>());
  const marcarAbierto = useCallback(
    (id: string) => {
      if (yaMarcados.current.has(id)) return;
      yaMarcados.current.add(id);
      setAbiertos((x) => new Set(x).add(id));
      void api
        .pedir('POST', `/datos/repartidor/avisos-generales/${encodeURIComponent(id)}/abierto`)
        .catch((x: unknown) => console.warn('aviso general: no se pudo marcar abierto', x));
    },
    [api],
  );
  useEffect(() => {
    let vivo = true;
    void api
      .pedir<RespuestaAvisosRep>('GET', '/datos/repartidor/avisos')
      .then((r) => {
        if (!vivo) return;
        setD(r);
        // El aviso tocado en el celular llega abierto: cuenta como abierto.
        if (abrir) marcarAbierto(abrir);
        // El gesto de abrir la campana: «visto hasta» el aviso más nuevo (nada si no había nada nuevo).
        void marcarCampanaVista(api, 'repartidor', r.avisos);
      })
      .catch((x: unknown) => console.warn('avisos', x));
    return () => {
      vivo = false;
    };
  }, [api, abrir, marcarAbierto]);
  const titulos = new Map<string, string>(Object.entries(t));
  const avisos = d?.avisos ?? [];
  const nuevos = avisos.filter((a) => a.leido === false);
  const anteriores = avisos.filter((a) => a.leido !== false);
  const general = (a: AvisoRep & { general: AvisoGeneralConductor }) => {
    const g = a.general;
    const nuevo = a.leido === false;
    const visto = g.abierto || abiertos.has(g.id);
    const esteAbierto = abierto === g.id;
    const destino = destinoBotonAviso(g.boton);
    return (
      <Pressable
        key={`general-${g.id}`}
        testID={esteAbierto ? 'aviso-general-abierto' : 'aviso-general'}
        accessibilityRole="button"
        accessibilityState={{ expanded: esteAbierto }}
        onPress={() => {
          setAbierto(esteAbierto ? null : g.id);
          if (!esteAbierto) marcarAbierto(g.id);
        }}
        style={{
          flexDirection: 'row',
          gap: 12,
          paddingHorizontal: 16,
          paddingVertical: 14,
          borderBottomWidth: 1,
          borderBottomColor: DK.borde,
          backgroundColor: nuevo || !visto ? DK.blanco : DK.fondo,
        }}
      >
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: g.urgente ? DK.ambarSuave : '#ECEEF1',
          }}
        >
          <Icono
            nombre={g.urgente ? 'alert-circle-outline' : 'megaphone-outline'}
            tamano={20}
            color={g.urgente ? DK.ambar : DK.negro}
          />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={{ fontWeight: visto ? '600' : '700', fontSize: 14.5, color: DK.negro }}
            testID={nuevo ? 'aviso-nuevo' : undefined}
          >
            {g.titulo}
          </Text>
          <Text
            style={{ color: DK.gris, fontSize: 13, lineHeight: 18, marginTop: 3 }}
            numberOfLines={esteAbierto ? undefined : 2}
          >
            {g.cuerpo}
          </Text>
          {esteAbierto && g.imagen ? (
            <Image
              source={{ uri: g.imagen }}
              accessibilityIgnoresInvertColors
              resizeMode="cover"
              style={{
                width: '100%',
                aspectRatio: 16 / 9,
                borderRadius: 10,
                marginTop: 10,
                backgroundColor: '#ECEEF1',
              }}
            />
          ) : null}
          {esteAbierto && destino && g.textoBoton && alBoton ? (
            <Pressable
              testID="aviso-general-boton"
              accessibilityRole="button"
              onPress={() => alBoton(destino)}
              style={{
                alignSelf: 'flex-start',
                marginTop: 12,
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderRadius: 999,
                backgroundColor: DK.negro,
              }}
            >
              <Text style={{ color: DK.blanco, fontWeight: '700', fontSize: 14 }}>
                {g.textoBoton}
              </Text>
            </Pressable>
          ) : null}
          <Text style={{ color: DK.gris2, fontSize: 12, marginTop: 6 }}>
            {new Date(`${a.en.replace(' ', 'T')}Z`).toLocaleString(
              idioma === 'en' ? 'en-US' : 'es-US',
              { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' },
            )}
          </Text>
        </View>
        {!visto ? (
          <View
            style={{
              width: 9,
              height: 9,
              borderRadius: 5,
              backgroundColor: DK.negro,
              marginTop: 6,
            }}
          />
        ) : null}
      </Pressable>
    );
  };
  const fila = (a: AvisoRep, i: number) => {
    if (a.tipo === 'aviso_general' && a.general) return general({ ...a, general: a.general });
    const nuevo = a.leido === false;
    const icono = ICONOS.get(a.tipo) ?? { nombre: 'notifications-outline' as NombreIcono };
    return (
      <View
        key={`${a.tipo}-${a.pedidoId ?? i}-${a.en}`}
        testID={nuevo ? 'aviso-fila-nuevo' : 'aviso-fila'}
        style={{
          flexDirection: 'row',
          gap: 12,
          paddingHorizontal: 16,
          paddingVertical: 14,
          borderBottomWidth: 1,
          borderBottomColor: DK.borde,
          backgroundColor: nuevo ? DK.blanco : DK.fondo,
        }}
      >
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor:
              icono.tono === 'verde'
                ? DK.verdeSuave
                : icono.tono === 'ambar'
                  ? DK.ambarSuave
                  : '#ECEEF1',
          }}
        >
          <Icono
            nombre={icono.nombre}
            tamano={20}
            color={icono.tono === 'verde' ? DK.verde : icono.tono === 'ambar' ? DK.ambar : DK.negro}
          />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={{ fontWeight: nuevo ? '700' : '600', fontSize: 14.5, color: DK.negro }}
            testID={nuevo ? 'aviso-nuevo' : undefined}
          >
            {titulos.get(a.tipo) ?? a.tipo}
            {a.codigo ? ` · #${a.codigo}` : ''}
          </Text>
          <Text style={{ color: DK.gris, fontSize: 13, lineHeight: 18, marginTop: 3 }}>
            {a.restaurante ?? ''}
            {a.tipo === 'direccion_cambiada' && a.detalle ? ` · ${a.detalle}` : ''}
            {a.tipo === 'ofertas_vencidas' ? ` ${a.detalle}` : ''}
            {a.centavos != null ? ` · +${formatearMonto(a.centavos, a.moneda, idioma)}` : ''}
            {a.tipo === 'cancelado_por_restaurante' || a.tipo === 'cancelado_por_cliente'
              ? ` · ${t.quedasLibre}`
              : ''}
          </Text>
          <Text style={{ color: DK.gris2, fontSize: 12, marginTop: 4 }}>
            {new Date(`${a.en.replace(' ', 'T')}Z`).toLocaleString(
              idioma === 'en' ? 'en-US' : 'es-US',
              { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' },
            )}
          </Text>
        </View>
        {nuevo ? (
          <View
            style={{
              width: 9,
              height: 9,
              borderRadius: 5,
              backgroundColor: DK.negro,
              marginTop: 6,
            }}
          />
        ) : null}
      </View>
    );
  };
  const separador = (texto: string) => (
    <Text
      style={{
        paddingHorizontal: 16,
        paddingTop: 14,
        paddingBottom: 6,
        fontSize: 12,
        fontWeight: '700',
        color: DK.gris,
        letterSpacing: 0.5,
      }}
    >
      {texto.toUpperCase()}
    </Text>
  );
  // C-REDISENO-DRIVER: la lista del borrador (círculo con ícono, título, texto, hora y el punto de
  // lo nuevo); lo leído queda en gris, debajo de «Anteriores».
  return (
    <View testID="avisos-repartidor" style={{ paddingBottom: 12 }}>
      {d && avisos.length === 0 ? (
        <Text style={{ color: DK.gris, padding: 16, lineHeight: 21 }}>{t.sin}</Text>
      ) : null}
      {nuevos.length ? separador(idioma === 'en' ? 'New' : 'Nuevos') : null}
      {nuevos.map(fila)}
      {nuevos.length && anteriores.length
        ? separador(idioma === 'en' ? 'Earlier' : 'Anteriores')
        : null}
      {anteriores.map(fila)}
    </View>
  );
}

const ICONOS = new Map<string, { nombre: NombreIcono; tono?: 'verde' | 'ambar' }>([
  ['pedido_listo', { nombre: 'bag-check-outline', tono: 'verde' }],
  ['cancelado_por_restaurante', { nombre: 'close-circle-outline' }],
  ['cancelado_por_cliente', { nombre: 'close-circle-outline' }],
  ['direccion_cambiada', { nombre: 'location-outline', tono: 'ambar' }],
  ['excepcion_autorizada', { nombre: 'checkmark-circle-outline', tono: 'verde' }],
  ['propina_posterior', { nombre: 'cash-outline', tono: 'verde' }],
  ['saldo_recargado', { nombre: 'wallet-outline', tono: 'verde' }],
  ['ofertas_vencidas', { nombre: 'time-outline', tono: 'ambar' }],
  ['foto_control', { nombre: 'camera-outline', tono: 'ambar' }],
]);
