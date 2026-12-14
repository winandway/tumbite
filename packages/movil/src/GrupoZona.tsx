import { useEffect, useState, useSyncExternalStore } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { type Api, type Idioma, type RespuestaGrupoZona, enIdioma } from '@tumbite/compartido';
import { Modal } from './Hoja';
import { Icono, Text } from './diseno';
import { useHojaAnuncio, useHojaLugar } from './hojaLugar';
import { useLugarCuenta } from './LugarCuenta';
import { useSesion } from './sesion';
import { Boton, e } from './ui';
import { TEXTOS_GRUPO_ZONA, type RolGrupo, textosDelGrupo } from './grupoZonaTextos';

/**
 * C-BIENVENIDA-GRUPO-ZONA (9 dic 2026, orden de Richard para el arranque de Valencia, Maracay y El
 * Vigía) — todos los países. Driver, la app Divoox y la web (las mismas apps en el navegador).
 *
 * - Al terminar el registro, una sola vez, la ventana «Te damos la bienvenida a Divoox en <ciudad>»
 *   con «Entrar al grupo» (el grupo de WhatsApp de su zona, donde el Gerente de Zona explica cómo
 *   empezar) y «Ahora no». Cualquiera de los dos la cierra para siempre, en todos los aparatos.
 * - Si su zona no tiene grupo, no sale. Lo decide el servidor (`GET /datos/cuentas/grupo-zona`).
 * - Espera su turno: nunca tapa la pregunta «¿Dónde vives?» (C-UNA-HOJA-A-LA-VEZ) y se vuelve a pedir
 *   cuando la cuenta estrena zona.
 * - Después queda siempre a mano: `FilaGrupoZona` («Grupo de tu zona») en la cuenta.
 */
export { TEXTOS_GRUPO_ZONA, type RolGrupo, textosDelGrupo } from './grupoZonaTextos';

// Una sola lectura por cuenta y zona, compartida por la ventana y la fila de la cuenta.
type Guardado = { llave: string; datos: RespuestaGrupoZona | null; pidiendo: boolean };
let guardado: Guardado = { llave: '', datos: null, pidiendo: false };
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((o) => o());
const suscribir = (o: () => void) => {
  oyentes.add(o);
  return () => {
    oyentes.delete(o);
  };
};

function pedirGrupo(api: Api, llave: string) {
  if (guardado.llave === llave && (guardado.datos || guardado.pidiendo)) return;
  guardado = { llave, datos: null, pidiendo: true };
  avisar();
  api
    .grupoZona()
    .then((datos) => {
      if (guardado.llave === llave) guardado = { llave, datos, pidiendo: false };
    })
    .catch((x: unknown) => {
      // Sin red o un servidor sin la ruta todavía: no se muestra nada; la próxima vez se pide otra vez.
      if (guardado.llave === llave) guardado = { llave, datos: null, pidiendo: false };
      console.warn('grupo de la zona', x);
    })
    .finally(avisar);
}

/** El grupo de la zona de la cuenta abierta (o null) y cómo marcar la bienvenida como vista. */
/** Abre el grupo de WhatsApp de la zona (la única salida de la app que usa esta pieza). */
export function abrirGrupoZona(url: string) {
  if (url) void Linking.openURL(url);
}

export function useGrupoZona() {
  const { api, usuario } = useSesion();
  const lugar = useLugarCuenta();
  const cuenta = usuario?.id ?? '';
  // La zona de la cuenta forma parte de la llave: al elegir su ciudad, se vuelve a pedir.
  const llave = cuenta ? `${cuenta}:${lugar.datos?.zona?.id ?? ''}` : '';
  const g = useSyncExternalStore(suscribir, () => guardado);
  useEffect(() => {
    if (llave) pedirGrupo(api, llave);
  }, [api, llave]);
  const datos = g.llave === llave ? g.datos : null;
  return {
    datos,
    marcarVista() {
      if (guardado.datos && guardado.llave === llave)
        guardado = { ...guardado, datos: { ...guardado.datos, bienvenida: false } };
      avisar();
      // Si falla (sin red), el servidor la vuelve a ofrecer otro día: nunca queda trabado nadie.
      void api.grupoZonaVista().catch((x: unknown) => console.warn('grupo visto', x));
    },
  };
}

