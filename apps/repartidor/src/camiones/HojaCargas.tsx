import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { type CargaPerdida, type Idioma, formatearMonto, textoMudanza } from '@tumbite/compartido';
import {
  AnchoDriver,
  AvisoBorrador,
  Boton,
  FotosDeCarga,
  BotonDriver,
  COLOR,
  Campo,
  LETRA,
  Modal,
  RADIO,
  Text,
  useSesion,
} from '@tumbite/movil';
import {
  type CargaParaMi,
  type DatosHojaCargas,
  type FichaDeCamion,
  type Reparto,
  diaLargo,
  enMinuscula,
  pesoEscrito,
  detalleDeRuta,
  puntasDeRuta,
} from './logica';
import { FondoHoja } from './FondoHoja';
import { marcarVistas } from './memoriaCargas';
import {
  ElegirCamion,
  type Fallo,
  LineaFallo,
  LineaReferencia,
  LineaVence,
  PrecioALaVista,
  TarjetaGanancia,
  falloDe,
  useTextos,
} from './piezas';
import { useContestar } from './useContestar';
import { useBotonALaVista, useFinDelBoton } from './teclado';
import type { HojaDeCargas } from './useHojaCargas';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, orden de Richard) — Venezuela. «Cargas para tu camión»: la hoja
 * que salta sola con las cargas abiertas que le sirven, una sola casilla por carga, y debajo lo que se
 * perdió por estar desconectado. Mismo estilo que «Carga nueva en El Vigía» de la demostración.
 */
export function HojaCargas({
  hoja,
  alRecargar,
}: {
  hoja: HojaDeCargas;
  /** Lleva a recargar el saldo. */
  alRecargar: () => void;
}) {
  if (!hoja.visible || !hoja.datos) return null;
  return (
    <Modal
      transparent
      visible
      animationType="slide"
      onRequestClose={hoja.cerrar}
      testID="camiones-hoja"
    >
      <FondoHoja testID="camiones-hoja-fondo">
        <CuerpoHojaCargas
          uid={hoja.uid}
          datos={hoja.datos}
          camiones={hoja.camiones}
          alQuitar={hoja.quitar}
          alContestar={hoja.contestada}
          alCerrar={hoja.cerrar}
          alRecargar={alRecargar}
        />
      </FondoHoja>
    </Modal>
  );
}

/** Lo que mide el botón «Cerrar» del final: con eso a la vista, lo perdido ya se vio. */
const MARGEN_FINAL = 40;

