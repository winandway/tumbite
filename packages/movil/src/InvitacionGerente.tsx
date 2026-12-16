import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AREAS_CANDIDATO,
  ErrorApi,
  HORARIO_CANDIDATO,
  HORAS_CANDIDATO,
  INVERSION_CANDIDATO,
  TEXTO_AREA,
  TEXTO_HORARIO,
  TEXTO_HORAS_CANDIDATO,
  TEXTO_INVERSION,
  leerTelefono,
  mensajeInvitacionGerente,
  textoDe,
  textosFormularioCandidato,
  useBorrador,
  type AreaCandidato,
  type Idioma,
  type InvitacionGerente,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { Modal } from './Hoja';
import { Text } from './diseno';
import { COLOR, RADIO } from './tokens';
import { alSalirTelefono, almacenTelefono } from './almacen';
import { useSesion } from './sesion';
import { useLugarCuenta } from './LugarCuenta';
import { Boton, Campo, e } from './ui';

/**
 * C-CANDIDATO-GERENTE (15 dic 2026, orden de Richard por Gerencia; todos los países). Quien se
 * registró en una ciudad sin servicio o sin Gerente de Zona ve las gracias y la invitación a ser su
 * Gerente de Zona (nunca «no hay servicio» ni «no hay gerente»). El botón abre el formulario corto,
 * con borrador guardado en el teléfono. «Ahora no» y el envío la guardan en el teléfono: no vuelve.
 * La usan la app de clientes y Driver, en el inicio, con la tarjeta de su ciudad.
 */

const llaveCerrada = (cuenta: string) => `divoox.invitacion-gerente.${cuenta}`;
const cerradasEnMemoria = new Set<string>();

const NOMBRE_PAIS: Record<string, { es: string; en: string }> = {
  VE: { es: 'Venezuela', en: 'Venezuela' },
  US: { es: 'Estados Unidos', en: 'United States' },
  CO: { es: 'Colombia', en: 'Colombia' },
  PE: { es: 'Perú', en: 'Peru' },
};

function useCerrada(cuenta: string) {
  const [marca, setMarca] = useState<{ cuenta: string; valor: boolean } | null>(null);
  useEffect(() => {
    if (!cuenta) return;
    let vivo = true;
    void Promise.resolve(almacenTelefono.leer(llaveCerrada(cuenta)))
      .then((v) => vivo && setMarca({ cuenta, valor: Boolean(v) }))
      .catch(() => vivo && setMarca({ cuenta, valor: false }));
    return () => {
      vivo = false;
    };
  }, [cuenta]);
  const valor = cerradasEnMemoria.has(cuenta)
    ? true
    : marca?.cuenta === cuenta
      ? marca.valor
      : null;
  return {
    valor,
    cerrar() {
      cerradasEnMemoria.add(cuenta);
      setMarca({ cuenta, valor: true });
      void Promise.resolve(almacenTelefono.guardar(llaveCerrada(cuenta), '1')).catch(
        () => undefined,
      );
    },
  };
}

/** El celular con el código de su país; si no se puede leer, tal cual (el servidor dice qué falta). */
function celularConPais(texto: string, pais: string): string {
  const limpio = texto.trim();
  if (!limpio) return '';
  const r = leerTelefono(limpio, pais || null, { soloCelular: true });
  return r.ok ? r.telefono.e164 : limpio;
}

/** La tarjeta del inicio: gracias, la invitación y el botón al formulario. */
export function TarjetaInvitacionGerente({ estilo }: { estilo?: StyleProp<ViewStyle> }) {
  const { idioma, usuario } = useSesion();
  const { datos } = useLugarCuenta();
  const cerrada = useCerrada(usuario?.id ?? '');
  const [abierta, setAbierta] = useState(false);
  const inv = datos?.invitarGerente ?? null;
  if (!usuario || !inv || cerrada.valor !== false) return null;
  const m = mensajeInvitacionGerente(inv, idioma);
  const t = textosFormularioCandidato(inv.zona, idioma);
  return (
    <View
      testID="invitacion-gerente"
      style={[
        {
          backgroundColor: COLOR.blanco,
          borderWidth: 1,
          borderColor: COLOR.borde,
          borderRadius: RADIO.m,
          padding: 14,
          gap: 6,
        },
        estilo,
      ]}
    >
      <Text style={{ fontSize: 17, fontWeight: '700' }} accessibilityRole="header">
        {m.titulo}
      </Text>
      <Text style={{ fontSize: 15 }}>{m.texto}</Text>
      <Text style={{ fontSize: 15, fontWeight: '600', marginTop: 4 }}>{m.pregunta}</Text>
      <Boton texto={m.boton} alTocar={() => setAbierta(true)} testID="invitacion-gerente-abrir" />
      <Pressable
        onPress={cerrada.cerrar}
        accessibilityRole="button"
        testID="invitacion-gerente-ahora-no"
        style={{ paddingVertical: 6 }}
      >
        <Text style={e.enlaceLinea}>{t.ahoraNo}</Text>
      </Pressable>
      <FormularioCandidato
        visible={abierta}
        invitacion={inv}
        idioma={idioma}
        alCerrar={() => setAbierta(false)}
        alEnviar={() => {
          setAbierta(false);
          cerrada.cerrar();
        }}
      />
    </View>
  );
}

