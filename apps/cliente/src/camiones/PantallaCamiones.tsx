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
import { tusCargas } from './logica';
import { useALaVista } from './useALaVista';
import { cargaConPeso, diaLargo, textosCamiones } from './textos';

type Ciudad = { id: string; nombre: string; pais: string; estado?: string; camiones?: number };
type MiCarga = CargaPublicada & { respuestas: number; sinLeer: number };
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
  // `carga`: viene de una carga suya sin respuesta; al escoger un camión, sus datos ya van puestos.
  const { zona: zonaPedida, carga } = useLocalSearchParams<{ zona?: string; carga?: string }>();
  const [ciudades, setCiudades] = useState<Ciudad[] | null>(null);
  const [desdeFuera, setDesdeFuera] = useState(false);
  const [fallo, setFallo] = useState(false);
  const [zona, setZona] = useState<string | null>(null);
  const [camiones, setCamiones] = useState<CamionPublico[] | null>(null);
  const [cargas, setCargas] = useState<MiCarga[]>([]);
  const [contratos, setContratos] = useState<ContratoVivo[]>([]);
  const [falloLista, setFalloLista] = useState(false);

  const cargarCiudades = useCallback(
    () =>
      api
        .pedir<{ ciudades: Ciudad[]; desdeFuera?: boolean }>('GET', '/datos/camiones/ciudades')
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
          setDesdeFuera(r.desdeFuera === true);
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

  const cargarMias = useCallback(async () => {
    const [mias, vivos] = await Promise.all([
      api.pedir<{ cargas: MiCarga[] }>('GET', '/datos/camiones/cargas/mias'),
      api.pedir<{ contratos: ContratoVivo[] }>('GET', '/datos/camiones/contratos/vivo'),
    ]);
    setCargas(tusCargas(mias.cargas));
    setContratos(vivos.contratos);
  }, [api]);
  // Al volver de una carga (cerrada, cambiada o contratada) la lista se lee ya, sin esperar el sondeo.
  const aLaVista = useALaVista();
  useSondeo(cargarMias, 30_000, aLaVista && Boolean(usuario));

  const cargar = useCallback(async () => {
    if (!zona) return;
    try {
      const lista = await api.pedir<{ camiones: CamionPublico[] }>(
        'GET',
        `/datos/camiones?zona=${zona}`,
      );
      setCamiones(lista.camiones);
      setFalloLista(false);
    } catch (e) {
      // Sin red la lista no se queda en «Cargando…»: se dice y se puede reintentar. El sondeo sigue.
      setFalloLista(true);
      throw e;
    }
  }, [api, zona]);
  // Los camiones se conectan y se desconectan: la lista se refresca sola cada medio minuto.
  useSondeo(cargar, 30_000, Boolean(zona));

  const ciudad = ciudades?.find((c) => c.id === zona) ?? null;
  const publicar = () => router.push({ pathname: '/haul/new', params: { zona: zona ?? '' } });

  // Lo suyo sale siempre: también sin ciudad escogida o con Camiones apagado en todas (caso 23).
  const misCosas = !usuario ? null : (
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
                  <Text style={[LETRA.tarjeta, { flex: 1 }]}>
                    {g.estado === 'vencida' ? t.vencio : t.respuestas(g.respuestas)}
                  </Text>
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
    </>
  );

  return (
    <PantallaDeCamiones
      titulo={t.titulo}
      idioma={idioma}
      alVolver={() => volverDeCamiones('/')}
      testID="pantalla-camiones"
    >
      {/* C-CAMIONES-DICE-VENEZUELA: arriba de todo, también si entra directo a una ciudad. */}
      {desdeFuera && ciudades?.length ? (
        <Text style={LETRA.cuerpoFuerte} testID="camiones-en-venezuela">
          {t.enVenezuela}
        </Text>
      ) : null}
      {misCosas}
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
                    <View style={{ flex: 1 }}>
                      <Text style={LETRA.cuerpoFuerte}>{c.nombre}</Text>
                      {c.camiones === undefined ? null : (
                        <Text style={[LETRA.secundario, { fontSize: 13 }]}>
                          {t.ciudadCon(c.estado ?? '', c.camiones)}
                        </Text>
                      )}
                    </View>
                    <Icono nombre="chevron-forward" tamano={18} color={COLOR.textoSuave} />
                  </Pressable>
                ))}
            </View>
          ))}
        </View>
      ) : (
        <>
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
          {/* La elegida va de primera; con su `key`, al cambiar de ciudad la hilera vuelve al principio. */}
          <ScrollView
            key={ciudad.id}
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ gap: 8 }}
            testID="camiones-cambiar-ciudad"
          >
            {[ciudad, ...ciudades.filter((c) => c.id !== ciudad.id)].map((c) => (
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
                  onPress={() =>
                    router.push({
                      pathname: '/truck/[id]',
                      params: { id: c.id, ...(carga ? { carga } : {}) },
                    })
                  }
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
