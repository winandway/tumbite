import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { enIdiomaDireccion } from '@tumbite/compartido';
import { AnchoDriver, C, Text, URL_SERVIDOR, abrirPagina, e, useSesion } from '@tumbite/movil';
import { ChatSoporteApp } from './ChatSoporteApp';
import { CHAT_FIJO, OCUPA_LO_QUE_QUEDA } from './chatFijo';
import { PasosMapaSinSenal } from '../mapaSinSenal/TarjetaMapaSinSenal';
import { textosMapaSinSenal } from '../mapaSinSenal/logica';
import { textosSoporte } from './textos';

/**
 * Ayuda de Divoox Driver (C-CAMILA-CHAT, 17 nov 2026) — todos los países. Desde el
 * menú: «Habla con soporte» (el chat con Camila), «Mis casos y reportes» y las guías de Docs.
 */
export function AyudaDriver({
  enChat,
  altoBarra,
  alChat,
  alCasos,
  acompana = null,
}: {
  /** El chat abierto: lo sabe la pantalla que lo contiene, porque ahí no desliza (`CHAT_FIJO`). */
  enChat: boolean;
  /** Lo que mide la barra de pestañas: queda debajo del chat y el teclado la tapa primero. */
  altoBarra: number;
  alChat: (abierto: boolean) => void;
  /** Abre «Soporte» del perfil (reportar un problema y los casos). */
  alCasos: () => void;
  /** La versión y el teléfono que van con el primer mensaje de «Contar cómo me va». */
  acompana?: string | null;
}) {
  const { idioma } = useSesion();
  const t = textosSoporte(idioma);
  const tm = textosMapaSinSenal(idioma);
  const [enMapa, setEnMapa] = useState(false);

  const volver = (
    <Pressable
      onPress={() => {
        setEnMapa(false);
        alChat(false);
      }}
      accessibilityRole="button"
      style={{ paddingHorizontal: 16, paddingTop: 12 }}
    >
      <Text style={{ color: C.secundario, fontWeight: '700' }}>‹ {t.volver}</Text>
    </Pressable>
  );
  if (enChat)
    return (
      <AnchoDriver estilo={CHAT_FIJO ? OCUPA_LO_QUE_QUEDA : undefined}>
        {volver}
        <ChatSoporteApp debajo={altoBarra} acompana={acompana} />
      </AnchoDriver>
    );

  // C-MAPA-SIN-SENAL: los mismos pasos de la tarjeta del inicio, siempre a mano en Ayuda.
  if (enMapa)
    return (
      <View>
        {volver}
        <View style={{ padding: 16, gap: 12 }} testID="ayuda-mapa-sin-senal-pasos">
          <Text
            accessibilityRole="header"
            style={{ fontWeight: '800', fontSize: 20, color: C.secundario, lineHeight: 26 }}
          >
            {tm.titulo}
          </Text>
          <View style={e.tarjeta}>
            <PasosMapaSinSenal />
          </View>
        </View>
      </View>
    );

  const fila = (titulo: string, detalle: string, alTocar: () => void, testID: string) => (
    <Pressable
      key={testID}
      onPress={alTocar}
      accessibilityRole="button"
      testID={testID}
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: '#E6E7EA',
      }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontWeight: '700', color: C.secundario }}>{titulo}</Text>
        <Text style={{ color: '#666B73', fontSize: 12 }}>{detalle}</Text>
      </View>
      <Text style={{ color: '#6B7078', fontSize: 18 }}>›</Text>
    </Pressable>
  );
  return (
    <View style={{ padding: 16, gap: 12 }} testID="ayuda-driver">
      <View>
        <Text
          accessibilityRole="header"
          style={{ fontWeight: '800', fontSize: 22, color: C.secundario }}
        >
          {t.ayuda}
        </Text>
        <Text style={{ color: '#666B73' }}>{t.ayudaTexto}</Text>
      </View>
      <View style={[e.tarjeta, { paddingVertical: 2 }]}>
        {fila(t.hablar, t.hablarDetalle, () => alChat(true), 'ayuda-hablar')}
        {fila(t.casos, t.casosDetalle, alCasos, 'ayuda-casos')}
        {fila(tm.enAyuda, tm.enAyudaDetalle, () => setEnMapa(true), 'ayuda-mapa-sin-senal')}
        {fila(
          t.guias,
          t.guiasDetalle,
          () => abrirPagina(`${URL_SERVIDOR}${enIdiomaDireccion('/docs/drivers', idioma)}`),
          'ayuda-guias',
        )}
      </View>
    </View>
  );
}
