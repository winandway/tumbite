import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import {
  AYUDANTES_DE_CARGA,
  ESTADOS_GUIA,
  FOTOS_POR_CARGA,
  type Idioma,
  LARGO_LUGAR,
  PISO_MAXIMO,
  TIPOS_DE_CAMION,
  TIPOS_DE_CARGA,
  type TipoDeCarga,
  lineaDeGuia,
  nombreDePiso,
  nombreDeTipoDeCamion,
  nombreDeTipoDeCarga,
  pesoEnUnidad,
  unidadDePeso,
} from '@tumbite/compartido';
import {
  COLOR,
  Campo,
  FotosDeCarga,
  Icono,
  LETRA,
  Opciones,
  RADIO,
  Text,
  useSesion,
} from '@tumbite/movil';
import {
  type Borrador,
  type Extra,
  conReferencia,
  kilosDelBorrador,
  partesDelLugar,
} from './asistente';
import { elegirDocumentos, subirFotoDeCarga } from './elegirDocumentos';
import { type DatosQuienRecibe, esLaMisma } from './logica';
import { textosCamiones } from './textos';

/**
 * C-CAMIONES-ASISTENTE (Richard, 27 dic 2026) — Venezuela, visible desde cualquier país. Lo opcional del
 * pedido, cada cosa en su pantalla con «Listo». Lo que se pone queda guardado al ponerlo.
 */
type Props = {
  b: Borrador;
  cambiar: (parte: Partial<Borrador> | ((b: Borrador) => Partial<Borrador>)) => void;
  idioma: Idioma;
  pais: string;
  errores: Partial<Record<keyof DatosQuienRecibe | 'peso', string>>;
  /** Cómo va la subida de sus fotos. Vive en el pedido: sigue aunque salga de esta pantalla. */
  subida: SubidaDeFotos;
  alSubir: (s: SubidaDeFotos) => void;
};

export type SubidaDeFotos = 'nada' | 'subiendo' | 'fallo';

/** Lo que se dice de esa subida, aquí y en el resumen. */
export function AvisoDeSubida({ subida, idioma }: { subida: SubidaDeFotos; idioma: Idioma }) {
  const t = textosCamiones(idioma);
  if (subida === 'nada') return null;
  return subida === 'subiendo' ? (
    <Text style={LETRA.secundario} testID="camiones-foto-subiendo">
      {t.subiendoFoto}
    </Text>
  ) : (
    <Text
      style={[LETRA.secundario, { color: COLOR.error }]}
      accessibilityRole="alert"
      testID="camiones-foto-fallo"
    >
      {t.fotoNoSubio}
    </Text>
  );
}

export const tituloDelExtra = (extra: Extra, idioma: Idioma) => {
  const t = textosCamiones(idioma);
  const titulos: Record<Extra, [titulo: string, pregunta: string]> = {
    fotos: [t.fotos, t.comoEsLaCarga],
    tipo: [t.tipoDeCamion, t.queCamion],
    ayudantes: [t.ayudantes, t.cuantosAyudantes],
    pisos: [t.pisoYAscensor, t.enQuePiso],
    referencia: [t.puntoDeReferencia, t.comoLlega],
    recibe: [t.quienRecibeFila, t.aQuienBusca],
    peso: [t.pesoYTipo, t.cuantoPesa],
  };
  // eslint-disable-next-line security/detect-object-injection -- `extra` es una de siete palabras fijas
  return titulos[extra];
};

export function ExtraDeLaCarga({ extra, ...p }: Props & { extra: Extra }) {
  switch (extra) {
    case 'fotos':
      return <Fotos {...p} />;
    case 'tipo':
      return <TipoDeCamionPedido {...p} />;
    case 'ayudantes':
      return <Ayudantes {...p} />;
    case 'pisos':
      return <Pisos {...p} />;
    case 'referencia':
      return <Referencias {...p} />;
    case 'recibe':
      return <QuienRecibe {...p} />;
    case 'peso':
      return <PesoYTipo {...p} />;
  }
}

