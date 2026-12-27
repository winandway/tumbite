import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { FOTOS_POR_CAMION, type Idioma } from '@tumbite/compartido';
import {
  AnchoDriver,
  BotonDriver,
  COLOR,
  FotosEnGrande,
  LETRA,
  Modal,
  Text,
  useFotoPrivada,
  useSesion,
} from '@tumbite/movil';
import { FondoHoja } from './FondoHoja';
import {
  type FotoPorSubir,
  escogerFotos,
  moverFoto,
  subirFotoDelAviso,
  subirFotos,
} from './fotosDelCamion';
import type { FichaDeCamion } from './logica';
import { type Fallo, LineaFallo, falloDe, useTextos } from './piezas';

/**
 * C-CAMIONES-GALERIA (26 dic 2026, orden de Richard por Gerencia: hasta diez fotos) — Venezuela. Las
 * fotos de «Mi aviso»: tres por fila, la primera es la portada. Al tocar una: verla, ponerla de portada,
 * moverla o borrarla. Cada cambio se guarda al momento. Pantalla `conductorFotos` de la demostración.
 */
export function FotosDelAviso({
  c,
  pedida,
  idioma,
  recargar,
}: {
  c: FichaDeCamion;
  /** Entró por el aviso «Cambia una foto»: se abre esa misma. */
  pedida?: string;
  idioma: Idioma;
  recargar: () => Promise<void>;
}) {
  const { api } = useSesion();
  const t = useTextos(idioma);
  const [subiendo, setSubiendo] = useState<{ n: number; total: number } | null>(null);
  const [faltan, setFaltan] = useState<FotoPorSubir[]>([]);
  const [tocada, setTocada] = useState<string | null>(
    () => c.fotos.find((f) => f.id === pedida && f.estado === 'rechazado')?.id ?? null,
  );
  const [borrar, setBorrar] = useState(false);
  const [grande, setGrande] = useState<number | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<Fallo | null>(null);
  const ids = c.fotos.map((f) => f.id);
  const caben = FOTOS_POR_CAMION - ids.length;
  const n = tocada ? ids.indexOf(tocada) : -1;
  const abierta = c.fotos.find((f) => f.id === tocada);
  const ruta = `/datos/conductor/camiones/ficha/fotos`;

  async function mandar(fotos: FotoPorSubir[]) {
    if (!fotos.length) return;
    setSubiendo({ n: 1, total: fotos.length });
    const r = await subirFotos(fotos, subirFotoDelAviso(api, c.vehiculoId), (i) =>
      setSubiendo({ n: i, total: fotos.length }),
    );
    setFaltan(r.faltan);
    if (r.error) setFallo(falloDe(r.error, idioma));
    await recargar();
  }
  async function hacer(orden: () => Promise<unknown>) {
    if (ocupado || subiendo) return;
    setOcupado(true);
    setFallo(null);
    try {
      await orden();
    } catch (x) {
      setFallo(falloDe(x, idioma));
      // Si la galería cambió en otro teléfono, se ve como está ahora.
      await recargar();
    } finally {
      setOcupado(false);
      setSubiendo(null);
    }
  }
  const agregar = (origen: 'camara' | 'archivos') =>
    void hacer(async () => mandar(await escogerFotos(idioma, origen, caben)));
  const cambiarFoto = (origen: 'camara' | 'archivos') => {
    const reemplaza = tocada ?? undefined;
    cerrarMenu();
    void hacer(async () =>
      mandar((await escogerFotos(idioma, origen, 1)).map((f) => ({ ...f, reemplaza }))),
    );
  };
  const cerrarMenu = () => {
    setTocada(null);
    setBorrar(false);
  };
  const cambiar = (orden: () => Promise<unknown>) => {
    cerrarMenu();
    void hacer(async () => {
      await orden();
      await recargar();
    });
  };
  const mover = (a: 'portada' | -1 | 1) =>
    cambiar(() =>
      api.pedir('PUT', ruta, { vehiculoId: c.vehiculoId, orden: moverFoto(ids, tocada!, a) }),
    );

  return (
    <View style={{ gap: 10 }} testID={`camiones-fotos-${c.vehiculoId}`}>
      {ids.length ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -4 }}>
            {c.fotos.map((f, i) => (
              <Casilla
                key={f.id}
                url={f.url}
                etiqueta={t.fotoNumero(i + 1, ids.length)}
                portada={i === 0 ? t.portada : ''}
                estado={
                  f.estado === 'rechazado'
                    ? t.fotoCambiala
                    : f.estado === 'pendiente'
                      ? t.fotoEnRevision
                      : ''
                }
                cambiar={f.estado === 'rechazado'}
                alTocar={() => setTocada(f.id)}
                testID={`camiones-foto-${i + 1}`}
              />
            ))}
          </View>
          <Text style={LETRA.secundario}>{t.fotosAyuda(FOTOS_POR_CAMION)}</Text>
        </>
      ) : (
        <Text style={LETRA.secundario} testID="camiones-sin-foto">
          {t.sinFoto}
        </Text>
      )}
      {subiendo ? (
        <Text
          accessibilityLiveRegion="polite"
          style={LETRA.cuerpoFuerte}
          testID="camiones-fotos-subiendo"
        >
          {t.subiendoFotos(subiendo.n, subiendo.total)}
        </Text>
      ) : null}
      <LineaFallo fallo={fallo} idioma={idioma} testID="camiones-fotos-error" />
      {faltan.length && !subiendo ? (
        <BotonDriver
          variante="negro"
          icono="refresh-outline"
          texto={t.subirLasQueFaltan(faltan.length)}
          alTocar={() => void hacer(() => mandar(faltan))}
          testID="camiones-fotos-reintentar"
        />
      ) : null}
      {caben > 0 ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <BotonDriver
              variante="borde"
              icono="camera-outline"
              texto={t.tomarFoto}
              cargando={Boolean(subiendo)}
              alTocar={() => agregar('camara')}
              testID={`camiones-tomar-foto-${c.vehiculoId}`}
            />
          </View>
          <View style={{ flex: 1 }}>
            <BotonDriver
              variante="borde"
              icono="images-outline"
              texto={t.elegirFotos}
              cargando={Boolean(subiendo)}
              alTocar={() => agregar('archivos')}
              testID={`camiones-elegir-foto-${c.vehiculoId}`}
            />
          </View>
        </View>
      ) : (
        <Text style={LETRA.secundario}>{t.fotosLlenas(FOTOS_POR_CAMION)}</Text>
      )}
      <Text style={LETRA.secundario}>{t.fotosQueAyudan}</Text>

      <Modal
        transparent
        visible={n >= 0}
        animationType="slide"
        onRequestClose={cerrarMenu}
        testID="camiones-menu-foto"
      >
        <FondoHoja testID="camiones-menu-foto-fondo">
          <ScrollView style={{ flexGrow: 0 }}>
            <AnchoDriver estilo={{ padding: 16, paddingTop: 20, gap: 10 }}>
              <Text accessibilityRole="header" style={LETRA.subtitulo}>
                {borrar ? t.fotoBorrarPregunta : t.fotoNumero(n + 1, ids.length)}
              </Text>
              {borrar ? (
                <>
                  <BotonDriver
                    variante="rojo"
                    texto={t.fotoBorrar}
                    alTocar={() =>
                      cambiar(() =>
                        api.pedir(
                          'DELETE',
                          `${ruta}/${encodeURIComponent(tocada!)}?vehiculo=${encodeURIComponent(c.vehiculoId)}`,
                        ),
                      )
                    }
                    testID="camiones-foto-borrar-si"
                  />
                  <BotonDriver
                    variante="texto"
                    texto={t.volver}
                    alTocar={() => setBorrar(false)}
                    testID="camiones-foto-borrar-no"
                  />
                </>
              ) : (
                <>
                  {abierta?.estado === 'rechazado' ? (
                    <>
                      <Text style={LETRA.cuerpoFuerte} testID="camiones-foto-motivo">
                        {t.fotoPedida(abierta.motivo ?? '')}
                      </Text>
                      <BotonDriver
                        variante="rojo"
                        icono="camera-outline"
                        texto={t.tomarFoto}
                        alTocar={() => cambiarFoto('camara')}
                        testID="camiones-foto-cambiar-camara"
                      />
                      <BotonDriver
                        variante="borde"
                        icono="images-outline"
                        texto={t.elegirFoto}
                        alTocar={() => cambiarFoto('archivos')}
                        testID="camiones-foto-cambiar-archivos"
                      />
                    </>
                  ) : abierta?.estado === 'pendiente' ? (
                    <Text style={LETRA.secundario}>{t.fotoSaleAlRevisar}</Text>
                  ) : null}
                  <BotonDriver
                    variante="borde"
                    texto={t.fotoVer}
                    alTocar={() => {
                      cerrarMenu();
                      setGrande(n);
                    }}
                    testID="camiones-foto-ver"
                  />
                  {n > 0 ? (
                    <BotonDriver
                      variante="borde"
                      texto={t.fotoDePortada}
                      alTocar={() => mover('portada')}
                      testID="camiones-foto-portada"
                    />
                  ) : null}
                  {n > 1 ? (
                    <BotonDriver
                      variante="borde"
                      texto={t.fotoAntes}
                      alTocar={() => mover(-1)}
                      testID="camiones-foto-antes"
                    />
                  ) : null}
                  {n < ids.length - 1 ? (
                    <BotonDriver
                      variante="borde"
                      texto={t.fotoDespues}
                      alTocar={() => mover(1)}
                      testID="camiones-foto-despues"
                    />
                  ) : null}
                  <BotonDriver
                    variante="borde"
                    texto={t.fotoBorrar}
                    alTocar={() => setBorrar(true)}
                    testID="camiones-foto-borrar"
                  />
                  <BotonDriver
                    variante="texto"
                    texto={t.cerrar}
                    alTocar={cerrarMenu}
                    testID="camiones-menu-foto-cerrar"
                  />
                </>
              )}
            </AnchoDriver>
          </ScrollView>
        </FondoHoja>
      </Modal>
      <FotosEnGrande
        fotos={c.fotos.map((f) => f.url)}
        abierta={grande}
        idioma={idioma}
        alCerrar={() => setGrande(null)}
      />
    </View>
  );
}

