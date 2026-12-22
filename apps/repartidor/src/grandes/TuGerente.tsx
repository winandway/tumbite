import { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { type Api, type Idioma, enIdioma } from '@tumbite/compartido';
import { Boton, C, Text, abrirPagina } from '@tumbite/movil';
import { comoLlegar } from '../comoLlegar';
import { Mapa } from '../piezas/Mapa';
import { vendeSaldoEn } from './gerenteSaldo';
import type { UbicacionLider } from './PermisoUbicacion';
import { RecargaPagoMovil } from './RecargaPagoMovil';
import { muestraRecarga } from './recargaVisible';

/**
 * C-GERENTE-CONTACTO (6 dic 2026, Richard por Gerencia: «Tu Gerente de Zona», borrador aprobado tal
 * cual) — todos los países; el pago móvil, solo en Venezuela.
 *
 * El conductor ve a SU Gerente de Zona: en Cuenta, en el bloque «Tu zona y soporte»
 * (`TarjetaGerenteCuenta`; hasta el 16 dic 2026 iba arriba del inicio los primeros días, C-WHATSAPP-EN-CUENTA)
 * y siempre en Cuenta › Mi equipo (`TuGerente`), con Llamar, WhatsApp, «Unirme al grupo de WhatsApp
 * del equipo», «Dónde comprar saldo» con su mapa y el pago móvil con «Copiar» por dato. El grupo solo
 * llega si el conductor es de la zona del Gerente (lo decide el servidor). Sin Gerente: Soporte Divoox,
 * nunca una tarjeta vacía.
 */
export type MiGerente = {
  tipo: 'gerente' | 'soporte';
  nuevo: boolean;
  /** C-GERENTE-VE-CON-PERMISO: quién puede verlo en el mapa y qué decidió. */
  ubicacionLider?: UbicacionLider | null;
  /** C-FLEET-PARTNER-VISIBLE: la flota del Fleet Partner a la que pertenece (sin valor en servidores viejos). */
  flota?: { nombre: string } | null;
  gerente: {
    nombre: string;
    /** C-CONTACTO-DE-ATENCION: el cargo de quien se muestra (sin valor en servidores viejos = Zona). */
    cargo?: 'zona' | 'operaciones';
    iniciales: string;
    esUsted: boolean;
    conductores: number;
    pais: string;
    telefono: string | null;
    telefonoUrl: string | null;
    whatsappUrl: string | null;
    grupoUrl: string | null;
    venta: {
      direccion: string;
      lat: number | null;
      lng: number | null;
      horario: string | null;
    } | null;
    pagoMovil: {
      banco: string;
      bancoNombre: string | null;
      telefono: string | null;
      documento: string | null;
    } | null;
    formasPago: string[];
  } | null;
};

export const TEXTOS_TU_GERENTE = {
  es: {
    tuGerente: 'Tu Gerente de Zona',
    tuGerenteOperaciones: 'Tu Gerente de operaciones',
    teAyuda: 'Te ayuda a empezar y te vende saldo',
    teAyudaSinSaldo: 'Te ayuda a empezar y organiza tu equipo',
    gerenteDe: (n: number) => `Gerente de Zona · ${n === 1 ? '1 conductor' : `${n} conductores`}`,
    gerenteOperacionesDe: (n: number) =>
      `Gerente de operaciones · ${n === 1 ? '1 conductor' : `${n} conductores`}`,
    llamar: 'Llamar',
    whatsapp: 'WhatsApp',
    verTodo: 'Ver todo en Mi equipo',
    grupo: 'Unirme al grupo de WhatsApp del equipo',
    donde: 'Dónde comprar saldo',
    comoLlegar: 'Cómo llegar',
    puntoVenta: 'Punto de venta',
    pagoMovil: 'Pago móvil del Gerente',
    banco: 'Banco',
    telefono: 'Teléfono',
    documento: 'Cédula o RIF',
    copiar: 'Copiar',
    copiado: (x: string) => `Copiado: ${x}`,
    comoPagar: 'Cómo le pagas a tu Gerente',
    formas: { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' } as Record<
      string,
      string
    >,
    enPersona: 'En persona, en su punto de venta.',
    recarga: 'Recarga tu saldo con tu Gerente: le pagas y te llega al instante.',
    escribirle: 'Escribirle por WhatsApp',
    teAtiende: 'Te atiende',
    soporte: 'Soporte Divoox',
    siempre: 'Todos los días, a cualquier hora',
    escribirSoporte: 'Escribir a Soporte',
    guias: 'Ver guías de ayuda',
    tuSaldo: 'Tu saldo',
    recargaApp:
      'Recarga en la app, en «Saldo», con las formas de pago de tu país, y empiezas a recibir viajes al momento.',
    recargar: 'Recargar saldo',
    asiTeVen: 'Así te ve tu equipo',
    editar: 'Editar datos para mi equipo',
    mensaje: 'Hola, soy conductor de tu equipo en Divoox.',
  },
  en: {
    tuGerente: 'Your Zone Manager',
    tuGerenteOperaciones: 'Your Operations Manager',
    teAyuda: 'Helps you get started and sells you balance',
    teAyudaSinSaldo: 'Helps you get started and runs your team',
    gerenteDe: (n: number) => `Zone Manager · ${n === 1 ? '1 driver' : `${n} drivers`}`,
    gerenteOperacionesDe: (n: number) =>
      `Operations Manager · ${n === 1 ? '1 driver' : `${n} drivers`}`,
    llamar: 'Call',
    whatsapp: 'WhatsApp',
    verTodo: 'See all in My team',
    grupo: 'Join the team WhatsApp group',
    donde: 'Where to buy balance',
    comoLlegar: 'Directions',
    puntoVenta: 'Sales point',
    pagoMovil: "Manager's Pago Móvil",
    banco: 'Bank',
    telefono: 'Phone',
    documento: 'ID or RIF',
    copiar: 'Copy',
    copiado: (x: string) => `Copied: ${x}`,
    comoPagar: 'How you pay your Manager',
    formas: { efectivo: 'Cash', tarjeta: 'Card', transferencia: 'Bank transfer' } as Record<
      string,
      string
    >,
    enPersona: 'In person, at their sales point.',
    recarga: 'Top up your balance with your Manager: you pay them and it arrives instantly.',
    escribirle: 'Message on WhatsApp',
    teAtiende: 'Here to help',
    soporte: 'Divoox Support',
    siempre: 'Every day, any time',
    escribirSoporte: 'Message Support',
    guias: 'See help guides',
    tuSaldo: 'Your balance',
    recargaApp:
      'Top up in the app, under "Balance", with the payment methods of your country, and start getting trips right away.',
    recargar: 'Top up balance',
    asiTeVen: 'How your team sees you',
    editar: 'Edit details for my team',
    mensaje: 'Hi, I am a driver on your Divoox team.',
  },
};

const PETROLEO = '#1F4D69';
const PETROLEO_OSC = '#143447';
const CELESTE = '#5AB4E5';
const VERDE_WA = '#25D366';

const tarjeta = {
  borderWidth: 1,
  borderColor: '#2a2a2a',
  borderRadius: 14,
  padding: 14,
  gap: 10,
  backgroundColor: '#fff',
} as const;

/** El Gerente del conductor (o Soporte). Una lectura al abrir; sin red, no dibuja nada. */
export function useMiGerente(api: Api) {
  const [datos, setDatos] = useState<MiGerente | null>(null);
  useEffect(() => {
    let vivo = true;
    api
      .pedir<MiGerente>('GET', '/datos/repartidor/mi-gerente')
      .then((d) => {
        if (vivo) setDatos(d);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [api]);
  return datos;
}

const whatsappConSaludo = (url: string, idioma: Idioma) =>
  `${url}?text=${encodeURIComponent(enIdioma(TEXTOS_TU_GERENTE, idioma).mensaje)}`;

function BotonCabecera({
  texto,
  fondo,
  color,
  alTocar,
  testID,
}: {
  texto: string;
  fondo: string;
  color: string;
  alTocar: () => void;
  testID: string;
}) {
  return (
    <Pressable
      onPress={alTocar}
      accessibilityRole="button"
      testID={testID}
      style={{
        flex: 1,
        minHeight: 44,
        borderRadius: 12,
        backgroundColor: fondo,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 10,
      }}
    >
      <Text style={{ color, fontWeight: '700', textAlign: 'center' }}>{texto}</Text>
    </Pressable>
  );
}

/** La cabecera azul con la foto (iniciales), el nombre, Llamar y WhatsApp. */
function Cabecera({
  g,
  idioma,
  subtitulo,
}: {
  g: NonNullable<MiGerente['gerente']>;
  idioma: Idioma;
  subtitulo: string;
}) {
  const t = enIdioma(TEXTOS_TU_GERENTE, idioma);
  return (
    <View style={{ backgroundColor: PETROLEO, borderRadius: 16, padding: 14, gap: 12 }}>
      <Text style={{ color: '#D9E4EA', fontWeight: '700' }}>
        {g.cargo === 'operaciones' ? t.tuGerenteOperaciones : t.tuGerente}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: 26,
            backgroundColor: '#D9E4EA',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ color: PETROLEO_OSC, fontWeight: '800', fontSize: 18 }}>
            {g.iniciales || '·'}
          </Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 18 }} numberOfLines={1}>
            {g.nombre}
          </Text>
          <Text style={{ color: '#D9E4EA' }}>{subtitulo}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {g.telefonoUrl ? (
          <BotonCabecera
            texto={t.llamar}
            fondo={CELESTE}
            color={PETROLEO_OSC}
            alTocar={() => void Linking.openURL(g.telefonoUrl ?? '')}
            testID="gerente-llamar"
          />
        ) : null}
        {g.whatsappUrl ? (
          <BotonCabecera
            texto={t.whatsapp}
            fondo={VERDE_WA}
            color="#0B3D20"
            alTocar={() => void Linking.openURL(whatsappConSaludo(g.whatsappUrl ?? '', idioma))}
            testID="gerente-whatsapp"
          />
        ) : null}
      </View>
    </View>
  );
}

/**
 * C-WHATSAPP-EN-CUENTA (16 dic 2026, Richard por Gerencia: «quiero quitar de la pantalla principal…
 * eso se iba para cuenta»): la tarjeta de quien lo atiende, con Llamar y WhatsApp, en el bloque «Tu
 * zona y soporte» de Cuenta. Se ve siempre (antes, arriba del inicio, solo los primeros 14 días). Nada
 * si es el propio Gerente o si lo atiende Soporte Divoox (su ayuda sigue en «Ayuda» y en «Mi equipo»).
 */
export function TarjetaGerenteCuenta({
  datos,
  idioma,
  alVerTodo,
}: {
  datos: MiGerente | null;
  idioma: Idioma;
  alVerTodo: () => void;
}) {
  const t = enIdioma(TEXTOS_TU_GERENTE, idioma);
  const g = datos?.gerente;
  if (datos?.tipo !== 'gerente' || !g || g.esUsted) return null;
  return (
    <View style={{ gap: 8 }} testID="cuenta-tu-gerente">
      <Cabecera
        g={g}
        idioma={idioma}
        subtitulo={vendeSaldoEn(g.pais) ? t.teAyuda : t.teAyudaSinSaldo}
      />
      <Pressable onPress={alVerTodo} accessibilityRole="button" testID="cuenta-tu-gerente-ver">
        <Text style={{ color: PETROLEO, fontWeight: '700', textAlign: 'center', padding: 6 }}>
          {t.verTodo} ›
        </Text>
      </Pressable>
    </View>
  );
}

function FilaCopiar({
  etiqueta,
  valor,
  idioma,
  alCopiar,
  testID,
}: {
  etiqueta: string;
  valor: string;
  idioma: Idioma;
  alCopiar: (v: string) => void;
  testID: string;
}) {
  const t = enIdioma(TEXTOS_TU_GERENTE, idioma);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: '#666B73', fontSize: 12 }}>{etiqueta}</Text>
        <Text style={{ color: C.secundario, fontWeight: '700' }}>{valor}</Text>
      </View>
      <Pressable
        onPress={() => {
          void Clipboard.setStringAsync(valor).then(() => alCopiar(valor));
        }}
        accessibilityRole="button"
        testID={testID}
        style={{
          borderWidth: 1,
          borderColor: PETROLEO,
          borderRadius: 10,
          paddingHorizontal: 14,
          paddingVertical: 8,
        }}
      >
        <Text style={{ color: PETROLEO, fontWeight: '700' }}>{t.copiar}</Text>
      </Pressable>
    </View>
  );
}