function Fotos({ b, cambiar, idioma, subida, alSubir }: Props) {
  const t = textosCamiones(idioma);
  const { api } = useSesion();
  const ocupado = useRef(false);
  const caben = FOTOS_POR_CARGA - b.fotos.length;

  async function poner(origen: 'camara' | 'fotos') {
    if (ocupado.current || subida === 'subiendo') return;
    ocupado.current = true;
    alSubir('nada');
    try {
      const elegidas = await elegirDocumentos(idioma, origen, caben, b.fotos.length);
      if (elegidas.length) alSubir('subiendo');
      for (const f of elegidas) {
        const id = await subirFotoDeCarga(api, f);
        cambiar((ahora) => ({ fotos: [...ahora.fotos.filter((x) => x !== id), id] }));
      }
      alSubir('nada');
    } catch (e) {
      console.warn('camiones: no subió la foto de la carga', e);
      alSubir('fallo');
    } finally {
      ocupado.current = false;
    }
  }
  function quitar(id: string) {
    cambiar((ahora) => ({ fotos: ahora.fotos.filter((x) => x !== id) }));
    // Si no se pudo borrar ahora, el servidor la borra sola: nunca quedó en una carga.
    api
      .pedir('DELETE', `/datos/camiones/fotos-de-carga/${encodeURIComponent(id)}`)
      .catch((e: unknown) => console.warn('camiones: la foto se borrará sola', e));
  }
  const boton = (
    origen: 'camara' | 'fotos',
    texto: string,
    icono: 'camera-outline' | 'image-outline',
  ) => (
    <Pressable
      onPress={() => void poner(origen)}
      accessibilityRole="button"
      testID={`camiones-foto-${origen}`}
      style={{
        width: 104,
        height: 104,
        borderRadius: RADIO.m,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: COLOR.textoSuave,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        padding: 6,
      }}
    >
      <Icono nombre={icono} tamano={26} color={COLOR.textoSuave} />
      <Text style={[LETRA.pequeno, { fontWeight: '600', textAlign: 'center' }]}>{texto}</Text>
    </Pressable>
  );
  return (
    <>
      <FotosDeCarga fotos={b.fotos} lado={104} quitar={{ nombre: t.quitarFoto, alTocar: quitar }} />
      {caben > 0 ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {boton('camara', t.tomar, 'camera-outline')}
          {boton('fotos', t.elegir, 'image-outline')}
        </View>
      ) : null}
      <AvisoDeSubida subida={subida} idioma={idioma} />
      <Text style={LETRA.secundario}>{t.quienVeFotos}</Text>
    </>
  );
}

function TipoDeCamionPedido({ b, cambiar, idioma }: Props) {
  const t = textosCamiones(idioma);
  const en = idioma === 'en' ? 'en' : 'es';
  return (
    <Opciones
      etiqueta={t.queCamion}
      opciones={[
        { valor: 'cualquiera', texto: t.cualquierCamion },
        ...TIPOS_DE_CAMION.map((valor) => ({ valor, texto: nombreDeTipoDeCamion(valor, en) })),
      ]}
      valor={b.tipoCamion || 'cualquiera'}
      cambiar={(x) => cambiar({ tipoCamion: x === 'cualquiera' ? '' : x })}
      testID="camiones-tipo-camion"
    />
  );
}

function Ayudantes({ b, cambiar, idioma }: Props) {
  const t = textosCamiones(idioma);
  return (
    <Opciones
      etiqueta={t.cuantosAyudantes}
      opciones={Array.from({ length: AYUDANTES_DE_CARGA + 1 }, (_, n) => ({
        valor: String(n),
        texto: n ? String(n) : t.ninguno,
      }))}
      valor={b.ayudantes}
      cambiar={(ayudantes) =>
        cambiar({ ayudantes, quienCarga: Number(ayudantes) > 0 ? 'conductor' : '' })
      }
      testID="camiones-ayudantes"
    />
  );
}

function Pisos({ b, cambiar, idioma }: Props) {
  const t = textosCamiones(idioma);
  const pisos = Array.from({ length: PISO_MAXIMO + 1 }, (_, n) => ({
    valor: String(n),
    texto: nombreDePiso(n, idioma === 'en' ? 'en' : 'es'),
  }));
  const ascensor = (valor: string, poner: (x: string) => void, testID: string) => (
    <Opciones
      etiqueta={t.pisoYAscensor}
      opciones={[
        { valor: 'si', texto: t.conAscensor },
        { valor: 'no', texto: t.sinAscensor },
      ]}
      valor={valor}
      cambiar={poner}
      testID={testID}
    />
  );
  return (
    <>
      <Opciones
        pregunta={t.dondeSeRecoge}
        opciones={pisos}
        valor={b.pisoRecoger}
        cambiar={(pisoRecoger) =>
          cambiar({ pisoRecoger, ...(Number(pisoRecoger) ? {} : { ascensorRecoger: '' }) })
        }
        testID="camiones-piso-recoger"
      />
      {/* En planta baja no hay ascensor que contar. */}
      {Number(b.pisoRecoger)
        ? ascensor(
            b.ascensorRecoger,
            (ascensorRecoger) => cambiar({ ascensorRecoger }),
            'camiones-ascensor-recoger',
          )
        : null}
      <Opciones
        pregunta={t.dondeSeEntrega}
        opciones={pisos}
        valor={b.pisoEntregar}
        cambiar={(pisoEntregar) =>
          cambiar({ pisoEntregar, ...(Number(pisoEntregar) ? {} : { ascensorEntregar: '' }) })
        }
        testID="camiones-piso-entregar"
      />
      {Number(b.pisoEntregar)
        ? ascensor(
            b.ascensorEntregar,
            (ascensorEntregar) => cambiar({ ascensorEntregar }),
            'camiones-ascensor-entregar',
          )
        : null}
    </>
  );
}

