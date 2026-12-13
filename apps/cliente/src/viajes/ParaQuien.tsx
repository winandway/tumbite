import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Idioma } from '@tumbite/compartido';
import { C, COLOR, Campo, Icono, Modal, Text, almacenTelefono } from '@tumbite/movil';
import { BotonGrande } from './BotonGrande';
import {
  type PersonaViaje,
  erroresPersona,
  inicial,
  leerPersonas,
  llavePersonas,
  pila,
  sumarPersona,
  textosParaOtro,
} from './paraOtro';

/**
 * C-VIAJE-TERCERO: el selector «Para mí ▾» de Pedir Moto o Carro (arriba a la derecha, como «Para mí»
 * de Uber) y su hoja «¿Para quién es el viaje?»: para mí, las últimas personas guardadas en este
 * celular y «Otra persona» (nombre obligatorio, celular opcional). No es un servicio aparte.
 */
export function ChipParaQuien({
  persona,
  idioma,
  alTocar,
}: {
  persona: PersonaViaje | null;
  idioma: Idioma;
  alTocar: () => void;
}) {
  const t = textosParaOtro(idioma);
  const texto = persona ? t.para(pila(persona.nombre)) : t.paraMi;
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      accessibilityLabel={`${texto}. ${t.hojaTitulo}`}
      testID="viaje-para-quien"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        alignSelf: 'flex-end',
        minHeight: 40,
        paddingHorizontal: 12,
        borderRadius: 20,
        backgroundColor: persona ? C.secundario : COLOR.superficie,
      }}
    >
      {persona ? (
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: '#FFFFFF',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontWeight: '700', fontSize: 12, color: C.secundario }}>
            {inicial(persona.nombre)}
          </Text>
        </View>
      ) : (
        <Icono nombre="person" tamano={18} color={C.secundario} />
      )}
      <Text
        numberOfLines={1}
        style={{
          fontWeight: '700',
          fontSize: 15,
          maxWidth: 180,
          color: persona ? '#FFFFFF' : C.secundario,
          flexShrink: 1,
        }}
      >
        {texto}
      </Text>
      <Icono nombre="chevron-down" tamano={16} color={persona ? '#FFFFFF' : C.secundario} />
    </Pressable>
  );
}

/** Una fila de la hoja: círculo, nombre y ayuda, con su marca si es la elegida. */
function Opcion({
  circulo,
  titulo,
  ayuda,
  elegida,
  alTocar,
  testID,
}: {
  circulo: React.ReactNode;
  titulo: string;
  ayuda: string;
  elegida: boolean;
  alTocar: () => void;
  testID: string;
}) {
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="radio"
      accessibilityState={{ checked: elegida }}
      aria-checked={elegida}
      testID={testID}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 14,
        minHeight: 64,
        borderRadius: 16,
        borderWidth: elegida ? 2 : 1,
        borderColor: elegida ? C.secundario : COLOR.borde,
        backgroundColor: '#FFFFFF',
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: COLOR.superficie,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {circulo}
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontWeight: '700', fontSize: 16, color: C.secundario }}>
          {titulo}
        </Text>
        <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>{ayuda}</Text>
      </View>
      {elegida ? <Icono nombre="checkmark-circle" tamano={24} color={C.secundario} /> : null}
    </Pressable>
  );
}

