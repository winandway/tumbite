import { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, Pressable, Share, View } from 'react-native';
import { ErrorApi, enIdioma } from '@tumbite/compartido';
import { Boton, C, Text, useSesion } from '@tumbite/movil';
import { Tarjeta } from '../comida/piezas';
import { SOLO_VIAJES } from '../variante';

/**
 * C-RECIBO-VIAJE (25 dic 2026, pedido de los clientes) — todos los países. Cómo recibe el pasajero
 * su «Recibo de viaje» (no es factura fiscal):
 *
 * - `PreguntaRecibo`: al terminar el viaje, «¿Quieres tu recibo?» con «Por correo» y «No, gracias»
 *   (y «Por WhatsApp» solo cuando el servidor dice que está disponible para esta persona hoy),
 *   y la casilla «Recordar mi elección». Con la elección recordada no vuelve a preguntar
 *   (C-RECIBO-SOLO-SI-LO-PIDE). Donde la ley manda el recibo siempre, solo avisa que ya salió.
 * - `AccionesRecibo`: en el recibo de «Mis viajes», «Descargar PDF», «Compartir» y «Enviar a mi correo»
 *   (y «Enviar a mi WhatsApp», si está disponible).
 * - `PreferenciaRecibo`: en Cuenta, la elección guardada, para cambiarla.
 *
 * Compartir usa la hoja del teléfono (WhatsApp, mensajes, lo que tenga): a Divoox no le cuesta nada.
 */
export const TEXTOS_RECIBO_ENTREGA = {
  es: {
    pregunta: '¿Quieres tu recibo?',
    detalle: 'Te lo enviamos con el detalle del viaje. Siempre queda guardado en Mis viajes.',
    porCorreo: 'Por correo',
    porWhatsapp: SOLO_VIAJES ? '' : 'Por WhatsApp',
    noGracias: 'No, gracias',
    recordar: 'Recordar mi elección',
    enviadoA: (correo: string) => `Te enviamos el recibo a ${correo}.`,
    yaEnviado: 'Ya te enviamos este recibo por correo. Si no lo encuentras, descárgalo en PDF.',
    enviadoWhatsapp: SOLO_VIAJES ? '' : 'Te enviamos el recibo por WhatsApp.',
    yaEnviadoWhatsapp: SOLO_VIAJES
      ? ''
      : 'Ya te enviamos este recibo por WhatsApp. Si no lo encuentras, descárgalo en PDF.',
    prefSiempre: 'Te llega por correo al terminar cada viaje. Aquí el recibo es obligatorio.',
    sinCorreo: 'Agrega tu correo en tu cuenta para recibir el recibo por correo.',
    listo: 'Listo. Tu recibo queda guardado en Mis viajes.',
    pdf: 'Descargar PDF',
    compartir: 'Compartir',
    enviarCorreo: 'Enviar a mi correo',
    enviarWhatsapp: SOLO_VIAJES ? '' : 'Enviar a mi WhatsApp',
    copiado: 'Enlace copiado',
    mensaje: (url: string) => `Mi recibo de viaje de Divoox: ${url}`,
    titulo: 'Recibo de viaje',
    prefCorreo: 'Te llega por correo al terminar cada viaje.',
    prefWhatsapp: SOLO_VIAJES
      ? ''
      : 'Te llega por WhatsApp al terminar cada viaje. Si ese día no se puede, te preguntamos.',
    prefNinguno: 'No te lo enviamos. Siempre está en Mis viajes.',
    prefPreguntar: 'Te preguntamos al terminar cada viaje.',
    cambiarCorreo: 'Recibirlo por correo',
    cambiarWhatsapp: SOLO_VIAJES ? '' : 'Recibirlo por WhatsApp',
    cambiarNinguno: 'No recibirlo',
    cambiarPreguntar: 'Preguntarme cada vez',
  },
  en: {
    pregunta: 'Want your receipt?',
    detalle: 'We’ll send it with your ride details. It’s always saved in My rides.',
    porCorreo: 'By email',
    porWhatsapp: SOLO_VIAJES ? '' : 'On WhatsApp',
    noGracias: 'No, thanks',
    recordar: 'Remember my choice',
    enviadoA: (correo: string) => `We sent your receipt to ${correo}.`,
    yaEnviado: 'We already emailed you this receipt. If you can’t find it, download the PDF.',
    enviadoWhatsapp: SOLO_VIAJES ? '' : 'We sent your receipt on WhatsApp.',
    yaEnviadoWhatsapp: SOLO_VIAJES
      ? ''
      : 'We already sent you this receipt on WhatsApp. If you can’t find it, download the PDF.',
    prefSiempre: 'You get it by email after every ride. A receipt is required here.',
    sinCorreo: 'Add your email in your account to get your receipt by email.',
    listo: 'Done. Your receipt is saved in My rides.',
    pdf: 'Download PDF',
    compartir: 'Share',
    enviarCorreo: 'Send to my email',
    enviarWhatsapp: SOLO_VIAJES ? '' : 'Send to my WhatsApp',
    copiado: 'Link copied',
    mensaje: (url: string) => `My Divoox ride receipt: ${url}`,
    titulo: 'Ride receipt',
    prefCorreo: 'You get it by email after every ride.',
    prefWhatsapp: SOLO_VIAJES
      ? ''
      : 'You get it on WhatsApp after every ride. If it isn’t available that day, we ask you.',
    prefNinguno: 'We don’t send it. It’s always in My rides.',
    prefPreguntar: 'We ask you after every ride.',
    cambiarCorreo: 'Get it by email',
    cambiarWhatsapp: SOLO_VIAJES ? '' : 'Get it on WhatsApp',
    cambiarNinguno: 'Don’t send it',
    cambiarPreguntar: 'Ask me every time',
  },
};

