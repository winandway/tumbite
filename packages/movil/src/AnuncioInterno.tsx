import { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import {
  ANUNCIOS_INTERNOS,
  type AnuncioInterno as Anuncio,
  type PublicoAnuncio,
  anuncioParaMostrar,
  anunciosDelServidor,
  diaDelAnuncio,
  llaveAnuncioVisto,
  servicioAbierto,
  textosAnuncio,
} from '@tumbite/compartido';
import camionMudanza from '../assets/anuncios/camion-mudanza.webp';
import restaurante from '../assets/anuncios/restaurante.webp';
import { abrirOtraApp } from './abrirOtraApp';
import { almacenTelefono } from './almacen';
import { Icono, Text } from './diseno';
import { Modal } from './Hoja';
import { URL_SERVIDOR } from './servidor';
import { useSesion } from './sesion';
import { COLOR } from './tokens';
import { Boton } from './ui';

/** Las fotos que trae la app; una que no trae (aviso nuevo) se baja del servidor (`fotoUrl`). */
const FOTOS: Partial<Record<string, number>> = { 'camion-mudanza': camionMudanza, restaurante };

/** La lista que manda el servidor (C-ANUNCIO-RESTAURANTES); sin respuesta en 4 s, la que trae la app. */
async function listaDeAnuncios(
  api: ReturnType<typeof useSesion>['api'],
  publico: PublicoAnuncio,
): Promise<readonly Anuncio[]> {
  const r = await Promise.race([
    api.pedir('GET', `/datos/anuncios-internos?publico=${publico}`).catch(() => null),
    new Promise((ok) => setTimeout(() => ok(null), 4000)),
  ]);
  return anunciosDelServidor(r) ?? ANUNCIOS_INTERNOS;
}

/**
 * C-ANUNCIO-INTERNO (9 dic 2026) — todos los países. La ventana del anuncio interno al abrir la app:
 * una tarjeta encima que se cierra con un toque (la X, «Cerrar» o tocando afuera). Qué anuncio sale,
 * a quién y cada cuánto lo decide la pieza única `anunciosInternos.ts`; el día que la persona lo vio
 * se guarda en SU celular (o navegador, en la web), nunca en la base.
 *
 * `alTocar`: qué hace el botón. Sin él, abre el enlace del anuncio en divoox.com (o el sitio de
 * pruebas en las apps de prueba): la app que lo tiene, si está instalada, o la web.
 */
export function AnuncioInterno({
  publico,
  alTocar,
  pais,
  ciudad,
}: {
  publico: PublicoAnuncio;
  alTocar?: (anuncio: Anuncio) => void;
  pais?: string | null;
  ciudad?: string | null;
}) {
  const { api, idioma, permisosPorExplicar } = useSesion();
  const [anuncio, setAnuncio] = useState<Anuncio | null>(null);
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    // Primero la pantalla de permisos del Driver: nunca dos ventanas a la vez.
    if (permisosPorExplicar) return;
    let vivo = true;
    const hoy = diaDelAnuncio();
    void listaDeAnuncios(api, publico).then(async (lista) => {
      if (!vivo) return;
      const llaves = lista.map((a) => llaveAnuncioVisto(a.id));
      const valores = await Promise.all(
        llaves.map((k) => Promise.resolve(almacenTelefono.leer(k)).catch(() => null)),
      );
      const vistos = new Map(llaves.map((k, i) => [k, valores.at(i) ?? null]));
      const a = anuncioParaMostrar({
        publico,
        hoy,
        visto: (k) => vistos.get(k),
        pais,
        ciudad,
        lista,
      });
      if (!vivo || !a) return;
      // Solo dice «ya puedes pedir» si el servicio está abierto en la zona de esta persona.
      const servicios = a.servicio
        ? await Promise.race([
            api.pedir('GET', '/datos/servicios').catch(() => null),
            new Promise((r) => setTimeout(() => r(null), 4000)),
          ])
        : null;
      if (!vivo) return;
      setAbierto(a.servicio ? servicioAbierto(servicios, a.servicio) : false);
      setAnuncio(a);
      // Visto hoy: mañana vuelve a salir (una vez al día como máximo).
      void Promise.resolve(almacenTelefono.guardar(llaveAnuncioVisto(a.id), hoy)).catch(
        () => undefined,
      );
    });
    return () => {
      vivo = false;
    };
  }, [api, publico, pais, ciudad, permisosPorExplicar]);

  if (!anuncio) return null;
  const t = textosAnuncio(anuncio, idioma, abierto);
  const cerrar = () => setAnuncio(null);
  const tocar = () => {
    cerrar();
    if (alTocar) alTocar(anuncio);
    else abrirOtraApp(`${URL_SERVIDOR}${anuncio.enlace}`);
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={cerrar}
      testID="anuncio-interno"
    >
      <Pressable
        onPress={cerrar}
        accessibilityRole="button"
        accessibilityLabel={t.cerrar}
        testID="anuncio-interno-fondo"
        style={{
          flex: 1,
          backgroundColor: 'rgba(16,16,16,0.55)',
          justifyContent: 'center',
          padding: 20,
        }}
      >
        {/* La tarjeta no cierra al tocarla: solo afuera, la X o «Cerrar». */}
        <Pressable
          onPress={() => undefined}
          accessibilityRole="summary"
          testID={`anuncio-interno-${anuncio.id}`}
          style={{
            alignSelf: 'center',
            width: '100%',
            maxWidth: 420,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: COLOR.bordeOscuro,
            backgroundColor: COLOR.fondo,
            overflow: 'hidden',
            shadowColor: '#000',
            shadowOpacity: 0.18,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: 6 },
            elevation: 8,
          }}
        >
          <View style={{ backgroundColor: COLOR.superficie, paddingTop: 18, paddingBottom: 8 }}>
            <Image
              source={FOTOS[anuncio.foto] ?? { uri: `${URL_SERVIDOR}${anuncio.fotoUrl ?? ''}` }}
              style={{ width: '100%', height: 170 }}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
            />
            <Pressable
              onPress={cerrar}
              accessibilityRole="button"
              accessibilityLabel={t.cerrar}
              hitSlop={12}
              testID="anuncio-interno-cerrar"
              style={{
                position: 'absolute',
                top: 10,
                right: 10,
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: COLOR.fondo,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icono nombre="close" tamano={20} color={COLOR.negro} />
            </Pressable>
          </View>
          <View style={{ padding: 20, gap: 10 }}>
            <Text
              accessibilityRole="header"
              style={{ fontSize: 21, fontWeight: '700', color: COLOR.negro }}
            >
              {t.titulo}
            </Text>
            <Text style={{ fontSize: 16, color: COLOR.textoSuave, lineHeight: 22 }}>
              {t.cuerpo}
            </Text>
            <View style={{ marginTop: 6, gap: 4 }}>
              <Boton texto={t.boton} alTocar={tocar} testID="anuncio-interno-boton" />
              <Pressable
                onPress={cerrar}
                accessibilityRole="button"
                testID="anuncio-interno-ahora-no"
                style={{ paddingVertical: 12, alignItems: 'center' }}
              >
                <Text style={{ fontWeight: '600', color: COLOR.negro }}>{t.cerrar}</Text>
              </Pressable>
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
