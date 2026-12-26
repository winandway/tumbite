import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { type CamionPublico, type CargaPublicada, nombrePais } from '@tumbite/compartido';
import {
  Boton,
  COLOR,
  Icono,
  LETRA,
  RADIO,
  Text,
  almacenTelefono,
  useSesion,
  useSondeo,
} from '@tumbite/movil';
import { miUbicacion } from '../ubicacion';
import { Caja, EstadoDeCarga, PantallaDeCamiones, volverDeCamiones } from './Armazon';
import { type ContratoVivo, TarjetaViva } from './TarjetaViva';
import { EstadoConexion, FotoCamion } from './piezas';
import { cargaConPeso, diaLargo, textosCamiones } from './textos';

type Ciudad = { id: string; nombre: string; pais: string };
type MiCarga = CargaPublicada & { pesoKg?: number | null; respuestas: number; sinLeer: number };
const LLAVE_CIUDAD = 'camiones-ciudad';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, dictado por Richard) — Venezuela, visible desde cualquier país.
 * La portada de Camiones: arriba «Publica tu carga una sola vez»; abajo, los camiones registrados de la
 * ciudad, conectados o no. Quien está en una ciudad con camiones entra directo a ella; quien está en
 * otro lugar (otro país) escoge antes la ciudad. Se mira sin cuenta; publicar pide entrar.
 * C-CAMIONES-DISENO-APROBADO: pantallas `ciudades` y `lista` de la demostración. Solo a quien ya tiene
 * un flete o una carga le salen arriba, antes de «Publica tu carga una sola vez».
 */
