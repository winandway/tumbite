import { useCallback, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import {
  DOCUMENTOS_POR_FLETE,
  type DocumentoDeFlete,
  ErrorApi,
  subirEnFila,
} from '@tumbite/compartido';
import {
  Boton,
  COLOR,
  FilasDeDocumentos,
  Icono,
  LETRA,
  Text,
  esDocumentoPdf,
  useAbrirDocumento,
  useSesion,
  useSondeo,
} from '@tumbite/movil';
import { HojaAbajo } from '../inicio/HojaAbajo';
import { EstadoDeCarga, PantallaDeCamiones, volverDeCamiones } from './Armazon';
import {
  type DocumentoPorSubir,
  type OrigenDocumento,
  elegirDocumentos,
  subirDocumento,
} from './elegirDocumentos';
import { textosCamiones } from './textos';

/** El iPhone no abre un selector ni otra ventana mientras la hoja se está cerrando. */
const trasLaHoja = (hacer: () => void) =>
  Platform.OS === 'ios' ? void setTimeout(hacer, 500) : hacer();

/**
 * C-CAMIONES-DOCUMENTOS (26 dic 2026, orden de Richard por Gerencia) — Venezuela. «Documentos del viaje»:
 * después de contratar, hasta cinco papeles en PDF o foto, opcionales. Cada uno se guarda al subirlo; al
 * tocarlo se abre o se quita. Pantalla `documentos` de la demostración.
 */
export function PantallaDocumentos() {
  const { api, idioma } = useSesion();
  const t = textosCamiones(idioma);
  const { id } = useLocalSearchParams<{ id: string }>();
  const ruta = `/datos/camiones/acuerdos/${encodeURIComponent(id)}/documentos`;
  const [documentos, setDocumentos] = useState<DocumentoDeFlete[] | null>(null);
  const [fallo, setFallo] = useState(false);
  const [error, setError] = useState('');
  const [subiendo, setSubiendo] = useState('');
  const [faltan, setFaltan] = useState<DocumentoPorSubir[]>([]);
  const [eligiendo, setEligiendo] = useState(false);
  const [tocado, setTocado] = useState<DocumentoDeFlete | null>(null);
  const { abrir, error: errorAbrir, vista } = useAbrirDocumento(idioma);

  const cargar = useCallback(async () => {
    try {
      setDocumentos((await api.pedir<{ documentos: DocumentoDeFlete[] }>('GET', ruta)).documentos);
      setFallo(false);
    } catch {
      setFallo(true);
      return false;
    }
  }, [api, ruta]);
  useSondeo(cargar, 30_000, !subiendo);

  const hay = documentos?.length ?? 0;
  const caben = DOCUMENTOS_POR_FLETE - hay;

  async function hacer(orden: () => Promise<unknown>) {
    setError('');
    try {
      await orden();
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : t.sinRed);
    } finally {
      setSubiendo('');
    }
  }
  const mandar = async (lista: DocumentoPorSubir[]) => {
    if (!lista.length) return;
    const r = await subirEnFila(lista, subirDocumento(api, id), (n) =>
      setSubiendo(t.subiendo(n, lista.length)),
    );
    setFaltan(r.faltan);
    await cargar();
    if (r.error) throw r.error;
  };
  const elegir = (origen: OrigenDocumento) => {
    setEligiendo(false);
    trasLaHoja(
      () => void hacer(async () => mandar(await elegirDocumentos(idioma, origen, caben, hay))),
    );
  };
  const quitar = (d: DocumentoDeFlete) => {
    setTocado(null);
    void hacer(async () => {
      await api.pedir('DELETE', `/datos/camiones/documentos/${encodeURIComponent(d.id)}`);
      await cargar();
    });
  };

  return (
    <PantallaDeCamiones
      titulo={t.tuCamion}
      idioma={idioma}
      testID="pantalla-documentos"
      ayuda
      pie={
        <Boton
          texto={t.listo}
          alTocar={() => volverDeCamiones()}
          testID="camiones-documentos-listo"
        />
      }
    >
      <Text style={LETRA.titulo} accessibilityRole="header">
        {t.documentosTitulo}
      </Text>
      <Text style={LETRA.secundario}>{t.documentosSub}</Text>
      {!documentos ? (
        <EstadoDeCarga idioma={idioma} fallo={fallo} reintentar={() => void cargar()} />
      ) : (
        <>
          {documentos.length ? (
            <FilasDeDocumentos documentos={documentos} idioma={idioma} alTocar={setTocado} />
          ) : null}
          {faltan.length ? (
            <Boton
              secundario
              texto={t.reintentarSubida(faltan.length)}
              cargando={Boolean(subiendo)}
              alTocar={() => void hacer(() => mandar(faltan))}
              testID="camiones-documentos-reintentar"
            />
          ) : caben > 0 ? (
            <Boton
              secundario
              texto={t.adjuntar(hay)}
              cargando={Boolean(subiendo)}
              alTocar={() => setEligiendo(true)}
              testID="camiones-documentos-adjuntar"
            />
          ) : (
            <Text style={LETRA.secundario} testID="camiones-documentos-llenos">
              {t.documentosLlenos}
            </Text>
          )}
          {subiendo ? (
            <Text style={LETRA.secundario} accessibilityLiveRegion="polite">
              {subiendo}
            </Text>
          ) : null}
          {error || errorAbrir ? (
            <Text style={[LETRA.secundario, { color: COLOR.error }]} accessibilityRole="alert">
              {error || errorAbrir}
            </Text>
          ) : null}
        </>
      )}
      <HojaAbajo
        visible={eligiendo}
        alCerrar={() => setEligiendo(false)}
        titulo={t.documentosTitulo}
        testID="camiones-documentos-hoja"
      >
        <Accion icono="document-outline" texto={t.elegirPdf} alTocar={() => elegir('pdf')} />
        <Accion icono="images-outline" texto={t.elegirFoto} alTocar={() => elegir('fotos')} />
        <Accion icono="camera-outline" texto={t.tomarFoto} alTocar={() => elegir('camara')} />
      </HojaAbajo>
      <HojaAbajo
        visible={tocado !== null}
        alCerrar={() => setTocado(null)}
        titulo={tocado?.nombre}
        testID="camiones-documento-hoja"
      >
        <Accion
          icono={tocado && !esDocumentoPdf(tocado) ? 'image-outline' : 'document-outline'}
          texto={t.abrirDocumento}
          alTocar={() => {
            const d = tocado;
            setTocado(null);
            if (d) trasLaHoja(() => void abrir(d));
          }}
        />
        <Accion
          icono="trash-outline"
          texto={t.quitarDocumento}
          alTocar={() => tocado && quitar(tocado)}
        />
      </HojaAbajo>
      {vista}
    </PantallaDeCamiones>
  );
}

