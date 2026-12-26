import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, View } from 'react-native';
import {
  type AppConVersion,
  type SituacionApp,
  decidirAviso,
  enlaceTienda,
  horaDelCorte,
  nombreApp,
  textosAvisoVersion,
  versionMenor,
} from '@tumbite/compartido';
import { abrirOtraApp } from './abrirOtraApp';
import {
  type EstadoPlay,
  type PlayDescarga,
  mostrarTarjeta,
  pedirDescarga,
  porcentaje,
  reiniciarSiPuede,
  vuelveATocarla,
} from './actualizarDentro';
import { Icono, Text } from './diseno';
import { AnchoDriver } from './driverKit';
import { useSesion } from './sesion';
import { COLOR } from './tokens';
import { Boton, C } from './ui';
import { VERSION_APP } from './version';
import { useVersionesTienda } from './versionesVistas';

/**
 * C-ACTUALIZAR-COMO-LOS-GRANDES (26 dic 2026, Richard: «la gente trabaja normal con la app; le sale un
 * botón arriba para actualizar y lo usa cuando ya no esté haciendo nada»). La tarjeta va en su lugar,
 * arriba del Inicio (el mapa se acomoda debajo), y no sale con un viaje ni con una oferta. «Actualizar»
 * baja la versión nueva dentro de la app; el reinicio para instalarla nunca corta trabajo.
 */
export function TarjetaActualizar({
  app,
  play,
  situacion,
  ocupado,
}: {
  app: AppConVersion;
  /** El módulo de Google Play; null en iPhone, en la web o en una compilación sin él. */
  play: PlayDescarga | null;
  /** Lo que dice el servidor en ese momento, para no reiniciar encima de un viaje. */
  situacion: () => Promise<SituacionApp>;
  /** Con un viaje, pedido, ruta u oferta a la vista. */
  ocupado: boolean;
}) {
  const { idioma } = useSesion();
  const t = textosAvisoVersion(idioma);
  const versiones = useVersionesTienda();
  const [cerrada, setCerrada] = useState(false);
  const [estado, setEstado] = useState<EstadoPlay | null>(null);
  const [nota, setNota] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const salioEn = useRef<number | null>(null);

  const aviso = decidirAviso({
    instalada: VERSION_APP.version,
    versiones,
    plataforma: Platform.OS,
  });
  const hayNueva = aviso?.tipo === 'nueva' || aviso?.tipo === 'obligatorio';

  const mirar = useCallback(() => {
    if (play) void play.estado().then(setEstado, () => undefined);
  }, [play]);
  useEffect(() => {
    if (!hayNueva) return;
    mirar();
    const s = AppState.addEventListener('change', (e) => {
      if (e === 'background') {
        salioEn.current = Date.now();
        // Descargada, desconectado y con la app fuera de la vista: se instala sola, sin molestar.
        if (play) void reiniciarSiPuede(play, situacion, 'sola');
      }
      if (e !== 'active') return;
      if (vuelveATocarla(salioEn.current, Date.now())) setCerrada(false);
      mirar();
    });
    return () => s.remove();
  }, [hayNueva, mirar, play, situacion]);

  const descargando = estado?.descarga === 'descargando';
  useEffect(() => {
    if (!descargando) return;
    const cada = setInterval(mirar, 2000);
    return () => clearInterval(cada);
  }, [descargando, mirar]);

  const descargada = estado?.descarga === 'descargada';
  if (!versiones || !mostrarTarjeta({ hayNueva, ocupado, cerrada, descargada })) return null;

  const actualizar = async () => {
    setNota('');
    setTrabajando(true);
    try {
      const tienda = enlaceTienda(versiones, Platform.OS) ?? versiones.tienda.android;
      if ((await pedirDescarga(play, () => abrirOtraApp(tienda))) === 'descargando')
        setEstado({ descarga: 'descargando', bajados: 0, total: 0 });
    } finally {
      setTrabajando(false);
    }
  };
  const instalar = async () => {
    if (!play) return;
    setNota('');
    setTrabajando(true);
    try {
      const r = await reiniciarSiPuede(play, situacion, 'toque');
      if (r === 'ocupado') setNota(t.ocupado);
      if (r === 'sin-saber') setNota(t.sinSaber);
      if (r === 'sin-descarga') mirar();
    } finally {
      setTrabajando(false);
    }
  };

  const hora = versionMenor(VERSION_APP.version, versiones.pendiente?.version)
    ? horaDelCorte(versiones.pendiente?.desde ?? '', idioma)
    : null;
  const avance = estado ? porcentaje(estado) : null;
  const titulo = descargada
    ? t.lista
    : descargando
      ? t.descargando(avance)
      : t.tituloNueva(nombreApp(app));
  const detalle = descargada
    ? t.listaDetalle
    : descargando
      ? t.descargandoDetalle
      : aviso?.tipo === 'obligatorio'
        ? t.tarjetaNecesaria
        : hora
          ? t.tarjetaConHora(hora)
          : t.tarjetaSinApuro;

  return (
    <AnchoDriver estilo={{ paddingHorizontal: 12 }}>
      <View
        testID="tarjeta-actualizar"
        accessibilityRole="summary"
        style={{
          padding: 12,
          gap: 10,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: '#2a2a2a',
          backgroundColor: '#FFFFFF',
        }}
      >
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          <Icono nombre="download-outline" tamano={20} color={C.secundario} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontWeight: '700', fontSize: 15, color: C.secundario }}>{titulo}</Text>
            <Text style={{ fontSize: 13, color: COLOR.textoSuave }}>{detalle}</Text>
          </View>
          {descargada ? null : (
            <Pressable
              onPress={() => setCerrada(true)}
              accessibilityRole="button"
              accessibilityLabel={t.ahoraNo}
              hitSlop={12}
              testID="tarjeta-actualizar-cerrar"
            >
              <Icono nombre="close" tamano={20} color={COLOR.textoSuave} />
            </Pressable>
          )}
        </View>
        {descargando ? (
          <View style={{ height: 6, borderRadius: 3, backgroundColor: COLOR.superficie }}>
            <View
              style={{
                height: 6,
                borderRadius: 3,
                width: `${avance ?? 5}%`,
                backgroundColor: C.exito,
              }}
            />
          </View>
        ) : (
          <Boton
            texto={descargada ? t.instalar : t.actualizar}
            alTocar={() => void (descargada ? instalar() : actualizar())}
            cargando={trabajando}
            exito
            testID={descargada ? 'tarjeta-actualizar-instalar' : 'tarjeta-actualizar-boton'}
          />
        )}
        {nota ? (
          <Text accessibilityRole="alert" style={{ fontSize: 13, color: '#664300' }}>
            {nota}
          </Text>
        ) : null}
      </View>
    </AnchoDriver>
  );
}
