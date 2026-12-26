import { Image, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { enIdioma } from '@tumbite/compartido';
import { Boton, COLOR, FUENTE, Icono, Modal, Text, useSesion } from '@tumbite/movil';
import { IMG } from '../piezas/recursos';
import { LineaFotoProveedor } from './LineaFotoProveedor';
import { TEXTOS_FOTO_PASAJEROS } from './textosFotoPasajeros';

/**
 * C-FOTO-CON-CAMISA (13 dic 2026, maqueta aprobada por Richard: «esa está buena») — todos los países.
 * ANTES de abrir la cámara para la foto de la cara (registro, «Tus papeles» y «Tomar una foto nueva»):
 * cómo quedaría su foto (la de ejemplo, con camisa), la tarjeta que ve el pasajero y las reglas. Un
 * solo botón: «Entendido, tomar mi foto». La foto de ejemplo es de una persona que no existe.
 */
export function AsiTeVeranTusPasajeros({
  visible,
  alEntender,
  alCerrar,
  envia,
}: {
  /** La foto sube apenas se toma (el cambio de foto): la línea del proveedor va aquí, antes de la cámara. */
  envia?: boolean;
  visible: boolean;
  alEntender: () => void;
  alCerrar: () => void;
}) {
  const { idioma } = useSesion();
  const t = enIdioma(TEXTOS_FOTO_PASAJEROS, idioma);
  const foto = (lado: number) => (
    <Image
      source={IMG.fotoPerfilEjemplo}
      accessibilityLabel={t.fotoAlt}
      style={{
        width: lado,
        height: lado,
        borderRadius: lado / 2,
        borderWidth: 3,
        borderColor: COLOR.marca,
      }}
    />
  );
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={alCerrar}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: COLOR.fondo }} testID="foto-pasajeros">
        <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
          <Image
            source={IMG.logo}
            style={{ width: 120, height: 30, resizeMode: 'contain' }}
            accessibilityLabel="Divoox"
          />
          <View style={{ gap: 4 }}>
            <Text
              accessibilityRole="header"
              style={{ fontFamily: FUENTE.titulo, fontSize: 26, lineHeight: 32 }}
            >
              {t.titulo}
            </Text>
            <Text style={{ color: COLOR.textoSuave, fontSize: 15, lineHeight: 21 }}>
              {t.subtitulo}
            </Text>
          </View>

          {/* Cómo quedaría su foto: el muestrario, con la tarjeta del conductor. */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
              borderWidth: 1,
              borderColor: COLOR.borde,
              borderRadius: 16,
              padding: 14,
            }}
          >
            {foto(76)}
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ fontFamily: FUENTE.textoFuerte, fontSize: 18 }}>{t.nombre}</Text>
              <Text style={{ fontSize: 14 }}>
                <Text style={{ color: '#F5A623' }}>★</Text> {t.resumen}
              </Text>
            </View>
          </View>

          {/* Las reglas, con su ícono. */}
          <View style={{ gap: 12 }} testID="foto-pasajeros-reglas">
            {t.reglas.map((r) => (
              <View key={r.titulo} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    backgroundColor:
                      r.icono === 'shirt-outline' ? COLOR.marcaSuave : COLOR.exitoSuave,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icono
                    nombre={r.icono}
                    tamano={22}
                    color={r.icono === 'shirt-outline' ? COLOR.marca : COLOR.exito}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: FUENTE.textoFuerte, fontSize: 15 }}>{r.titulo}</Text>
                  <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>{r.detalle}</Text>
                </View>
              </View>
            ))}
          </View>
          {/* Lo que ve el pasajero en su viaje. */}
          <View style={{ gap: 6 }}>
            <Text style={{ color: COLOR.textoSuave, fontFamily: FUENTE.textoFuerte, fontSize: 13 }}>
              {t.loQueVe}
            </Text>
            <View
              style={{
                borderWidth: 1,
                borderColor: COLOR.borde,
                borderRadius: 16,
                padding: 14,
                gap: 12,
              }}
            >
              <View>
                <Text style={{ fontFamily: FUENTE.textoFuerte, fontSize: 17 }}>{t.llega}</Text>
                <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>{t.espera}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                {foto(64)}
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontFamily: FUENTE.textoFuerte, fontSize: 17 }}>{t.nombre}</Text>
                  <Text style={{ fontSize: 13 }}>
                    <Text style={{ color: '#F5A623' }}>★</Text> {t.viajes}
                  </Text>
                  <Text
                    style={{ color: COLOR.exito, fontFamily: FUENTE.textoFuerte, fontSize: 12 }}
                  >
                    ✓ {t.verificada}
                  </Text>
                </View>
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: '#F4F5F7',
                  borderRadius: 12,
                  padding: 12,
                }}
              >
                <View style={{ flexShrink: 1 }}>
                  <Text style={{ fontFamily: FUENTE.textoFuerte, fontSize: 14 }}>{t.vehiculo}</Text>
                  <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>{t.color}</Text>
                </View>
                <View
                  style={{
                    borderWidth: 2,
                    borderColor: COLOR.texto,
                    borderRadius: 8,
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                  }}
                >
                  <Text style={{ fontFamily: FUENTE.textoFuerte, fontSize: 15, letterSpacing: 1 }}>
                    {t.placa}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        </ScrollView>
        <View style={{ padding: 20, paddingTop: 8, gap: 8 }}>
          <Boton
            texto={t.boton}
            icono="camera-outline"
            alTocar={alEntender}
            testID="foto-pasajeros-entendido"
          />
          {envia ? <LineaFotoProveedor foto="foto_perfil" /> : null}
        </View>
      </SafeAreaView>
    </Modal>
  );
}