export function PantallaCamiones() {
  const { api, idioma, usuario } = useSesion();
  const t = textosCamiones(idioma);
  const { zona: zonaPedida } = useLocalSearchParams<{ zona?: string }>();
  const [ciudades, setCiudades] = useState<Ciudad[] | null>(null);
  const [fallo, setFallo] = useState(false);
  const [zona, setZona] = useState<string | null>(null);
  const [camiones, setCamiones] = useState<CamionPublico[] | null>(null);
  const [cargas, setCargas] = useState<MiCarga[]>([]);
  const [contratos, setContratos] = useState<ContratoVivo[]>([]);
  const [falloLista, setFalloLista] = useState(false);

  const cargarCiudades = useCallback(
    () =>
      api
        .pedir<{ ciudades: Ciudad[] }>('GET', '/datos/camiones/ciudades')
        .then(async (r) => {
          const hay = (id: string | null | undefined) =>
            id && r.ciudades.some((c) => c.id === id) ? id : null;
          // La que pidió el enlace, la última que escogió, la única que hay o la de donde está.
          const guardada = await Promise.resolve(almacenTelefono.leer(LLAVE_CIUDAD)).catch(
            () => null,
          );
          let elegida = hay(zonaPedida) ?? hay(guardada);
          if (!elegida && r.ciudades.length === 1) elegida = r.ciudades[0]?.id ?? null;
          if (!elegida && r.ciudades.length > 1) {
            const p = await miUbicacion().catch(() => null);
            const aqui = p
              ? await api
                  .pedir<{
                    zona: { id: string } | null;
                  }>('GET', `/datos/servicios?lat=${p.lat}&lng=${p.lng}`)
                  .catch(() => null)
              : null;
            elegida = hay(aqui?.zona?.id);
          }
          setCiudades(r.ciudades);
          setZona(elegida);
          setFallo(false);
        })
        .catch(() => setFallo(true)),
    [api, zonaPedida],
  );
  useEffect(() => {
    void cargarCiudades();
  }, [cargarCiudades]);

  const elegir = (id: string) => {
    setZona(id);
    setCamiones(null);
    void Promise.resolve(almacenTelefono.guardar(LLAVE_CIUDAD, id)).catch(() => undefined);
  };

  const cargar = useCallback(async () => {
    if (!zona) return;
    try {
      const [lista, mias, vivos] = await Promise.all([
        api.pedir<{ camiones: CamionPublico[] }>('GET', `/datos/camiones?zona=${zona}`),
        usuario
          ? api.pedir<{ cargas: MiCarga[] }>('GET', '/datos/camiones/cargas/mias')
          : Promise.resolve({ cargas: [] }),
        usuario
          ? api.pedir<{ contratos: ContratoVivo[] }>('GET', '/datos/camiones/contratos/vivo')
          : Promise.resolve({ contratos: [] }),
      ]);
      setCamiones(lista.camiones);
      setCargas(mias.cargas.filter((c) => c.estado === 'abierta'));
      setContratos(vivos.contratos);
      setFalloLista(false);
    } catch (e) {
      // Sin red la lista no se queda en «Cargando…»: se dice y se puede reintentar. El sondeo sigue.
      setFalloLista(true);
      throw e;
    }
  }, [api, zona, usuario]);
  // Los camiones se conectan y se desconectan: la lista se refresca sola cada medio minuto.
  useSondeo(cargar, 30_000, Boolean(zona));

  const ciudad = ciudades?.find((c) => c.id === zona) ?? null;
  const publicar = () => router.push({ pathname: '/haul/new', params: { zona: zona ?? '' } });

  return (
    <PantallaDeCamiones
      titulo={t.titulo}
      idioma={idioma}
      alVolver={() => volverDeCamiones('/')}
      testID="pantalla-camiones"
    >
      {!ciudades ? (
        <EstadoDeCarga idioma={idioma} fallo={fallo} reintentar={() => void cargarCiudades()} />
      ) : !ciudades.length ? (
        <Text style={LETRA.cuerpo} testID="camiones-sin-ciudades">
          {t.sinCiudades}
        </Text>
      ) : !ciudad ? (
        <View style={{ gap: 12 }} testID="camiones-elegir-ciudad">
          <Text style={LETRA.titulo} accessibilityRole="header">
            {t.enQueCiudad}
          </Text>
          <Text style={LETRA.secundario}>{t.enQueCiudadSub}</Text>
          {[...new Set(ciudades.map((c) => c.pais))].map((pais) => (
            <View key={pais} style={{ marginTop: 6 }}>
              <Text style={[LETRA.pequeno, { fontWeight: '600' }]}>
                {nombrePais(pais, idioma).toUpperCase()}
              </Text>
              {ciudades
                .filter((c) => c.pais === pais)
                .map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={() => elegir(c.id)}
                    accessibilityRole="button"
                    testID={`camiones-ciudad-${c.id}`}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                      minHeight: 56,
                      paddingVertical: 14,
                      paddingHorizontal: 4,
                      borderBottomWidth: 1,
                      borderBottomColor: COLOR.borde,
                    }}
                  >
                    <Icono nombre="location-outline" tamano={22} color={COLOR.marca} />
                    <Text style={[LETRA.cuerpoFuerte, { flex: 1 }]}>{c.nombre}</Text>
                    <Icono nombre="chevron-forward" tamano={18} color={COLOR.textoSuave} />
                  </Pressable>
                ))}
            </View>
          ))}
        </View>
      ) : (
        <>
          {contratos.map((c) => (
            <TarjetaViva key={c.id} contrato={c} idioma={idioma} />
          ))}

          {cargas.length ? (
            <View style={{ gap: 10 }}>
              <Text style={LETRA.subtitulo} accessibilityRole="header">
                {t.tusCargas}
              </Text>
              {cargas.map((g) => (
                <Pressable
                  key={g.id}
                  onPress={() => router.push(`/haul/${g.id}`)}
                  accessibilityRole="button"
                  testID={`camiones-carga-${g.id}`}
                >
                  <Caja>
                    <Text style={LETRA.cuerpoFuerte} numberOfLines={2}>
                      {cargaConPeso(g, idioma)}
                    </Text>
                    <Text style={LETRA.secundario}>
                      {`${t.deA(g.recoger, g.entregar)} · ${diaLargo(g.dia, idioma)}`}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={[LETRA.tarjeta, { flex: 1 }]}>{t.respuestas(g.respuestas)}</Text>
                      {g.sinLeer > 0 ? (
                        <Text style={[LETRA.pequeno, { color: COLOR.marcaOscuro }]}>
                          {t.mensajesNuevos(g.sinLeer)}
                        </Text>
                      ) : null}
                      <Icono nombre="chevron-forward" tamano={18} color={COLOR.textoSuave} />
                    </View>
                  </Caja>
                </Pressable>
              ))}
            </View>
          ) : null}

          <Caja suave testID="camiones-publica">
            <View>
              <Text style={[LETRA.tarjeta, { fontSize: 16, lineHeight: 22 }]}>
                {t.publicaTitulo}
              </Text>
              <Text style={[LETRA.secundario, { marginTop: 2 }]}>
                {t.publicaSub(ciudad.nombre)}
              </Text>
            </View>
            <Boton texto={t.publicar} alTocar={publicar} testID="camiones-publicar" />
          </Caja>

          <Text style={LETRA.secundario}>{t.eligeTu}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ gap: 8 }}
            testID="camiones-cambiar-ciudad"
          >
            {ciudades.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => (c.id === zona ? undefined : elegir(c.id))}
                accessibilityRole="button"
                accessibilityState={{ selected: c.id === zona }}
                hitSlop={4}
                testID={`camiones-chip-${c.id}`}
                style={{
                  height: 36,
                  justifyContent: 'center',
                  paddingHorizontal: 14,
                  borderRadius: RADIO.pildora,
                  backgroundColor: c.id === zona ? COLOR.texto : COLOR.superficie,
                }}
              >
                <Text
                  style={{
                    fontSize: 13.5,
                    lineHeight: 18,
                    fontWeight: '600',
                    color: c.id === zona ? COLOR.blanco : COLOR.texto,
                  }}
                >
                  {c.nombre}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          {!camiones ? (
            <EstadoDeCarga
              idioma={idioma}
              fallo={falloLista}
              reintentar={() => void cargar().catch(() => undefined)}
            />
          ) : !camiones.length ? (
            <Text style={LETRA.cuerpo} testID="camiones-vacio">
              {t.sinCamiones}
            </Text>
          ) : (
            <>
              {camiones.map((c) => (
                <Pressable
                  key={c.id}
                  onPress={() => router.push(`/truck/${c.id}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`${c.nombre}. ${t.carga(c.capacidad)}. ${c.ciudad}. ${
                    c.conectado ? t.conectado : t.desconectado
                  }`}
                  testID={`camiones-camion-${c.id}`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    padding: 10,
                    borderWidth: 1,
                    borderColor: COLOR.borde,
                    borderRadius: RADIO.l,
                    backgroundColor: COLOR.blanco,
                  }}
                >
                  <FotoCamion camion={c} estilo={{ width: 92, height: 72 }} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={LETRA.tarjeta}>{c.nombre}</Text>
                    <Text style={[LETRA.secundario, { marginBottom: 5 }]}>
                      {`${t.carga(c.capacidad)} · ${c.ciudad}`}
                    </Text>
                    <EstadoConexion conectado={c.conectado} idioma={idioma} />
                  </View>
                </Pressable>
              ))}
              <Text style={LETRA.secundario} testID="camiones-cuantos">
                {t.cuantos(
                  camiones.length,
                  ciudad.nombre,
                  camiones.filter((c) => c.conectado).length,
                )}
              </Text>
            </>
          )}
        </>
      )}
    </PantallaDeCamiones>
  );
}
