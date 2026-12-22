import { type ReactNode, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import {
  enlacePrivacidad,
  hayQuePedirPermisoIaComercio,
  textosPermisoIaComercio,
} from '@tumbite/compartido';
import { C, Modal, Text, useSesion } from '@tumbite/movil';
import { BotonGrande } from './piezas/ui';

const RUTA = '/datos/mi-restaurante/permiso-ia';

/**
 * C-PERMISO-IA-COMERCIO (22 dic 2026, Apple 5.1.2(i)) — todos los países. Antes de mandar la foto de un
 * producto, de una lista de precios o del menú a la IA, Merchant muestra el aviso y espera un «sí» o
 * un «no». Uso: `const ia = usePermisoIaFoto();` … `if (!(await ia.asegurar())) return aviso(ia.aMano)`
 * y `{ia.aviso}` dentro de la pantalla. Solo un «sí» guardado en el servidor deja pasar sin preguntar.
 */
export function usePermisoIaFoto(): {
  asegurar: () => Promise<boolean>;
  aviso: ReactNode;
  aMano: string;
} {
  const { api, idioma } = useSesion();
  const t = textosPermisoIaComercio(idioma);
  const [abierto, setAbierto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const permiso = useRef<boolean | null | undefined>(undefined);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  async function asegurar(): Promise<boolean> {
    if (permiso.current === undefined) {
      try {
        permiso.current = (await api.pedir<{ permisoIa: boolean | null }>('GET', RUTA)).permisoIa;
      } catch (x) {
        // Sin poder leer la respuesta guardada, se pregunta: nunca se manda la foto sin el «sí».
        console.warn('permiso de IA: no se pudo leer; se pregunta', x);
        permiso.current = null;
      }
    }
    if (!hayQuePedirPermisoIaComercio(permiso.current)) return true;
    setError('');
    setAbierto(true);
    return new Promise<boolean>((r) => {
      resolver.current = r;
    });
  }

  function cerrar(ok: boolean) {
    setAbierto(false);
    resolver.current?.(ok);
    resolver.current = null;
  }

  async function decidir(acepto: boolean) {
    setGuardando(true);
    setError('');
    try {
      await api.pedir('POST', RUTA, { acepto });
      permiso.current = acepto;
      cerrar(acepto);
    } catch (x) {
      setError(x instanceof Error ? x.message : String(x));
    } finally {
      setGuardando(false);
    }
  }

  const aviso = abierto ? (
    <Modal transparent animationType="slide" onRequestClose={() => cerrar(false)}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }}>
        <View
          testID="permiso-ia-foto"
          style={{
            backgroundColor: '#fff',
            borderTopLeftRadius: 18,
            borderTopRightRadius: 18,
            padding: 20,
            gap: 14,
            maxHeight: '85%',
          }}
        >
          <ScrollView contentContainerStyle={{ gap: 12 }}>
            <Text style={{ fontSize: 20, fontWeight: '700', color: C.texto }}>{t.titulo}</Text>
            <Text style={{ fontSize: 15, lineHeight: 22, color: C.texto }}>{t.texto}</Text>
            <Pressable
              accessibilityRole="link"
              onPress={() => void Linking.openURL(enlacePrivacidad(idioma))}
            >
              <Text style={{ fontSize: 15, color: C.primario, textDecorationLine: 'underline' }}>
                {t.politica}
              </Text>
            </Pressable>
            {error ? <Text style={{ color: C.acento, fontSize: 14 }}>{error}</Text> : null}
          </ScrollView>
          <BotonGrande
            texto={t.acepto}
            desactivado={guardando}
            alTocar={() => void decidir(true)}
            testID="permiso-ia-si"
          />
          <BotonGrande
            texto={t.noAcepto}
            tipo="borde"
            desactivado={guardando}
            alTocar={() => void decidir(false)}
            testID="permiso-ia-no"
          />
        </View>
      </View>
    </Modal>
  ) : null;

  return { asegurar, aviso, aMano: t.aMano };
}
