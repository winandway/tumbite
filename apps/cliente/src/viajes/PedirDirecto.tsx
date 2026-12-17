import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { ErrorApi, enIdioma } from '@tumbite/compartido';
import {
  Boton,
  Campo,
  ESPACIO,
  Icono,
  LETRA,
  RADIO,
  Text,
  useColores,
  useSesion,
} from '@tumbite/movil';
import { FotoRepartidor } from '../FotoRepartidor';
import { HojaAbajo } from './ConductoresConfianza';
import { textoVehiculo, type VehiculoConfianza } from './fijos';
import { TEXTOS_DIRECTO } from './textosDirecto';

/** Lo que el servidor devuelve del conductor buscado: nada más que esto. */
export type ConductorDirectoCliente = {
  codigo: string;
  nombre: string;
  foto: boolean;
  vehiculo: VehiculoConfianza | null;
};

/**
 * C-VIAJE-DIRECTO (17 dic 2026, orden de Richard; nace en la fila de taxis de noche de El Vigía) —
 * todos los países. «¿Ya estás con tu conductor?»: el pasajero escribe el código que le dicta su
 * conductor (o llega con él desde el QR), ve su foto, su primer nombre, su vehículo y su placa para
 * confirmar que es él, y el viaje le llega SOLO a ese conductor por un minuto. Solo para salir ya
 * (no en una reserva). `valor` = el código confirmado; vacío = como siempre.
 */
