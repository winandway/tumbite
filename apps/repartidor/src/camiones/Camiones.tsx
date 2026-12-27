import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import {
  AnchoDriver,
  AvisoCorreo,
  CabeceraDriverPantalla,
  DK,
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
import type { DestinoCamiones, RespuestaCargas, RespuestaFicha, SeccionCamiones } from './logica';
import { marcarVistas } from './memoriaCargas';
import { EnlaceSuave, type Fallo, falloDe, useTextos } from './piezas';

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
  const [cargas, setCargas] = useState<RespuestaCargas | null>(null);
  const [fallo, setFallo] = useState<Fallo | null>(null);
  const cargar = useCallback(async () => {
    try {
      const r = await api.pedir<RespuestaCargas>('GET', '/datos/conductor/camiones/cargas');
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
            {confirmando ? (
              // La misma franja con la que Driver ya confirma el correo: reenviar, cambiarlo y listo.
              <View style={{ paddingTop: 12 }}>
                <AvisoCorreo margenLateral={0} />
              </View>
            ) : ficha?.correoConfirmado === false ? (
              <View testID="camiones-correo" style={{ paddingTop: 12 }}>
                <Text style={[LETRA.secundario, { textAlign: 'center' }]}>{t.correoLinea}</Text>
                <EnlaceSuave
                  texto={t.correoEnlace}
                  alTocar={() => setConfirmando(true)}
                  testID="camiones-confirmar-correo"
                />
              </View>
            ) : null}
          </AnchoDriver>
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