type Valores = {
  nombre: string;
  celular: string;
  correo: string;
  pais: string;
  zona: string;
  areas: AreaCandidato[];
  conoceConductores: '' | 'si' | 'no';
  conoceDetalle: string;
  horas: string;
  inversion: string;
  porque: string;
  horario: string;
};

/** Una fila de opciones como botones (una o varias). */
function Opciones({
  etiqueta,
  ayuda,
  opciones,
  elegidas,
  alTocar,
  error,
  testID,
}: {
  etiqueta: string;
  ayuda?: string;
  opciones: { valor: string; texto: string }[];
  elegidas: readonly string[];
  alTocar: (v: string) => void;
  error?: string;
  testID: string;
}) {
  return (
    <View style={e.campo} testID={testID}>
      <Text style={e.etiqueta}>{etiqueta}</Text>
      {ayuda ? <Text style={{ color: COLOR.textoSuave, marginBottom: 6 }}>{ayuda}</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {opciones.map((o) => {
          const si = elegidas.includes(o.valor);
          return (
            <Pressable
              key={o.valor}
              onPress={() => alTocar(o.valor)}
              accessibilityRole="button"
              accessibilityState={{ selected: si }}
              testID={`${testID}-${o.valor}`}
              style={{
                paddingVertical: 8,
                paddingHorizontal: 12,
                borderRadius: RADIO.m,
                borderWidth: 1,
                borderColor: si ? COLOR.negro : COLOR.bordeFuerte,
                backgroundColor: si ? COLOR.negro : COLOR.blanco,
              }}
            >
              <Text style={{ color: si ? COLOR.blanco : COLOR.texto }}>{o.texto}</Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text style={e.error}>{error}</Text> : null}
    </View>
  );
}

/** El formulario corto «Sé el Gerente de Zona de {zona}», con borrador guardado en el teléfono. */
export function FormularioCandidato({
  visible,
  invitacion,
  idioma,
  alCerrar,
  alEnviar,
}: {
  visible: boolean;
  invitacion: InvitacionGerente;
  idioma: Idioma;
  alCerrar: () => void;
  alEnviar: () => void;
}) {
  const { api, usuario } = useSesion();
  const { datos } = useLugarCuenta();
  const t = textosFormularioCandidato(invitacion.zona, idioma);
  const codigoPais = datos?.lugar?.pais ?? '';
  const pais = textoDe(NOMBRE_PAIS, codigoPais, idioma);
  const b = useBorrador<Valores>({
    formulario: 'candidato-gerente',
    cuenta: usuario?.id,
    inicial: {
      nombre: usuario?.nombre ?? '',
      celular: '',
      correo: usuario?.correo ?? '',
      pais,
      zona: invitacion.zona,
      areas: [],
      conoceConductores: '',
      conoceDetalle: '',
      horas: '',
      inversion: '',
      porque: '',
      horario: '',
    },
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const v = b.valores;
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<{ mensaje: string; campo?: string } | null>(null);
  const [listo, setListo] = useState(false);
  const errorDe = (campo: string) => (error?.campo === campo ? error.mensaje : undefined);
  const opciones = (lista: readonly string[], tabla: Record<string, { es: string; en: string }>) =>
    lista.map((valor) => ({ valor, texto: textoDe(tabla, valor, idioma) }));

  async function enviar() {
    setEnviando(true);
    setError(null);
    try {
      await api.candidatoGerente({
        nombre: v.nombre,
        // El celular viaja con el código de su país (+58…, +1…), como lo escribe la persona.
        celular: celularConPais(v.celular, codigoPais),
        correo: v.correo,
        pais: v.pais,
        zona: v.zona,
        areas: v.areas,
        conoceConductores: v.conoceConductores as 'si' | 'no',
        conoceDetalle: v.conoceDetalle,
        horas: v.horas as (typeof HORAS_CANDIDATO)[number],
        inversion: v.inversion as (typeof INVERSION_CANDIDATO)[number],
        porque: v.porque,
        horario: v.horario as (typeof HORARIO_CANDIDATO)[number],
        idioma,
      });
      await b.limpiar();
      setListo(true);
    } catch (x) {
      setError(
        x instanceof ErrorApi
          ? { mensaje: x.message, campo: x.campo ?? undefined }
          : {
              mensaje:
                idioma === 'en'
                  ? 'Something went wrong. Try again.'
                  : 'Algo falló. Intenta de nuevo.',
            },
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={listo ? alEnviar : alCerrar}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: COLOR.fondo }} testID="formulario-candidato">
        {listo ? (
          <View style={{ padding: 24, gap: 12, flex: 1, justifyContent: 'center' }}>
            <Text style={{ fontSize: 22, fontWeight: '700' }} accessibilityRole="header">
              {t.listoTitulo}
            </Text>
            <Text style={{ fontSize: 16 }}>{t.listoTexto}</Text>
            <Boton texto={t.cerrar} alTocar={alEnviar} exito testID="candidato-listo-cerrar" />
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={e.contenido}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
          >
            <Text style={e.titulo} accessibilityRole="header">
              {t.titulo}
            </Text>
            <Text style={{ color: COLOR.textoSuave, marginBottom: 12 }}>{t.intro}</Text>
            <AvisoBorrador visible={b.recuperado} idioma={idioma} empezar={b.empezarDeNuevo} />
            <Campo
              etiqueta={t.nombre}
              tipo="nombreCompleto"
              obligatorio
              value={v.nombre}
              onChangeText={(x) => b.cambiar('nombre', x)}
              error={errorDe('nombre')}
              testID="candidato-nombre"
            />
            <Text style={{ color: COLOR.textoSuave, marginBottom: 6 }}>{t.contactoAyuda}</Text>
            <Campo
              etiqueta={t.celular}
              tipo="celular"
              pais={codigoPais || null}
              value={v.celular}
              onChangeText={(x) => b.cambiar('celular', x)}
              error={errorDe('celular')}
              testID="candidato-celular"
            />
            <Campo
              etiqueta={t.correo}
              tipo="correo"
              value={v.correo}
              onChangeText={(x) => b.cambiar('correo', x)}
              error={errorDe('correo')}
              testID="candidato-correo"
            />
            <Campo
              etiqueta={t.pais}
              obligatorio
              value={v.pais}
              onChangeText={(x) => b.cambiar('pais', x)}
              error={errorDe('pais')}
              testID="candidato-pais"
            />
            <Campo
              etiqueta={t.zona}
              obligatorio
              value={v.zona}
              onChangeText={(x) => b.cambiar('zona', x)}
              error={errorDe('zona')}
              testID="candidato-zona"
            />
            <Opciones
              etiqueta={t.areas}
              ayuda={t.areasAyuda}
              opciones={opciones(AREAS_CANDIDATO, TEXTO_AREA)}
              elegidas={v.areas}
              error={errorDe('areas')}
              testID="candidato-areas"
              alTocar={(a) => {
                const area = a as AreaCandidato;
                const sin = v.areas.filter((x) => x !== area && x !== 'ninguna');
                b.cambiar(
                  'areas',
                  v.areas.includes(area)
                    ? v.areas.filter((x) => x !== area)
                    : area === 'ninguna'
                      ? ['ninguna']
                      : [...sin, area],
                );
              }}
            />
            <Opciones
              etiqueta={t.conoce}
              opciones={[
                { valor: 'si', texto: t.si },
                { valor: 'no', texto: t.no },
              ]}
              elegidas={[v.conoceConductores]}
              error={errorDe('conoceConductores')}
              testID="candidato-conoce"
              alTocar={(x) => b.cambiar('conoceConductores', x as 'si' | 'no')}
            />
            {v.conoceConductores === 'si' ? (
              <Campo
                etiqueta={t.conoceDetalle}
                value={v.conoceDetalle}
                onChangeText={(x) => b.cambiar('conoceDetalle', x)}
                multiline
                testID="candidato-conoce-detalle"
              />
            ) : null}
            <Opciones
              etiqueta={t.horas}
              opciones={opciones(HORAS_CANDIDATO, TEXTO_HORAS_CANDIDATO)}
              elegidas={[v.horas]}
              error={errorDe('horas')}
              testID="candidato-horas"
              alTocar={(x) => b.cambiar('horas', x)}
            />
            <Opciones
              etiqueta={t.inversion}
              opciones={opciones(INVERSION_CANDIDATO, TEXTO_INVERSION)}
              elegidas={[v.inversion]}
              error={errorDe('inversion')}
              testID="candidato-inversion"
              alTocar={(x) => b.cambiar('inversion', x)}
            />
            <Campo
              etiqueta={t.porque}
              obligatorio
              value={v.porque}
              onChangeText={(x) => b.cambiar('porque', x)}
              multiline
              error={errorDe('porque')}
              testID="candidato-porque"
            />
            <Opciones
              etiqueta={t.horario}
              opciones={opciones(HORARIO_CANDIDATO, TEXTO_HORARIO)}
              elegidas={[v.horario]}
              error={errorDe('horario')}
              testID="candidato-horario"
              alTocar={(x) => b.cambiar('horario', x)}
            />
            {/* El error de una casilla también sale aquí, junto a «Enviar»: si no, queda arriba, fuera de la vista. */}
            {error ? (
              <Text style={e.error} accessibilityRole="alert" testID="candidato-error">
                {error.mensaje}
              </Text>
            ) : null}
            <Boton
              texto={enviando ? t.enviando : t.enviar}
              cargando={enviando}
              alTocar={() => void enviar()}
              testID="candidato-enviar"
            />
            <Pressable
              onPress={alCerrar}
              accessibilityRole="button"
              testID="candidato-ahora-no"
              style={{ padding: 16, alignItems: 'center' }}
            >
              <Text style={e.enlace}>{t.ahoraNo}</Text>
            </Pressable>
          </ScrollView>
        )}
      </SafeAreaView>
    </Modal>
  );
}
