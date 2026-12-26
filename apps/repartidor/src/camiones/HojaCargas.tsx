import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type CargaPerdida, type Idioma, formatearMonto } from '@tumbite/compartido';
import {
  AnchoDriver,
  AvisoBorrador,
  Boton,
  BotonDriver,
  COLOR,
  Campo,
  LETRA,
  Modal,
  RADIO,
  Text,
  margenAbajoEnHoja,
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
} from './logica';
import { marcarVistas } from './memoriaCargas';
import {
  ElegirCamion,
  type Fallo,
  LineaFallo,
  TarjetaGanancia,
  falloDe,
  useTextos,
} from './piezas';
import { useContestar } from './useContestar';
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
  const bordes = useSafeAreaInsets();
  if (!hoja.visible || !hoja.datos) return null;
  return (
    <Modal
      transparent
      visible
      animationType="slide"
      onRequestClose={hoja.cerrar}
      testID="camiones-hoja"
    >
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(16,16,16,0.45)' }}>
        <View
          style={{
            backgroundColor: COLOR.blanco,
            borderTopLeftRadius: RADIO.hoja,
            borderTopRightRadius: RADIO.hoja,
            maxHeight: '90%',
            paddingBottom: margenAbajoEnHoja(bordes.bottom),
          }}
        >
          <CuerpoHojaCargas
            uid={hoja.uid}
            datos={hoja.datos}
            camiones={hoja.camiones}
            alQuitar={hoja.quitar}
            alContestar={hoja.contestada}
            alCerrar={hoja.cerrar}
            alRecargar={alRecargar}
          />
        </View>
      </View>
    </Modal>
  );
}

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
      datos.perdidas.map((p) => p.id),
    );
  }, [uid, datos]);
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
  return (
    <ScrollView
      style={{ flexGrow: 0 }}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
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
          />
        ))}
        {datos.perdidas.length ? <Perdidas perdidas={datos.perdidas} idioma={idioma} /> : null}
        <BotonDriver
          variante="borde"
          texto={t.cerrar}
          alTocar={alCerrar}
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
}: {
  carga: CargaParaMi;
  camiones: readonly FichaDeCamion[];
  idioma: Idioma;
  alContestar: (r: Reparto) => void;
  alDescartar: () => void;
  alRecargar: () => void;
}) {
  const t = useTextos(idioma);
  const r = useContestar(c, camiones, alContestar);
  const variosCamiones = camiones.filter((x) => x.estado === 'aprobado').length > 1;
  const camion =
    r.opciones.find((x) => x.vehiculoId === r.elegido)?.nombre ?? c.camion?.nombre ?? '';
  return (
    <View
      testID={`camiones-hoja-carga-${c.id}`}
      style={{
        borderWidth: 1,
        borderColor: COLOR.texto,
        borderRadius: RADIO.l,
        padding: 14,
        gap: 12,
      }}
    >
      <View style={{ gap: 2 }}>
        <Text style={LETRA.subtitulo}>{t.deUnaAOtra(c.ciudad, c.entregar)}</Text>
        <Text style={LETRA.secundario}>
          {[pesoEscrito(c.pesoKg, idioma), diaLargo(c.dia, idioma)].filter(Boolean).join(' · ')}
        </Text>
        <Text style={[LETRA.secundario, { color: COLOR.texto }]}>{c.queLleva}</Text>
        {variosCamiones && camion ? (
          <Text style={LETRA.secundario} testID="camiones-hoja-para-tu">
            {t.paraTu(enMinuscula(camion))}
          </Text>
        ) : null}
      </View>
      {c.miRespuesta ? (
        <>
          <Text style={LETRA.cuerpoFuerte} testID="camiones-hoja-enviado">
            {t.precioEnviado(c.cliente)}
          </Text>
          <TarjetaGanancia reparto={c.miRespuesta} moneda={c.moneda} idioma={idioma} />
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
          <Campo
            etiqueta={t.cuantoCobrarias}
            tipo="monto"
            placeholder={formatearMonto(0, c.moneda, idioma)}
            value={r.b.valores.precio}
            onChangeText={r.escribir}
            error={r.malo ? t.precioMalo : undefined}
            testID={`camiones-hoja-precio-${c.id}`}
          />
          {r.reparto ? (
            <TarjetaGanancia reparto={r.reparto} moneda={c.moneda} idioma={idioma} conNota />
          ) : null}
          <LineaFallo
            fallo={r.fallo}
            idioma={idioma}
            alRecargar={alRecargar}
            testID="camiones-hoja-fallo"
          />
          <Boton
            exito
            texto={t.enviarPrecio}
            alTocar={r.enviar}
            cargando={r.ocupado}
            testID={`camiones-hoja-enviar-${c.id}`}
          />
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
  return (
    <View testID="camiones-hoja-perdidas" style={{ gap: 6, paddingVertical: 4 }}>
      <Text style={LETRA.cuerpoFuerte}>{t.mientras}</Text>
      {perdidas.map((p) => (
        <Text key={p.id} style={LETRA.secundario}>
          {(p.motivo === 'tomada' ? t.perdidaTomada : t.perdidaVencida)(p.recoger, p.entregar)}
        </Text>
      ))}
      <Text style={LETRA.secundario}>{t.animo}</Text>
    </View>
  );
}