function Casilla({
  url,
  etiqueta,
  portada,
  estado,
  cambiar,
  alTocar,
  testID,
}: {
  url: string;
  etiqueta: string;
  portada: string;
  /** «En revisión» o «Cámbiala»; vacío si ya la ve el cliente. */
  estado: string;
  cambiar: boolean;
  alTocar: () => void;
  testID: string;
}) {
  const foto = useFotoPrivada(url);
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      accessibilityLabel={[etiqueta, portada, estado].filter(Boolean).join('. ')}
      testID={testID}
      style={{ width: '33.33%', padding: 4 }}
    >
      <View
        style={{
          height: 86,
          borderRadius: 10,
          overflow: 'hidden',
          backgroundColor: COLOR.superficie,
        }}
      >
        {foto ? (
          <Image
            source={{ uri: foto }}
            resizeMode="cover"
            style={{ width: '100%', height: '100%' }}
            accessibilityIgnoresInvertColors
          />
        ) : null}
        {portada ? <Marca texto={portada} fondo={COLOR.texto} lugar={{ top: 6 }} /> : null}
        {estado ? (
          <Marca texto={estado} fondo={cambiar ? COLOR.marca : COLOR.texto} lugar={{ bottom: 6 }} />
        ) : null}
      </View>
    </Pressable>
  );
}

/** El letrero pequeño encima de una foto. */
function Marca({
  texto,
  fondo,
  lugar,
}: {
  texto: string;
  fondo: string;
  lugar: { top: number } | { bottom: number };
}) {
  return (
    <View
      style={{
        position: 'absolute',
        left: 6,
        ...lugar,
        backgroundColor: fondo,
        borderRadius: 8,
        paddingHorizontal: 7,
        paddingVertical: 1,
      }}
    >
      <Text style={{ color: COLOR.blanco, fontSize: 11, lineHeight: 16, fontWeight: '700' }}>
        {texto}
      </Text>
    </View>
  );
}