function Referencias({ b, cambiar, idioma }: Props) {
  const t = textosCamiones(idioma);
  // Lo que se escribe, con sus espacios; en la dirección queda limpio.
  const [recoger, setRecoger] = useState(partesDelLugar(b.recoger).referencia);
  const [entregar, setEntregar] = useState(partesDelLugar(b.entregar).referencia);
  return (
    <>
      <Campo
        etiqueta={t.dondeSeRecoge}
        value={recoger}
        onChangeText={(x) => {
          setRecoger(x);
          cambiar({ recoger: conReferencia(b.recoger, x) });
        }}
        maxLength={LARGO_LUGAR / 2}
        autoFocus
        testID="camiones-referencia-recoger"
      />
      <Campo
        etiqueta={t.dondeSeEntrega}
        value={entregar}
        onChangeText={(x) => {
          setEntregar(x);
          cambiar({ entregar: conReferencia(b.entregar, x) });
        }}
        maxLength={LARGO_LUGAR / 2}
        testID="camiones-referencia-entregar"
      />
    </>
  );
}

/** C-CAMIONES-ENCARGADO: quién recibe al camión en cada punta. El conductor lo ve solo al contratarlo. */
function QuienRecibe({ b, cambiar, idioma, pais, errores }: Props) {
  const t = textosCamiones(idioma);
  const persona = (
    punta: 'recoger' | 'entregar',
    nombre: 'recibeRecogerNombre' | 'recibeEntregarNombre',
    celular: 'recibeRecogerTelefono' | 'recibeEntregarTelefono',
  ) => (
    /* eslint-disable security/detect-object-injection -- `nombre` y `celular` son nombres fijos de este archivo */
    <View>
      <Campo
        etiqueta={t.nombre}
        tipo="nombre"
        value={b[nombre]}
        onChangeText={(x) => cambiar({ [nombre]: x })}
        maxLength={60}
        autoFocus={punta === 'recoger'}
        error={errores[nombre]}
        testID={`camiones-recibe-${punta}-nombre`}
      />
      <Campo
        etiqueta={t.numero}
        tipo="celular"
        pais={pais}
        value={b[celular]}
        onChangeText={(x) => cambiar({ [celular]: x })}
        error={errores[celular]}
        testID={`camiones-recibe-${punta}-telefono`}
      />
    </View>
    /* eslint-enable security/detect-object-injection */
  );
  return (
    <>
      <Text style={LETRA.cuerpoFuerte}>{t.dondeSeRecoge}</Text>
      {persona('recoger', 'recibeRecogerNombre', 'recibeRecogerTelefono')}
      <Opciones
        pregunta={t.dondeSeEntrega}
        opciones={[
          { valor: 'si', texto: t.laMisma },
          { valor: 'no', texto: t.otraPersona },
        ]}
        valor={esLaMisma(b) ? 'si' : 'no'}
        cambiar={(x) => cambiar({ recibeMisma: x || (esLaMisma(b) ? 'si' : 'no') })}
        testID="camiones-recibe-misma"
      />
      {esLaMisma(b) ? null : persona('entregar', 'recibeEntregarNombre', 'recibeEntregarTelefono')}
      <Text style={LETRA.secundario}>{t.quienRecibeSub}</Text>
    </>
  );
}

function PesoYTipo({ b, cambiar, idioma, errores }: Props) {
  const t = textosCamiones(idioma);
  const en = idioma === 'en' ? 'en' : 'es';
  const unidad = unidadDePeso(en);
  const peso =
    b.peso && (b.pesoEn ?? 'kg') !== unidad
      ? String(pesoEnUnidad(kilosDelBorrador(b), unidad))
      : b.peso;
  const linea = lineaDeGuia((b.tipoCarga || null) as TipoDeCarga | null, en);
  return (
    <>
      <Campo
        etiqueta={t.peso}
        value={peso}
        // Quien ve libras escribe libras: el servidor recibe los kilos.
        onChangeText={(x) => cambiar({ peso: x.replace(/\D/g, '').slice(0, 6), pesoEn: unidad })}
        keyboardType="number-pad"
        inputMode="numeric"
        error={errores.peso}
        testID="camiones-peso"
      />
      {/* C-CAMIONES-PERMISOS: de un toque y opcional; la línea orienta, no obliga a nada. */}
      <Opciones
        pregunta={t.queTipo}
        opciones={TIPOS_DE_CARGA.map((valor) => ({ valor, texto: nombreDeTipoDeCarga(valor, en) }))}
        valor={b.tipoCarga}
        cambiar={(tipoCarga) => cambiar({ tipoCarga, guia: '' })}
        testID="camiones-tipo-carga"
      />
      {linea ? (
        <View style={{ gap: 8 }}>
          <Text style={LETRA.secundario} testID="camiones-linea-guia">
            {linea}
          </Text>
          <Opciones
            etiqueta={t.comoVaLaGuia}
            opciones={ESTADOS_GUIA.map((valor) => ({
              valor,
              // eslint-disable-next-line security/detect-object-injection -- `valor` es una de tres palabras fijas
              texto: t.guias[valor],
            }))}
            valor={b.guia}
            cambiar={(guia) => cambiar({ guia })}
            testID="camiones-guia"
          />
        </View>
      ) : null}
    </>
  );
}
