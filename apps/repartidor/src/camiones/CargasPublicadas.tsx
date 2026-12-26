import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import {
  type Idioma,
  formatearMonto,
  montoATexto,
  montoEscrito,
  useBorrador,
} from '@tumbite/compartido';
import {
  AnchoDriver,
  AvisoBorrador,
  BloqueDriver,
  Boton,
  BotonDriver,
  COLOR,
  Campo,
  EstadoVacio,
  LETRA,
  RutaDriver,
  Text,
  alSalirTelefono,
  almacenTelefono,
  useSesion,
} from '@tumbite/movil';
import {
  type CargaParaMi,
  type RespuestaCargas,
  cargaConPeso,
  conPrimera,
  diaTitulo,
} from './logica';
import {
  AvisoSuave,
  DatosDeCarga,
  EnlaceSuave,
  type Fallo,
  LineaFallo,
  TarjetaGanancia,
  falloDe,
  useTextos,
} from './piezas';
import { useReparto } from './useReparto';

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. Las cargas publicadas en su ciudad, una tarjeta por carga, con
 * la casilla del precio y los botones DENTRO de su tarjeta. Mientras escribe ve lo que gana.
 * C-CAMIONES-DISENO-APROBADO: pantallas `conductorOferta` y `conductorDriver` de la demostración.
 */
export function CargasPublicadas({
  datos,
  fallo,
  primera,
  recargar,
  alEscribir,
  alAviso,
}: {
  datos: RespuestaCargas | null;
  fallo: Fallo | null;
  /** La carga del aviso que tocó: va primero. */
  primera?: string;
  recargar: () => Promise<unknown>;
  alEscribir: (c: CargaParaMi) => void;
  alAviso: () => void;
}) {
  const { api, idioma } = useSesion();
  const t = useTextos(idioma);
  // Las que acaba de descartar se van al instante, sin esperar la próxima lectura.
  const [fuera, setFuera] = useState<readonly string[]>([]);
  // Si descartar falla, la tarjeta vuelve; el motivo vive aquí porque la tarjeta se había ido.
  const [falloDescarte, setFalloDescarte] = useState<Fallo | null>(null);
  const cargas = conPrimera(datos?.cargas ?? [], primera).filter((c) => !fuera.includes(c.id));
  const perdida = Boolean(primera && datos && !datos.cargas.some((c) => c.id === primera));
  return (
    <ScrollView
      testID="camiones-cargas"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
    >
      <AnchoDriver estilo={{ padding: 16, gap: 12, paddingBottom: 32 }}>
        <LineaFallo fallo={fallo ?? falloDescarte} idioma={idioma} />
        {perdida && !fuera.includes(primera ?? '') ? (
          <AvisoSuave testID="camiones-carga-cerrada">{t.cargaCerrada}</AvisoSuave>
        ) : null}
        {!datos ? (
          fallo ? null : (
            <Text style={LETRA.secundario}>{t.cargando}</Text>
          )
        ) : !datos.camion ? (
          <EstadoVacio
            icono="eye-off-outline"
            titulo={t.oculto}
            texto={t.ocultoTexto}
            accion={
              <BotonDriver texto={t.irAMiAviso} alTocar={alAviso} testID="camiones-ir-aviso" />
            }
          />
        ) : !cargas.length ? (
          <EstadoVacio icono="cube-outline" titulo={t.sinCargas} texto={t.sinCargasTexto} />
        ) : (
          cargas.map((c) => (
            <TarjetaCarga
              key={c.id}
              carga={c}
              idioma={idioma}
              recargar={recargar}
              alEscribir={() => alEscribir(c)}
              alDescartar={() => {
                setFalloDescarte(null);
                setFuera((x) => [...x, c.id]);
                api
                  .pedir(
                    'POST',
                    `/datos/conductor/camiones/cargas/${encodeURIComponent(c.id)}/no-interesa`,
                  )
                  .catch((x: unknown) => {
                    setFuera((l) => l.filter((id) => id !== c.id));
                    setFalloDescarte(falloDe(x, idioma));
                  });
              }}
            />
          ))
        )}
      </AnchoDriver>
    </ScrollView>
  );
}

