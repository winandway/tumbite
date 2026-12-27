import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, Share, Switch, TextInput, View } from 'react-native';
import * as Location from 'expo-location';
import {
  type Api,
  ErrorApi,
  type Idioma,
  TEXTOS_PREGUNTA_PANICO,
  enIdioma,
  numeroEmergencia,
} from '@tumbite/compartido';
import { Boton, C, Deslizador, e, Text } from '@tumbite/movil';
import {
  abrirMarcador,
  useAvisoEmergencia,
  useLugarEmergencia,
} from '@tumbite/movil/src/emergencia';
import { cargarAccesibilidad, fijarAuditiva } from './accesibilidad';
import { COLOR_TEXTO_DE_FONDO } from '@tumbite/movil';

/**
 * C-SEGURIDAD-REPARTIDOR (29 oct 2026), como el centro de seguridad de Dasher y Uber Driver:
 * llamar al número de emergencias del país, emergencia (avisa a nuestro equipo), compartir el
 * recorrido con un contacto y reportar un incidente.
 */
const T = {
  es: {
    titulo: 'Seguridad',
    emergencia: 'Emergencia',
    deslizarEmergencia: 'Desliza para emergencias',
    emergenciaAyuda: 'Avisa a nuestro equipo con tu ubicación.',
    seguro: '¿Avisar una emergencia? Nuestro equipo recibe tu ubicación ahora mismo.',
    si: 'Sí, avisar',
    no: 'No',
    llamar: (n: string) => `Llamar al ${n}`,
    avisado: 'Avisamos a nuestro equipo.',
    compartir: 'Compartir mi recorrido',
    compartirAyuda:
      'Manda un enlace a alguien de confianza para que vea dónde vas durante 12 horas.',
    mensaje: (url: string) => `Sigue mi recorrido de reparto en Divoox: ${url}`,
    copiado: 'Enlace copiado.',
    incidente: 'Reportar un incidente',
    motivos: {
      accidente: 'Accidente',
      acoso: 'Acoso',
      robo: 'Robo',
      animal: 'Animal suelto',
      otro: 'Otro',
    } as Record<string, string>,
    detalle: '¿Qué pasó?',
    enviar: 'Enviar el reporte',
    enviado: 'Recibimos tu reporte. Nuestro equipo te contacta.',
    auditiva: 'Tengo sordera o dificultad auditiva',
    auditivaAyuda:
      'El cliente y el restaurante verán que deben escribirte por el chat en vez de llamarte, y las ofertas vibrarán más fuerte.',
  },
  en: {
    titulo: 'Safety',
    emergencia: 'Emergency',
    deslizarEmergencia: 'Slide for emergency help',
    emergenciaAyuda: 'Alerts our team with your location.',
    seguro: 'Report an emergency? Our team gets your location right now.',
    si: 'Yes, alert',
    no: 'No',
    llamar: (n: string) => `Call ${n}`,
    avisado: 'We alerted our team.',
    compartir: 'Share my trip',
    compartirAyuda: 'Send a link to someone you trust so they can see where you are for 12 hours.',
    mensaje: (url: string) => `Follow my Divoox delivery trip: ${url}`,
    copiado: 'Link copied.',
    incidente: 'Report an incident',
    motivos: {
      accidente: 'Accident',
      acoso: 'Harassment',
      robo: 'Robbery',
      animal: 'Loose animal',
      otro: 'Other',
    } as Record<string, string>,
    detalle: 'What happened?',
    enviar: 'Send the report',
    enviado: 'We got your report. Our team will contact you.',
    auditiva: 'I’m deaf or hard of hearing',
    auditivaAyuda:
      'Customers and restaurants will see that they should text you in the chat instead of calling, and offers will vibrate harder.',
  },
};

function confirmar(mensaje: string, si: string, no: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(mensaje));
  return new Promise((r) =>
    Alert.alert(
      '',
      mensaje,
      [
        { text: no, style: 'cancel', onPress: () => r(false) },
        { text: si, style: 'destructive', onPress: () => r(true) },
      ],
      {
        // C-PASO-GUARDADO-ANTES: en Android otro aviso puede cerrar este sin respuesta: es «no».
        onDismiss: () => r(false),
      },
    ),
  );
}