/** «Mi equipo»: el Gerente completo, o Soporte Divoox si la zona no tiene Gerente. */
export function TuGerente({
  datos,
  idioma,
  alEscribirSoporte,
  alRecargar,
  alEditar,
  api,
}: {
  /** C-RECARGA-PAGO-MOVIL: con la sesión, «Ya pagué» debajo del pago móvil de su Gerente. */
  api?: Api;
  datos: MiGerente | null;
  idioma: Idioma;
  alEscribirSoporte: () => void;
  alRecargar: () => void;
  /** El propio Gerente: abre «Datos para mi equipo» en su panel. */
  alEditar: () => void;
}) {
  const t = enIdioma(TEXTOS_TU_GERENTE, idioma);
  const [copiado, setCopiado] = useState('');
  useEffect(() => {
    if (!copiado) return;
    const x = setTimeout(() => setCopiado(''), 2500);
    return () => clearTimeout(x);
  }, [copiado]);
  if (!datos) return null;
  const g = datos.gerente;
  if (datos.tipo === 'soporte' || !g)
    return (
      <View style={{ gap: 12 }} testID="tu-gerente-soporte">
        <View style={tarjeta}>
          <Text style={{ color: '#666B73' }}>{t.teAtiende}</Text>
          <Text style={{ fontWeight: '800', fontSize: 18, color: C.secundario }}>{t.soporte}</Text>
          <Text style={{ color: '#666B73' }}>{t.siempre}</Text>
          <Boton texto={t.escribirSoporte} alTocar={alEscribirSoporte} testID="soporte-escribir" />
          <Boton
            texto={t.guias}
            secundario
            alTocar={() => abrirPagina(`https://divoox.com${idioma === 'es' ? '/es' : ''}/docs`)}
            testID="soporte-guias"
          />
        </View>
        <View style={tarjeta}>
          <Text style={{ fontWeight: '800', color: C.secundario }}>{t.tuSaldo}</Text>
          <Text style={{ color: '#666B73' }}>{t.recargaApp}</Text>
          <Boton texto={t.recargar} exito alTocar={alRecargar} testID="soporte-recargar" />
        </View>
      </View>
    );
  const punto =
    g.venta?.lat != null && g.venta.lng != null ? { lat: g.venta.lat, lng: g.venta.lng } : null;
  return (
    <View style={{ gap: 12 }} testID="tu-gerente">
      {g.esUsted ? <Text style={{ color: '#666B73', fontWeight: '700' }}>{t.asiTeVen}</Text> : null}
      <Cabecera
        g={g}
        idioma={idioma}
        subtitulo={
          g.cargo === 'operaciones'
            ? t.gerenteOperacionesDe(g.conductores)
            : t.gerenteDe(g.conductores)
        }
      />
      {g.grupoUrl ? (
        <Boton
          texto={t.grupo}
          exito
          icono="logo-whatsapp"
          alTocar={() => void Linking.openURL(g.grupoUrl ?? '')}
          testID="gerente-grupo"
        />
      ) : null}
      {g.venta ? (
        <View style={tarjeta} testID="gerente-donde">
          <Text style={{ fontWeight: '800', color: C.secundario }}>{t.donde}</Text>
          <Text style={{ color: C.secundario }}>{g.venta.direccion}</Text>
          {g.venta.horario ? <Text style={{ color: '#666B73' }}>{g.venta.horario}</Text> : null}
          {punto ? (
            <View style={{ borderRadius: 12, overflow: 'hidden' }}>
              <Mapa
                yo={null}
                restaurante={punto}
                alto={150}
                vistaPrevia
                etiquetas={{ yo: '', restaurante: t.puntoVenta, casa: '' }}
              />
            </View>
          ) : null}
          <Boton
            texto={t.comoLlegar}
            secundario
            icono="navigate-outline"
            alTocar={() =>
              comoLlegar(
                { lat: punto?.lat ?? null, lng: punto?.lng ?? null, direccion: g.venta?.direccion },
                idioma,
              )
            }
            testID="gerente-como-llegar"
          />
        </View>
      ) : null}
      {g.pagoMovil ? (
        <View style={tarjeta} testID="gerente-pago-movil">
          <Text style={{ fontWeight: '800', color: C.secundario }}>{t.pagoMovil}</Text>
          <FilaCopiar
            etiqueta={t.banco}
            valor={
              g.pagoMovil.bancoNombre
                ? `${g.pagoMovil.bancoNombre} (${g.pagoMovil.banco})`
                : g.pagoMovil.banco
            }
            idioma={idioma}
            alCopiar={(v) => setCopiado(v)}
            testID="copiar-banco"
          />
          {g.pagoMovil.telefono ? (
            <FilaCopiar
              etiqueta={t.telefono}
              valor={g.pagoMovil.telefono}
              idioma={idioma}
              alCopiar={(v) => setCopiado(v)}
              testID="copiar-telefono"
            />
          ) : null}
          {g.pagoMovil.documento ? (
            <FilaCopiar
              etiqueta={t.documento}
              valor={g.pagoMovil.documento}
              idioma={idioma}
              alCopiar={(v) => setCopiado(v)}
              testID="copiar-documento"
            />
          ) : null}
          {copiado ? (
            <Text style={{ color: C.exito, fontWeight: '700' }} accessibilityLiveRegion="polite">
              {t.copiado(copiado)}
            </Text>
          ) : null}
        </View>
      ) : null}
      {/* C-PAGO-MOVIL-QUIEN-ATIENDE: sin pago móvil a la vista, la misma pieza dice el motivo. */}
      {api && muestraRecarga(g, Boolean(api)) ? (
        <RecargaPagoMovil api={api} idioma={idioma} />
      ) : null}
      {g.pagoMovil ? null : g.formasPago.length ? (
        <View style={tarjeta} testID="gerente-formas-pago">
          <Text style={{ fontWeight: '800', color: C.secundario }}>{t.comoPagar}</Text>
          <Text style={{ color: C.secundario }}>
            {g.formasPago.map((f) => new Map(Object.entries(t.formas)).get(f) ?? f).join(' · ')}
          </Text>
          <Text style={{ color: '#666B73' }}>{t.enPersona}</Text>
        </View>
      ) : null}
      <Text style={{ color: C.secundario, fontWeight: '700' }}>{t.recarga}</Text>
      {g.whatsappUrl && !g.esUsted ? (
        <Boton
          texto={t.escribirle}
          secundario
          icono="logo-whatsapp"
          alTocar={() => void Linking.openURL(whatsappConSaludo(g.whatsappUrl ?? '', idioma))}
          testID="gerente-escribirle"
        />
      ) : null}
      {g.esUsted ? (
        <Boton texto={t.editar} alTocar={alEditar} testID="gerente-editar-datos" />
      ) : null}
    </View>
  );
}
