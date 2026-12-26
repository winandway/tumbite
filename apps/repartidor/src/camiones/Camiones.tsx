import { useCallback, useState } from 'react';
import { View } from 'react-native';
import {
  AnchoDriver,
  CabeceraDriverPantalla,
  DK,
  SegmentadoDriver,
  useSesion,
  useSondeo,
} from '@tumbite/movil';
import { CargasPublicadas } from './CargasPublicadas';
import { ChatCarga } from './ChatCarga';
import { MiAviso } from './MiAviso';
import { MisFletes } from './MisFletes';
import type { DestinoCamiones, RespuestaCargas, SeccionCamiones } from './logica';
import { type Fallo, falloDe, useTextos } from './piezas';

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
  const { api, idioma } = useSesion();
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
      setCargas(await api.pedir<RespuestaCargas>('GET', '/datos/conductor/camiones/cargas'));
      setFallo(null);
      return true;
    } catch (x) {
      setFallo(falloDe(x, idioma));
      return false;
    }
  }, [api, idioma]);
  useSondeo(cargar, CADA_MS);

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
          </AnchoDriver>
          <View style={{ flex: 1 }}>
            {seccion === 'cargas' ? (
              <CargasPublicadas
                datos={cargas}
                fallo={fallo}
                primera={destino?.seccion === 'cargas' ? destino.cargaId : undefined}
                recargar={cargar}
                alEscribir={(c) => setChat({ cargaId: c.id, cliente: c.cliente, acuerdo: false })}
                alAviso={() => setSeccion('aviso')}
              />
            ) : seccion === 'fletes' ? (
              <MisFletes
                primero={flete}
                alEscribir={({ cargaId, acuerdo }) =>
                  setChat({ cargaId, acuerdo: Boolean(acuerdo) })
                }
                alCargas={() => setSeccion('cargas')}
                alRecargar={alRecargar}
              />
            ) : (
              <MiAviso alCambiar={() => void cargar()} />
            )}
          </View>
        </>
      )}
    </View>
  );
}