export function Seguridad({
  api,
  idioma,
  pais,
}: {
  api: Api;
  idioma: Idioma;
  /** El país de su zona, o el último guardado en el teléfono (sin señal). */
  pais: string | null;
}) {
  const t = enIdioma(T, idioma);
  const numero = numeroEmergencia(pais);
  const lugarEmergencia = useLugarEmergencia(() => Location.getLastKnownPositionAsync());
  const { sinAviso, avisar } = useAvisoEmergencia();
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [motivo, setMotivo] = useState('');
  const [detalle, setDetalle] = useState('');
  const falla = (x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x));
  const [auditiva, setAuditiva] = useState(false);
  useEffect(() => {
    cargarAccesibilidad(api).then(setAuditiva).catch(falla);
  }, [api]);
  async function cambiarAuditiva(v: boolean) {
    setError('');
    setAuditiva(v);
    try {
      await api.pedir('PUT', '/datos/repartidor/accesibilidad', { dificultadAuditiva: v });
      fijarAuditiva(v);
    } catch (x) {
      setAuditiva(!v);
      falla(x);
    }
  }

  /** Desliza y confirma: avisa al equipo. Llamar no depende de esto (el botón de arriba). */
  async function emergencia() {
    if (!(await confirmar(t.seguro, t.si, t.no))) return;
    setError('');
    setAviso('');
    await avisar(
      () => api.pedir('POST', '/datos/repartidor/emergencia', lugarEmergencia()),
      () => setAviso(t.avisado),
    );
  }
  async function compartir() {
    setError('');
    try {
      const r = await api.pedir<{ url: string }>(
        'POST',
        '/datos/repartidor/compartir-recorrido',
        {},
      );
      if (Platform.OS === 'web' && navigator.clipboard) {
        await navigator.clipboard.writeText(t.mensaje(r.url));
        setAviso(t.copiado);
      } else await Share.share({ message: t.mensaje(r.url) });
    } catch (x) {
      falla(x);
    }
  }
  async function reportar() {
    setError('');
    try {
      await api.pedir('POST', '/datos/repartidor/incidentes', {
        motivo,
        detalle,
        ...lugarEmergencia(),
      });
      setMotivo('');
      setDetalle('');
      setAviso(t.enviado);
    } catch (x) {
      falla(x);
    }
  }

  return (
    <View style={{ padding: 16, gap: 12 }} testID="seguridad">
      {/* C-EMERGENCIA-LLAMA-PRIMERO: siempre y de primero. No pide nada al servidor ni a la red. */}
      {aviso ? (
        <Boton
          testID="seguridad-llamar"
          icono="call-outline"
          texto={t.llamar(numero)}
          alTocar={() => abrirMarcador(numero)}
        />
      ) : null}
      {error ? <Text style={e.error}>{error}</Text> : null}
      {aviso ? <Text style={{ color: C.exito, fontWeight: '700' }}>{aviso}</Text> : null}
      <View style={[e.tarjeta, { gap: 8 }]}>
        {/* C-REDISENO-DRIVER: la emergencia se desliza (un toque en el bolsillo no la dispara);
            después, como siempre, se confirma y se avisa al equipo con la ubicación. */}
        <Deslizador
          variante="accion"
          tono="marca"
          testID="seguridad-emergencia"
          texto={t.deslizarEmergencia}
          accionLector={t.emergencia}
          alConfirmar={() => emergencia()}
        />
        <Text style={{ color: '#666B73', fontSize: 13 }}>{t.emergenciaAyuda}</Text>
        {sinAviso ? (
          <Text
            accessibilityRole="alert"
            testID="emergencia-sin-aviso"
            style={{ color: '#C20A1A', fontSize: 15 }}
          >
            {enIdioma(TEXTOS_PREGUNTA_PANICO, idioma).sinAviso}
          </Text>
        ) : null}
      </View>
      <View style={[e.tarjeta, { gap: 6 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ flex: 1, fontWeight: '700', color: C.secundario }}>{t.auditiva}</Text>
          <Switch
            value={auditiva}
            onValueChange={(v) => void cambiarAuditiva(v)}
            accessibilityLabel={t.auditiva}
          />
        </View>
        <Text style={{ color: '#666B73', fontSize: 13 }}>{t.auditivaAyuda}</Text>
      </View>
      <View style={[e.tarjeta, { gap: 6 }]}>
        <Boton texto={t.compartir} alTocar={() => void compartir()} secundario />
        <Text style={{ color: '#666B73', fontSize: 13 }}>{t.compartirAyuda}</Text>
      </View>
      <View style={[e.tarjeta, { gap: 8 }]}>
        <Text style={{ fontWeight: '800', fontSize: 17, color: C.secundario }}>{t.incidente}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {Object.entries(t.motivos).map(([k, texto]) => (
            <Pressable
              key={k}
              onPress={() => setMotivo(k)}
              accessibilityRole="radio"
              accessibilityState={{ checked: motivo === k }}
              style={{
                paddingVertical: 6,
                paddingHorizontal: 10,
                borderRadius: 12,
                borderWidth: motivo === k ? 2 : 1,
                borderColor: motivo === k ? C.secundario : '#D6D8DC',
              }}
            >
              <Text
                style={{ fontWeight: '700', color: motivo === k ? C.secundario : C.secundario }}
              >
                {texto}
              </Text>
            </Pressable>
          ))}
        </View>
        <TextInput
          placeholderTextColor={COLOR_TEXTO_DE_FONDO}
          value={detalle}
          onChangeText={setDetalle}
          placeholder={t.detalle}
          accessibilityLabel={t.detalle}
          multiline
          style={[e.input, { minHeight: 70 }]}
        />
        {motivo && detalle.trim().length >= 3 ? (
          <Boton texto={t.enviar} alTocar={() => void reportar()} />
        ) : null}
      </View>
    </View>
  );
}
