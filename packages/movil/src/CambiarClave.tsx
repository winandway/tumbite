import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { enIdioma } from '@tumbite/compartido';
import { Text } from './diseno';
import { Modal } from './Hoja';
import { useSesion } from './sesion';
import { Boton, C, CampoClave, e } from './ui';

/**
 * C-CAMBIAR-CLAVE-APPS (14 dic 2026, orden de Richard por Gerencia: «Divoox Driver no tiene “Cambiar
 * contraseña” en Cuenta») — todos los países. UNA sola pieza para las tres apps (Driver, la app de
 * clientes y Merchant): la contraseña actual y la nueva, las dos con su ojito, contra
 * `POST /datos/cuentas/clave` (cierra las demás sesiones; la de este teléfono sigue). Como Uber y
 * DoorDash: se cambia sabiendo la actual; si no la recuerda, «Olvidé mi contraseña» al entrar.
 */
export const TEXTOS_CAMBIAR_CLAVE = {
  es: {
    titulo: 'Cambiar contraseña',
    detalle: 'Escribe la que usas ahora y la nueva. Los demás teléfonos donde entraste se cierran.',
    actual: 'Contraseña actual',
    nueva: 'Contraseña nueva (8 o más caracteres)',
    guardar: 'Cambiar contraseña',
    cerrar: 'Cerrar',
    listo: 'Listo: tu contraseña nueva ya funciona.',
    corta: 'La contraseña nueva debe tener al menos 8 caracteres.',
    filaDetalle: 'Pon una contraseña nueva para entrar',
  },
  en: {
    titulo: 'Change password',
    detalle:
      'Type the one you use now and the new one. Other phones where you’re signed in are signed out.',
    actual: 'Current password',
    nueva: 'New password (8 or more characters)',
    guardar: 'Change password',
    cerrar: 'Close',
    listo: 'Done: your new password works now.',
    corta: 'Your new password must have at least 8 characters.',
    filaDetalle: 'Set a new password to sign in',
  },
};

/** El formulario solo (para ponerlo dentro de una tarjeta o de una hoja). */
export function FormularioCambiarClave({ alCambiar }: { alCambiar?: () => void }) {
  const { api, idioma } = useSesion();
  const t = enIdioma(TEXTOS_CAMBIAR_CLAVE, idioma);
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function guardar() {
    setError('');
    setAviso('');
    if (nueva.length < 8) {
      setError(t.corta);
      return;
    }
    setOcupado(true);
    try {
      await api.pedir('POST', '/datos/cuentas/clave', { actual, nueva });
      setActual('');
      setNueva('');
      setAviso(t.listo);
      alCambiar?.();
    } catch (x) {
      // Lo escrito se queda para reintentar; el mensaje dice qué pasó (sin culpar).
      setError(x instanceof Error ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <View style={{ gap: 4 }} testID="cambiar-clave">
      <CampoClave etiqueta={t.actual} valor={actual} cambiar={setActual} />
      <CampoClave
        etiqueta={t.nueva}
        valor={nueva}
        cambiar={setNueva}
        nueva
        alEnviar={() => void guardar()}
      />
      {error ? (
        <Text
          style={{ fontSize: 14, color: C.acento }}
          accessibilityRole="alert"
          testID="cambiar-clave-error"
        >
          {error}
        </Text>
      ) : null}
      {aviso ? (
        <Text
          style={{ fontSize: 14, color: C.exito, fontWeight: '700' }}
          accessibilityRole="alert"
          testID="cambiar-clave-listo"
        >
          {aviso}
        </Text>
      ) : null}
      <Boton
        texto={t.guardar}
        cargando={ocupado}
        alTocar={() => void guardar()}
        testID="cambiar-clave-guardar"
      />
    </View>
  );
}

/** La hoja que abre la fila «Cambiar contraseña» de Cuenta (Driver y la app de clientes). */
export function HojaCambiarClave({
  visible,
  alCerrar,
}: {
  visible: boolean;
  alCerrar: () => void;
}) {
  const { idioma } = useSesion();
  const t = enIdioma(TEXTOS_CAMBIAR_CLAVE, idioma);
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={alCerrar}
      testID="hoja-cambiar-clave"
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: C.fondo }}>
        <ScrollView
          contentContainerStyle={{ padding: 20, gap: 12 }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text accessibilityRole="header" style={{ flex: 1, fontSize: 24, fontWeight: '800' }}>
              {t.titulo}
            </Text>
            <Pressable
              onPress={alCerrar}
              accessibilityRole="button"
              hitSlop={12}
              testID="cambiar-clave-cerrar"
            >
              <Text style={{ fontSize: 16, fontWeight: '700', color: C.secundario }}>
                {t.cerrar}
              </Text>
            </Pressable>
          </View>
          <Text style={{ fontSize: 15, lineHeight: 21, color: C.gris }}>{t.detalle}</Text>
          <FormularioCambiarClave />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

/** La fila de Cuenta (app de clientes): «Cambiar contraseña ›», que abre la hoja. */
export function FilaCambiarClave() {
  const { idioma } = useSesion();
  const t = enIdioma(TEXTOS_CAMBIAR_CLAVE, idioma);
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setAbierta(true)}
        accessibilityRole="button"
        accessibilityLabel={`${t.titulo}. ${t.filaDetalle}`}
        testID="ir-cambiar-clave"
        style={[
          e.tarjeta,
          { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '700' }}>{t.titulo}</Text>
          <Text style={{ color: C.gris, fontSize: 13 }}>{t.filaDetalle}</Text>
        </View>
        <Text style={{ fontWeight: '700' }}>›</Text>
      </Pressable>
      <HojaCambiarClave visible={abierta} alCerrar={() => setAbierta(false)} />
    </>
  );
}