const VERDE_WA = '#25D366';

export function BienvenidaGrupoZona({
  rol,
  visible = true,
}: {
  rol: RolGrupo;
  /** La pantalla dice si ahora puede salir una hoja (sin viaje, sin oferta, en el inicio…). */
  visible?: boolean;
}) {
  const { idioma, usuario } = useSesion();
  const t = enIdioma(TEXTOS_GRUPO_ZONA, idioma as Idioma);
  const { datos, marcarVista } = useGrupoZona();
  const hojaLugar = useHojaLugar();
  // C-UNA-HOJA-A-LA-VEZ: la bienvenida va debajo del anuncio del día (sale cuando este se cierra).
  const hojaAnuncio = useHojaAnuncio();
  const [cerrada, setCerrada] = useState(false);
  if (!usuario || cerrada || !visible || hojaLugar !== 'cerrada' || hojaAnuncio !== 'cerrada')
    return null;
  if (!datos?.bienvenida || !datos.grupoUrl || !datos.zona) return null;
  const { ciudad } = datos.zona;
  const url = datos.grupoUrl;
  const txt = textosDelGrupo({ ...datos, ciudad }, idioma as Idioma, rol);
  const cerrar = () => {
    setCerrada(true);
    marcarVista();
  };
  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={cerrar}
      testID="bienvenida-grupo-zona"
    >
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
        <View
          testID="bienvenida-grupo-hoja"
          style={{
            backgroundColor: '#fff',
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            padding: 20,
            paddingBottom: 32,
            gap: 12,
            width: '100%',
            maxWidth: 560,
            alignSelf: 'center',
          }}
        >
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              backgroundColor: VERDE_WA,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icono nombre="logo-whatsapp" tamano={26} color="#FFFFFF" />
          </View>
          <Text
            accessibilityRole="header"
            style={{ fontWeight: '700', fontSize: 21, color: '#101010' }}
          >
            {txt.titulo}
          </Text>
          <Text style={{ color: '#101010', fontSize: 16, lineHeight: 22 }}>{txt.texto}</Text>
          <Boton
            texto={txt.boton}
            exito
            icono="logo-whatsapp"
            testID="bienvenida-grupo-entrar"
            alTocar={() => {
              cerrar();
              void Linking.openURL(url);
            }}
          />
          <Boton texto={t.ahoraNo} secundario testID="bienvenida-grupo-ahora-no" alTocar={cerrar} />
          <Text style={{ color: '#666B73', fontSize: 13, textAlign: 'center' }}>{txt.despues}</Text>
        </View>
      </View>
    </Modal>
  );
}

/** «Grupo de tu zona», siempre a mano en la cuenta. Sin grupo en su zona, no se muestra. */
export function FilaGrupoZona({ rol = 'repartidor' }: { rol?: RolGrupo } = {}) {
  const { idioma } = useSesion();
  const { datos } = useGrupoZona();
  if (!datos?.grupoUrl || !datos.zona) return null;
  const url = datos.grupoUrl;
  const txt = textosDelGrupo({ ...datos, ciudad: datos.zona.ciudad }, idioma as Idioma, rol);
  const detalle = txt.filaDetalle;
  return (
    <Pressable
      onPress={() => void Linking.openURL(url)}
      accessibilityRole="link"
      accessibilityLabel={`${txt.fila}. ${detalle}`}
      testID="ir-grupo-zona"
      style={[
        e.tarjeta,
        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
      ]}
    >
      <Icono nombre="logo-whatsapp" tamano={22} color={VERDE_WA} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '700' }}>{txt.fila}</Text>
        <Text style={{ color: '#666B73', fontSize: 13 }}>{detalle}</Text>
      </View>
      <Text style={{ fontWeight: '700' }}>›</Text>
    </Pressable>
  );
}
