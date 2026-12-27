import { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import {
  LARGO_LUGAR,
  LARGO_QUE_LLEVA,
  type MomentoPago,
  PAISES_CAMIONES,
  diasParaElViaje,
  esDia,
  formatearMonto,
  montoEscrito,
  useBorrador,
} from '@tumbite/compartido';
import {
  AnchoDriver,
  AvisoBorrador,
  BotonDriver,
  Campo,
  CampoDireccion,
  CampoFecha,
  LETRA,
  Opciones,
  Text,
  alSalirTelefono,
  almacenTelefono,
  useSesion,
} from '@tumbite/movil';
import { type AcuerdoMio, type BorradorAcuerdo, fleteElMismoDia, hoyLocal } from './logica';
import { AvisoSuave, type Fallo, LineaFallo, TarjetaGanancia, falloDe, useTextos } from './piezas';
import { useReparto } from './useReparto';

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. La tarjeta de acuerdo, ya llena con los datos de la carga y su
 * precio: el conductor ajusta y la envía. El cliente la acepta en su app y ahí queda contratado.
 */
export function FormularioAcuerdo({
  cargaId,
  cliente,
  moneda,
  inicial,
  cambio,
  alEnviar,
  alRecargar,
}: {
  cargaId: string;
  cliente: string;
  moneda: string;
  inicial: BorradorAcuerdo;
  cambio: AcuerdoMio['cambio'];
  alEnviar: () => void;
  alRecargar: () => void;
}) {
  const { api, idioma, usuario } = useSesion();
  const t = useTextos(idioma);
  const b = useBorrador<BorradorAcuerdo>({
    formulario: `camiones-acuerdo-${cargaId}`,
    cuenta: usuario?.id,
    inicial,
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const v = b.valores;
  const [intento, setIntento] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<Fallo | null>(null);
  const pais = PAISES_CAMIONES[0];
  const precio = montoEscrito(v.precio, moneda);
  const reparto = useReparto(api, cargaId, precio);
  const errores = {
    queLleva: v.queLleva.trim().length < 3 ? t.faltaCarga : undefined,
    recoger: v.recoger.trim().length < 3 ? t.faltaLugar : undefined,
    entregar: v.entregar.trim().length < 3 ? t.faltaLugar : undefined,
    dia: !esDia(v.dia) || diasParaElViaje(v.dia, hoyLocal()) < 0 ? t.faltaDia : undefined,
    precio: !precio ? t.precioMalo : undefined,
  };
  // Sus fletes, para decirle si ya tiene uno ese día. Si no se pueden leer, el acuerdo sale igual.
  const [fletes, setFletes] = useState<AcuerdoMio[]>([]);
  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ contratos: AcuerdoMio[] }>('GET', '/datos/conductor/camiones/contratos')
      .then((r) => vivo && setFletes(r.contratos))
      .catch((x: unknown) => console.warn('camiones: no se pudieron leer sus fletes', x));
    return () => {
      vivo = false;
    };
  }, [api]);
  const ver = (e?: string) => (intento ? e : undefined);

  async function enviar() {
    setIntento(true);
    if (ocupado || Object.values(errores).some(Boolean)) return;
    setOcupado(true);
    setFallo(null);
    try {
      await api.pedir(
        'POST',
        `/datos/conductor/camiones/cargas/${encodeURIComponent(cargaId)}/acuerdo`,
        {
          queLleva: v.queLleva.trim(),
          recoger: v.recoger.trim(),
          entregar: v.entregar.trim(),
          dia: v.dia,
          precio,
          cuandoPaga: v.cuandoPaga,
        },
      );
      await b.limpiar();
      alEnviar();
    } catch (x) {
      setFallo(falloDe(x, idioma));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <ScrollView
      testID="camiones-acuerdo"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
    >
      <AnchoDriver estilo={{ padding: 16, gap: 12, paddingBottom: 32 }}>
        <Text style={LETRA.secundario}>{t.acuerdoTexto(cliente)}</Text>
        {cambio ? (
          <AvisoSuave titulo={t.cambioPedido(cliente)} testID="camiones-cambio-pedido">
            {[
              cambio.nota,
              cambio.precio
                ? `${t.cambioPrecio}: ${formatearMonto(cambio.precio, moneda, idioma)}`
                : '',
            ]
              .filter(Boolean)
              .join('\n')}
          </AvisoSuave>
        ) : null}
        <AvisoBorrador visible={b.recuperado} idioma={idioma} empezar={() => b.empezarDeNuevo()} />
        <Campo
          etiqueta={t.queLleva}
          value={v.queLleva}
          onChangeText={(x) => b.cambiar('queLleva', x)}
          maxLength={LARGO_QUE_LLEVA}
          multiline
          error={ver(errores.queLleva)}
          testID="camiones-acuerdo-carga"
        />
        <CampoDireccion
          etiqueta={t.recoger}
          valor={v.recoger}
          cambiar={(x) => b.cambiar('recoger', x)}
          alElegir={(d) => b.cambiar('recoger', d.direccion.slice(0, LARGO_LUGAR))}
          pais={pais}
          maxLength={LARGO_LUGAR}
          error={ver(errores.recoger)}
          testID="camiones-acuerdo-recoger"
        />
        <CampoDireccion
          etiqueta={t.entregar}
          valor={v.entregar}
          cambiar={(x) => b.cambiar('entregar', x)}
          alElegir={(d) => b.cambiar('entregar', d.direccion.slice(0, LARGO_LUGAR))}
          pais={pais}
          maxLength={LARGO_LUGAR}
          error={ver(errores.entregar)}
          testID="camiones-acuerdo-entregar"
        />
        <CampoFecha
          etiqueta={t.dia}
          valor={v.dia}
          cambiar={(x) => b.cambiar('dia', x)}
          idioma={idioma}
          pais={pais}
          error={ver(errores.dia)}
          testID="camiones-acuerdo-dia"
        />
        {fleteElMismoDia(fletes, v.dia, cargaId) ? (
          <AvisoSuave titulo={t.mismoDia} testID="camiones-mismo-dia">
            {t.mismoDiaTexto}
          </AvisoSuave>
        ) : null}
        <Campo
          etiqueta={t.precio(moneda)}
          tipo="monto"
          value={v.precio}
          onChangeText={(x) => b.cambiar('precio', x)}
          error={ver(errores.precio)}
          testID="camiones-acuerdo-precio"
        />
        <Opciones
          pregunta={t.cuandoTePagan}
          opciones={[
            { valor: 'al_cargar', texto: t.alCargar },
            { valor: 'mitad', texto: t.mitadYMitad },
            { valor: 'al_entregar', texto: t.alEntregar },
          ]}
          valor={v.cuandoPaga}
          // Tocar la elegida no la quita: siempre hay un momento.
          cambiar={(x) => x && b.cambiar('cuandoPaga', x as MomentoPago)}
          testID="camiones-cuando-paga"
        />
        <Text style={LETRA.secundario}>{t.cuandoNota}</Text>
        {reparto ? (
          <TarjetaGanancia reparto={reparto} moneda={moneda} idioma={idioma} conNota />
        ) : null}
        <LineaFallo fallo={fallo} idioma={idioma} alRecargar={alRecargar} />
        <BotonDriver
          variante="rojo"
          texto={t.enviarAcuerdoA(cliente)}
          alTocar={() => void enviar()}
          cargando={ocupado}
          testID="camiones-acuerdo-enviar"
        />
      </AnchoDriver>
    </ScrollView>
  );
}
