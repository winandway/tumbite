import { useState } from 'react';
import { Pressable, View } from 'react-native';
import {
  type Idioma,
  MARCA_ROTC,
  OTROS_PERMISOS_POR_CAMION,
  type PermisoDeCamion,
  type TipoPermisoCamion,
} from '@tumbite/compartido';
import {
  AnchoDriver,
  BotonDriver,
  COLOR,
  CampoFecha,
  LETRA,
  Modal,
  Text,
  useSesion,
} from '@tumbite/movil';
import { FondoHoja } from './FondoHoja';
import type { FichaDeCamion } from './logica';
import {
  type OrigenPermiso,
  type PermisoPorSubir,
  elegirPermiso,
  subirPermiso,
} from './permisoPorSubir';
import { type Fallo, LineaFallo, falloDe, useTextos } from './piezas';

/**
 * C-CAMIONES-ROTC (26 dic 2026, orden de Richard por Gerencia) — Venezuela. En «Mi aviso», el ROTC y los
 * otros permisos del camión. Opcionales: nada de aquí frena su registro ni su trabajo. Se guardan al
 * elegirlos. Pantalla `permisosCamion` de la demostración.
 */
export function PermisosDelCamion({
  c,
  conRotc,
  idioma,
  recargar,
}: {
  c: FichaDeCamion;
  conRotc: boolean;
  idioma: Idioma;
  recargar: () => Promise<void>;
}) {
  const { api } = useSesion();
  const t = useTextos(idioma);
  const permisos = c.permisos ?? [];
  // Lo más nuevo manda: el que espera o se devolvió; el aprobado sigue a la vista mientras tanto.
  const rotc = permisos.find((p) => p.tipo === 'rotc');
  const verificado = permisos.find((p) => p.tipo === 'rotc' && p.estado === 'aprobado');
  const otros = permisos.filter((p) => p.tipo === 'otro').reverse();
  const [vence, setVence] = useState(rotc?.estado === 'pendiente' ? (rotc.vence ?? '') : '');
  const [eligiendo, setEligiendo] = useState<TipoPermisoCamion | null>(null);
  const [quitar, setQuitar] = useState<PermisoDeCamion | null>(null);
  const [falta, setFalta] = useState<{ tipo: TipoPermisoCamion; p: PermisoPorSubir } | null>(null);
  const [ocupado, setOcupado] = useState<TipoPermisoCamion | null>(null);
  const [fallo, setFallo] = useState<Fallo | null>(null);

  async function hacer(tipo: TipoPermisoCamion, orden: () => Promise<unknown>) {
    if (ocupado) return;
    setOcupado(tipo);
    setFallo(null);
    try {
      await orden();
      await recargar();
    } catch (x) {
      setFallo(falloDe(x, idioma));
    } finally {
      setOcupado(null);
    }
  }
  const mandar = async (tipo: TipoPermisoCamion, p: PermisoPorSubir) => {
    setFalta({ tipo, p });
    await subirPermiso(api, p, { vehiculoId: c.vehiculoId, tipo, vence });
    setFalta(null);
  };
  const elegir = (origen: OrigenPermiso) => {
    const tipo = eligiendo!;
    setEligiendo(null);
    void hacer(tipo, async () => {
      const p = await elegirPermiso(idioma, origen);
      if (p) await mandar(tipo, p);
    });
  };
  const ponerFecha = (iso: string) => {
    setVence(iso);
    if (iso && rotc?.estado === 'pendiente' && iso !== rotc.vence)
      void hacer('rotc', () =>
        api.pedir('PUT', `/datos/conductor/camiones/permisos/${encodeURIComponent(rotc.id)}`, {
          vence: iso,
        }),
      );
  };
  const boton = (tipo: TipoPermisoCamion, texto: string) => (
    <BotonDriver
      variante="borde"
      icono="attach-outline"
      texto={texto}
      cargando={ocupado === tipo}
      alTocar={() => setEligiendo(tipo)}
      testID={`camiones-permiso-${tipo}-agregar`}
    />
  );

  return (
    <View style={{ gap: 12 }} testID={`camiones-permisos-${c.vehiculoId}`}>
      {conRotc ? (
        <View style={{ gap: 8 }}>
          <Text style={LETRA.cuerpoFuerte}>{t.rotc}</Text>
          {verificado ? (
            <Renglon
              titulo={
                verificado.vencido ? t.rotcVencido : MARCA_ROTC[idioma === 'en' ? 'en' : 'es']
              }
              detalle={verificado.vence ? t.valeHasta(verificado.vence) : ''}
              tono={verificado.vencido ? 'ambar' : 'verde'}
              quitar={() => setQuitar(verificado)}
              etiquetaQuitar={`${t.fotoBorrar}: ${t.rotc}`}
              testID="camiones-rotc-verificado"
            />
          ) : null}
          {rotc && rotc !== verificado ? (
            <Renglon
              titulo={rotc.pdf ? t.pdfAdjunto : t.fotoAdjunta}
              detalle={rotc.estado === 'rechazado' ? t.porCorregir(rotc.motivo) : t.enRevision}
              tono={rotc.estado === 'rechazado' ? 'ambar' : 'gris'}
              quitar={() => setQuitar(rotc)}
              etiquetaQuitar={`${t.fotoBorrar}: ${t.rotc}`}
              testID="camiones-rotc-subido"
            />
          ) : null}
          <CampoFecha
            etiqueta={t.rotcVence}
            valor={vence}
            cambiar={ponerFecha}
            idioma={idioma}
            pais="VE"
            testID="camiones-rotc-vence"
          />
          {boton('rotc', rotc ? t.cambiarArchivo : t.agregarArchivo)}
        </View>
      ) : null}
      <View style={{ gap: 8 }}>
        <Text style={LETRA.cuerpoFuerte}>{t.otrosPermisos}</Text>
        {otros.map((p, i) => (
          <Renglon
            key={p.id}
            titulo={t.permisoNumero(i + 1)}
            detalle={
              p.estado === 'aprobado'
                ? t.permisoVerificado
                : p.estado === 'rechazado'
                  ? t.porCorregir(p.motivo)
                  : t.enRevision
            }
            tono={p.estado === 'aprobado' ? 'verde' : p.estado === 'rechazado' ? 'ambar' : 'gris'}
            quitar={() => setQuitar(p)}
            etiquetaQuitar={`${t.fotoBorrar}: ${t.permisoNumero(i + 1)}`}
            testID={`camiones-permiso-${i + 1}`}
          />
        ))}
        {otros.length < OTROS_PERMISOS_POR_CAMION ? boton('otro', t.agregarArchivo) : null}
      </View>
      <Text style={LETRA.secundario}>{t.permisosQuienVe}</Text>
      <LineaFallo fallo={fallo} idioma={idioma} testID="camiones-permisos-error" />
      {falta && !ocupado ? (
        <BotonDriver
          variante="negro"
          icono="refresh-outline"
          texto={t.reintentar}
          alTocar={() => void hacer(falta.tipo, () => mandar(falta.tipo, falta.p))}
          testID="camiones-permisos-reintentar"
        />
      ) : null}
      <Modal
        transparent
        visible={eligiendo !== null || quitar !== null}
        animationType="slide"
        onRequestClose={() => {
          setEligiendo(null);
          setQuitar(null);
        }}
        testID="camiones-permisos-menu"
      >
        <FondoHoja testID="camiones-permisos-menu-fondo">
          <AnchoDriver estilo={{ padding: 16, paddingTop: 20, gap: 10 }}>
            <Text accessibilityRole="header" style={LETRA.subtitulo}>
              {quitar ? t.permisoBorrarPregunta : eligiendo === 'rotc' ? t.rotc : t.otrosPermisos}
            </Text>
            {quitar ? (
              <BotonDriver
                variante="rojo"
                texto={t.fotoBorrar}
                alTocar={() => {
                  const p = quitar;
                  setQuitar(null);
                  void hacer(p.tipo, () =>
                    api.pedir(
                      'DELETE',
                      `/datos/conductor/camiones/permisos/${encodeURIComponent(p.id)}`,
                    ),
                  );
                }}
                testID="camiones-permiso-borrar-si"
              />
            ) : (
              <>
                <BotonDriver
                  variante="borde"
                  icono="camera-outline"
                  texto={t.tomarFoto}
                  alTocar={() => elegir('camara')}
                  testID="camiones-permiso-camara"
                />
                <BotonDriver
                  variante="borde"
                  icono="images-outline"
                  texto={t.elegirFoto}
                  alTocar={() => elegir('archivos')}
                  testID="camiones-permiso-foto"
                />
                <BotonDriver
                  variante="borde"
                  icono="document-outline"
                  texto={t.elegirPdf}
                  alTocar={() => elegir('pdf')}
                  testID="camiones-permiso-pdf"
                />
              </>
            )}
            <BotonDriver
              variante="texto"
              texto={t.volver}
              alTocar={() => {
                setEligiendo(null);
                setQuitar(null);
              }}
              testID="camiones-permisos-volver"
            />
          </AnchoDriver>
        </FondoHoja>
      </Modal>
    </View>
  );
}

