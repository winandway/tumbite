import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { ANCHO_MAXIMO_DRIVER, BotonDriver, DK, FUENTE, Icono, Text } from '@tumbite/movil';
import { Mapa } from '../piezas/Mapa';
import type { TextosMapaViaje } from './textosMapa';

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026, orden de Richard) — todos los países, viajes de
 * pasajeros. Entre «Llegué» e «Iniciar viaje» Driver NO enseña el mapa de manejo ni ninguna ruta: esta
 * pantalla dice que el viaje no ha empezado, cuánto lleva esperando, a quién y dónde. El mapa vuelve
 * al deslizar «Iniciar viaje». Los botones y la hoja de abajo son los de siempre (`ViajeActivo`).
 */
type Punto = { lat: number; lng: number };

export function ViajeSinIniciar({
  t,
  espera,
  esperaTexto,
  pasajero,
  direccion,
  zona,
  rodando,
  recogida,
  yo,
  etiquetas,
  abajo,
}: {
  t: TextosMapaViaje;
  /** «1:45», lo que queda gratis o lo que lleva esperando, y qué es. */
  espera: string;
  esperaTexto: string;
  pasajero: string;
  direccion: string;
  /** «Recoger: San Félix · El Roble», si se sabe. */
  zona: string | null;
  /** Va rodando sin haber iniciado: la franja que no se puede pasar por alto. */
  rodando: boolean;
  /** El punto de recogida, solo si marcó «Llegué» lejos de él (para ofrecer verlo). */
  recogida: Punto | null;
  yo: Punto | null;
  etiquetas: { yo: string; punto: string };
  /** Lo que tapan la hoja y los botones de abajo. */
  abajo: number;
}) {
  // El mapa del punto queda quieto: guarda dónde estaba al abrirlo y no sigue a nadie.
  const [mapa, setMapa] = useState<{ yo: Punto | null } | null>(null);
  return (
    <View
      testID="viaje-sin-iniciar"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        bottom: abajo,
        backgroundColor: DK.fondo,
      }}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          width: '100%',
          maxWidth: ANCHO_MAXIMO_DRIVER,
          alignSelf: 'center',
          padding: 16,
          gap: 12,
          justifyContent: 'center',
        }}
      >
        {rodando ? (
          <View
            testID="viaje-recordatorio"
            accessible
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              backgroundColor: DK.rojo,
              borderRadius: 16,
              padding: 14,
            }}
          >
            <Icono nombre="alert-circle" tamano={30} color={DK.blanco} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: DK.blanco, fontFamily: FUENTE.titulo, fontSize: 18 }}>
                {t.recordatorioTitulo}
              </Text>
              <Text style={{ color: DK.blanco, fontSize: 14 }}>{t.recordatorioTexto}</Text>
            </View>
          </View>
        ) : null}
        <View
          style={{
            backgroundColor: DK.blanco,
            borderWidth: 1,
            borderColor: DK.bordeOscuro,
            borderRadius: 16,
            padding: 18,
            gap: 8,
          }}
        >
          <Text
            testID="viaje-sin-iniciar-titulo"
            accessibilityRole="header"
            style={{ color: DK.negro, fontFamily: FUENTE.titulo, fontSize: 24 }}
          >
            {t.sinIniciar}
          </Text>
          <View
            testID="viaje-espera"
            style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}
          >
            <Text style={{ fontFamily: FUENTE.titulo, fontSize: 36, color: DK.negro }}>
              {espera}
            </Text>
            <Text style={{ color: DK.gris, flex: 1 }}>{esperaTexto}</Text>
          </View>
          <Text style={{ color: DK.negro, fontFamily: FUENTE.tituloMedio, fontSize: 18 }}>
            {pasajero}
          </Text>
          <Text numberOfLines={3} style={{ color: DK.gris, fontSize: 14 }}>
            {zona ? `${zona}\n${direccion}` : direccion}
          </Text>
          <Text style={{ color: DK.negro, fontFamily: FUENTE.textoFuerte, fontSize: 15 }}>
            {t.sinIniciarAyuda}
          </Text>
        </View>
        {recogida ? (
          mapa ? (
            <View
              testID="viaje-punto-recogida"
              style={{
                borderRadius: 16,
                overflow: 'hidden',
                borderWidth: 1,
                borderColor: DK.bordeOscuro,
              }}
            >
              <Mapa
                yo={mapa.yo}
                restaurante={recogida}
                vistaPrevia
                alto={200}
                etiquetas={{
                  yo: etiquetas.yo,
                  restaurante: etiquetas.punto,
                  casa: etiquetas.punto,
                }}
              />
            </View>
          ) : (
            <BotonDriver
              testID="viaje-ver-punto"
              variante="borde"
              icono="location-outline"
              texto={t.verPuntoRecogida}
              alTocar={() => setMapa({ yo })}
            />
          )
        ) : null}
      </ScrollView>
    </View>
  );
}
