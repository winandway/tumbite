import { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import {
  ANUNCIOS_INTERNOS,
  type AnuncioInterno as Anuncio,
  type ConteoAnuncio,
  LLAVE_PERSONA_ANUNCIOS,
  PERSONA_ANUNCIO_VALIDA,
  type PublicoAnuncio,
  anuncioParaMostrar,
  anunciosVivosDe,
  conteoTrasCerrarlo,
  conteoTrasVerlo,
  diaDelAnuncio,
  guardarConteoAnuncio,
  leerConteoAnuncio,
  llaveAnuncioVisto,
  nuevaPersonaAnuncio,
  servicioAbierto,
  textosAnuncio,
} from '@tumbite/compartido';
import camionMudanza from '../assets/anuncios/camion-mudanza.webp';
import { abrirOtraApp } from './abrirOtraApp';
import { almacenTelefono } from './almacen';
import { Icono, Text } from './diseno';
import { Modal } from './Hoja';
import { publicarHojaAnuncio } from './hojaLugar';
import { URL_SERVIDOR } from './servidor';
import { useSesion } from './sesion';
import { COLOR } from './tokens';
import { Boton } from './ui';

// Los anuncios de las apps solo usan fotos que vienen dentro de la app (el de restaurantes es solo web).
const FOTOS = { 'camion-mudanza': camionMudanza, restaurante: camionMudanza } as const;

/** Lee el almacén del celular sin romper la pantalla si falla. */
const leerAlmacen = (k: string) => Promise.resolve(almacenTelefono.leer(k)).catch(() => null);
const guardarAlmacen = (k: string, v: string) =>
  Promise.resolve(almacenTelefono.guardar(k, v)).then(
    () => true,
    () => false,
  );

/**
 * C-ANUNCIO-INTERNO (9 dic 2026) y C-ANUNCIOS-CON-TOPE (16 dic 2026, Richard) — todos los países. La
 * ventana del anuncio interno al abrir la app: una tarjeta encima que se cierra con un toque (la X,
 * «Cerrar» o tocando afuera). Sale solo si el servidor lo dice vivo (`/datos/anuncios-internos`:
 * interruptor, meta de alcance y fecha de fin) y si a esta persona le toca (`anunciosInternos.ts`: dos
 * veces como mucho, nunca dos días seguidos; cerrarlo o tocar el botón = no vuelve). El conteo va en
 * SU celular; solo la primera vez se avisa al servidor, para contar el alcance.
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
  const [conteo, setConteo] = useState<ConteoAnuncio | null>(null);
  const [abierto, setAbierto] = useState(false);
  // Driver muestra los de conductores; la app Divoox, los de clientes.
  const superficie = publico === 'conductores' ? 'driver' : 'cliente';

  useEffect(() => {
    // Primero la pantalla de permisos del Driver: nunca dos ventanas a la vez.
    if (permisosPorExplicar) return;
    let vivo = true;
    // C-UNA-HOJA-A-LA-VEZ: mientras decide si hay anuncio, la bienvenida al grupo espera.
    publicarHojaAnuncio('leyendo');
    const hoy = diaDelAnuncio();
    const llaves = ANUNCIOS_INTERNOS.map((a) => llaveAnuncioVisto(a.id));
    void Promise.all([
      Promise.race([
        api.pedir('GET', '/datos/anuncios-internos').catch(() => null),
        new Promise((r) => setTimeout(() => r(null), 4000)),
      ]),
      ...llaves.map(leerAlmacen),
    ]).then(async ([respuesta, ...valores]) => {
      const vistos = new Map(llaves.map((k, i) => [k, (valores.at(i) as string | null) ?? null]));
      const a = anuncioParaMostrar({
        publico,
        superficie,
        hoy,
        vivos: anunciosVivosDe(respuesta),
        visto: (k) => vistos.get(k),
        pais,
        ciudad,
      });
      if (!vivo) return;
      if (!a) {
        publicarHojaAnuncio('cerrada');
        return;
      }
      // Sin conteo guardado no hay tope: si el celular no deja guardar, no sale.
      const { conteo: nuevo, primera } = conteoTrasVerlo(
        leerConteoAnuncio(vistos.get(llaveAnuncioVisto(a.id))),
        hoy,
      );
      let persona = await leerAlmacen(LLAVE_PERSONA_ANUNCIOS);
      if (!persona || !PERSONA_ANUNCIO_VALIDA.test(persona)) {
        persona = nuevaPersonaAnuncio();
        if (!(await guardarAlmacen(LLAVE_PERSONA_ANUNCIOS, persona))) persona = null;
      }
      if (
        !persona ||
        !(await guardarAlmacen(llaveAnuncioVisto(a.id), guardarConteoAnuncio(nuevo)))
      ) {
        if (vivo) publicarHojaAnuncio('cerrada');
        return;
      }
      // Solo la primera vez de esta persona: una fila en la base (el alcance). Nunca más.
      if (primera)
        void api
          .pedir('POST', `/datos/anuncios-internos/${encodeURIComponent(a.id)}/alcance`, {
            persona,
          })
          .catch(() => undefined);
      // Solo dice «ya puedes pedir» si el servicio está abierto en la zona de esta persona.
      const servicios = a.servicio
        ? await Promise.race([
            api.pedir('GET', '/datos/servicios').catch(() => null),
            new Promise((r) => setTimeout(() => r(null), 4000)),
          ])
        : null;
      if (!vivo) return;
      publicarHojaAnuncio('abierta');
      setAbierto(a.servicio ? servicioAbierto(servicios, a.servicio) : false);
      setConteo(nuevo);
      setAnuncio(a);
    });
    return () => {
      vivo = false;
      publicarHojaAnuncio('cerrada');
    };
  }, [api, publico, superficie, pais, ciudad, permisosPorExplicar]);

  if (!anuncio) return null;
  const t = textosAnuncio(anuncio, idioma, abierto);
  // Cerrarlo o tocar el botón: no vuelve más a esta persona.
  const cerrar = () => {
    if (conteo)
      void guardarAlmacen(
        llaveAnuncioVisto(anuncio.id),
        guardarConteoAnuncio(conteoTrasCerrarlo(conteo)),
      );
    setAnuncio(null);
    publicarHojaAnuncio('cerrada');
  };
  const tocar = () => {
    cerrar();
    if (alTocar) alTocar(anuncio);
    else abrirOtraApp(`${URL_SERVIDOR}${anuncio.enlace}`);
  };

  return (
    <Modal
      colorBarra="rgba(16,16,16,0.55)"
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
              source={FOTOS[anuncio.foto]}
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