type Canal = 'correo' | 'whatsapp' | 'ninguno' | null;
/** Lo dice el servidor; sin él (o apagado), la pantalla queda como siempre. */
type PorWhatsapp = { disponible: boolean; numero: string; enviado?: boolean };
type Entrega = {
  terminado: boolean;
  canal: Canal;
  siempre: boolean;
  enviado: boolean;
  tieneCorreo: boolean;
  correo: string;
  preguntar: boolean;
  whatsapp?: PorWhatsapp;
};

const mensajeDe = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));

/** La casilla «Recordar mi elección»: cuadro con su marca, a un toque. */
function Casilla({
  marcada,
  alTocar,
  texto,
}: {
  marcada: boolean;
  alTocar: () => void;
  texto: string;
}) {
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: marcada }}
      testID="recibo-recordar"
      hitSlop={8}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 6,
          borderWidth: 2,
          borderColor: marcada ? C.secundario : '#C9CDD3',
          backgroundColor: marcada ? C.secundario : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {marcada ? <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>✓</Text> : null}
      </View>
      <Text style={{ color: C.secundario, flexShrink: 1 }}>{texto}</Text>
    </Pressable>
  );
}

/** Al terminar el viaje: la pregunta del recibo, o el aviso de que ya salió por correo. */
export function PreguntaRecibo({ viajeId }: { viajeId: string }) {
  const { api, idioma } = useSesion();
  const t = enIdioma(TEXTOS_RECIBO_ENTREGA, idioma);
  const [e, setE] = useState<Entrega | null>(null);
  const [recordar, setRecordar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [ocupadoWhatsapp, setOcupadoWhatsapp] = useState(false);
  const [sinWhatsapp, setSinWhatsapp] = useState(false);
  const [hecho, setHecho] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let vivo = true;
    api
      .pedir<Entrega>('GET', `/datos/viajes/${viajeId}/recibo/entrega`)
      .then(async (x) => {
        // Donde el recibo es obligatorio y todavía no salió (el envío del cierre falló), se manda ahora.
        if (x.siempre && !x.enviado && x.tieneCorreo) {
          const r = await api.pedir<{ enviado: boolean; yaEnviado: boolean }>(
            'POST',
            `/datos/viajes/${viajeId}/recibo/enviar`,
            {},
          );
          x = { ...x, enviado: r.enviado || r.yaEnviado };
        }
        if (vivo) setE(x);
      })
      // Sin respuesta no se pregunta: el recibo sigue en «Mis viajes».
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api, viajeId]);

  async function porCorreo() {
    setError('');
    setOcupado(true);
    try {
      const r = await api.pedir<{ correo: string; yaEnviado?: boolean }>(
        'POST',
        `/datos/viajes/${viajeId}/recibo/enviar`,
        {
          recordar,
        },
      );
      setHecho(r.yaEnviado ? t.yaEnviado : t.enviadoA(r.correo));
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setOcupado(false);
    }
  }
  async function porWhatsapp() {
    setError('');
    setOcupadoWhatsapp(true);
    try {
      const r = await api.pedir<{ yaEnviado?: boolean }>(
        'POST',
        `/datos/viajes/${viajeId}/recibo/enviar`,
        { canal: 'whatsapp', recordar },
      );
      setHecho(r.yaEnviado ? t.yaEnviadoWhatsapp : t.enviadoWhatsapp);
    } catch (x) {
      // No salió: queda «Por correo» a la vista, sin un botón que vuelva a fallar.
      setSinWhatsapp(true);
      setError(mensajeDe(x));
    } finally {
      setOcupadoWhatsapp(false);
    }
  }
  async function noGracias() {
    setError('');
    if (!recordar) {
      setHecho(t.listo);
      return;
    }
    setOcupado(true);
    try {
      await api.pedir('PUT', '/datos/recibos/preferencia', { canal: 'ninguno' });
      setHecho(t.listo);
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setOcupado(false);
    }
  }

  if (!e?.terminado) return null;
  if (hecho || e.enviado || (!SOLO_VIAJES && e.whatsapp?.enviado))
    return (
      <Text testID="recibo-enviado" style={{ color: C.exito, fontWeight: '700' }}>
        {hecho || (e.enviado ? t.enviadoA(e.correo) : t.enviadoWhatsapp)}
      </Text>
    );
  if (!e.preguntar) return null;
  // C-IPHONE-SOLO-VIAJES: en el iPhone de viajes el recibo va por correo, PDF o compartir.
  const conWhatsapp = !SOLO_VIAJES && Boolean(e.whatsapp?.disponible) && !sinWhatsapp;
  return (
    <Tarjeta>
      <View testID="recibo-pregunta" style={{ gap: 8 }}>
        <Text style={{ fontWeight: '700', fontSize: 18, color: C.secundario }}>{t.pregunta}</Text>
        <Text style={{ color: '#666B73' }}>
          {e.tieneCorreo || conWhatsapp ? t.detalle : t.sinCorreo}
        </Text>
        {e.tieneCorreo ? (
          <Boton
            texto={`${t.porCorreo} · ${e.correo}`}
            alTocar={() => void porCorreo()}
            cargando={ocupado}
            exito
            testID="recibo-por-correo"
          />
        ) : null}
        {!SOLO_VIAJES && conWhatsapp ? (
          <Boton
            texto={`${t.porWhatsapp} · ${e.whatsapp?.numero ?? ''}`}
            alTocar={() => void porWhatsapp()}
            cargando={ocupadoWhatsapp}
            exito
            testID="recibo-por-whatsapp"
          />
        ) : null}
        <Boton
          texto={t.noGracias}
          alTocar={() => void noGracias()}
          secundario
          testID="recibo-no-gracias"
        />
        <Casilla marcada={recordar} alTocar={() => setRecordar((x) => !x)} texto={t.recordar} />
        {error ? (
          <Text accessibilityRole="alert" style={{ color: C.primario, fontWeight: '700' }}>
            {error}
          </Text>
        ) : null}
      </View>
    </Tarjeta>
  );
}

