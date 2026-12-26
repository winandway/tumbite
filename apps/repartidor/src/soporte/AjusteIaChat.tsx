import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { ErrorApi, versionAvisoIa } from '@tumbite/compartido';
import { Boton, C, Modal, Text, e, useSesion } from '@tumbite/movil';
import { AvisoIa } from '../papeles/AvisoIa';
import { DetalleAvisoIa } from '../papeles/DetalleAvisoIa';
import { loSabido, recordarLoSabido } from '../papeles/avisoFotoProveedor';
import { plataformaAviso } from '../papeles/textosAvisoIa';

const T = {
  es: {
    ajuste: 'Revisión con inteligencia artificial',
    // C-AVISO-IA-AMIGABLE (12 dic 2026): una línea; el texto completo, a un toque en «Leer más».
    ayuda:
      'La revisión la hace un servicio de inteligencia artificial de un proveedor externo. Si lo retiras, lo revisa una persona.',
    leerMas: 'Leer más',
    permitido: 'Permitida',
    noPermitido: 'Solo revisión por una persona',
    sinContestar: 'Sin contestar',
    retirar: 'Retirar el permiso',
    permitir: 'Dar el permiso',
    error: 'No pudimos guardar el cambio. Inténtalo otra vez.',
  },
  en: {
    ajuste: 'Review with artificial intelligence',
    ayuda:
      'The review is done by an artificial intelligence service from an outside provider. If you withdraw it, a person reviews them.',
    leerMas: 'Read more',
    permitido: 'Allowed',
    noPermitido: 'Review by a person only',
    sinContestar: 'Not answered',
    retirar: 'Withdraw permission',
    permitir: 'Give permission',
    error: 'We couldn’t save the change. Please try again.',
  },
} as const;

/**
 * C-AVISO-IA-UNICO (21 nov 2026) — todos los países. En el perfil: el mismo permiso del aviso de IA
 * se puede retirar o volver a dar cuando se quiera, en cualquier plataforma (Apple 5.1.1(ii)). En el
 * iPhone vale para las fotos de verificación y el chat de ayuda; en Android, solo para las fotos
 * (C-CAMILA-ANDROID-SIN-PERMISO: el chat ahí no pide permiso). Retirarlo corta el envío al momento (lo hace cumplir el
 * servidor); darlo lo reanuda y lo pendiente pasa por la revisión automática.
 */
export function AjusteIaChat() {
  const { api, idioma } = useSesion();
  const t = idioma === 'en' ? T.en : T.es;
  const [permiso, setPermiso] = useState<boolean | null | undefined>(undefined);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [detalle, setDetalle] = useState(false);
  const [aviso, setAviso] = useState(false);
  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ permisoIa?: boolean | null }>('GET', '/datos/conductor/verificacion')
      .then((v) => vivo && setPermiso(v.permisoIa ?? null))
      // Sin señal no se inventa un estado: el ajuste no se dibuja hasta saberlo.
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api]);
  if (permiso === undefined) return null;
  /** C-LINEA-FOTO-PROVEEDOR: la línea de las fotos sale o se quita en ese momento. */
  const cambio = (acepto: boolean) => {
    setPermiso(acepto);
    recordarLoSabido({ ...loSabido(), permisoIa: acepto });
  };
  const cambiar = async (acepto: boolean) => {
    setOcupado(true);
    setError('');
    try {
      const r = await api.pedir<{ permisoIa: boolean }>('POST', '/datos/conductor/aviso-ia', {
        acepto,
        plataforma: plataformaAviso(Platform.OS),
        desde: 'perfil',
        aviso: versionAvisoIa(plataformaAviso(Platform.OS)),
      });
      cambio(r.permisoIa);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : t.error);
    } finally {
      setOcupado(false);
    }
  };
  return (
    <View testID="ajuste-ia-chat" style={[e.tarjeta, { gap: 8 }]}>
      <Text style={{ fontWeight: '700', fontSize: 15 }}>{t.ajuste}</Text>
      <Text
        testID="ajuste-ia-chat-estado"
        style={{
          fontWeight: '700',
          // Verde solo cuando hay un permiso dado; lo demás, neutro (no es un problema).
          color: permiso ? C.exito : C.secundario,
        }}
      >
        {permiso === null ? t.sinContestar : permiso ? t.permitido : t.noPermitido}
      </Text>
      <Text style={{ color: '#666B73', fontSize: 13, lineHeight: 18 }}>
        {t.ayuda}{' '}
        <Text
          accessibilityRole="link"
          onPress={() => setDetalle(true)}
          testID="ajuste-ia-leer-mas"
          style={{
            fontSize: 13,
            fontWeight: '700',
            color: '#101010',
            textDecorationLine: 'underline',
          }}
        >
          {t.leerMas}
        </Text>
      </Text>
      <Modal
        visible={aviso}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setAviso(false)}
      >
        <AvisoIa
          api={api}
          idioma={idioma}
          desde="perfil"
          alListo={(acepto) => {
            cambio(acepto);
            setAviso(false);
          }}
        />
      </Modal>
      <DetalleAvisoIa idioma={idioma} visible={detalle} alCerrar={() => setDetalle(false)} />
      <Boton
        texto={permiso ? t.retirar : t.permitir}
        secundario
        // Dictamen del 12 dic 2026: «Dar el permiso» no guarda nada con un toque; abre el mismo aviso,
        // con la casilla sin marcar. Retirarlo sí es un solo toque.
        alTocar={() => (permiso ? void cambiar(false) : setAviso(true))}
        cargando={ocupado}
        testID="ajuste-ia-chat-cambiar"
      />
      {error ? (
        <Text style={e.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