function Accion({
  icono,
  texto,
  alTocar,
}: {
  icono: Parameters<typeof Icono>[0]['nombre'];
  texto: string;
  alTocar: () => void;
}) {
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      testID={`camiones-documentos-${icono}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 }}
    >
      <Icono nombre={icono} tamano={22} color={COLOR.texto} />
      <Text style={[LETRA.cuerpoFuerte, { flex: 1 }]}>{texto}</Text>
    </Pressable>
  );
}

/** La entrada en «Tu camión»: cuántos papeles hay. */
export function EntradaDocumentos({
  hay,
  idioma,
  alTocar,
}: {
  hay: number;
  idioma: 'es' | 'en';
  alTocar: () => void;
}) {
  const t = textosCamiones(idioma);
  return (
    <View>
      <Pressable
        onPress={alTocar}
        accessibilityRole="button"
        testID="camiones-documentos"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          minHeight: 56,
          borderWidth: 1,
          borderColor: COLOR.borde,
          borderRadius: 16,
          paddingVertical: 12,
          paddingHorizontal: 14,
        }}
      >
        <Icono nombre="document-attach-outline" tamano={22} color={COLOR.texto} />
        <View style={{ flex: 1 }}>
          <Text style={LETRA.cuerpoFuerte}>{t.documentosTitulo}</Text>
          <Text style={LETRA.secundario}>{hay ? t.documentosHay(hay) : t.documentosNinguno}</Text>
        </View>
        <Icono nombre="chevron-forward" tamano={18} color={COLOR.textoSuave} />
      </Pressable>
    </View>
  );
}
