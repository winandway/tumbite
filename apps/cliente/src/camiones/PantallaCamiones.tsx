import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { CamionPublico, CargaPublicada } from '@tumbite/compartido';
import {
  Boton,
  COLOR,
  Icono,
  LETRA,
  Text,
  almacenTelefono,
  useSesion,
  useSondeo,
} from '@tumbite/movil';
import { miUbicacion } from '../ubicacion';
import { Caja, EstadoDeCarga, PantallaDeCamiones, volverDeCamiones } from './Armazon';
import { type ContratoVivo, TarjetaViva } from './TarjetaViva';
import { EstadoConexion, FotoCamion, MarcaVerificado, Reputacion, Ruta } from './piezas';
import { diaLargo, textosCamiones } from './textos';

type Ciudad = { id: string; nombre: string; pais: string };
type MiCarga = CargaPublicada & { respuestas: number; sinLeer: number };
const LLAVE_CIUDAD = 'camiones-ciudad';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, dictado por Richard) — Venezuela, visible desde cualquier país.
 * La portada de Camiones: arriba «Publica tu carga una sola vez»; abajo, los camiones registrados de la
 * ciudad, conectados o no. Quien está en una ciudad con camiones entra directo a ella; quien está en
 * otro lugar (otro país) escoge antes la ciudad. Se mira sin cuenta; publicar pide entrar.
 */
export function PantallaCamiones() {
  const { api, idioma, usuario } = useSesion();
  const t = textosCamiones(idioma);
  const { zona: zonaPedida } = useLocalSearchParams<{ zona?: string }>();
  const [ciudades, setCiudades] = useState<Ciudad[] | null>(null);
  const [fallo, setFallo] = useState(false);
  const [zona, setZona] = useState<string | null>(null);
  const [eligiendo, setEligiendo] = useState(false);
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
    setEligiendo(false);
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
      ) : !ciudad || eligiendo ? (
        <View style={{ gap: 12 }} testID="camiones-elegir-ciudad">
          <Text style={LETRA.titulo} accessibilityRole="header">
            {t.enQueCiudad}
          </Text>
          <Text style={LETRA.secundario}>{t.enQueCiudadSub}</Text>
          {ciudades.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => elegir(c.id)}
              accessibilityRole="button"
              testID={`camiones-ciudad-${c.id}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                minHeight: 56,
                paddingHorizontal: 14,
                borderWidth: 1,
                borderColor: c.id === zona ? COLOR.texto : COLOR.borde,
                borderRadius: 14,
              }}
            >
              <Icono nombre="location-outline" tamano={20} color={COLOR.texto} />
              <Text style={[LETRA.cuerpoFuerte, { flex: 1 }]}>{c.nombre}</Text>
              <Icono nombre="chevron-forward" tamano={18} color={COLOR.textoSuave} />
            </Pressable>
          ))}
        </View>
      ) : (
        <>
          {ciudades.length > 1 ? (
            <Pressable
              onPress={() => setEligiendo(true)}
              accessibilityRole="button"
              accessibilityLabel={`${t.ciudad}: ${ciudad.nombre}. ${t.cambiarCiudad}`}
              testID="camiones-cambiar-ciudad"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}
            >
              <Icono nombre="location-outline" tamano={18} color={COLOR.texto} />
              <Text style={[LETRA.cuerpoFuerte, { flexShrink: 1 }]}>{ciudad.nombre}</Text>
              <Icono nombre="chevron-down" tamano={16} color={COLOR.texto} />
            </Pressable>
          ) : null}

          {contratos.map((c) => (
            <TarjetaViva key={c.id} contrato={c} idioma={idioma} compacta />
          ))}

          <Caja suave testID="camiones-publica">
            <Text style={LETRA.subtitulo} accessibilityRole="header">
              {t.publicaTitulo}
            </Text>
            <Text style={LETRA.secundario}>{t.publicaSub(ciudad.nombre)}</Text>
            <Boton texto={t.publicar} alTocar={publicar} testID="camiones-publicar" />
          </Caja>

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
                      {g.queLleva}
                    </Text>
                    <Ruta recoger={g.recoger} entregar={g.entregar} />
                    <Text style={LETRA.secundario}>{diaLargo(g.dia, idioma)}</Text>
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

          <Text style={LETRA.subtitulo} accessibilityRole="header">
            {t.camionesDe(ciudad.nombre)}
          </Text>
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
            camiones.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => router.push(`/truck/${c.id}`)}
                accessibilityRole="button"
                accessibilityLabel={`${c.nombre}. ${c.capacidad}. ${c.conductor}. ${
                  c.conectado ? t.conectado : t.desconectado
                }`}
                testID={`camiones-camion-${c.id}`}
              >
                <Caja>
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <FotoCamion camion={c} estilo={{ width: 96, height: 76 }} />
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text style={LETRA.tarjeta} numberOfLines={1}>
                        {c.nombre}
                      </Text>
                      <Text style={LETRA.secundario} numberOfLines={1}>
                        {c.capacidad}
                      </Text>
                      <Text style={LETRA.secundario} numberOfLines={1}>
                        {c.conductor}
                      </Text>
                      <EstadoConexion conectado={c.conectado} idioma={idioma} />
                    </View>
                  </View>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    {c.verificado ? <MarcaVerificado idioma={idioma} /> : <View />}
                    <Reputacion camion={c} idioma={idioma} />
                  </View>
                </Caja>
              </Pressable>
            ))
          )}
        </>
      )}
    </PantallaDeCamiones>
  );
}
