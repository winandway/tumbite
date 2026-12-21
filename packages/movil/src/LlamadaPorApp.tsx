import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, Vibration, View } from 'react-native';
// El WebRTC nativo de LiveKit se pone al cargar el audio, antes de usar livekit-client.
import { empezarAudio, hayAltavoz, terminarAudio, usarAltavoz } from './audioLlamada';
import { Room, RoomEvent } from 'livekit-client';
import { Icono, type NombreIcono, Text } from './diseno';
import { Modal } from './Hoja';
import { useSesion } from './sesion';
import { Boton, C } from './ui';
import {
  type EntradaLlamada,
  type FaseLlamada,
  type FinLlamada,
  type LlamadaAppDelViaje,
  FINES_CON_NUMERO,
  faseAlCambiarEntrante,
  esFalloDeMicrofono,
  finSegunServidor,
  lineaDeEstado,
  telefonoVisible,
  textosLlamada,
} from './llamadaApp';

/**
 * C-LLAMADA-APP (16 dic 2026, sí de Richard por Gerencia): «Llamar por la app» en el viaje y la
 * pantalla de llamada (saliente, entrante y en curso), como la «Llamada gratuita» de Uber [REA]:
 * suena en la app del otro, se habla por internet y nadie ve el número de nadie. El servidor da el
 * permiso de cada llamada; aquí solo se entra a la sala con micrófono (nunca cámara).
 *
 * No va en el índice de @tumbite/movil: solo Driver y la app de clientes la importan (Merchant no
 * lleva LiveKit ni micrófono).
 */
