import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { type Api, ErrorApi, type Idioma } from '@tumbite/compartido';
import { C, DK, FUENTE, Modal, Text } from '@tumbite/movil';
import {
  ESPERA_RESULTADO_MS,
  type EstadoServidor,
  type IntentoServidor,
  LLAVE_TIMBRE_AHORA_NO,
  resultadoListo,
  resumenFallo,
  segundosQueFaltan,
  tarjetaVisible,
  textosTimbre,
} from './timbreBienvenidaLogica';

/**
 * C-TIMBRE-BIENVENIDA (18 dic 2026, Richard por Gerencia): la prueba de timbre del propio conductor.
 * `useTimbreBienvenida` lleva la hoja (preparar → cuenta regresiva → esperar la oferta → resultado) y
 * la tarjeta del inicio; la oferta de prueba llega por el camino de siempre (aviso + pantalla de
 * oferta) y «Aceptar» en ella confirma que llegó. Lo que dice el resultado lo decide el servidor.
 */
type Fase = 'cerrada' | 'prepara' | 'cuenta' | 'esperando' | 'resultado';

const SONDEO_MS = 2_000;

export function useTimbreBienvenida({
  api,
  idioma,
  conectado,
  ocupado,
}: {
  api: Api;
  idioma: Idioma;
  conectado: boolean;
  /** Un viaje u oferta real en pantalla: la tarjeta no sale y la hoja se esconde (la oferta manda). */
  ocupado: boolean;
}) {
  const [estado, setEstado] = useState<EstadoServidor | null>(null);
  const [ahoraNoEn, setAhoraNoEn] = useState<string | null>(null);
  const [fase, setFase] = useState<Fase>('cerrada');
  const [faltan, setFaltan] = useState(0);
  const [intento, setIntento] = useState<IntentoServidor | null>(null);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const prueba = useRef<{ id: string; finEn: number } | null>(null);
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  // El reloj de la tarjeta se toma al leer el estado (no en cada pintada).
  const [reloj, setReloj] = useState(() => Date.now());
  const cargar = useCallback(
    () =>
      api
        .pedir<EstadoServidor>('GET', '/datos/conductor/timbre-bienvenida')
        .then((e) => {
          if (vivo.current) {
            setEstado(e);
            setReloj(Date.now());
          }
          return e;
        })
        .catch((x: unknown) => {
          // Mirar nunca molesta: sin tarjeta hasta la próxima vez.
          console.warn('timbre de bienvenida: no se pudo leer el estado', x);
          return null;
        }),
    [api],
  );

  useEffect(() => {
    void AsyncStorage.getItem(LLAVE_TIMBRE_AHORA_NO)
      .then((v) => vivo.current && setAhoraNoEn(v))
      .catch(() => undefined);
  }, []);
  // La tarjeta se decide al conectarse (la prueba solo sale estando conectado).
  useEffect(() => {
    if (conectado) void cargar();
  }, [conectado, cargar]);

  const visible = tarjetaVisible({ estado, conectado, ocupado, ahoraNoEn, ahora: reloj });

  const abrir = useCallback(() => {
    setError('');
    setIntento(null);
    setFase('prepara');
    void cargar();
  }, [cargar]);
  const cerrar = useCallback(() => {
    prueba.current = null;
    setFase('cerrada');
    setEnviando(false);
    void cargar();
  }, [cargar]);
  const ahoraNo = useCallback(() => {
    const v = String(Date.now());
    setAhoraNoEn(v);
    void AsyncStorage.setItem(LLAVE_TIMBRE_AHORA_NO, v).catch(() => undefined);
  }, []);

  const fallo = useCallback(
    (x: unknown) => {
      const t = textosTimbre(idioma);
      const motivo = x instanceof ErrorApi ? x.datos?.motivo : undefined;
      setError(
        motivo === 'desconectado'
          ? t.filaDesconectado
          : x instanceof ErrorApi && x.estado === 409 && x.message
            ? x.message
            : t.errorGeneral,
      );
      prueba.current = null;
      setEnviando(false);
      setFase('prepara');
    },
    [idioma],
  );

  /** Paso 1: anota el intento y arranca la cuenta regresiva. */
  const empezar = useCallback(async () => {
    setEnviando(true);
    setError('');
    try {
      const r = await api.pedir<{ id: string; segundos: number }>(
        'POST',
        '/datos/conductor/timbre-bienvenida/iniciar',
        {},
      );
      prueba.current = { id: r.id, finEn: Date.now() + r.segundos * 1000 };
      setFaltan(r.segundos);
      setFase('cuenta');
    } catch (x) {
      fallo(x);
    } finally {
      if (vivo.current) setEnviando(false);
    }
  }, [api, fallo]);

  /** Paso 2 (a los cero segundos): sale el aviso y se abre la oferta de prueba. */
  const lanzar = useCallback(async () => {
    const p = prueba.current;
    if (!p) return;
    for (let intento = 0; intento < 3; intento++) {
      try {
        await api.pedir('POST', `/datos/conductor/timbre-bienvenida/${p.id}/lanzar`, {});
        if (vivo.current && prueba.current?.id === p.id) setFase('esperando');
        return;
      } catch (x) {
        const todavia = x instanceof ErrorApi && x.datos?.motivo === 'todavia';
        const faltaS = x instanceof ErrorApi ? Number(x.datos?.faltan ?? 1) : 1;
        if (!todavia || intento === 2) return fallo(x);
        // El reloj del servidor va unos segundos detrás: se espera lo que dijo y se pide otra vez.
        await new Promise((r) => setTimeout(r, Math.max(1, faltaS) * 1000 + 300));
      }
    }
  }, [api, fallo]);

  // La cuenta regresiva: 20, 19, … 3, 2, 1, ¡ahora!
  useEffect(() => {
    if (fase !== 'cuenta') return;
    const id = setInterval(() => {
      const p = prueba.current;
      if (!p) return;
      const s = segundosQueFaltan(p.finEn, Date.now());
      setFaltan(s);
      if (s <= 0) {
        clearInterval(id);
        void lanzar();
      }
    }, 250);
    return () => clearInterval(id);
  }, [fase, lanzar]);

  // Esperando la oferta: se mira el resultado cada 2 s hasta que el servidor dice cómo terminó.
  useEffect(() => {
    if (fase !== 'esperando') return;
    const inicio = Date.now();
    const id = setInterval(() => {
      void cargar().then((e) => {
        const i = e?.intento;
        const p = prueba.current;
        if (!vivo.current || !i || !p || i.id !== p.id) return;
        if (resultadoListo(i) || Date.now() - inicio > ESPERA_RESULTADO_MS) {
          setIntento(i);
          setFase('resultado');
          clearInterval(id);
        }
      });
    }, SONDEO_MS);
    return () => clearInterval(id);
  }, [fase, cargar]);

  return {
    estado,
    visible,
    fase,
    faltan,
    intento,
    error,
    enviando,
    ocupado,
    abrir,
    cerrar,
    ahoraNo,
    empezar,
  };
}

