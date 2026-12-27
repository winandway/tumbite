import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import {
  enlacePrivacidad,
  exigePermisoIaComercio,
  hayQuePedirPermisoIaComercio,
  plataformaComercio,
  textosLineaFotoComercio,
  textosPermisoIaComercio,
} from '@tumbite/compartido';
import { C, Modal, Text, abrirPagina, useSesion } from '@tumbite/movil';
import { BotonGrande, Tarjeta } from './piezas/ui';

const RUTA = '/datos/mi-restaurante/permiso-ia';

/**
 * C-COMERCIO-FOTO-SIN-PERMISO (26 dic 2026, orden de Richard) — todos los países. La ventana del
 * permiso existe SOLO en el iPhone (Apple 5.1.2(i)). En Android y en la web de Merchant no se le
 * pregunta nada al comercio: lee la foto de una vez y una línea junto al botón dice cómo se procesa.
 */
const PIDE_PERMISO = exigePermisoIaComercio(plataformaComercio(Platform.OS));

/** La línea que acompaña al botón de la foto en Android y en la web. En el iPhone no dibuja nada. */
export function LineaFotoIa() {
  const { idioma } = useSesion();
  if (PIDE_PERMISO) return null;
  const t = textosLineaFotoComercio(idioma);
  return (
    <Text testID="linea-foto-ia" style={{ color: '#666B73', fontSize: 12, lineHeight: 17 }}>
      {t.linea}{' '}
      <Text
        accessibilityRole="link"
        onPress={() => abrirPagina(enlacePrivacidad(idioma))}
        style={{ color: C.primario, textDecorationLine: 'underline', fontSize: 12 }}
      >
        {t.privacidad}
      </Text>
    </Text>
  );
}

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
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  async function asegurar(): Promise<boolean> {
    // C-COMERCIO-FOTO-SIN-PERMISO: en Android y en la web no hay nada que preguntar.
    if (!PIDE_PERMISO) return true;
    // C-PERMISO-IA-COMERCIO-QUITAR: se pregunta al servidor en CADA lectura; un «sí» quitado en Más no
    // puede seguir valiendo en una pantalla que ya estaba abierta.
    let permiso: boolean | null = null;
    try {
      permiso = (await api.pedir<{ permisoIa: boolean | null }>('GET', RUTA)).permisoIa;
    } catch (x) {
      // Sin poder leer la respuesta guardada, se pregunta: nunca se manda la foto sin el «sí».
      console.warn('permiso de IA: no se pudo leer; se pregunta', x);
    }
    if (!hayQuePedirPermisoIaComercio(permiso)) return true;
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
              onPress={() => abrirPagina(enlacePrivacidad(idioma))}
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

/**
 * C-PERMISO-IA-COMERCIO-QUITAR (22 dic 2026, auditor de tiendas; Apple 5.1.1(ii)) — todos los países. En
 * «Más»: si el comercio dio su permiso, lo puede quitar con un toque. Sin permiso, dice que no se manda
 * nada y que se preguntará en la próxima lectura. Quitarlo guarda el «no» en el servidor.
 */
export function FilaPermisoIaFoto() {
  const { api, idioma } = useSesion();
  const t = textosPermisoIaComercio(idioma);
  const [permiso, setPermiso] = useState<boolean | null | undefined>(undefined);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    // C-COMERCIO-FOTO-SIN-PERMISO: sin permiso que dar, tampoco hay fila para quitarlo.
    if (!PIDE_PERMISO) return;
    let vivo = true;
    api
      .pedir<{ permisoIa: boolean | null }>('GET', RUTA)
      .then((r) => vivo && setPermiso(r.permisoIa))
      .catch((x: unknown) => {
        console.warn('permiso de IA: no se pudo leer en Más', x);
        if (vivo) setError(x instanceof Error ? x.message : String(x));
      });
    return () => {
      vivo = false;
    };
  }, [api]);

  async function quitar() {
    setGuardando(true);
    setError('');
    try {
      await api.pedir('POST', RUTA, { acepto: false });
      setPermiso(false);
      setAviso(t.quitado);
    } catch (x) {
      setError(x instanceof Error ? x.message : String(x));
    } finally {
      setGuardando(false);
    }
  }

  if (!PIDE_PERMISO || (permiso === undefined && !error)) return null;
  return (
    <Tarjeta style={{ marginBottom: 12, gap: 8 }}>
      <View testID="fila-permiso-ia">
        <Text style={{ fontWeight: '800', fontSize: 16, color: C.secundario }}>{t.filaTitulo}</Text>
        <Text style={{ color: '#666B73', fontSize: 13, marginTop: 4, lineHeight: 19 }}>
          {aviso || (permiso === true ? t.filaDado : t.filaSinDar)}
        </Text>
        {error ? (
          <Text style={{ color: C.acento, fontSize: 13, marginTop: 4 }}>{error}</Text>
        ) : null}
      </View>
      {permiso === true ? (
        <BotonGrande
          texto={t.quitar}
          tipo="borde"
          desactivado={guardando}
          alTocar={() => void quitar()}
          testID="permiso-ia-quitar"
        />
      ) : null}
    </Tarjeta>
  );
}
