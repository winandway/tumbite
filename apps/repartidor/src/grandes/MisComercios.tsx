import { Linking, View } from 'react-native';
import {
  type Idioma,
  enIdioma,
  fichaComercio,
  guiaProductos,
  mensajeComercio,
} from '@tumbite/compartido';
import { Boton, C, Icono, Text } from '@tumbite/movil';
import { celularVisible, soloDigitos } from './equipoLiderTextos';
import { type ComercioEquipo, T, estadoComercio } from './misComerciosTextos';

export type { ComercioEquipo } from './misComerciosTextos';

/**
 * C-MIS-COMERCIOS (1 dic 2026, Richard por Gerencia: «todo el que le recargue saldo, él lo tiene que
 * ver, en qué estado está, porque él necesita ir a hablar con esa persona y ayudarlo») — todos los
 * países. En «Mi equipo» del Gerente de Zona (Driver en el celular y en la web), cada comercio de su
 * equipo: nombre, teléfono con su chulito si está verificado, estado (aprobado o en revisión,
 * productos, saldo y primer pedido), lo que le falta con la ficha única (`fichaComercio`) y WhatsApp
 * con el mensaje listo (con la guía de la plantilla de Excel si le faltan productos) y llamar.
 */
const tarjeta = {
  borderWidth: 1,
  borderColor: '#2a2a2a',
  borderRadius: 12,
  padding: 12,
  gap: 8,
  backgroundColor: '#fff',
} as const;
const GRIS = '#666B73';

export function MisComercios({
  comercios,
  idioma,
}: {
  comercios: ComercioEquipo[];
  idioma: Idioma;
}) {
  const t = enIdioma(T, idioma);
  return (
    <View style={{ gap: 8 }} testID="mis-comercios">
      <Text style={{ fontWeight: '800', fontSize: 18, color: C.secundario }}>
        {t.titulo(comercios.length)}
      </Text>
      {comercios.length === 0 ? (
        <Text style={{ color: GRIS }} testID="mis-comercios-vacio">
          {t.sinComercios}
        </Text>
      ) : null}
      {comercios.map((c) => {
        const digitos = c.telefono ? soloDigitos(c.telefono) : '';
        const mensaje = mensajeComercio(
          c.nombre,
          c.faltan.map((f) => f.clave),
          c.tienda?.tipo,
          idioma,
        );
        const fichas = c.faltan.map((f) => fichaComercio(f.clave, idioma));
        return (
          <View key={c.usuarioId} style={tarjeta} testID={`comercio-${c.usuarioId}`}>
            <Text style={{ fontWeight: '800', fontSize: 16, color: C.secundario }}>{c.nombre}</Text>
            <Text style={{ color: GRIS, fontSize: 13 }} testID={`comercio-estado-${c.usuarioId}`}>
              {estadoComercio(c, idioma).join(' · ')}
            </Text>
            {fichas.length === 0 ? (
              <Text style={{ color: C.exito, fontWeight: '700' }}>{t.listo}</Text>
            ) : null}
            {fichas.map((f, n) => (
              <View
                key={`${f.clave}-${n}`}
                style={{
                  borderRadius: 8,
                  padding: 8,
                  gap: 2,
                  backgroundColor: f.loHaceDivoox ? '#F2F3F5' : '#FDECEE',
                }}
                testID={`comercio-falta-${c.usuarioId}-${f.clave}`}
              >
                <Text style={{ fontWeight: '800', color: C.secundario }}>
                  {`${n + 1}. ${f.que}`}
                </Text>
                {f.loHaceDivoox ? (
                  <Text style={{ color: GRIS }}>{t.loHaceDivoox}</Text>
                ) : (
                  <>
                    <Text style={{ color: C.secundario }}>
                      <Text style={{ fontWeight: '800' }}>{`${t.donde} `}</Text>
                      {f.donde}
                    </Text>
                    <Text style={{ color: GRIS }}>
                      <Text style={{ fontWeight: '800', color: C.secundario }}>{`${t.dile} `}</Text>
                      {f.frase}
                    </Text>
                    {f.clave === 'sin_productos' ? (
                      <Text
                        style={{ color: C.secundario, textDecorationLine: 'underline' }}
                        accessibilityRole="link"
                        onPress={() => {
                          const url = guiaProductos(c.tienda?.tipo, idioma);
                          void Linking.openURL(url);
                        }}
                        testID={`comercio-guia-${c.usuarioId}`}
                      >
                        {t.guia}
                      </Text>
                    ) : null}
                  </>
                )}
              </View>
            ))}
            {digitos ? (
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  gap: 8,
                  minWidth: 0,
                  alignItems: 'center',
                }}
              >
                <View
                  style={{
                    flexBasis: '100%',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    minWidth: 0,
                  }}
                >
                  <Text
                    style={{ color: C.secundario, fontSize: 15, fontWeight: '700', flexShrink: 1 }}
                    selectable
                    testID={`comercio-celular-${c.usuarioId}`}
                  >
                    {celularVisible(digitos)}
                  </Text>
                  {c.telefonoVerificado ? (
                    <View
                      accessibilityLabel={t.verificado}
                      testID={`comercio-verificado-${c.usuarioId}`}
                    >
                      <Icono nombre="checkmark-circle" color="#1D9BF0" tamano={18} />
                    </View>
                  ) : null}
                </View>
                {/* Los botones ceden su ancho (C-BOTON-EN-FILA). */}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, minWidth: 0 }}>
                  <Boton
                    texto={t.whatsapp}
                    exito
                    enFila
                    icono="logo-whatsapp"
                    alTocar={() => {
                      const url = `https://wa.me/${digitos}?text=${encodeURIComponent(mensaje)}`;
                      void Linking.openURL(url);
                    }}
                    testID={`comercio-whatsapp-${c.usuarioId}`}
                  />
                  <Boton
                    texto={t.llamar}
                    secundario
                    enFila
                    icono="call-outline"
                    alTocar={() => void Linking.openURL(`tel:+${digitos}`)}
                    testID={`comercio-llamar-${c.usuarioId}`}
                  />
                </View>
              </View>
            ) : (
              <Text style={{ color: GRIS, fontSize: 12 }}>{t.sinCelular}</Text>
            )}
          </View>
        );
      })}
    </View>
  );
}
