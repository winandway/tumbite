import { useRef, useState } from 'react';
import { ScrollView, type TextInput, View } from 'react-native';
import {
  type Idioma,
  formatearMonto,
  montoATexto,
  nombreDeTipoDeCamion,
  nombreDeTipoDeCarga,
  textoGuia,
  textoMudanza,
} from '@tumbite/compartido';
import {
  AnchoDriver,
  AvisoBorrador,
  BloqueDriver,
  Boton,
  FotosDeCarga,
  BotonDriver,
  COLOR,
  Campo,
  EstadoVacio,
  LETRA,
  RutaDriver,
  Text,
  useSesion,
} from '@tumbite/movil';
import {
  type CargaParaMi,
  type FichaDeCamion,
  type RespuestaCargas,
  cargaConPeso,
  conPrimera,
  diaTitulo,
} from './logica';
import {
  AvisoSuave,
  DatosDeCarga,
  ElegirCamion,
  EnlaceSuave,
  type Fallo,
  LineaFallo,
  LineaReferencia,
  LineaVence,
  PrecioALaVista,
  TarjetaGanancia,
  falloDe,
  useTextos,
} from './piezas';
import { CasillaSobreTeclado, EncimaDelTeclado, useBotonALaVista, useFinDelBoton } from './teclado';
import { useContestar } from './useContestar';

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. Las cargas publicadas en su ciudad, una tarjeta por carga, con
 * la casilla del precio y los botones DENTRO de su tarjeta. Mientras escribe ve lo que gana.
 * C-CAMIONES-DISENO-APROBADO: pantallas `conductorOferta` y `conductorDriver` de la demostración.
 */