export function CuerpoHojaCargas({
  uid,
  datos,
  camiones,
  alQuitar,
  alContestar,
  alCerrar,
  alRecargar,
}: {
  uid: string;
  datos: DatosHojaCargas;
  camiones: readonly FichaDeCamion[];
  alQuitar: (id: string) => void;
  alContestar: (id: string, miRespuesta: Reparto) => void;
  alCerrar: () => void;
  alRecargar: () => void;
}) {
  const { api, idioma } = useSesion();
  const t = useTextos(idioma);
  // La que descarta se va al instante; si el servidor falla, vuelve con el motivo.
  const [fuera, setFuera] = useState<readonly string[]>([]);
  const [falloDescarte, setFalloDescarte] = useState<Fallo | null>(null);
  // Ya las tiene delante: en este teléfono no vuelven a saltar.
  useEffect(() => {
    void marcarVistas(
      uid,
      datos.cargas.map((c) => c.id),
    );
  }, [uid, datos]);
  // Lo perdido va debajo: cuenta como visto si es lo único, si bajó hasta el final o si tocó «Cerrar»
  // (que está más abajo). Si no llegó a verlo, vuelve a salir.
  const verPerdidas = () =>
    void marcarVistas(
      uid,
      [],
      datos.perdidas.map((p) => p.id),
    );
  const soloPerdidas = datos.cargas.length === 0;
  useEffect(() => {
    if (soloPerdidas)
      void marcarVistas(
        uid,
        [],
        datos.perdidas.map((p) => p.id),
      );
  }, [uid, datos, soloPerdidas]);
  const descartar = (id: string) => {
    setFalloDescarte(null);
    setFuera((x) => [...x, id]);
    api
      .pedir('POST', `/datos/conductor/camiones/cargas/${encodeURIComponent(id)}/no-interesa`)
      .then(() => alQuitar(id))
      .catch((x: unknown) => {
        setFuera((l) => l.filter((i) => i !== id));
        setFalloDescarte(falloDe(x, idioma));
      });
  };
  const cargas = datos.cargas.filter((c) => !fuera.includes(c.id));
  const { lista, corrio, midio, alMover, escribeEn, empezar } = useBotonALaVista();
  return (
    <ScrollView
      ref={lista}
      onLayout={midio}
      style={{ flexGrow: 0 }}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      scrollEventThrottle={100}
      onScroll={({ nativeEvent: n }) => {
        corrio(n.contentOffset.y);
        if (n.contentOffset.y + n.layoutMeasurement.height >= n.contentSize.height - MARGEN_FINAL)
          verPerdidas();
      }}
    >
      <AnchoDriver estilo={{ padding: 16, paddingTop: 20, gap: 12 }}>
        <Text
          accessibilityRole="header"
          style={[LETRA.titulo, { fontSize: 19, lineHeight: 25, color: COLOR.marca }]}
        >
          {t.hojaTitulo}
        </Text>
        <LineaFallo fallo={falloDescarte} idioma={idioma} testID="camiones-hoja-error" />
        {cargas.map((c) => (
          <CargaDeLaHoja
            key={c.id}
            carga={c}
            camiones={camiones}
            idioma={idioma}
            alContestar={(r) => alContestar(c.id, r)}
            alDescartar={() => descartar(c.id)}
            alRecargar={alRecargar}
            alMoverBoton={alMover}
            escribiendo={escribeEn(c.id)}
            alEmpezar={() => empezar(c.id)}
          />
        ))}
        {datos.perdidas.length ? <Perdidas perdidas={datos.perdidas} idioma={idioma} /> : null}
        <BotonDriver
          variante="borde"
          texto={t.cerrar}
          alTocar={() => {
            verPerdidas();
            alCerrar();
          }}
          testID="camiones-hoja-cerrar"
        />
      </AnchoDriver>
    </ScrollView>
  );
}

