import { Pressable, View } from 'react-native';
import type { Idioma } from '@tumbite/compartido';
import { Boton, Icono, Modal, Text } from '@tumbite/movil';

/**
 * C-CANCELAR-CON-SEGUNDA-PANTALLA (24 dic 2026, Richard) — todos los países · Merchant.
 * Cancelar un pedido nunca es un solo toque: el botón va pequeño y gris, y abre esta segunda
 * pantalla. Aquí lo grande es seguir con el pedido; cancelar de verdad va debajo, y la X cierra
 * sin hacer nada.
 */
const T = {
  es: {
    titulo: '¿Seguro que quieres cancelar este pedido?',
    cuerpo: 'Si lo cancelas, el cliente se queda sin su pedido. Si ya pagó, recupera su dinero.',
    cancelar: 'Sí, cancelar el pedido',
    seguir: 'Seguir con el pedido',
    cerrar: 'Cerrar',
  },
  en: {
    titulo: 'Are you sure you want to cancel this order?',
    cuerpo:
      'If you cancel it, the customer does not get the order. Anything already paid is refunded.',
    cancelar: 'Yes, cancel the order',
    seguir: 'Keep the order',
    cerrar: 'Close',
  },
};

export function ConfirmarCancelar({
  idioma,
  numero,
  textoAceptar,
  alAceptar,
  alCancelar,
  alCerrar,
}: {
  idioma: Idioma;
  numero: string;
  /** Solo en un pedido nuevo: el botón grande lo acepta («Aceptar pedido · 10 min»). */
  textoAceptar?: string;
  alAceptar: () => void;
  alCancelar: () => void;
  alCerrar: () => void;
}) {
  const t = idioma === 'en' ? T.en : T.es;
  return (
    <Modal transparent animationType="fade" onRequestClose={alCerrar}>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.45)',
          justifyContent: 'center',
          padding: 20,
        }}
      >
        <View
          testID="confirmar-cancelar"
          style={{ backgroundColor: '#fff', borderRadius: 18, padding: 18, gap: 12 }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
            <Text style={{ flex: 1, fontSize: 19, fontWeight: '800' }} accessibilityRole="header">
              {t.titulo}
            </Text>
            <Pressable
              testID="confirmar-cancelar-cerrar"
              onPress={alCerrar}
              accessibilityRole="button"
              accessibilityLabel={t.cerrar}
              hitSlop={12}
              style={{ padding: 4 }}
            >
              <Icono nombre="close" tamano={22} color="#666B73" />
            </Pressable>
          </View>
          <Text style={{ color: '#666B73', fontSize: 15 }}>
            {numero} · {t.cuerpo}
          </Text>
          <Boton
            testID="confirmar-cancelar-seguir"
            texto={textoAceptar ?? t.seguir}
            alTocar={alAceptar}
          />
          <Pressable
            testID="confirmar-cancelar-si"
            onPress={alCancelar}
            accessibilityRole="button"
            style={{ alignItems: 'center', paddingVertical: 12 }}
          >
            <Text style={{ color: '#B3261E', fontWeight: '700', fontSize: 15 }}>{t.cancelar}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
