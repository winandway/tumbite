import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, Vibration, View } from 'react-native';
// El WebRTC nativo de LiveKit se pone al cargar el audio, antes de usar livekit-client.
import {
  empezarAudio,
  escucharAlOtro,
  hayAltavoz,
  terminarAudio,
  usarAltavoz,
} from './audioLlamada';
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
  type OpcionLlamada,
  FINES_CON_NUMERO,
  esperaConNumero,
  enlaceWhatsApp,
  accionAlTocarLlamar,
  opcionesDeLlamada,
  faseAlCambiarEntrante,
  faseTrasFallar,
  esLlamadaCerrada,
  esperarOtraLlamada,
  rastroLlamada,
  esFalloDeMicrofono,
  finSegunServidor,
  lineaDeEstado,
  telefonoVisible,
  textosLlamada,
} from './llamadaApp';
import { callarLlamada, sonarLlamada } from './timbreLlamada';

/**
 * C-LLAMADA-WEB: lo último que se le pidió al servidor por cada viaje o flete. Mientras una llamada suena,
 * el servidor devuelve esa misma a quien vuelve a llamar: la cancelada tiene que quedar cerrada antes de
 * pedir otra, o al volver tarde cerraría la nueva. Vive fuera de la pantalla para aguantar que se vuelva a
 * abrir.
 */
