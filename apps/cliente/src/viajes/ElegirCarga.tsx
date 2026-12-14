/**
 * C-CARGA (8 dic 2026, orden de Richard) — todos los países. En Carga, el cliente elige el vehículo
 * (con su capacidad y su precio para este trayecto, como Lalamove) y cuántos ayudantes necesita.
 * Los precios salen de la cotización del servidor (`opcionesCarga`): aquí no se calcula nada.
 */
import { Image, Pressable, View } from 'react-native';
import {
  AYUDANTES_MAXIMOS,
  type Idioma,
  MERCANCIAS_FRIO,
  RANGOS_FRIO,
  VEHICULOS_CARGA,
  type VehiculoCarga,
  formatearMonto,
  textoMercanciaFrio,
  textoRangoFrio,
  textoVehiculoCarga,
} from '@tumbite/compartido';
import { C, COLOR, Text } from '@tumbite/movil';
import pickup from '../../assets/inicio-nuevo/carga-pickup.png';
import van from '../../assets/inicio-nuevo/carga-van.png';
import c350 from '../../assets/inicio-nuevo/carga-350.png';
import cava from '../../assets/inicio-nuevo/carga-cava.png';
import mudanza from '../../assets/inicio-nuevo/carga-mudanza.png';
// C-CARGA-REFRIGERADA: dibujo propio (scripts/marca/dibujar-refrigerado.mjs).
import refrigerado from '../../assets/inicio-nuevo/carga-refrigerado.png';

export const DIBUJO_CARGA: ReadonlyMap<VehiculoCarga, number> = new Map<VehiculoCarga, number>([
  ['pickup', pickup],
  ['van', van],
  ['camion_350', c350],
  ['camion_cerrado', cava],
  ['camion_refrigerado', refrigerado],
  ['camion_mudanza', mudanza],
]);

/** C-CARGA-REFRIGERADA: lo que el cliente dice de su carga en frío ('' = sin elegir). */
export type FrioElegido = { rango: string; mercancia: string };

export function textosElegirCarga(idioma: Idioma) {
  const en = idioma === 'en';
  return {
    vehiculo: en ? 'Which vehicle do you need?' : '¿Qué vehículo necesitas?',
    ayudantes: en ? 'Helpers to load and unload' : 'Ayudantes para cargar y descargar',
    ayudantesAyuda: en
      ? 'They come with the driver. The price already includes them.'
      : 'Vienen con el conductor. El precio ya los incluye.',
    cuantos: (n: number) =>
      n === 0
        ? en
          ? 'No helpers'
          : 'Sin ayudantes'
        : en
          ? `${n} helper${n === 1 ? '' : 's'}`
          : `${n} ayudante${n === 1 ? '' : 's'}`,
    menos: en ? 'One helper less' : 'Un ayudante menos',
    mas: en ? 'One helper more' : 'Un ayudante más',
    noDisponible: en ? 'Not available in your city' : 'No disponible en tu ciudad',
    // C-CARGA-REFRIGERADA
    temperatura: en ? 'Temperature it needs' : 'Temperatura que necesita',
    mercancia: en ? 'What are you shipping?' : '¿Qué mercancía llevas?',
    frioAyuda: en
      ? 'The driver keeps the cold box at this temperature for the whole trip.'
      : 'El conductor mantiene la cava a esa temperatura todo el trayecto.',
    faltaFrio: en
      ? 'Choose the temperature and what you’re shipping.'
      : 'Elige la temperatura y qué mercancía llevas.',
  };
}

