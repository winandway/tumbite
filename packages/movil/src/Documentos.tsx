import { useState } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';
import { type DocumentoDeFlete, ErrorApi, type Idioma } from '@tumbite/compartido';
import { Text } from './diseno';
import { COLOR, LETRA, RADIO } from './tokens';
import { FotosEnGrande } from './Galeria';
import { abrirPagina } from './PaginaEnApp';
import { useSesion } from './sesion';
import { URL_SERVIDOR } from './servidor';

/**
 * C-CAMIONES-DOCUMENTOS (26 dic 2026, orden de Richard por Gerencia) — Venezuela. Los papeles de un flete,
 * iguales para el cliente y para el conductor. Una foto se abre dentro de la app; un PDF, dentro
 * de la app en iPhone y en el visor del teléfono en Android, con una dirección que dura cinco minutos.
 */
const T = {
  es: { foto: 'Foto', abrir: 'Abrir', fallo: 'No pudimos abrirlo. Revisa tu conexión.' },
  en: { foto: 'Photo', abrir: 'Open', fallo: 'We couldn’t open it. Check your connection.' },
};
export const esDocumentoPdf = (d: Pick<DocumentoDeFlete, 'tipo'>) => d.tipo === 'application/pdf';

export function useAbrirDocumento(idioma: Idioma) {
  const { api } = useSesion();
  const [foto, setFoto] = useState<string | null>(null);
  const [error, setError] = useState('');
  const abrir = async (d: DocumentoDeFlete) => {
    setError('');
    const ruta = `/datos/camiones/documentos/${encodeURIComponent(d.id)}`;
    if (!esDocumentoPdf(d)) return setFoto(ruta);
    try {
      const { url } = await api.pedir<{ url: string }>('POST', `${ruta}/abrir`, {});
      const pdf = `${URL_SERVIDOR}${url}`;
      // El visor de la app muestra un PDF en iPhone; en Android no sabe, y lo abre el del teléfono.
      if (Platform.OS === 'ios') abrirPagina(pdf);
      else await Linking.openURL(pdf);
    } catch (x) {
      setError(
        x instanceof ErrorApi && x.estado ? x.message : T[idioma === 'en' ? 'en' : 'es'].fallo,
      );
    }
  };
  const vista = (
    <FotosEnGrande
      fotos={foto ? [foto] : []}
      abierta={foto ? 0 : null}
      idioma={idioma}
      alCerrar={() => setFoto(null)}
    />
  );
  return { abrir, error, vista };
}

/** Un renglón por documento, con su tipo. */
export function FilasDeDocumentos({
  documentos,
  idioma,
  conAbrir = false,
  alTocar,
}: {
  documentos: readonly DocumentoDeFlete[];
  idioma: Idioma;
  /** En Driver: «Inventario · PDF» y «Abrir». En la app del cliente: «Inventario» y «PDF». */
  conAbrir?: boolean;
  alTocar: (d: DocumentoDeFlete) => void;
}) {
  const t = T[idioma === 'en' ? 'en' : 'es'];
  return (
    <View
      testID="camiones-documentos-filas"
      style={{
        borderWidth: 1,
        borderColor: COLOR.borde,
        borderRadius: RADIO.l,
        backgroundColor: COLOR.blanco,
      }}
    >
      {documentos.map((d, i) => {
        const tipo = esDocumentoPdf(d) ? 'PDF' : t.foto;
        return (
          <Pressable
            key={d.id}
            onPress={() => alTocar(d)}
            accessibilityRole="button"
            accessibilityLabel={`${t.abrir}: ${d.nombre}, ${tipo}`}
            testID={`camiones-documento-${d.id}`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              minHeight: 48,
              paddingVertical: 11,
              paddingHorizontal: 14,
              borderTopWidth: i ? 1 : 0,
              borderTopColor: COLOR.borde,
            }}
          >
            <Text style={[LETRA.secundario, { flex: 1 }]} numberOfLines={2}>
              {conAbrir ? `${d.nombre} · ${tipo}` : d.nombre}
            </Text>
            <Text
              style={[
                LETRA.secundario,
                { fontWeight: '700', color: conAbrir ? COLOR.marca : COLOR.texto },
              ]}
            >
              {conAbrir ? t.abrir : tipo}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