export function HojaParaQuien({
  visible,
  idioma,
  usuarioId,
  pais,
  elegida,
  elegir,
  cerrar,
}: {
  visible: boolean;
  idioma: Idioma;
  usuarioId: string | undefined;
  pais?: string | null;
  elegida: PersonaViaje | null;
  /** null = para mí. */
  elegir: (p: PersonaViaje | null) => void;
  cerrar: () => void;
}) {
  const t = textosParaOtro(idioma);
  const [personas, setPersonas] = useState<PersonaViaje[]>([]);
  const [formulario, setFormulario] = useState(false);
  const [nueva, setNueva] = useState<PersonaViaje>({ nombre: '', telefono: '' });
  const [guardar, setGuardar] = useState(true);
  const [fallos, setFallos] = useState<Map<'nombre' | 'telefono', string>>(new Map());
  useEffect(() => {
    if (!visible || !usuarioId) return;
    void Promise.resolve(almacenTelefono.leer(llavePersonas(usuarioId)))
      .then((x: string | null) => setPersonas(leerPersonas(x)))
      .catch(() => setPersonas([]));
  }, [visible, usuarioId]);
  // Al cerrar, la hoja vuelve a la lista para la próxima vez.
  const salir = () => {
    setFormulario(false);
    setFallos(new Map());
    cerrar();
  };
  const elegidaClave = elegida ? pila(elegida.nombre).toLocaleLowerCase() : null;
  const seguir = () => {
    const f = erroresPersona(nueva, idioma, pais);
    setFallos(f);
    if (f.size) return;
    if (guardar && usuarioId) {
      const lista = sumarPersona(personas, nueva);
      setPersonas(lista);
      void Promise.resolve(
        almacenTelefono.guardar(llavePersonas(usuarioId), JSON.stringify(lista)),
      ).catch(() => undefined);
    }
    elegir({ nombre: nueva.nombre.trim(), telefono: nueva.telefono.trim() });
    setNueva({ nombre: '', telefono: '' });
    salir();
  };
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={salir}
      testID="viaje-para-quien-hoja"
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 52 }}
        >
          <Pressable
            onPress={formulario ? () => setFormulario(false) : salir}
            accessibilityRole="button"
            accessibilityLabel={formulario ? t.volver : t.cerrar}
            hitSlop={10}
            testID="para-quien-volver"
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icono
              nombre={formulario ? 'chevron-back' : 'close'}
              tamano={24}
              color={C.secundario}
            />
          </Pressable>
          <Text
            accessibilityRole="header"
            style={{
              flex: 1,
              textAlign: 'center',
              fontSize: 18,
              fontWeight: '700',
              marginRight: 44,
            }}
          >
            {formulario ? t.formTitulo : t.hojaTitulo}
          </Text>
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={{
            padding: 16,
            gap: 10,
            width: '100%',
            maxWidth: 640,
            alignSelf: 'center',
          }}
        >
          {formulario ? (
            <View style={{ gap: 6 }} testID="para-quien-formulario">
              <Text style={{ color: COLOR.textoSuave, marginBottom: 4 }}>{t.formAyuda}</Text>
              <Campo
                tipo="nombre"
                etiqueta={t.nombre}
                value={nueva.nombre}
                onChangeText={(x) => setNueva((p) => ({ ...p, nombre: x }))}
                autoComplete="name"
                returnKeyType="next"
                placeholder={t.nombreEjemplo}
                obligatorio
                error={fallos.get('nombre')}
                testID="para-quien-nombre"
              />
              <Campo
                tipo="celular"
                pais={pais}
                etiqueta={t.celular}
                value={nueva.telefono}
                onChangeText={(x) => setNueva((p) => ({ ...p, telefono: x }))}
                placeholder={t.celularEjemplo}
                error={fallos.get('telefono')}
                testID="para-quien-celular"
              />
              <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>{t.celularAyuda}</Text>
              <Pressable
                onPress={() => setGuardar((g) => !g)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: guardar }}
                style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 8 }}
                testID="para-quien-guardar"
              >
                <View
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 6,
                    borderWidth: 2,
                    borderColor: guardar ? C.exito : '#6B7078',
                    backgroundColor: guardar ? C.exito : '#fff',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {guardar ? (
                    <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>✓</Text>
                  ) : null}
                </View>
                <Text style={{ flex: 1, color: C.secundario }}>
                  {t.guardar(pila(nueva.nombre))}
                </Text>
              </Pressable>
            </View>
          ) : (
            <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
              <Opcion
                circulo={<Icono nombre="person" tamano={20} color={C.secundario} />}
                titulo={t.paraMi}
                ayuda={t.paraMiAyuda}
                elegida={!elegida}
                alTocar={() => {
                  elegir(null);
                  salir();
                }}
                testID="para-quien-yo"
              />
              {personas.map((p, n) => (
                <Opcion
                  key={p.nombre}
                  circulo={
                    <Text style={{ fontWeight: '700', color: C.secundario }}>
                      {inicial(p.nombre)}
                    </Text>
                  }
                  titulo={p.nombre}
                  ayuda={n === 0 ? t.ultima : t.antes}
                  elegida={elegidaClave === pila(p.nombre).toLocaleLowerCase()}
                  alTocar={() => {
                    elegir(p);
                    salir();
                  }}
                  testID={`para-quien-persona-${n}`}
                />
              ))}
              <Opcion
                circulo={<Icono nombre="add" tamano={22} color={C.secundario} />}
                titulo={t.otra}
                ayuda={t.otraAyuda}
                elegida={false}
                alTocar={() => setFormulario(true)}
                testID="para-quien-otra"
              />
              <Text style={{ color: COLOR.textoSuave, marginTop: 4 }}>{t.pie}</Text>
            </View>
          )}
        </ScrollView>
        <SafeAreaView
          edges={['bottom']}
          style={{ borderTopWidth: 1, borderColor: COLOR.borde, backgroundColor: '#FFFFFF' }}
        >
          <View
            style={{
              padding: 16,
              paddingBottom: 8,
              width: '100%',
              maxWidth: 640,
              alignSelf: 'center',
            }}
          >
            <BotonGrande
              texto={formulario ? t.seguir : t.listo}
              alTocar={formulario ? seguir : salir}
              testID={formulario ? 'para-quien-seguir' : 'para-quien-listo'}
            />
          </View>
        </SafeAreaView>
      </SafeAreaView>
    </Modal>
  );
}