function Renglon({
  titulo,
  detalle,
  tono,
  quitar,
  etiquetaQuitar,
  testID,
}: {
  titulo: string;
  detalle: string;
  tono: 'verde' | 'ambar' | 'gris';
  quitar: () => void;
  etiquetaQuitar: string;
  testID: string;
}) {
  const t = useTextos(useSesion().idioma);
  return (
    <View
      testID={testID}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderWidth: 1,
        borderColor: COLOR.borde,
        borderRadius: 12,
        paddingLeft: 14,
        minHeight: 56,
      }}
    >
      <View style={{ flex: 1, minWidth: 0, paddingVertical: 8 }}>
        <Text style={[LETRA.cuerpoFuerte, tono === 'verde' ? { color: COLOR.exito } : null]}>
          {titulo}
        </Text>
        {detalle ? (
          <Text style={[LETRA.secundario, tono === 'ambar' ? { color: COLOR.aviso } : null]}>
            {detalle}
          </Text>
        ) : null}
      </View>
      <Pressable
        onPress={quitar}
        accessibilityRole="button"
        accessibilityLabel={etiquetaQuitar}
        testID={`${testID}-quitar`}
        style={{ minHeight: 48, paddingHorizontal: 14, justifyContent: 'center' }}
      >
        <Text style={[LETRA.secundario, { fontWeight: '700' }]}>{t.fotoBorrar}</Text>
      </Pressable>
    </View>
  );
}
