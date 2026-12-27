import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import {
  AnchoDriver,
  AvisoCorreo,
  COLOR,
  CabeceraDriverPantalla,
  DK,
  Icono,
  LETRA,
  SegmentadoDriver,
  Text,
  useSesion,
  useSondeo,
} from '@tumbite/movil';
import { CargasPublicadas } from './CargasPublicadas';
import { ChatCarga } from './ChatCarga';
import { MiAviso } from './MiAviso';
import { MisFletes } from './MisFletes';
import type {
  AcuerdoMio,
  DestinoCamiones,
  RespuestaCargas,
  RespuestaFicha,
  SeccionCamiones,
} from './logica';
import { cerrarCorreo, correoCerrado, marcarVistas } from './memoriaCargas';
import { type Fallo, falloDe, useTextos } from './piezas';
import { useRecogerArriba } from './teclado';

const CADA_MS = 30_000;

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026) — Venezuela. Camiones en Driver: las cargas publicadas en su
 * ciudad, sus fletes y su aviso. La conversación y la tarjeta de acuerdo se abren encima, y «Volver»
 * regresa un nivel. Un aviso tocado en el celular entra con su `destino`.
 */
export function Camiones({
  destino,
  alSalir,
  alRecargar,
}: {
  destino?: DestinoCamiones | null;
  alSalir: () => void;
  /** Lleva a recargar el saldo. */
  alRecargar: () => void;
}) {
  const { api, idioma, usuario } = useSesion();
  const uid = usuario?.id ?? '';
  const t = useTextos(idioma);
  const [seccion, setSeccion] = useState<SeccionCamiones>(destino?.seccion ?? 'cargas');
  const [chat, setChat] = useState<{ cargaId: string; cliente?: string; acuerdo: boolean } | null>(
    destino?.chat && destino.cargaId ? { cargaId: destino.cargaId, acuerdo: false } : null,
  );
  const [flete, setFlete] = useState(destino?.acuerdoId);
  // El correo de una carga que ya es su flete: ahí ya no está abierta, está en «Mis fletes». Una sola vez.
  const buscar = useRef(destino?.seccion === 'cargas' ? destino.cargaId : undefined);
  const [cargas, setCargas] = useState<RespuestaCargas | null>(null);
  const [fallo, setFallo] = useState<Fallo | null>(null);
  const cargar = useCallback(async () => {
    try {
      const r = await api.pedir<RespuestaCargas>('GET', '/datos/conductor/camiones/cargas');
      const buscada = buscar.current;
      buscar.current = undefined;
      if (buscada && !r.cargas.some((c) => c.id === buscada)) {
        const suyo = await api
          .pedir<{ contratos: AcuerdoMio[] }>('GET', '/datos/conductor/camiones/contratos')
          .then((x) => x.contratos.find((a) => a.cargaId === buscada))
          .catch((e: unknown) => console.warn('camiones: no se pudo buscar el flete', e));
        if (suyo) {
          setFlete(suyo.id);
          setSeccion('fletes');
        }
      }
      setCargas(r);
      setFallo(null);
      // Ya las vio aquí: la hoja del inicio no le vuelve a saltar con ellas.
      void marcarVistas(
        uid,
        r.cargas.map((c) => c.id),
      );
      return true;
    } catch (x) {
      setFallo(falloDe(x, idioma));
      return false;
    }
  }, [api, idioma, uid]);
  useSondeo(cargar, CADA_MS);
  // Sus camiones (para elegir con cuál contesta) y si le falta confirmar el correo.
  const [ficha, setFicha] = useState<RespuestaFicha | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  // Hasta saber si ya lo cerró no sale: así no aparece y desaparece.
  const [correoOculto, setCorreoOculto] = useState(true);
  useEffect(() => {
    let vivo = true;
    void correoCerrado(uid).then((si) => vivo && setCorreoOculto(si));
    return () => {
      vivo = false;
    };
  }, [uid]);
  useEffect(() => {
    let vivo = true;
    api
      .pedir<RespuestaFicha>('GET', '/datos/conductor/camiones/ficha')
      .then((f) => vivo && setFicha(f))
      .catch((e: unknown) => console.warn('camiones: no se pudo leer su ficha', e));
    return () => {
      vivo = false;
    };
  }, [api, seccion]);

  // Si lo que escribe es su correo, esa franja no se puede recoger.
  const recogido = useRecogerArriba() && seccion === 'cargas' && !confirmando;

  const abierta = chat ? cargas?.cargas.find((c) => c.id === chat.cargaId) : undefined;
  const nombre = chat?.cliente ?? abierta?.cliente;
  const volver = () => {
    if (chat?.acuerdo) setChat({ ...chat, acuerdo: false });
    else if (chat) {
      setChat(null);
      void cargar();
    } else alSalir();
  };
  return (
    <View style={{ flex: 1, backgroundColor: DK.fondo }} testID="camiones">
      <CabeceraDriverPantalla
        titulo={chat?.acuerdo ? t.acuerdo : chat ? (nombre ?? t.cliente) : t.titulo}
        volver={volver}
        textoVolver={t.volver}
      />
      {chat ? (
        <ChatCarga
          key={chat.cargaId}
          cargaId={chat.cargaId}
          miPrecio={abierta?.miRespuesta?.precio ?? null}
          moneda={abierta?.moneda ?? null}
          enAcuerdo={chat.acuerdo}
          alAcuerdo={(acuerdo) => setChat({ ...chat, acuerdo })}
          alVerFlete={(acuerdoId) => {
            setFlete(acuerdoId);
            setSeccion('fletes');
            setChat(null);
          }}
          alRecargar={alRecargar}
          alCambiar={() => void cargar()}
        />
      ) : (
        <>
          {recogido ? null : (
            <AnchoDriver estilo={{ paddingHorizontal: 16, paddingTop: 12 }}>
              <SegmentadoDriver
                opciones={[
                  { clave: 'cargas', texto: t.cargas },
                  { clave: 'fletes', texto: t.fletes },
                  { clave: 'aviso', texto: t.aviso },
                ]}
                activa={seccion}
                alElegir={setSeccion}
              />
              {!correoOculto && (confirmando || ficha?.correoConfirmado === false) ? (
                // Una línea que se toca o se cierra para siempre: nunca le quita la pantalla a las cargas.
                <View
                  testID="camiones-correo"
                  style={{ flexDirection: 'row', alignItems: 'flex-start', paddingTop: 4 }}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    {confirmando ? (
                      // La misma franja con la que Driver ya confirma el correo: reenviar, cambiarlo y listo.
                      <AvisoCorreo margenLateral={0} />
                    ) : (
                      <Pressable
                        onPress={() => setConfirmando(true)}
                        accessibilityRole="button"
                        testID="camiones-confirmar-correo"
                        style={{ minHeight: 44, justifyContent: 'center' }}
                      >
                        <Text style={LETRA.secundario}>
                          <Text style={{ fontWeight: '600', textDecorationLine: 'underline' }}>
                            {t.correoEnlace}
                          </Text>
                          {t.correoLinea}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                  {confirmando ? null : (
                    <Pressable
                      onPress={() => {
                        setCorreoOculto(true);
                        void cerrarCorreo(uid);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={t.cerrar}
                      testID="camiones-correo-cerrar"
                      style={{
                        width: 44,
                        height: 44,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icono nombre="close" tamano={20} color={COLOR.textoSuave} />
                    </Pressable>
                  )}
                </View>
              ) : null}
            </AnchoDriver>
          )}
          <View style={{ flex: 1 }}>
            {seccion === 'cargas' ? (
              <CargasPublicadas
                datos={cargas}
                camiones={ficha?.camiones}
                fallo={fallo}
                primera={destino?.seccion === 'cargas' ? destino.cargaId : undefined}
                recargar={cargar}
                alEscribir={(c) => setChat({ cargaId: c.id, cliente: c.cliente, acuerdo: false })}
                alAviso={() => setSeccion('aviso')}
                alRecargar={alRecargar}
              />
            ) : seccion === 'fletes' ? (
              <MisFletes
                primero={flete}
                faltaSaldo={destino?.faltaSaldo ? destino.acuerdoId : undefined}
                alEscribir={({ cargaId, acuerdo }) =>
                  setChat({ cargaId, acuerdo: Boolean(acuerdo) })
                }
                alCargas={() => setSeccion('cargas')}
                alRecargar={alRecargar}
              />
            ) : (
              <MiAviso foto={destino?.foto} alCambiar={() => void cargar()} />
            )}
          </View>
        </>
      )}
    </View>
  );
}
