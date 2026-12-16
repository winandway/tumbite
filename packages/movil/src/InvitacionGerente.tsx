import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AREAS_CANDIDATO,
  CAPITAL_CANDIDATO,
  COMERCIOS_CANDIDATO,
  EQUIPO_CANDIDATO,
  ErrorApi,
  HORARIO_CANDIDATO,
  HORAS_CANDIDATO,
  INICIO_CANDIDATO,
  INVERSION_CANDIDATO,
  OCUPACION_CANDIDATO,
  ORIGEN_CAPITAL,
  RESIDENCIA_CANDIDATO,
  TEXTO_AREA,
  TEXTO_HORARIO,
  TEXTO_HORAS_CANDIDATO,
  TEXTO_INVERSION,
  encabezadoCandidato,
  leerTelefono,
  mensajeInvitacionGerente,
  textoDe,
  textoPerfil,
  textosFormularioCandidato,
  textosPerfilCandidato,
  useBorrador,
  type AreaCandidato,
  type PerfilCandidato,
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
  // C-CANDIDATO-CAPITAL (16 dic 2026): el perfil de emprendedor y el capital de lanzamiento.
  residencia: string;
  ocupacion: string;
  equipo: string;
  negocio: string;
  negocioCual: string;
  comercios: string;
  punto: string;
  vehiculo: string;
  capital: string;
  origenCapital: string;
  inicio: string;
  aceptaCapital: boolean;
};

/**
 * C-CANDIDATO-CAPITAL: lo que se manda del perfil. Solo lo elegido viaja; la casilla del capital va
 * siempre, así el servidor exige todas las preguntas (si falta una, dice cuál).
 */
function perfilDeValores(v: Valores): Partial<PerfilCandidato> {
  const elegido = <T extends string>(x: string) => (x ? { valor: x as T } : null);
  const out: Partial<PerfilCandidato> = { aceptaCapital: v.aceptaCapital };
  const r = elegido<PerfilCandidato['residencia']>(v.residencia);
  if (r) out.residencia = r.valor;
  const o = elegido<PerfilCandidato['ocupacion']>(v.ocupacion);
  if (o) out.ocupacion = o.valor;
  const eq = elegido<PerfilCandidato['equipo']>(v.equipo);
  if (eq) out.equipo = eq.valor;
  const n = elegido<'si' | 'no'>(v.negocio);
  if (n) out.negocio = n.valor;
  out.negocioCual = v.negocio === 'si' ? v.negocioCual : '';
  const c = elegido<PerfilCandidato['comercios']>(v.comercios);
  if (c) out.comercios = c.valor;
  const p = elegido<'si' | 'no'>(v.punto);
  if (p) out.punto = p.valor;
  const ve = elegido<'si' | 'no'>(v.vehiculo);
  if (ve) out.vehiculo = ve.valor;
  const ca = elegido<PerfilCandidato['capital']>(v.capital);
  if (ca) out.capital = ca.valor;
  const oc = elegido<PerfilCandidato['origenCapital']>(v.origenCapital);
  if (oc) out.origenCapital = oc.valor;
  const i = elegido<PerfilCandidato['inicio']>(v.inicio);
  if (i) out.inicio = i.valor;
  return out;
}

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
  const pt = textosPerfilCandidato(idioma);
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
      residencia: '',
      ocupacion: '',
      equipo: '',
      negocio: '',
      negocioCual: '',
      comercios: '',
      punto: '',
      vehiculo: '',
      capital: '',
      origenCapital: '',
      inicio: '',
      aceptaCapital: false,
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
  type Pregunta = Parameters<typeof textoPerfil>[0];
  const perfil = (campo: Pregunta, lista: readonly string[], etiqueta: string, ayuda?: string) => (
    <Opciones
      etiqueta={etiqueta}
      ayuda={ayuda}
      opciones={lista.map((valor) => ({ valor, texto: textoPerfil(campo, valor, idioma) }))}
      elegidas={[String(new Map(Object.entries(v)).get(campo) ?? '')]}
      error={errorDe(campo)}
      testID={`candidato-${campo}`}
      alTocar={(x) => b.cambiar(campo, x)}
    />
  );
  const siNo = (campo: 'negocio' | 'punto' | 'vehiculo', etiqueta: string) => (
    <Opciones
      etiqueta={etiqueta}
      opciones={[
        { valor: 'si', texto: t.si },
        { valor: 'no', texto: t.no },
      ]}
      elegidas={[String(new Map(Object.entries(v)).get(campo) ?? '')]}
      error={errorDe(campo)}
      testID={`candidato-${campo}`}
      alTocar={(x) => b.cambiar(campo, x)}
    />
  );
  const [encabezado1, encabezado2] = encabezadoCandidato(v.zona || invitacion.zona, idioma);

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
        // C-CANDIDATO-CAPITAL: el perfil viaja completo; el servidor revisa cada pregunta.
        ...perfilDeValores(v),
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
            <View testID="candidato-encabezado" style={{ gap: 8, marginBottom: 12 }}>
              <Text style={{ fontSize: 16, lineHeight: 22 }}>{encabezado1}</Text>
              <Text style={{ color: COLOR.textoSuave, lineHeight: 21 }}>{encabezado2}</Text>
            </View>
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
            {perfil('residencia', RESIDENCIA_CANDIDATO, pt.residencia)}
            {perfil('ocupacion', OCUPACION_CANDIDATO, pt.ocupacion)}
            {perfil('equipo', EQUIPO_CANDIDATO, pt.equipo)}
            {siNo('negocio', pt.negocio)}
            {v.negocio === 'si' ? (
              <Campo
                etiqueta={pt.negocioCual}
                obligatorio
                value={v.negocioCual}
                onChangeText={(x) => b.cambiar('negocioCual', x)}
                error={errorDe('negocioCual')}
                testID="candidato-negocioCual"
              />
            ) : null}
            {perfil('comercios', COMERCIOS_CANDIDATO, pt.comercios)}
            {siNo('punto', pt.punto)}
            {siNo('vehiculo', pt.vehiculo)}
            {perfil('capital', CAPITAL_CANDIDATO, pt.capital, pt.capitalAyuda)}
            {perfil('origenCapital', ORIGEN_CAPITAL, pt.origenCapital)}
            {perfil('inicio', INICIO_CANDIDATO, pt.inicio)}
            <Pressable
              onPress={() => b.cambiar('aceptaCapital', !v.aceptaCapital)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: v.aceptaCapital }}
              testID="candidato-aceptaCapital"
              style={[e.campo, { flexDirection: 'row', gap: 10, alignItems: 'flex-start' }]}
            >
              <View
                style={{
                  width: 22,
                  height: 22,
                  marginTop: 1,
                  borderRadius: 6,
                  borderWidth: 1,
                  borderColor: v.aceptaCapital ? COLOR.negro : COLOR.bordeFuerte,
                  backgroundColor: v.aceptaCapital ? COLOR.negro : COLOR.blanco,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {v.aceptaCapital ? (
                  <Text style={{ color: COLOR.blanco, fontWeight: '700' }}>✓</Text>
                ) : null}
              </View>
              <Text style={{ flex: 1, lineHeight: 21 }}>{pt.aceptaCapital}</Text>
            </Pressable>
            {errorDe('aceptaCapital') ? (
              <Text style={e.error}>{errorDe('aceptaCapital')}</Text>
            ) : null}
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