function CargaDeLaHoja({
  carga: c,
  camiones,
  idioma,
  alContestar,
  alDescartar,
  alRecargar,
  alMoverBoton,
  escribiendo,
  alEmpezar,
}: {
  carga: CargaParaMi;
  camiones: readonly FichaDeCamion[];
  idioma: Idioma;
  alContestar: (r: Reparto) => void;
  alDescartar: () => void;
  alRecargar: () => void;
  /** Su botón de enviar: la lista lo deja a la vista mientras escribe. */
  alMoverBoton: ReturnType<typeof useBotonALaVista>['alMover'];
  /** Es en ESTA carga donde está escribiendo. */
  escribiendo: boolean;
  alEmpezar: () => void;
}) {
  const t = useTextos(idioma);
  const { boton, cambio, alEntrar, alSalir } = useFinDelBoton(alMoverBoton);
  const mudanza = textoMudanza(c, 'conductor', idioma);
  const r = useContestar(c, camiones, alContestar);
  const conCiudad = { ...c, ciudadRecoger: c.ciudadRecoger || c.ciudad };
  const detalle = detalleDeRuta(conCiudad, t);
  const variosCamiones = camiones.filter((x) => x.estado === 'aprobado').length > 1;
  const camion =
    r.opciones.find((x) => x.vehiculoId === r.elegido)?.nombre ?? c.camion?.nombre ?? '';
  return (
    <View
      testID={`camiones-hoja-carga-${c.id}`}
      onLayout={cambio}
      style={{
        borderWidth: 1,
        borderColor: COLOR.texto,
        borderRadius: RADIO.l,
        padding: 14,
        gap: 12,
      }}
    >
      <View style={{ gap: 2 }}>
        <Text style={LETRA.subtitulo}>{t.deUnaAOtra(...puntasDeRuta(conCiudad))}</Text>
        {detalle ? (
          <Text style={LETRA.secundario} testID="camiones-hoja-ruta">
            {detalle}
          </Text>
        ) : null}
        <Text style={LETRA.secundario}>
          {[pesoEscrito(c.pesoKg, idioma), diaLargo(c.dia, idioma, c.hora)]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        <Text style={[LETRA.secundario, { color: COLOR.texto }]}>{c.queLleva}</Text>
        {mudanza ? (
          <Text style={LETRA.secundario} testID="camiones-hoja-mudanza">
            {mudanza}
          </Text>
        ) : null}
        {variosCamiones && camion ? (
          <Text style={LETRA.secundario} testID="camiones-hoja-para-tu">
            {t.paraTu(enMinuscula(camion))}
          </Text>
        ) : null}
      </View>
      {escribiendo ? null : <FotosDeCarga fotos={c.fotos} />}
      {c.miRespuesta ? (
        <>
          <Text style={LETRA.cuerpoFuerte} testID="camiones-hoja-enviado">
            {t.precioEnviado(c.cliente)}
          </Text>
          <TarjetaGanancia reparto={c.miRespuesta} moneda={c.moneda} idioma={idioma} sinAcordar />
          <LineaVence carga={c} idioma={idioma} />
        </>
      ) : (
        <>
          <ElegirCamion
            camiones={r.opciones}
            elegido={r.elegido}
            alElegir={r.alElegir}
            idioma={idioma}
          />
          <AvisoBorrador
            visible={r.b.recuperado}
            idioma={idioma}
            empezar={() => r.b.empezarDeNuevo()}
          />
          <LineaReferencia referencia={c.referencia} idioma={idioma} />
          <Campo
            etiqueta={t.cuantoCobrarias}
            tipo="monto"
            placeholder={formatearMonto(0, c.moneda, idioma)}
            value={r.b.valores.precio}
            onChangeText={r.escribir}
            onFocus={() => {
              alEmpezar();
              alEntrar();
            }}
            onBlur={alSalir}
            error={r.malo ? t.precioMalo : undefined}
            testID={`camiones-hoja-precio-${c.id}`}
          />
          {r.reparto ? (
            <TarjetaGanancia reparto={r.reparto} moneda={c.moneda} idioma={idioma} conNota />
          ) : null}
          {escribiendo ? null : <LineaVence carga={c} idioma={idioma} />}
          <LineaFallo
            fallo={r.fallo}
            idioma={idioma}
            alRecargar={alRecargar}
            testID="camiones-hoja-fallo"
          />
          <View ref={boton} onLayout={cambio} collapsable={false}>
            {escribiendo ? (
              <PrecioALaVista
                precio={r.precio}
                reparto={r.reparto}
                malo={r.malo}
                moneda={c.moneda}
                idioma={idioma}
              />
            ) : null}
            <Boton
              exito
              texto={t.enviarPrecio}
              alTocar={r.enviar}
              cargando={r.ocupado}
              testID={`camiones-hoja-enviar-${c.id}`}
            />
          </View>
          <BotonDriver
            variante="texto"
            texto={t.noInteresa}
            alTocar={alDescartar}
            testID={`camiones-hoja-no-interesa-${c.id}`}
          />
        </>
      )}
    </View>
  );
}

/** Lo que se perdió: gris y sin botones, para animarlo a quedarse conectado. */
function Perdidas({ perdidas, idioma }: { perdidas: readonly CargaPerdida[]; idioma: Idioma }) {
  const t = useTextos(idioma);
  // Solo se afirma que estaba desconectado si se anotó así en todas.
  const desconectado = perdidas.every((p) => p.estabaConectado === false);
  return (
    <View testID="camiones-hoja-perdidas" style={{ gap: 6, paddingVertical: 4 }}>
      <Text style={LETRA.cuerpoFuerte}>{desconectado ? t.mientras : t.yaNoEstan}</Text>
      {perdidas.map((p) => (
        <Text key={p.id} style={LETRA.secundario}>
          {p.miPrecio != null
            ? t.precioVencido(
                formatearMonto(p.miPrecio, p.moneda ?? '', idioma),
                p.recoger,
                p.entregar,
                p.motivo === 'tomada',
              )
            : (p.motivo === 'tomada' ? t.perdidaTomada : t.perdidaVencida)(p.recoger, p.entregar)}
        </Text>
      ))}
      {/* Al que sí contestó todas no se le pide que conteste. */}
      {perdidas.some((p) => p.miPrecio == null) ? (
        <Text style={LETRA.secundario}>{desconectado ? t.animo : t.animoRapido}</Text>
      ) : null}
    </View>
  );
}