export function PedirDirecto({
  cotizacionId,
  valor,
  cambiar,
  inicial,
  error,
}: {
  cotizacionId: string | null;
  valor: string;
  cambiar: (codigo: string) => void;
  /** El código que trajo el QR (abre la hoja y lo busca solo). */
  inicial?: string;
  /** El motivo que dio el servidor al pedir (si ya no se pudo directo). */
  error?: string;
}) {
  const { api, idioma } = useSesion();
  const t = enIdioma(TEXTOS_DIRECTO, idioma);
  const col = useColores();
  const [abierta, setAbierta] = useState(false);
  const [texto, setTexto] = useState(inicial ?? '');
  const [buscando, setBuscando] = useState(false);
  const [fallo, setFallo] = useState('');
  const [hallado, setHallado] = useState<ConductorDirectoCliente | null>(null);
  const [elegido, setElegido] = useState<ConductorDirectoCliente | null>(null);
  const [segundos, setSegundos] = useState(60);
  const usadoInicial = useRef(false);

  const buscar = useCallback(
    async (codigo: string) => {
      if (!cotizacionId || !codigo.trim()) return;
      setBuscando(true);
      setFallo('');
      setHallado(null);
      try {
        const r = await api.pedir<{ conductor: ConductorDirectoCliente; segundos: number }>(
          'GET',
          `/datos/viajes/conductor-directo?codigo=${encodeURIComponent(codigo.trim())}&cotizacionId=${encodeURIComponent(cotizacionId)}`,
        );
        setHallado(r.conductor);
        setSegundos(r.segundos);
      } catch (x) {
        setFallo(x instanceof ErrorApi ? x.message : String(x));
      } finally {
        setBuscando(false);
      }
    },
    [api, cotizacionId],
  );

  // Desde el QR: se abre la hoja y se busca solo, una vez, cuando ya hay precio.
  useEffect(() => {
    if (!inicial || usadoInicial.current || !cotizacionId) return;
    usadoInicial.current = true;
    setAbierta(true);
    void buscar(inicial);
  }, [inicial, cotizacionId, buscar]);

  const fotoRuta = (c: ConductorDirectoCliente) =>
    c.foto && cotizacionId
      ? `/datos/viajes/conductor-directo/foto?codigo=${encodeURIComponent(c.codigo)}&cotizacionId=${encodeURIComponent(cotizacionId)}`
      : null;

  const tarjetaConductor = (c: ConductorDirectoCliente, testID: string) => (
    <View
      testID={testID}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: ESPACIO.m,
        padding: ESPACIO.l,
        borderRadius: RADIO.m,
        borderWidth: 1,
        borderColor: '#2a2a2a',
        backgroundColor: col.fondo,
      }}
    >
      <FotoRepartidor ruta={fotoRuta(c)} nombre={c.nombre} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[LETRA.cuerpoFuerte, { color: col.texto }]}>{c.nombre}</Text>
        <Text style={[LETRA.secundario, { color: col.textoSuave }]}>
          {textoVehiculo(c.vehiculo ? { ...c.vehiculo, placa: null } : null)}
        </Text>
        {c.vehiculo?.placa ? (
          <Text
            style={{ fontSize: 20, fontWeight: '800', letterSpacing: 1.5, color: col.texto }}
            testID={`${testID}-placa`}
          >
            {c.vehiculo.placa}
          </Text>
        ) : null}
      </View>
    </View>
  );

  return (
    <View style={{ gap: 4 }}>
      {/* Si el servidor ya no lo dejó directo, `valor` vuelve a vacío y se ve la fila de siempre. */}
      {valor && elegido?.codigo === valor ? (
        <View style={{ gap: ESPACIO.s }} testID="directo-elegido">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACIO.s }}>
            <Icono nombre="flash-outline" tamano={18} color={col.texto} />
            <Text style={[LETRA.secundario, { color: col.textoSuave, flex: 1 }]}>
              {t.directoA} {elegido.nombre} · {elegido.codigo}
            </Text>
            <Pressable
              onPress={() => cambiar('')}
              accessibilityRole="button"
              hitSlop={10}
              testID="directo-quitar"
            >
              <Text style={[LETRA.cuerpoFuerte, { color: col.texto }]}>{t.quitar}</Text>
            </Pressable>
          </View>
          {tarjetaConductor(elegido, 'directo-tarjeta')}
          <Text style={[LETRA.pequeno, { color: col.textoSuave }]}>
            {t.ayuda(elegido.nombre, segundos)}
          </Text>
        </View>
      ) : (
        <Pressable
          onPress={() => setAbierta(true)}
          accessibilityRole="button"
          accessibilityLabel={`${t.fila} ${t.filaDetalle}`}
          testID="pedir-directo"
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: ESPACIO.s,
            minHeight: 52,
            paddingHorizontal: ESPACIO.l,
            paddingVertical: ESPACIO.s,
            borderRadius: RADIO.m,
            borderWidth: 1,
            borderColor: col.borde,
            backgroundColor: pressed ? col.superficie : col.fondo,
          })}
        >
          <Icono nombre="qr-code-outline" tamano={20} color={col.texto} />
          <View style={{ flex: 1 }}>
            <Text style={[LETRA.cuerpoFuerte, { color: col.texto }]}>{t.fila}</Text>
            <Text style={[LETRA.pequeno, { color: col.textoSuave }]}>{t.filaDetalle}</Text>
          </View>
          <Icono nombre="chevron-forward" tamano={18} color={col.texto} />
        </Pressable>
      )}
      {error ? (
        <Text accessibilityRole="alert" style={[LETRA.pequeno, { color: '#C20A1A' }]}>
          {error}
        </Text>
      ) : null}
      <HojaAbajo
        abierta={abierta}
        alCerrar={() => setAbierta(false)}
        etiquetaCerrar={t.cerrar}
        testID="pedir-directo-hoja"
      >
        <View style={{ paddingHorizontal: ESPACIO.xl, gap: ESPACIO.m, paddingBottom: ESPACIO.l }}>
          <Text style={[LETRA.subtitulo, { color: col.texto }]}>{t.titulo}</Text>
          <Text style={[LETRA.secundario, { color: col.textoSuave }]}>{t.explica}</Text>
          <Campo
            etiqueta={t.etiqueta}
            value={texto}
            onChangeText={(x) => {
              setTexto(x.replace(/[^0-9A-Za-z-]/g, '').slice(0, 13));
              setFallo('');
            }}
            placeholder={t.ejemplo}
            keyboardType="number-pad"
            returnKeyType="search"
            onSubmitEditing={() => void buscar(texto)}
            icono="qr-code-outline"
            error={fallo || undefined}
            testID="directo-codigo"
          />
          {hallado ? (
            <View style={{ gap: ESPACIO.m }}>
              <Text style={[LETRA.cuerpoFuerte, { color: col.texto }]}>{t.esEl}</Text>
              {tarjetaConductor(hallado, 'directo-hallado')}
              <Boton
                texto={t.confirmar(hallado.nombre)}
                alTocar={() => {
                  setElegido(hallado);
                  cambiar(hallado.codigo);
                  setAbierta(false);
                }}
                testID="directo-confirmar"
              />
              <Boton
                texto={t.noEsEl}
                secundario
                alTocar={() => {
                  setHallado(null);
                  setTexto('');
                }}
                testID="directo-no-es"
              />
            </View>
          ) : (
            <Boton
              texto={buscando ? t.buscando : t.buscar}
              alTocar={() => {
                if (!texto.trim()) setFallo(t.falta);
                else if (!buscando) void buscar(texto);
              }}
              cargando={buscando}
              testID="directo-buscar"
            />
          )}
        </View>
      </HojaAbajo>
    </View>
  );
}