export type TimbreBienvenida = ReturnType<typeof useTimbreBienvenida>;

/** La tarjeta del inicio: «Vamos a probar que te lleguen los viajes». */
export function TarjetaTimbreBienvenida({
  timbre,
  idioma,
}: {
  timbre: TimbreBienvenida;
  idioma: Idioma;
}) {
  const t = textosTimbre(idioma);
  if (!timbre.visible) return null;
  return (
    <View
      testID="tarjeta-timbre-bienvenida"
      accessibilityRole="summary"
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: DK.bordeOscuro,
        padding: 14,
        gap: 10,
      }}
    >
      <Text
        style={{ fontFamily: FUENTE.titulo, fontSize: 18, lineHeight: 24, color: C.secundario }}
      >
        {t.tarjetaTitulo}
      </Text>
      <Text style={{ fontSize: 15, lineHeight: 21, color: DK.gris }}>{t.tarjetaCuerpo}</Text>
      <Pressable
        testID="timbre-hacer-prueba"
        accessibilityRole="button"
        onPress={timbre.abrir}
        style={{
          backgroundColor: C.primario,
          borderRadius: 999,
          paddingVertical: 14,
          alignItems: 'center',
        }}
      >
        <Text style={{ fontFamily: FUENTE.titulo, color: '#FFFFFF', fontSize: 16 }}>
          {t.hacerPrueba}
        </Text>
      </Pressable>
      <Pressable
        testID="timbre-ahora-no"
        accessibilityRole="button"
        onPress={timbre.ahoraNo}
        style={{ alignItems: 'center', paddingVertical: 4 }}
      >
        <Text style={{ color: DK.gris, fontSize: 15 }}>{t.ahoraNo}</Text>
      </Pressable>
    </View>
  );
}