function TarjetaCarga({
  carga: c,
  idioma,
  recargar,
  alEscribir,
  alDescartar,
}: {
  carga: CargaParaMi;
  idioma: Idioma;
  recargar: () => Promise<unknown>;
  alEscribir: () => void;
  alDescartar: () => void;
}) {
  const { api, usuario } = useSesion();
  const t = useTextos(idioma);
  const b = useBorrador({
    formulario: `camiones-precio-${c.id}`,
    cuenta: usuario?.id,
    inicial: { precio: '' },
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const [cambiando, setCambiando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<Fallo | null>(null);
  const [malo, setMalo] = useState(false);
  const precio = montoEscrito(b.valores.precio, c.moneda);
  const reparto = useReparto(api, c.id, precio);
  const ruta = `/datos/conductor/camiones/cargas/${encodeURIComponent(c.id)}`;
  const contestada = c.miRespuesta && !cambiando;

  /** Una orden a la vez; si falla, lo escrito se queda y se dice por qué. */
  async function hacer(orden: () => Promise<unknown>) {
    if (ocupado) return;
    setOcupado(true);
    setFallo(null);
    try {
      await orden();
    } catch (x) {
      setFallo(falloDe(x, idioma));
    } finally {
      setOcupado(false);
    }
  }
  const enviar = () => {
    if (!precio) {
      setMalo(true);
      return;
    }
    void hacer(async () => {
      await api.pedir('PUT', `${ruta}/respuesta`, { precio });
      await b.limpiar();
      await recargar();
      setCambiando(false);
    });
  };

  return (
    <BloqueDriver testID={`camiones-carga-${c.id}`} estilo={{ gap: 12 }}>
      <Text style={[LETRA.titulo, { fontSize: 19, lineHeight: 25, color: COLOR.marca }]}>
        {c.paraMi ? t.paraMi : t.cargaNueva(c.ciudad)}
      </Text>
      {c.paraMi ? (
        <>
          <Text style={LETRA.secundario}>{t.paraMiTexto(c.cliente)}</Text>
          <RutaDriver
            puntos={[
              { etiqueta: t.recoger, lugar: c.recoger },
              { etiqueta: t.entregar, lugar: c.entregar },
            ]}
          />
        </>
      ) : null}
      <DatosDeCarga
        filas={[
          [t.queLleva, cargaConPeso(c, idioma)],
          ...(c.paraMi ? [] : [[t.ruta, t.deA(c.recoger, c.entregar)] as const]),
          [t.dia, diaTitulo(c.dia, idioma)],
        ]}
      />
      {contestada && c.miRespuesta ? (
        <>
          <Text style={LETRA.cuerpoFuerte} testID="camiones-precio-enviado">
            {t.precioEnviado(c.cliente)}
          </Text>
          <TarjetaGanancia reparto={c.miRespuesta} moneda={c.moneda} idioma={idioma} />
        </>
      ) : (
        <>
          <AvisoBorrador
            visible={b.recuperado}
            idioma={idioma}
            empezar={() => b.empezarDeNuevo()}
          />
          <Campo
            etiqueta={t.tuPrecio}
            tipo="monto"
            placeholder={formatearMonto(0, c.moneda, idioma)}
            value={b.valores.precio}
            onChangeText={(x) => {
              setMalo(false);
              b.cambiar('precio', x);
            }}
            error={malo ? t.precioMalo : undefined}
            testID={`camiones-precio-${c.id}`}
          />
          {reparto ? (
            <TarjetaGanancia reparto={reparto} moneda={c.moneda} idioma={idioma} conNota />
          ) : null}
          <Text style={LETRA.secundario}>{c.paraMi ? t.porElChat : t.veTuPrecio}</Text>
          <Boton
            exito
            texto={t.enviarPrecio}
            alTocar={enviar}
            cargando={ocupado}
            testID={`camiones-enviar-precio-${c.id}`}
          />
        </>
      )}
      <LineaFallo fallo={fallo} idioma={idioma} />
      {/* Con precio enviado, o si se lo pidió a él, ya pueden hablar. */}
      {c.miRespuesta || c.paraMi ? (
        <BotonDriver
          variante={contestada ? 'negro' : 'borde'}
          icono="chatbubble-ellipses-outline"
          texto={
            c.sinLeer
              ? `${t.escribirle(c.cliente)} · ${t.nuevos(c.sinLeer)}`
              : t.escribirle(c.cliente)
          }
          alTocar={alEscribir}
          testID={`camiones-escribir-${c.id}`}
        />
      ) : null}
      {contestada ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
          <EnlaceSuave
            texto={t.cambiarPrecio}
            alTocar={() => {
              b.cambiar('precio', montoATexto(c.miRespuesta?.precio ?? 0, c.moneda));
              setCambiando(true);
            }}
            testID={`camiones-cambiar-precio-${c.id}`}
          />
          <EnlaceSuave
            texto={t.retirarPrecio}
            alTocar={() =>
              void hacer(async () => {
                await api.pedir('DELETE', `${ruta}/respuesta`);
                await recargar();
              })
            }
            testID={`camiones-retirar-precio-${c.id}`}
          />
        </View>
      ) : c.miRespuesta ? (
        <EnlaceSuave
          texto={`${t.dejarPrecio} (${formatearMonto(c.miRespuesta.precio, c.moneda, idioma)})`}
          alTocar={() => {
            void b.limpiar();
            setCambiando(false);
          }}
          testID={`camiones-dejar-precio-${c.id}`}
        />
      ) : (
        <BotonDriver
          variante="texto"
          texto={c.paraMi ? t.ahoraNo : t.noInteresa}
          alTocar={alDescartar}
          testID={`camiones-no-interesa-${c.id}`}
        />
      )}
    </BloqueDriver>
  );
}
