import { useState } from 'react';
import { View } from 'react-native';
import { type Api, ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { Boton, C, Campo, Text } from '@tumbite/movil';
import { SelectorBanco } from './SelectorBanco';
import { type DatosRetiro, cambioDatos, casillaDe, falloDatos } from './logica';

/**
 * C-RETIRO-CORREGIR-DATOS (25 dic 2026, Gerencia; caso real de Valencia: la cédula con una cifra de
 * más) — países donde el Gerente paga el retiro (hoy Venezuela). El conductor corrige el banco, la
 * cédula o el celular de SU retiro en proceso. El monto no se toca y, si ya se lo pagaron, el servidor
 * no cambia nada y la pantalla vuelve a leer el estado.
 */
const T = {
  es: {
    titulo: 'Corregir los datos de tu retiro',
    ayuda:
      'El monto no cambia. Si tu Gerente ya te transfirió, esa transferencia salió con los datos de antes: escríbele.',
    banco: 'Banco',
    elegirBanco: 'Elige tu banco',
    cedula: 'Cédula del titular',
    telefono: 'Celular del pago móvil',
    guardar: 'Guardar mis datos',
    cancelar: 'Cancelar',
    sinConexion:
      'No pudimos guardar tus datos. Revisa tu conexión y toca «Guardar mis datos» otra vez.',
    fallos: {
      banco: 'Elige el banco de tu pago móvil.',
      cedula: 'Revisa la cédula: una letra y de 6 a 9 números.',
      telefono: 'Revisa el celular del pago móvil: once números que empiezan por 04.',
    },
  },
  en: {
    titulo: 'Correct your withdrawal details',
    ayuda:
      'The amount stays the same. If your Zone Manager already sent the transfer, it went out with the previous details: message them.',
    banco: 'Bank',
    elegirBanco: 'Choose your bank',
    cedula: 'Account holder ID',
    telefono: 'Mobile payment phone',
    guardar: 'Save my details',
    cancelar: 'Cancel',
    sinConexion:
      'We couldn’t save your details. Check your connection and tap “Save my details” again.',
    fallos: {
      banco: 'Choose the bank of your mobile payment account.',
      cedula: 'Check the ID number: one letter and 6 to 9 digits.',
      telefono: 'Check the mobile payment phone number: eleven digits starting with 04.',
    },
  },
};

export function CorregirDatos({
  api,
  idioma,
  pais,
  retiro,
  alCerrar,
  alGuardar,
  alCambiarEstado,
}: {
  api: Api;
  idioma: Idioma;
  pais: string;
  retiro: DatosRetiro & { id: string };
  alCerrar: () => void;
  alGuardar: () => void;
  /** El retiro ya no estaba en proceso (lo pagaron o lo devolvieron): se dice y se vuelve a leer. */
  alCambiarEstado: (mensaje: string) => void;
}) {
  const t = enIdioma(T, idioma);
  const [v, setV] = useState<DatosRetiro>({
    banco: retiro.banco,
    cedula: retiro.cedula,
    telefono: retiro.telefono,
  });
  const [fallo, setFallo] = useState<{ casilla: keyof DatosRetiro | null; texto: string } | null>(
    null,
  );
  const [ocupado, setOcupado] = useState(false);
  const cambiar = (x: Partial<DatosRetiro>) => {
    setV((a) => ({ ...a, ...x }));
    setFallo(null);
  };
  const de = (casilla: keyof DatosRetiro) => (fallo?.casilla === casilla ? fallo.texto : undefined);

  async function guardar() {
    if (ocupado) return;
    if (!cambioDatos(v, retiro)) return alCerrar();
    const casilla = falloDatos(v, pais);
    // eslint-disable-next-line security/detect-object-injection -- es una de las tres casillas fijas
    if (casilla) return setFallo({ casilla, texto: t.fallos[casilla] });
    setFallo(null);
    setOcupado(true);
    try {
      await api.pedir('PATCH', `/datos/repartidor/retiro-pago-movil/${retiro.id}`, {
        banco: v.banco.trim(),
        cedula: v.cedula.trim(),
        telefono: v.telefono.trim(),
      });
      alGuardar();
    } catch (x) {
      // Repetirlo es seguro: guardar otra vez los mismos datos no cambia nada.
      if (!(x instanceof ErrorApi) || x.sinConexion || x.estado >= 500)
        setFallo({ casilla: null, texto: t.sinConexion });
      else if (x.estado === 409 || x.estado === 404) alCambiarEstado(x.message);
      else setFallo({ casilla: casillaDe(x.campo), texto: x.message });
    } finally {
      setOcupado(false);
    }
  }
  return (
    <View style={{ gap: 8 }} testID="retiro-pm-corregir-formulario">
      <Text style={{ fontWeight: '800', fontSize: 16, color: C.secundario }}>{t.titulo}</Text>
      <Text style={{ color: '#666B73', fontSize: 13 }}>{t.ayuda}</Text>
      {pais === 'VE' ? (
        <SelectorBanco
          etiqueta={t.banco}
          elegir={t.elegirBanco}
          valor={v.banco}
          cambiar={(banco) => cambiar({ banco })}
          conFallo={fallo?.casilla === 'banco'}
        />
      ) : (
        <Campo
          etiqueta={t.banco}
          value={v.banco}
          onChangeText={(banco) => cambiar({ banco })}
          error={de('banco')}
        />
      )}
      <Campo
        tipo="documento"
        pais={pais}
        etiqueta={t.cedula}
        value={v.cedula}
        onChangeText={(cedula) => cambiar({ cedula })}
        placeholder="V-12345678"
        error={de('cedula')}
      />
      <Campo
        tipo="celular"
        pais={pais}
        etiqueta={t.telefono}
        value={v.telefono}
        onChangeText={(telefono) => cambiar({ telefono })}
        placeholder="0414-0000000"
        error={de('telefono')}
      />
      {fallo && (!fallo.casilla || (fallo.casilla === 'banco' && pais === 'VE')) ? (
        <Text accessibilityRole="alert" style={{ color: C.primario, fontWeight: '700' }}>
          {fallo.texto}
        </Text>
      ) : null}
      <Boton
        texto={t.guardar}
        cargando={ocupado}
        testID="retiro-pm-corregir-guardar"
        alTocar={() => void guardar()}
      />
      <Boton texto={t.cancelar} secundario alTocar={alCerrar} />
    </View>
  );
}