export function CargasPublicadas({
  datos,
  camiones = [],
  fallo,
  primera,
  recargar,
  alEscribirPrecio,
  alEscribir,
  alAviso,
  alRecargar,
}: {
  datos: RespuestaCargas | null;
  /** Sus camiones: con más de uno que pueda, elige con cuál contesta. */
  camiones?: readonly FichaDeCamion[];
  fallo: Fallo | null;
  /** La carga del aviso que tocó: va primero. */
  primera?: string;
  recargar: () => Promise<unknown>;
  /** Entró a la casilla del precio de una carga. */
  alEscribirPrecio?: () => void;
  alEscribir: (c: CargaParaMi) => void;
  alAviso: () => void;
  /** Lleva a recargar el saldo. */
  alRecargar?: () => void;
}) {
  const { api, idioma } = useSesion();
  const t = useTextos(idioma);
  // Las que acaba de descartar se van al instante, sin esperar la próxima lectura.
  const [fuera, setFuera] = useState<readonly string[]>([]);
  // Si descartar falla, la tarjeta vuelve; el motivo vive aquí porque la tarjeta se había ido.
  const [falloDescarte, setFalloDescarte] = useState<Fallo | null>(null);
  const cargas = conPrimera(datos?.cargas ?? [], primera).filter((c) => !fuera.includes(c.id));
  const perdida = Boolean(primera && datos && !datos.cargas.some((c) => c.id === primera));
  const { lista, corrio, midio, alMover, bajar, escribeEn, empezar } = useBotonALaVista();
  return (
    <EncimaDelTeclado>
      <ScrollView
        testID="camiones-cargas"
        ref={lista}
        onLayout={midio}
        onScroll={(e) => corrio(e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={100}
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
                camiones={camiones}
                idioma={idioma}
                recargar={recargar}
                alRecargar={alRecargar}
                alEscribir={() => alEscribir(c)}
                alMoverBoton={alMover}
                bajar={bajar}
                escribiendo={escribeEn(c.id)}
                alEmpezar={() => {
                  empezar(c.id);
                  alEscribirPrecio?.();
                }}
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
    </EncimaDelTeclado>
  );
}

/**
 * C-CAMIONES-PERMISOS: qué tipo de carga es y cómo va su guía, antes de poner el precio. Una mudanza va en
 * un solo renglón, como en la demostración.
 */
function filasDeLaCarga(
  c: CargaParaMi,
  idioma: Idioma,
  t: ReturnType<typeof useTextos>,
): (readonly [string, string])[] {
  const en = idioma === 'en' ? 'en' : 'es';
  const guia = textoGuia(c, en);
  const que = cargaConPeso(c, idioma);
  if (c.tipoCarga === 'mudanza')
    return [
      [
        t.mudanza,
        guia ? `${que} · ${t.permiso(guia.charAt(0).toLowerCase() + guia.slice(1))}` : que,
      ],
    ];
  return [
    ...(c.tipoCarga && c.tipoCarga !== 'otra'
      ? [[t.tipoDeCarga, nombreDeTipoDeCarga(c.tipoCarga, en)] as const]
      : []),
    ...(guia ? [[t.guia, guia] as const] : []),
    [t.queLleva, que],
  ];
}

function TarjetaCarga({
  carga: c,
  camiones,
  idioma,
  recargar,
  alRecargar,
  alEscribir,
  alDescartar,
  alMoverBoton,
  bajar,
  escribiendo,
  alEmpezar,
}: {
  carga: CargaParaMi;
  camiones: readonly FichaDeCamion[];
  idioma: Idioma;
  recargar: () => Promise<unknown>;
  alRecargar?: () => void;
  alEscribir: () => void;
  alDescartar: () => void;
  /** Su botón de enviar: la lista lo deja a la vista mientras escribe. */
  alMoverBoton: ReturnType<typeof useBotonALaVista>['alMover'];
  bajar: ReturnType<typeof useBotonALaVista>['bajar'];
  /** Es en ESTA carga donde está escribiendo. */
  escribiendo: boolean;
  alEmpezar: () => void;
}) {
  const casilla = useRef<TextInput>(null);
  const { boton, cambio, alEntrar, alSalir } = useFinDelBoton(alMoverBoton);
  const { api } = useSesion();
  const t = useTextos(idioma);
  const mudanza = textoMudanza(c, 'conductor', idioma);
  const [cambiando, setCambiando] = useState(false);
  const respuesta = useContestar(c, camiones, async () => {
    await recargar();
    setCambiando(false);
  });
  const { b, reparto, ruta, malo, ocupado, fallo, hacer, enviar } = respuesta;
  const contestada = c.miRespuesta && !cambiando;

  return (
    <View onLayout={cambio}>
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
            ...filasDeLaCarga(c, idioma, t),
            ...(mudanza ? [[t.ayudantesYPisos, mudanza] as const] : []),
            ...(c.tipoCamion
              ? [
                  [
                    t.camionQuePide,
                    nombreDeTipoDeCamion(c.tipoCamion, idioma === 'en' ? 'en' : 'es'),
                  ] as const,
                ]
              : []),
            ...(c.paraMi ? [] : [[t.ruta, t.deA(c.recoger, c.entregar)] as const]),
            ...(c.km ? [[t.distancia, t.kilometros(c.km)] as const] : []),
            [t.dia, diaTitulo(c.dia, idioma, c.hora)],
          ]}
        />
        {escribiendo ? null : <FotosDeCarga fotos={c.fotos} />}
        {contestada && c.miRespuesta ? (
          <>
            <Text style={LETRA.cuerpoFuerte} testID="camiones-precio-enviado">
              {t.precioEnviado(c.cliente)}
            </Text>
            <TarjetaGanancia reparto={c.miRespuesta} moneda={c.moneda} idioma={idioma} sinAcordar />
            <LineaVence carga={c} idioma={idioma} />
          </>
        ) : (
          <>
            <AvisoBorrador
              visible={b.recuperado}
              idioma={idioma}
              empezar={() => b.empezarDeNuevo()}
            />
            <LineaReferencia referencia={c.referencia} idioma={idioma} />
            <CasillaSobreTeclado casilla={casilla} bajar={bajar}>
              <Campo
                {...{ ref: casilla }}
                etiqueta={t.tuPrecio}
                tipo="monto"
                placeholder={formatearMonto(0, c.moneda, idioma)}
                value={b.valores.precio}
                onChangeText={respuesta.escribir}
                onFocus={() => {
                  alEmpezar();
                  alEntrar();
                }}
                onBlur={alSalir}
                error={malo ? t.precioMalo : undefined}
                testID={`camiones-precio-${c.id}`}
              />
            </CasillaSobreTeclado>
            {reparto ? (
              <TarjetaGanancia reparto={reparto} moneda={c.moneda} idioma={idioma} conNota />
            ) : null}
            <ElegirCamion
              camiones={respuesta.opciones}
              elegido={respuesta.elegido}
              alElegir={respuesta.alElegir}
              idioma={idioma}
            />
            {escribiendo ? null : (
              <Text style={LETRA.secundario}>{c.paraMi ? t.porElChat : t.veTuPrecio}</Text>
            )}
            {escribiendo ? null : <LineaVence carga={c} idioma={idioma} />}
            <View ref={boton} onLayout={cambio} collapsable={false}>
              {escribiendo ? (
                <PrecioALaVista
                  precio={respuesta.precio}
                  reparto={reparto}
                  malo={malo}
                  moneda={c.moneda}
                  idioma={idioma}
                />
              ) : null}
              <Boton
                exito
                texto={t.enviarPrecio}
                alTocar={enviar}
                cargando={ocupado}
                testID={`camiones-enviar-precio-${c.id}`}
              />
            </View>
          </>
        )}
        <LineaFallo fallo={fallo} idioma={idioma} alRecargar={alRecargar} />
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
    </View>
  );
}