export function LlamadaPorApp({
  viajeId,
  llamada,
  soy,
  nombreOtro,
  idioma,
  alCambiar,
}: {
  viajeId: string;
  llamada: LlamadaAppDelViaje | null | undefined;
  /** Quién usa esta app en el viaje. */
  soy: 'cliente' | 'conductor';
  /** El primer nombre del otro, si se sabe. */
  nombreOtro?: string | null;
  idioma: string;
  /** Para que la pantalla del viaje se refresque al terminar (deja de «sonar»). */
  alCambiar?: () => void;
}) {
  const { api } = useSesion();
  const t = textosLlamada(idioma);
  const [fase, setFase] = useState<FaseLlamada>({ tipo: 'nada' });
  const [silencio, setSilencio] = useState(false);
  const [altavoz, setAltavoz] = useState(false);
  const [ahora, setAhora] = useState(0);
  const sala = useRef<Room | null>(null);
  // La fase al día para lo que llega de la sala y del sondeo (fuera del dibujo).
  const faseRef = useRef(fase);
  useEffect(() => {
    faseRef.current = fase;
  });
  const ruta = `/datos/viajes/${viajeId}/llamada-app`;
  const quien = soy === 'cliente' ? t.conductor : t.pasajero;
  const titulo = nombreOtro ? `${quien} · ${nombreOtro}` : quien;

  const salirDeSala = useCallback(async () => {
    const r = sala.current;
    sala.current = null;
    if (r) await r.disconnect().catch(() => undefined);
    await terminarAudio().catch(() => undefined);
    setSilencio(false);
    setAltavoz(false);
  }, [setSilencio, setAltavoz]);

  const terminar = useCallback(
    async (motivo: FinLlamada) => {
      await salirDeSala();
      setFase({ tipo: 'fin', motivo });
      alCambiar?.();
    },
    [alCambiar, salirDeSala],
  );

  /** Entra a la sala con el permiso del servidor y enciende el micrófono. */
  const entrar = useCallback(
    async (e: EntradaLlamada) => {
      await empezarAudio();
      const r = new Room({ adaptiveStream: false, dynacast: false });
      sala.current = r;
      r.on(RoomEvent.ParticipantConnected, () => {
        const f = faseRef.current;
        if (f.tipo === 'saliente') setFase({ tipo: 'en_curso', id: e.id, desde: Date.now() });
      });
      // El otro colgó o se cortó: se cierra la llamada de este lado también.
      r.on(RoomEvent.ParticipantDisconnected, () => {
        void api.pedir('POST', `${ruta}/${e.id}/terminar`, {}).catch(() => undefined);
        void terminar('terminada');
      });
      r.on(RoomEvent.Disconnected, () => {
        if (sala.current === r) void terminar('terminada');
      });
      await r.connect(e.url, e.token);
      await r.localParticipant.setMicrophoneEnabled(true);
      // Si el otro ya estaba (contestó antes de que esta app terminara de entrar).
      if (r.remoteParticipants.size > 0 && faseRef.current.tipo === 'saliente')
        setFase({ tipo: 'en_curso', id: e.id, desde: Date.now() });
    },
    [api, ruta, terminar],
  );

  const fallo = useCallback(
    async (id: string | null, x: unknown) => {
      if (id) void api.pedir('POST', `${ruta}/${id}/terminar`, {}).catch(() => undefined);
      await terminar(esFalloDeMicrofono(x) ? 'sin_microfono' : 'fallo');
    },
    [api, ruta, terminar],
  );

  const llamar = useCallback(async () => {
    setFase({ tipo: 'saliente', id: null });
    let id: string | null = null;
    try {
      const r = await api.pedir<{ llamada: EntradaLlamada }>('POST', ruta, {});
      id = r.llamada.id;
      setFase(
        r.llamada.estado === 'en_curso'
          ? { tipo: 'en_curso', id, desde: Date.now() }
          : { tipo: 'saliente', id },
      );
      await entrar(r.llamada);
    } catch (x) {
      await fallo(id, x);
    }
  }, [api, ruta, entrar, fallo]);

  const contestar = useCallback(async () => {
    if (fase.tipo !== 'entrante') return;
    const id = fase.id;
    setFase({ tipo: 'en_curso', id, desde: Date.now() });
    try {
      const r = await api.pedir<{ llamada: EntradaLlamada }>('POST', `${ruta}/${id}/contestar`, {});
      await entrar(r.llamada);
    } catch (x) {
      await fallo(id, x);
    }
  }, [api, ruta, fase, entrar, fallo]);

  const colgar = useCallback(async () => {
    const f = faseRef.current;
    const id =
      f.tipo === 'saliente' || f.tipo === 'entrante' || f.tipo === 'en_curso' ? f.id : null;
    let motivo: FinLlamada =
      f.tipo === 'entrante' ? 'rechazada' : f.tipo === 'saliente' ? 'colgada' : 'terminada';
    if (id) {
      const r = await api
        .pedir<{ estado: string }>('POST', `${ruta}/${id}/terminar`, {})
        .catch(() => null);
      motivo = (r && finSegunServidor(r.estado)) ?? motivo;
    }
    // Quien rechaza no necesita leer «no puede contestar»: se cierra sin más.
    if (f.tipo === 'entrante') {
      setFase({ tipo: 'nada' });
      alCambiar?.();
      return;
    }
    await terminar(motivo);
  }, [api, ruta, terminar, alCambiar]);

  // La llamada que suena: la trae el viaje (sondeo o aviso al celular). Se ajusta al dibujar, cuando
  // cambia la llamada que trae el viaje (sin efecto que encadene dibujos).
  const idEntrante = llamada?.entrante?.id ?? null;
  const [entranteVista, setEntranteVista] = useState<string | null>(null);
  if (idEntrante !== entranteVista) {
    setEntranteVista(idEntrante);
    const nueva = faseAlCambiarEntrante(entranteVista, llamada?.entrante, fase);
    if (nueva) setFase(nueva);
  }

  // Mientras suena, el celular vibra como una llamada.
  const sonando = fase.tipo === 'entrante';
  useEffect(() => {
    if (!sonando) return undefined;
    Vibration.vibrate([0, 900, 700], true);
    return () => Vibration.cancel();
  }, [sonando]);

  // Quien llama pregunta cada 2 s si le contestaron, rechazaron o se venció el timbre.
  useEffect(() => {
    if (fase.tipo !== 'saliente' || !fase.id) return;
    const id = fase.id;
    const reloj = setInterval(() => {
      void api
        .pedir<{ estado: string }>('GET', `${ruta}/${id}`)
        .then((r) => {
          if (faseRef.current.tipo !== 'saliente') return;
          const fin = finSegunServidor(r.estado);
          if (fin) void terminar(fin);
          else if (r.estado === 'en_curso' && (sala.current?.remoteParticipants.size ?? 0) > 0)
            setFase({ tipo: 'en_curso', id, desde: Date.now() });
        })
        .catch(() => undefined);
    }, 2000);
    return () => clearInterval(reloj);
  }, [api, ruta, fase, terminar]);

  // El reloj de la llamada en curso y el cierre solo del aviso final.
  useEffect(() => {
    if (fase.tipo === 'en_curso') {
      const r = setInterval(() => setAhora(Date.now()), 1000);
      return () => clearInterval(r);
    }
    if (fase.tipo === 'fin') {
      // Con «Llamar a su número» a la vista, la pantalla espera más para que dé tiempo a tocarlo.
      const conNumero = Boolean(llamada?.telefonoOtro) && FINES_CON_NUMERO.has(fase.motivo);
      const r = setTimeout(() => setFase({ tipo: 'nada' }), conNumero ? 10_000 : 3500);
      return () => clearTimeout(r);
    }
    return undefined;
  }, [fase, llamada?.telefonoOtro]);

  // Al salir de la pantalla del viaje, nunca queda una llamada abierta.
  useEffect(
    () => () => {
      void salirDeSala();
    },
    [salirDeSala],
  );

  const abierta = fase.tipo !== 'nada';
  const numero = llamada?.telefonoOtro ?? null;
  // C-LLAMADA-NUMERO: el marcador del teléfono primero (sirve sin internet); el aviso al servidor
  // va después y, si no hay señal, se pierde sin estorbar la llamada.
  const llamarAlNumero = () => {
    if (!numero) return;
    setFase({ tipo: 'nada' });
    void Linking.openURL(`tel:${numero}`).catch((e: unknown) =>
      console.error('llamada al número: no se abrió el marcador', e),
    );
    void api.pedir('POST', `/datos/viajes/${viajeId}/llamada-numero`, {}).catch(() => undefined);
  };
  return (
    <>
      {llamada?.disponible ? (
        <Boton
          texto={t.llamar}
          secundario
          icono="call-outline"
          testID="viaje-llamar-app"
          cargando={fase.tipo === 'saliente' && !fase.id}
          alTocar={() => void llamar()}
        />
      ) : null}
      {numero ? (
        <View style={{ gap: 4 }}>
          <Boton
            texto={t.llamarNumero}
            secundario
            icono="keypad-outline"
            testID="viaje-llamar-numero"
            alTocar={llamarAlNumero}
          />
          <Text
            testID="viaje-numero-otro"
            selectable
            style={{ color: C.gris, fontSize: 14, textAlign: 'center' }}
          >
            {t.suNumero(telefonoVisible(numero))}
          </Text>
        </View>
      ) : null}
      <Modal
        visible={abierta}
        transparent={false}
        animationType="fade"
        testID="llamada-app"
        onRequestClose={() => {
          if (fase.tipo === 'fin') setFase({ tipo: 'nada' });
        }}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: C.secundario,
            justifyContent: 'space-between',
            paddingHorizontal: 24,
            paddingTop: 96,
            paddingBottom: 64,
          }}
        >
          <View style={{ alignItems: 'center', gap: 14 }}>
            <View
              style={{
                width: 112,
                height: 112,
                borderRadius: 56,
                backgroundColor: '#2a2a2a',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icono nombre="person" tamano={56} color="#FFFFFF" />
            </View>
            <Text
              accessibilityRole="header"
              style={{ color: '#FFFFFF', fontSize: 26, fontWeight: '700', textAlign: 'center' }}
            >
              {titulo}
            </Text>
            <Text
              testID="llamada-app-estado"
              accessibilityLiveRegion="polite"
              style={{ color: '#D0D3D8', fontSize: 17, textAlign: 'center' }}
            >
              {lineaDeEstado(fase, t, ahora)}
            </Text>
            <Text style={{ color: C.gris, fontSize: 14, textAlign: 'center' }}>
              {numero || llamada?.numerosVisibles ? t.porInternet : t.sinNumeros}
            </Text>
          </View>
          {fase.tipo === 'entrante' ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
              <BotonRedondo
                icono="close"
                texto={t.rechazar}
                color={C.primario}
                testID="llamada-app-rechazar"
                alTocar={() => void colgar()}
              />
              <BotonRedondo
                icono="call"
                texto={t.contestar}
                color={C.exito}
                testID="llamada-app-contestar"
                alTocar={() => void contestar()}
              />
            </View>
          ) : fase.tipo === 'saliente' || fase.tipo === 'en_curso' ? (
            <View style={{ gap: 28 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
                <BotonRedondo
                  icono={silencio ? 'mic-off' : 'mic'}
                  texto={silencio ? t.activarMic : t.silenciar}
                  color={silencio ? '#FFFFFF' : '#2a2a2a'}
                  colorIcono={silencio ? C.secundario : '#FFFFFF'}
                  testID="llamada-app-silenciar"
                  alTocar={() => {
                    const r = sala.current;
                    const nuevo = !silencio;
                    setSilencio(nuevo);
                    void r?.localParticipant.setMicrophoneEnabled(!nuevo).catch(() => undefined);
                  }}
                />
                {hayAltavoz ? (
                  <BotonRedondo
                    icono="volume-high"
                    texto={t.altavoz}
                    color={altavoz ? '#FFFFFF' : '#2a2a2a'}
                    colorIcono={altavoz ? C.secundario : '#FFFFFF'}
                    testID="llamada-app-altavoz"
                    alTocar={() => {
                      const nuevo = !altavoz;
                      setAltavoz(nuevo);
                      void usarAltavoz(nuevo).catch(() => undefined);
                    }}
                  />
                ) : null}
              </View>
              <View style={{ alignItems: 'center' }}>
                <BotonRedondo
                  icono="call"
                  girar
                  texto={t.colgar}
                  color={C.primario}
                  testID="llamada-app-colgar"
                  alTocar={() => void colgar()}
                />
              </View>
            </View>
          ) : fase.tipo === 'fin' && numero && FINES_CON_NUMERO.has(fase.motivo) ? (
            // C-LLAMADA-NUMERO: la llamada por internet no se pudo; se ofrece la línea del teléfono.
            <Boton
              texto={t.llamarNumero}
              icono="keypad-outline"
              testID="llamada-app-llamar-numero"
              alTocar={llamarAlNumero}
            />
          ) : (
            <View />
          )}
        </View>
      </Modal>
    </>
  );
}

function BotonRedondo({
  icono,
  texto,
  color,
  colorIcono = '#FFFFFF',
  girar,
  testID,
  alTocar,
}: {
  icono: NombreIcono;
  texto: string;
  color: string;
  colorIcono?: string;
  /** El teléfono «colgado» (el ícono de llamada girado, como en todas las apps de llamadas). */
  girar?: boolean;
  testID: string;
  alTocar: () => void;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={texto}
      onPress={alTocar}
      style={{ alignItems: 'center', gap: 10, minWidth: 96 }}
    >
      <View
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          backgroundColor: color,
          alignItems: 'center',
          justifyContent: 'center',
          transform: girar ? [{ rotate: '135deg' }] : undefined,
        }}
      >
        <Icono nombre={icono} tamano={32} color={colorIcono} />
      </View>
      <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '600' }}>{texto}</Text>
    </Pressable>
  );
}