const enCamino = new Map<string, Promise<unknown>>();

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
  ruta: rutaPropia,
  quienOtro,
  soloEntrante = false,
  pedirLlamada = 0,
}: {
  /**
   * C-LLAMAR-UN-TOQUE: cada vez que sube, hace lo del botón «Llamar» (el teléfono redondo del mapa de
   * Driver lo usa: un toque y sale la lista, sin abrir antes la hoja).
   */
  pedirLlamada?: number;
  viajeId: string;
  /**
   * C-FLEX-COMPRADOR: la llamada de un paquete de Flex usa la misma pantalla con su ruta
   * (`/datos/v1/flex/comprador/envios/<id>/llamada-app` o la de la parada en Driver). Sin ella, la
   * del viaje.
   */
  ruta?: string;
  /** C-FLEX-COMPRADOR: cómo se llama al otro en la pantalla («Tu cliente»); sin él, la del viaje. */
  quienOtro?: string;
  /**
   * C-FLEX-COMPRADOR: solo suena la llamada que entra, sin el botón de llamar (Driver la tiene
   * montada en toda la ruta para que el cliente lo encuentre aunque esté en otra parada).
   */
  soloEntrante?: boolean;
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
  // C-LLAMADA-WEB: cada llamada tiene su turno. Colgar o salir de la pantalla lo cambia, y la que venía
  // en camino (esperando al servidor, la conexión o el permiso del micrófono) se corta sola al volver.
  const turno = useRef(0);
  const montada = useRef(true);
  const conAudio = useRef(false);
  const soltarVoz = useRef<(() => void) | null>(null);
  // La fase al día para lo que llega de la sala y del sondeo (fuera del dibujo).
  const faseRef = useRef(fase);
  useEffect(() => {
    faseRef.current = fase;
  });
  const ruta = rutaPropia ?? `/datos/viajes/${viajeId}/llamada-app`;
  // Lo que trae ahora el viaje, para quien espera fuera del dibujo; y las llamadas que ya se contestaron
  // o rechazaron aquí, que no vuelven a sonar.
  const alDia = useRef({ ruta, entrante: llamada?.entrante ?? null, alCambiar });
  useEffect(() => {
    alDia.current = { ruta, entrante: llamada?.entrante ?? null, alCambiar };
  });
  const atendidas = useRef(new Set<string>());
  const quien = quienOtro ?? (soy === 'cliente' ? t.conductor : t.pasajero);
  const titulo = nombreOtro ? `${quien} · ${nombreOtro}` : quien;

  const salirDeSala = useCallback(async () => {
    turno.current += 1;
    const r = sala.current;
    sala.current = null;
    soltarVoz.current?.();
    soltarVoz.current = null;
    if (r) await r.disconnect().catch(() => undefined);
    // Solo quien encendió el audio lo apaga: otra tarjeta de la lista puede estar en su llamada.
    if (conAudio.current) {
      conAudio.current = false;
      await terminarAudio().catch(() => undefined);
    }
    setSilencio(false);
    setAltavoz(false);
  }, [setSilencio, setAltavoz]);

  const terminar = useCallback(
    async (motivo: FinLlamada, noSePudo = false) => {
      const corte = salirDeSala();
      const mio = turno.current;
      await corte;
      if (turno.current !== mio) return;
      setFase(
        noSePudo
          ? faseTrasFallar(motivo, alDia.current.entrante, atendidas.current)
          : { tipo: 'fin', motivo },
      );
      alCambiar?.();
    },
    [alCambiar, salirDeSala],
  );

  /** Entra a la sala con el permiso del servidor y enciende el micrófono. */
  const entrar = useCallback(
    async (e: EntradaLlamada, mio: number) => {
      const sigue = () => turno.current === mio;
      conAudio.current = true;
      await empezarAudio();
      if (!sigue()) {
        // Colgó mientras se encendía el audio: se apaga, salvo que ya haya otra llamada usándolo.
        if (!conAudio.current) await terminarAudio().catch(() => undefined);
        return;
      }
      const r = new Room({ adaptiveStream: false, dynacast: false });
      sala.current = r;
      soltarVoz.current = escucharAlOtro(r);
      r.on(RoomEvent.ParticipantConnected, () => {
        const f = faseRef.current;
        if (sigue() && f.tipo === 'saliente')
          setFase({ tipo: 'en_curso', id: e.id, desde: Date.now() });
      });
      // El otro colgó o se cortó: se cierra la llamada de este lado también.
      r.on(RoomEvent.ParticipantDisconnected, () => {
        if (!sigue()) return;
        void api.pedir('POST', `${ruta}/${e.id}/terminar`, {}).catch(() => undefined);
        void terminar('terminada');
      });
      r.on(RoomEvent.Disconnected, () => {
        if (sala.current === r) void terminar('terminada');
      });
      try {
        await r.connect(e.url, e.token);
        if (sigue()) await r.localParticipant.setMicrophoneEnabled(true);
      } finally {
        // Colgó mientras conectaba o mientras el teléfono pedía permiso: nada queda abierto.
        if (!sigue()) {
          for (const p of r.localParticipant.trackPublications.values()) p.track?.stop();
          await r.disconnect().catch(() => undefined);
        }
      }
      if (!sigue()) return;
      // Ya conectó quien contestó: ahora sí «En llamada», y el reloj corre.
      setFase((f) => (f.tipo === 'en_curso' && f.desde === null ? { ...f, desde: Date.now() } : f));
      // Si el otro ya estaba (contestó antes de que esta app terminara de entrar).
      if (r.remoteParticipants.size > 0 && faseRef.current.tipo === 'saliente')
        setFase({ tipo: 'en_curso', id: e.id, desde: Date.now() });
    },
    [api, ruta, terminar],
  );

  const fallo = useCallback(
    async (id: string | null, x: unknown) => {
      if (id) void api.pedir('POST', `${ruta}/${id}/terminar`, {}).catch(() => undefined);
      if (id) atendidas.current.add(id);
      await terminar(esFalloDeMicrofono(x) ? 'sin_microfono' : 'fallo', true);
    },
    [api, ruta, terminar],
  );

  /**
   * Pide la llamada cuando la petición anterior de este viaje ya terminó. Si mientras tanto colgó o salió,
   * la cierra en el servidor y devuelve null: la que vuelve tarde no toca la pantalla.
   */
  const pedirEnTurno = useCallback(
    async (mio: number, camino: string) => {
      const previa = enCamino.get(ruta);
      const esta = (async () => {
        await previa?.catch(() => undefined);
        if (turno.current !== mio) return null;
        const r = await api.pedir<{ llamada: EntradaLlamada }>('POST', camino, {});
        if (turno.current === mio) return r.llamada;
        await api.pedir('POST', `${ruta}/${r.llamada.id}/terminar`, {}).catch(() => undefined);
        return null;
      })();
      enCamino.set(ruta, esta);
      try {
        const l = await esta;
        return turno.current === mio ? l : null;
      } finally {
        if (enCamino.get(ruta) === esta) enCamino.delete(ruta);
      }
    },
    [api, ruta],
  );

  const llamar = useCallback(async () => {
    if (!montada.current) return;
    const mio = (turno.current += 1);
    setFase({ tipo: 'saliente', id: null });
    let id: string | null = null;
    try {
      const l = await pedirEnTurno(mio, ruta);
      if (!l) return;
      id = l.id;
      setFase(
        l.estado === 'en_curso' ? { tipo: 'en_curso', id, desde: null } : { tipo: 'saliente', id },
      );
      await entrar(l, mio);
    } catch (x) {
      if (turno.current === mio) await fallo(id, x);
    }
  }, [pedirEnTurno, ruta, entrar, fallo]);

  const contestar = useCallback(async () => {
    if (fase.tipo !== 'entrante') return;
    const mio = (turno.current += 1);
    const sigue = () => turno.current === mio;
    let id = fase.id;
    const contestarEsta = async () => {
      atendidas.current.add(id);
      setFase({ tipo: 'en_curso', id, desde: null });
      const l = await pedirEnTurno(mio, `${ruta}/${id}/contestar`);
      if (l && id !== fase.id) rastroLlamada(id, 'nueva, contestada');
      if (l) await entrar(l, mio);
    };
    const deEsteViaje = () => (alDia.current.ruta === ruta ? alDia.current.entrante : null);
    const de = soy === 'cliente' ? 'conductor' : 'cliente';
    try {
      try {
        await contestarEsta();
      } catch (x) {
        if (!sigue()) return;
        if (!esLlamadaCerrada(x)) throw x;
        rastroLlamada(id, 'contestar → 409');
        // El otro colgó y volvió a llamar: se contesta la nueva, una sola vez.
        const nueva = await esperarOtraLlamada({
          fallida: { id, de },
          entrante: deEsteViaje,
          sigue,
          refrescar: () => alDia.current.alCambiar?.(),
        });
        if (!sigue()) return rastroLlamada(id, 'espera cortada');
        if (!nueva) {
          const otra = deEsteViaje();
          if (otra && otra.id !== id) rastroLlamada(otra.id, 'nueva, de otra persona: suena');
          else rastroLlamada(id, 'la nueva no llegó');
          return await terminar('terminada', true);
        }
        id = nueva;
        await contestarEsta();
      }
    } catch (x) {
      if (!sigue()) return;
      if (esLlamadaCerrada(x)) {
        rastroLlamada(id, 'nueva, contestar → 409');
        await terminar('terminada', true);
      } else await fallo(id, x);
    }
  }, [pedirEnTurno, ruta, fase, soy, entrar, fallo, terminar]);

  const colgar = useCallback(async () => {
    const f = faseRef.current;
    if (f.tipo === 'entrante') {
      atendidas.current.add(f.id);
      callarLlamada(f.id);
    }
    // Primero se corta de este lado: el micrófono no espera a que conteste el servidor.
    const corte = salirDeSala();
    const mio = turno.current;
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
    await corte;
    // Ya empezó otra cosa (volvió a llamar o salió): este final tardío no la toca.
    if (turno.current !== mio) return;
    if (f.tipo === 'entrante') {
      setFase({ tipo: 'nada' });
      alCambiar?.();
      return;
    }
    await terminar(motivo);
  }, [api, ruta, terminar, alCambiar, salirDeSala]);

  // La llamada que suena: la trae el viaje (sondeo o aviso al celular). Se ajusta al dibujar, cuando
  // cambia la llamada que trae el viaje (sin efecto que encadene dibujos).
  const idEntrante = llamada?.entrante?.id ?? null;
  const [entranteVista, setEntranteVista] = useState<string | null>(null);
  if (idEntrante !== entranteVista) {
    setEntranteVista(idEntrante);
    const nueva = faseAlCambiarEntrante(entranteVista, llamada?.entrante, fase);
    if (nueva) setFase(nueva);
  }

  // Mientras suena, el celular vibra y timbra como una llamada (C-LLAMADA-SUENA). Contestar, rechazar, que
  // el otro cuelgue, que venza o salir de la pantalla cambian la fase, y ahí mismo calla.
  const sonando = fase.tipo === 'entrante' ? fase.id : null;
  const textoTimbre = useRef({ titulo: '', cuerpo: '' });
  useEffect(() => {
    textoTimbre.current = { titulo, cuerpo: lineaDeEstado(fase, t, 0) };
  });
  useEffect(() => {
    if (!sonando) return undefined;
    Vibration.vibrate([0, 900, 700], true);
    const callar = sonarLlamada(sonando, textoTimbre.current);
    return () => {
      Vibration.cancel();
      callar();
    };
  }, [sonando]);

  // Toda llamada que pasa a «en curso» calla por su id, haya timbrado aquí o no: la nueva que se contesta
  // sola, o la del otro cuando los dos se llaman a la vez. Su aviso no suena encima de la conversación.
  const enCurso = fase.tipo === 'en_curso' ? fase.id : null;
  useEffect(() => {
    if (enCurso) callarLlamada(enCurso);
  }, [enCurso]);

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
    if (fase.tipo === 'en_curso' && fase.desde !== null) {
      const r = setInterval(() => setAhora(Date.now()), 1000);
      return () => clearInterval(r);
    }
    if (fase.tipo === 'fin') {
      // Con «Llamar a su número» a la vista, la pantalla espera más para que dé tiempo a tocarlo.
      const conNumero = Boolean(llamada?.telefonoOtro) && FINES_CON_NUMERO.has(fase.motivo);
      const r = setTimeout(
        () => setFase({ tipo: 'nada' }),
        conNumero ? esperaConNumero(fase.motivo) : 3500,
      );
      return () => clearTimeout(r);
    }
    return undefined;
  }, [fase, llamada?.telefonoOtro]);

  // Al salir de la pantalla del viaje, nunca queda una llamada abierta.
  useEffect(() => {
    montada.current = true;
    return () => {
      montada.current = false;
      void salirDeSala();
    };
  }, [salirDeSala]);

  const abierta = fase.tipo !== 'nada';
  const numero = llamada?.telefonoOtro ?? null;
  // C-LLAMADA-NUMERO: el marcador del teléfono primero (sirve sin internet); el aviso al servidor
  // va después y, si no hay señal, se pierde sin estorbar la llamada.
  const [verOpciones, setVerOpciones] = useState(false);
  const llamarAlCerrar = useRef(false);
  const opciones = soloEntrante ? [] : opcionesDeLlamada(llamada);
  // C-LLAMADA-NUMERO y C-LLAMAR-OPCIONES: el marcador o WhatsApp se abren primero (sirven sin la
  // señal de Divoox); el aviso al servidor va después y, si no hay internet, se pierde sin estorbar.
  const abrirFuera = (via: 'linea' | 'whatsapp') => {
    if (!numero) return;
    setFase({ tipo: 'nada' });
    setVerOpciones(false);
    const url = via === 'linea' ? `tel:${numero}` : enlaceWhatsApp(numero);
    void Linking.openURL(url).catch((e: unknown) =>
      console.error(`llamada por ${via}: no se abrió`, e),
    );
    void api
      .pedir('POST', `/datos/viajes/${viajeId}/llamada-numero`, { via })
      .catch(() => undefined);
  };
  const elegir = (o: OpcionLlamada) => {
    if (o === 'app') {
      setVerOpciones(false);
      // En el iPhone, un Modal que se abre mientras otro se cierra a veces no se ve: la pantalla de la
      // llamada se abre cuando la lista ya se fue (Android no tiene onDismiss: espera lo que dura).
      if (Platform.OS === 'ios') llamarAlCerrar.current = true;
      else setTimeout(() => void llamar(), 350);
    } else abrirFuera(o);
  };
  // La lista se abre al pintar (como el chat de la pantalla del viaje); la llamada sola, después.
  const [pedidaVista, setPedidaVista] = useState(pedirLlamada);
  const [llamarYa, setLlamarYa] = useState(0);
  if (pedirLlamada !== pedidaVista) {
    setPedidaVista(pedirLlamada);
    const accion = accionAlTocarLlamar(opciones);
    if (accion === 'lista') setVerOpciones(true);
    else if (accion === 'app') setLlamarYa((n) => n + 1);
  }
  useEffect(() => {
    if (llamarYa === 0) return;
    const t = setTimeout(() => void llamar(), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando el mapa lo pide
  }, [llamarYa]);
  // Cada opción con su texto y su ícono (sin índices sueltos: la lista es cerrada).
  const verOpcion = (o: OpcionLlamada): { titulo: string; detalle: string; icono: NombreIcono } =>
    o === 'app'
      ? { ...t.opcion.app, icono: 'call-outline' }
      : o === 'linea'
        ? { ...t.opcion.linea, icono: 'keypad-outline' }
        : { ...t.opcion.whatsapp, icono: 'logo-whatsapp' };
  return (
    <>
      {opciones.length > 1 ? (
        <Boton
          texto={t.llamarGeneral}
          secundario
          icono="call-outline"
          testID="viaje-llamar-opciones"
          cargando={fase.tipo === 'saliente' && !fase.id}
          alTocar={() => setVerOpciones(true)}
        />
      ) : opciones[0] === 'app' ? (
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
        <Text
          testID="viaje-numero-otro"
          selectable
          style={{ color: C.gris, fontSize: 14, textAlign: 'center' }}
        >
          {t.suNumero(telefonoVisible(numero))}
        </Text>
      ) : null}
      {/* C-LLAMAR-OPCIONES: la lista de formas de llamar, como la de mapas. Si una falla, la otra. */}
      <Modal
        visible={verOpciones}
        transparent
        animationType="slide"
        testID="llamar-opciones"
        onRequestClose={() => setVerOpciones(false)}
        onDismiss={() => {
          if (!llamarAlCerrar.current) return;
          llamarAlCerrar.current = false;
          void llamar();
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.cancelar}
          onPress={() => setVerOpciones(false)}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }}
        >
          <Pressable
            onPress={() => undefined}
            style={{
              backgroundColor: '#FFFFFF',
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              paddingHorizontal: 20,
              paddingTop: 20,
              paddingBottom: 32,
              gap: 6,
            }}
          >
            <Text
              accessibilityRole="header"
              style={{ fontSize: 20, fontWeight: '700', color: C.secundario }}
            >
              {t.comoLlamar}
            </Text>
            <Text style={{ fontSize: 15, color: C.gris, marginBottom: 8 }}>
              {numero ? `${titulo} · ${telefonoVisible(numero)}` : titulo}
            </Text>
            {opciones.map((o) => {
              const v = verOpcion(o);
              return (
                <Pressable
                  key={o}
                  testID={`llamar-opcion-${o}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${v.titulo}. ${v.detalle}`}
                  onPress={() => elegir(o)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 14,
                    paddingVertical: 14,
                    borderBottomWidth: 1,
                    borderBottomColor: '#E6E7EA',
                  }}
                >
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 22,
                      backgroundColor: o === 'whatsapp' ? '#25D366' : C.secundario,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icono nombre={v.icono} tamano={22} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 17, fontWeight: '600', color: C.secundario }}>
                      {v.titulo}
                    </Text>
                    <Text style={{ fontSize: 14, color: C.gris }}>{v.detalle}</Text>
                  </View>
                </Pressable>
              );
            })}
            <Boton
              texto={t.cancelar}
              secundario
              testID="llamar-opciones-cancelar"
              alTocar={() => setVerOpciones(false)}
            />
          </Pressable>
        </Pressable>
      </Modal>
      <Modal
        colorBarra={C.secundario}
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
            <View style={{ gap: 12 }}>
              <Boton
                texto={t.llamarNumero}
                icono="keypad-outline"
                testID="llamada-app-llamar-numero"
                alTocar={() => abrirFuera('linea')}
              />
              <Boton
                texto={t.opcion.whatsapp.titulo}
                secundario
                icono="logo-whatsapp"
                testID="llamada-app-whatsapp"
                alTocar={() => abrirFuera('whatsapp')}
              />
            </View>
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