/** La hoja de la prueba: preparar, cuenta regresiva, esperar la oferta y resultado. */
export function HojaTimbreBienvenida({
  timbre,
  idioma,
  conectado,
}: {
  timbre: TimbreBienvenida;
  idioma: Idioma;
  conectado: boolean;
}) {
  const t = textosTimbre(idioma);
  const { fase } = timbre;
  // La oferta de prueba manda sobre la hoja: mientras está en pantalla, la hoja espera detrás.
  const abierta = fase !== 'cerrada' && !timbre.ocupado;
  const resultado = timbre.intento;
  const ok = resultado?.diagnostico === 'ok';
  const lista =
    resultado && !ok ? resumenFallo(resultado.diagnostico, resultado.revisar, idioma) : null;
  const boton = (
    texto: string,
    alTocar: () => void,
    testID: string,
    opciones: { secundario?: boolean; apagado?: boolean } = {},
  ) => (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      disabled={opciones.apagado}
      onPress={alTocar}
      style={{
        backgroundColor: opciones.secundario ? 'transparent' : C.primario,
        borderWidth: opciones.secundario ? 1 : 0,
        borderColor: C.secundario,
        borderRadius: 999,
        paddingVertical: 14,
        alignItems: 'center',
        opacity: opciones.apagado ? 0.5 : 1,
      }}
    >
      <Text
        style={{
          fontFamily: FUENTE.titulo,
          fontSize: 16,
          color: opciones.secundario ? C.secundario : '#FFFFFF',
        }}
      >
        {texto}
      </Text>
    </Pressable>
  );
  return (
    <Modal
      visible={abierta}
      transparent
      animationType="fade"
      onRequestClose={timbre.cerrar}
      testID="hoja-timbre-bienvenida"
    >
      <View style={{ flex: 1, backgroundColor: 'rgba(16,16,16,0.5)', justifyContent: 'flex-end' }}>
        <View
          testID="timbre-bienvenida-hoja"
          style={{
            backgroundColor: '#FFFFFF',
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            padding: 20,
            paddingBottom: 32,
            gap: 12,
          }}
        >
          {fase === 'prepara' ? (
            <>
              <Text style={{ fontFamily: FUENTE.titulo, fontSize: 20, color: C.secundario }}>
                {t.preparaTitulo}
              </Text>
              <Text style={{ fontSize: 16, lineHeight: 22, color: C.secundario }}>
                {t.preparaCuerpo(estadoSegundos(timbre))}
              </Text>
              <Text style={{ fontSize: 14, color: DK.gris }}>{t.preparaNota}</Text>
              {timbre.error ? (
                <Text testID="timbre-error" style={{ fontSize: 15, color: C.primario }}>
                  {timbre.error}
                </Text>
              ) : null}
              {boton(t.empezar, () => void timbre.empezar(), 'timbre-empezar', {
                apagado: timbre.enviando || !conectado,
              })}
              {boton(t.cancelar, timbre.cerrar, 'timbre-cancelar', { secundario: true })}
            </>
          ) : null}
          {fase === 'cuenta' ? (
            <View style={{ alignItems: 'center', gap: 6, paddingVertical: 8 }}>
              <Text style={{ fontFamily: FUENTE.titulo, fontSize: 20, color: C.secundario }}>
                {t.cuentaTitulo}
              </Text>
              <Text
                testID="timbre-cuenta"
                accessibilityLiveRegion="polite"
                style={{
                  fontFamily: FUENTE.titulo,
                  fontSize: 88,
                  lineHeight: 96,
                  color: C.primario,
                }}
              >
                {timbre.faltan > 0 ? String(timbre.faltan) : t.cuentaPam}
              </Text>
              <Text style={{ fontSize: 15, color: DK.gris, textAlign: 'center' }}>
                {t.preparaCuerpo(Math.max(timbre.faltan, 0))}
              </Text>
            </View>
          ) : null}
          {fase === 'esperando' ? (
            <>
              <Text style={{ fontFamily: FUENTE.titulo, fontSize: 20, color: C.secundario }}>
                {t.esperandoTitulo}
              </Text>
              <Text style={{ fontSize: 16, lineHeight: 22, color: C.secundario }}>
                {t.esperandoCuerpo}
              </Text>
            </>
          ) : null}
          {fase === 'resultado' && resultado ? (
            <>
              <Text
                testID={ok ? 'timbre-ok' : 'timbre-fallo'}
                style={{
                  fontFamily: FUENTE.titulo,
                  fontSize: 22,
                  color: ok ? DK.verde : C.primario,
                }}
              >
                {ok ? t.okTitulo : t.falloTitulo}
              </Text>
              {ok ? (
                <Text style={{ fontSize: 16, lineHeight: 22, color: C.secundario }}>
                  {t.okCuerpo(resultado.segundos)}
                </Text>
              ) : null}
              {lista ? (
                <>
                  <Text style={{ fontSize: 16, lineHeight: 22, color: C.secundario }}>
                    {lista.porque}
                  </Text>
                  {lista.pasos.map((p, i) => (
                    <Text key={p} style={{ fontSize: 15, lineHeight: 21, color: DK.gris }}>
                      {`${i + 1}. ${p}`}
                    </Text>
                  ))}
                </>
              ) : null}
              {ok
                ? boton(t.listo, timbre.cerrar, 'timbre-listo')
                : boton(t.otraVez, timbre.abrir, 'timbre-otra-vez')}
              {ok ? null : boton(t.cerrar, timbre.cerrar, 'timbre-cerrar', { secundario: true })}
            </>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const estadoSegundos = (timbre: TimbreBienvenida) => timbre.estado?.segundosCuenta ?? 20;