type Accion = 'pdf' | 'compartir' | 'correo' | 'whatsapp';

/** En el recibo de «Mis viajes»: descargar el PDF, compartirlo o mandarlo al correo o al WhatsApp. */
export function AccionesRecibo({ viajeId }: { viajeId: string }) {
  const { api, idioma } = useSesion();
  const t = enIdioma(TEXTOS_RECIBO_ENTREGA, idioma);
  const [ocupado, setOcupado] = useState<Accion | ''>('');
  const [conWhatsapp, setConWhatsapp] = useState(false);
  const [ok, setOk] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let vivo = true;
    api
      .pedir<Entrega>('GET', `/datos/viajes/${viajeId}/recibo/entrega`)
      .then((x) => vivo && setConWhatsapp(Boolean(x.whatsapp?.disponible)))
      // Sin respuesta quedan las acciones de siempre.
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api, viajeId]);

  async function con(accion: Accion, hacer: () => Promise<void>) {
    setError('');
    setOk('');
    setOcupado(accion);
    try {
      await hacer();
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setOcupado('');
    }
  }
  const enlace = () =>
    api.pedir<{ url: string; pdf: string }>('POST', `/datos/viajes/${viajeId}/recibo/enlace`, {});

  return (
    <View testID="recibo-acciones" style={{ gap: 8, marginTop: 12 }}>
      <Boton
        texto={t.pdf}
        cargando={ocupado === 'pdf'}
        testID="recibo-pdf"
        alTocar={() =>
          void con('pdf', async () => void (await Linking.openURL((await enlace()).pdf)))
        }
      />
      <Boton
        texto={t.compartir}
        secundario
        cargando={ocupado === 'compartir'}
        testID="recibo-compartir"
        alTocar={() =>
          void con('compartir', async () => {
            const mensaje = t.mensaje((await enlace()).url);
            if (Platform.OS === 'web' && navigator.clipboard) {
              await navigator.clipboard.writeText(mensaje);
              setOk(t.copiado);
            } else await Share.share({ message: mensaje });
          })
        }
      />
      <Boton
        texto={t.enviarCorreo}
        secundario
        cargando={ocupado === 'correo'}
        testID="recibo-enviar-correo"
        alTocar={() =>
          void con('correo', async () => {
            const r = await api.pedir<{ correo: string; yaEnviado?: boolean }>(
              'POST',
              `/datos/viajes/${viajeId}/recibo/enviar`,
              {},
            );
            setOk(r.yaEnviado ? t.yaEnviado : t.enviadoA(r.correo));
          })
        }
      />
      {!SOLO_VIAJES && conWhatsapp ? (
        <Boton
          texto={t.enviarWhatsapp}
          secundario
          cargando={ocupado === 'whatsapp'}
          testID="recibo-enviar-whatsapp"
          alTocar={() =>
            void con('whatsapp', async () => {
              // Salga o no, el botón se quita: uno por viaje, y si falla quedan el correo y el PDF.
              setConWhatsapp(false);
              const r = await api.pedir<{ yaEnviado?: boolean }>(
                'POST',
                `/datos/viajes/${viajeId}/recibo/enviar`,
                { canal: 'whatsapp' },
              );
              setOk(r.yaEnviado ? t.yaEnviadoWhatsapp : t.enviadoWhatsapp);
            })
          }
        />
      ) : null}
      {ok ? (
        <Text testID="recibo-accion-ok" style={{ color: C.exito, fontWeight: '700' }}>
          {ok}
        </Text>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: C.primario, fontWeight: '700' }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

type Preferencia = {
  canal: Canal;
  tieneCorreo: boolean;
  siempre?: boolean;
  whatsapp?: PorWhatsapp;
};

/** En Cuenta: la elección guardada del recibo, con sus opciones para cambiarla. */
export function PreferenciaRecibo() {
  const { api, idioma } = useSesion();
  const t = enIdioma(TEXTOS_RECIBO_ENTREGA, idioma);
  const [p, setP] = useState<Preferencia | null>(null);
  const [error, setError] = useState('');
  const cargar = useCallback(
    () =>
      api
        .pedir<Preferencia>('GET', '/datos/recibos/preferencia')
        .then(setP)
        .catch(() => undefined),
    [api],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);
  if (!p) return null;
  const cambiar = (canal: Canal) => {
    setError('');
    void api
      .pedir('PUT', '/datos/recibos/preferencia', { canal })
      .then(() => setP({ ...p, canal }))
      .catch((x: unknown) => setError(mensajeDe(x)));
  };
  const opciones: [Canal, string, string][] = [
    ['correo', t.cambiarCorreo, 'recibo-pref-correo'],
    ['whatsapp', t.cambiarWhatsapp, 'recibo-pref-whatsapp'],
    ['ninguno', t.cambiarNinguno, 'recibo-pref-ninguno'],
    [null, t.cambiarPreguntar, 'recibo-pref-preguntar'],
  ];
  return (
    <Tarjeta>
      <View testID="recibo-preferencia" style={{ gap: 6 }}>
        <Text style={{ fontWeight: '700', color: C.secundario }}>{t.titulo}</Text>
        <Text style={{ color: '#666B73' }}>
          {p.siempre
            ? t.prefSiempre
            : p.canal === 'correo'
              ? t.prefCorreo
              : p.canal === 'whatsapp'
                ? t.prefWhatsapp
                : p.canal === 'ninguno'
                  ? t.prefNinguno
                  : t.prefPreguntar}
        </Text>
        <View accessibilityRole="radiogroup" style={{ gap: 2, marginTop: 4 }}>
          {opciones
            // Donde el recibo es obligatorio no hay nada que elegir.
            .filter(() => !p.siempre)
            .filter(([canal]) => canal !== 'correo' || p.tieneCorreo)
            // WhatsApp, solo si está disponible hoy (o si ya es su elección, para poder verla y cambiarla).
            .filter(
              ([canal]) => canal !== 'whatsapp' || p.whatsapp?.disponible || p.canal === 'whatsapp',
            )
            .map(([canal, texto, id]) => {
              const elegido = p.canal === canal;
              return (
                <Pressable
                  key={id}
                  onPress={() => cambiar(canal)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: elegido }}
                  testID={id}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }}
                >
                  <View
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: 9,
                      borderWidth: 2,
                      borderColor: elegido ? C.secundario : '#C9CDD3',
                      backgroundColor: elegido ? C.secundario : 'transparent',
                    }}
                  />
                  <Text style={{ color: C.secundario, flexShrink: 1 }}>{texto}</Text>
                </Pressable>
              );
            })}
        </View>
        {!p.tieneCorreo ? <Text style={{ color: '#666B73' }}>{t.sinCorreo}</Text> : null}
        {error ? (
          <Text accessibilityRole="alert" style={{ color: C.primario, fontWeight: '700' }}>
            {error}
          </Text>
        ) : null}
      </View>
    </Tarjeta>
  );
}