export function ElegirCarga({
  idioma,
  vehiculo,
  ayudantes,
  opciones,
  moneda,
  alVehiculo,
  alAyudantes,
  frio,
  alFrio,
  errorFrio,
}: {
  idioma: Idioma;
  vehiculo: VehiculoCarga;
  ayudantes: number;
  /** El precio de cada vehículo para este trayecto (null mientras no hay cotización). */
  opciones: { vehiculo: string; total: number }[] | null;
  moneda: string | null;
  alVehiculo: (v: VehiculoCarga) => void;
  alAyudantes: (n: number) => void;
  /** C-CARGA-REFRIGERADA: temperatura y mercancía (solo con el camión refrigerado). */
  frio?: FrioElegido;
  alFrio?: (f: FrioElegido) => void;
  errorFrio?: string;
}) {
  const t = textosElegirCarga(idioma);
  const precio = new Map((opciones ?? []).map((o) => [o.vehiculo, o.total]));
  // Con cotización, solo los vehículos que ofrece la ciudad; sin ella, todos (todavía sin precio).
  const lista = opciones ? VEHICULOS_CARGA.filter((x) => precio.has(x)) : [...VEHICULOS_CARGA];
  return (
    <View style={{ gap: 10 }} testID="carga-elegir">
      <Text
        style={{ fontSize: 18, fontWeight: '700', color: C.secundario }}
        accessibilityRole="header"
      >
        {t.vehiculo}
      </Text>
      <View style={{ gap: 8 }} accessibilityRole="radiogroup">
        {lista.map((id) => {
          const txt = textoVehiculoCarga(id, idioma === 'en' ? 'en' : 'es');
          const activo = id === vehiculo;
          const total = precio.get(id);
          return (
            <Pressable
              key={id}
              onPress={() => alVehiculo(id)}
              accessibilityRole="radio"
              accessibilityState={{ checked: activo }}
              aria-checked={activo}
              accessibilityLabel={`${txt?.nombre ?? id}. ${txt?.capacidad ?? ''}. ${txt?.detalle ?? ''}`}
              testID={`carga-vehiculo-${id}`}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                padding: 12,
                borderRadius: 14,
                borderWidth: activo ? 2 : 1,
                borderColor: activo ? C.secundario : COLOR.borde,
                backgroundColor: '#FFFFFF',
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Image
                source={DIBUJO_CARGA.get(id) ?? 0}
                style={{ width: 72, height: 42 }}
                resizeMode="contain"
                accessibilityIgnoresInvertColors
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontWeight: '700', fontSize: 16, color: C.secundario }}>
                  {txt?.nombre ?? id}
                </Text>
                <Text style={{ color: '#666B73', fontSize: 13 }}>
                  {txt ? `${txt.capacidad} · ${txt.detalle}` : ''}
                </Text>
              </View>
              {total != null && moneda ? (
                <Text style={{ fontWeight: '700', fontSize: 16, color: C.secundario }}>
                  {formatearMonto(total, moneda, idioma)}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {vehiculo === 'camion_refrigerado' && frio && alFrio ? (
        <View style={{ gap: 8, marginTop: 4 }} testID="carga-frio">
          <Text style={{ fontSize: 16, fontWeight: '700', color: C.secundario }}>
            {t.temperatura}
          </Text>
          <Fichas
            opciones={RANGOS_FRIO.map((r) => {
              const x = textoRangoFrio(r, idioma === 'en' ? 'en' : 'es');
              return { id: r, texto: x ? `${x.nombre} · ${x.temperatura}` : r };
            })}
            elegida={frio.rango}
            alElegir={(r) => alFrio({ ...frio, rango: r })}
            prefijo="carga-frio-rango"
          />
          <Text style={{ fontSize: 16, fontWeight: '700', color: C.secundario, marginTop: 4 }}>
            {t.mercancia}
          </Text>
          <Fichas
            opciones={MERCANCIAS_FRIO.map((m) => ({
              id: m,
              texto: textoMercanciaFrio(m, idioma === 'en' ? 'en' : 'es') ?? m,
            }))}
            elegida={frio.mercancia}
            alElegir={(m) => alFrio({ ...frio, mercancia: m })}
            prefijo="carga-frio-mercancia"
          />
          <Text style={{ color: '#666B73', fontSize: 13 }}>{t.frioAyuda}</Text>
          {errorFrio ? (
            <Text style={{ color: C.primario, fontSize: 13 }} testID="carga-frio-error">
              {errorFrio}
            </Text>
          ) : null}
        </View>
      ) : null}
      <View style={{ gap: 4, marginTop: 4 }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: C.secundario }}>{t.ayudantes}</Text>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}
          testID="carga-ayudantes"
        >
          <BotonRedondo
            texto="−"
            etiqueta={t.menos}
            apagado={ayudantes <= 0}
            alTocar={() => alAyudantes(Math.max(0, ayudantes - 1))}
            testID="carga-ayudantes-menos"
          />
          <Text
            style={{
              fontSize: 16,
              color: C.secundario,
              minWidth: 120,
              textAlign: 'center',
              flexShrink: 1,
            }}
          >
            {t.cuantos(ayudantes)}
          </Text>
          <BotonRedondo
            texto="+"
            etiqueta={t.mas}
            apagado={ayudantes >= AYUDANTES_MAXIMOS}
            alTocar={() => alAyudantes(Math.min(AYUDANTES_MAXIMOS, ayudantes + 1))}
            testID="carga-ayudantes-mas"
          />
        </View>
        <Text style={{ color: '#666B73', fontSize: 13 }}>{t.ayudantesAyuda}</Text>
      </View>
    </View>
  );
}

/** C-CARGA-REFRIGERADA: fichas de una sola elección (como las de categoría de Carro). */
function Fichas(p: {
  opciones: { id: string; texto: string }[];
  elegida: string;
  alElegir: (id: string) => void;
  prefijo: string;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} accessibilityRole="radiogroup">
      {p.opciones.map((o) => {
        const activa = o.id === p.elegida;
        return (
          <Pressable
            key={o.id}
            onPress={() => p.alElegir(o.id)}
            accessibilityRole="radio"
            accessibilityState={{ checked: activa }}
            aria-checked={activa}
            testID={`${p.prefijo}-${o.id}`}
            style={{
              minHeight: 40,
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 20,
              borderWidth: activa ? 2 : 1,
              borderColor: activa ? C.secundario : COLOR.borde,
              backgroundColor: activa ? '#F2F3F5' : '#FFFFFF',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 14, fontWeight: activa ? '700' : '500', color: C.secundario }}>
              {o.texto}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function BotonRedondo(p: {
  texto: string;
  etiqueta: string;
  apagado: boolean;
  alTocar: () => void;
  testID: string;
}) {
  return (
    <Pressable
      onPress={p.apagado ? undefined : p.alTocar}
      accessibilityRole="button"
      accessibilityLabel={p.etiqueta}
      accessibilityState={{ disabled: p.apagado }}
      testID={p.testID}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        borderWidth: 1,
        borderColor: COLOR.borde,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: p.apagado ? 0.4 : 1,
        backgroundColor: '#FFFFFF',
      }}
    >
      <Text style={{ fontSize: 22, fontWeight: '700', color: C.secundario }}>{p.texto}</Text>
    </Pressable>
  );
}
