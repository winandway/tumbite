import { Pressable, Switch, View } from 'react-native';
import {
  type Idioma,
  type MontoEnMano as MontoEnManoTipo,
  enManoCon,
  formatearMonto,
  partesEnMano,
  rangoParteDividida,
  textoLocal,
} from '@tumbite/compartido';
import { C, COLOR, Icono, Text } from '@tumbite/movil';

/**
 * C-PAGO-DIVIDIDO (30 nov 2026, orden de Richard): las piezas del pago dividido que comparten el
 * carrito de comida y las demás pantallas que pagan en mano. La cuenta es la del servidor:
 * primero el Saldo Divoox hasta donde alcance (`cuentaSaldoEnMano`), y el resto todo en efectivo,
 * todo por Pago Móvil o dividido (`partesEnMano`, con el rango de `rangoParteDividida`).
 */
export const TEXTOS_PAGO_DIVIDIDO = {
  es: {
    saldo: 'Saldo Divoox',
    disponible: (m: string) => `Disponible: ${m}`,
    usar: 'Usar mi Saldo Divoox',
    usas: (m: string) => `Usas ${m} de tu saldo`,
    todo: 'Lo pagas todo con tu saldo. No pagas nada en mano.',
    queda: 'Te queda por pagar en mano',
    dividido: 'Pago Móvil + Efectivo',
    ayudaDividido: 'Una parte por Pago Móvil y el resto en efectivo.',
    cuanto: '¿Cuánto mandas por Pago Móvil?',
    menos: 'Un dólar menos por Pago Móvil',
    mas: 'Un dólar más por Pago Móvil',
    porPagoMovil: 'Por Pago Móvil',
    enEfectivo: 'En efectivo',
  },
  en: {
    saldo: 'Divoox Balance',
    disponible: (m: string) => `Available: ${m}`,
    usar: 'Use my Divoox Balance',
    usas: (m: string) => `You use ${m} of your balance`,
    todo: 'You pay it all with your balance. Nothing to pay in person.',
    queda: 'Left to pay in person',
    dividido: 'Pago Móvil + Cash',
    ayudaDividido: 'Part by Pago Móvil and the rest in cash.',
    cuanto: 'How much will you send by Pago Móvil?',
    menos: 'One dollar less by Pago Móvil',
    mas: 'One dollar more by Pago Móvil',
    porPagoMovil: 'By Pago Móvil',
    enEfectivo: 'In cash',
  },
} as const;

/** Lo que cubre el saldo y lo que queda en mano (la misma regla del servidor). */
export function cuentaSaldoEnMano(enMano: number, disponible: number, usar: boolean) {
  const total = Math.max(0, Math.floor(enMano));
  const saldo = usar ? Math.min(total, Math.max(0, Math.floor(disponible))) : 0;
  return { saldo, resto: total - saldo, cubreTodo: saldo > 0 && saldo === total };
}

/** El plan dividido: la parte elegida ajustada al rango (sin elegir, la mitad redondeada a 1 $). */
export function planParteDividida(resto: number, elegida: number | null) {
  const rango = rangoParteDividida(resto);
  if (!rango) return null;
  const mitad = Math.max(rango.min, Math.min(rango.max, Math.round(resto / 2 / 100) * 100));
  const parte = Math.max(rango.min, Math.min(rango.max, elegida ?? mitad));
  return {
    rango,
    parte,
    partes: partesEnMano({ enMano: resto, metodo: 'pago_movil', pagoMovilParte: parte }),
  };
}

/** La tarjeta del Saldo Divoox con su interruptor y lo que cubre. */
export function TarjetaSaldoDivoox({
  idioma,
  moneda,
  disponible,
  usar,
  cambiar,
  cuenta,
  base,
}: {
  idioma: Idioma;
  moneda: string;
  disponible: number;
  usar: boolean;
  cambiar: (v: boolean) => void;
  cuenta: ReturnType<typeof cuentaSaldoEnMano>;
  /** El monto en mano con su tasa fijada (para decir los bolívares de cada cifra). */
  base: MontoEnManoTipo | null;
}) {
  const t = idioma === 'en' ? TEXTOS_PAGO_DIVIDIDO.en : TEXTOS_PAGO_DIVIDIDO.es;
  const i = idioma === 'en' ? 'en' : 'es';
  const dinero = (c: number) => formatearMonto(c, moneda, idioma);
  const bs = (c: number) => {
    const m = enManoCon(base, c);
    return m?.local ? ` · ${textoLocal(m.local, i)}` : '';
  };
  return (
    <View
      testID="pago-saldo-divoox"
      style={{
        borderWidth: usar && cuenta.saldo > 0 ? 2 : 1,
        borderColor: usar && cuenta.saldo > 0 ? C.secundario : COLOR.borde,
        borderRadius: 16,
        padding: 14,
        gap: 8,
        marginBottom: 12,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Icono nombre="wallet-outline" tamano={24} color={C.secundario} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '700', fontSize: 16, color: C.secundario }}>{t.saldo}</Text>
          <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>
            {t.disponible(dinero(disponible))}
          </Text>
        </View>
        <Switch
          value={usar && disponible > 0}
          disabled={disponible <= 0}
          onValueChange={cambiar}
          accessibilityLabel={t.usar}
          trackColor={{ true: C.exito, false: '#D6D8DC' }}
          testID="pago-saldo-divoox-usar"
        />
      </View>
      {usar && cuenta.saldo > 0 ? (
        <View style={{ gap: 2 }} testID="pago-saldo-divoox-desglose">
          <Text style={{ color: C.exito, fontWeight: '700' }}>{t.usas(dinero(cuenta.saldo))}</Text>
          {cuenta.cubreTodo ? (
            <Text style={{ color: C.exito }}>{t.todo}</Text>
          ) : (
            <Text style={{ color: C.secundario }}>
              {t.queda}: <Text style={{ fontWeight: '700' }}>{dinero(cuenta.resto)}</Text>
              {bs(cuenta.resto)}
            </Text>
          )}
        </View>
      ) : null}
    </View>
  );
}

/** La opción «Pago Móvil + Efectivo» (radio) y, elegida, cuánto va por cada lado. */
export function OpcionDividida({
  idioma,
  moneda,
  elegida,
  elegir,
  plan,
  cambiarParte,
  base,
}: {
  idioma: Idioma;
  moneda: string;
  elegida: boolean;
  elegir: () => void;
  plan: NonNullable<ReturnType<typeof planParteDividida>>;
  cambiarParte: (centavos: number) => void;
  base: MontoEnManoTipo | null;
}) {
  const t = idioma === 'en' ? TEXTOS_PAGO_DIVIDIDO.en : TEXTOS_PAGO_DIVIDIDO.es;
  const i = idioma === 'en' ? 'en' : 'es';
  const dinero = (c: number) => formatearMonto(c, moneda, idioma);
  const bs = (c: number) => {
    const m = enManoCon(base, c);
    return m?.local ? textoLocal(m.local, i) : '';
  };
  const boton = (signo: 'menos' | 'mas') => {
    const apagado = signo === 'menos' ? plan.parte <= plan.rango.min : plan.parte >= plan.rango.max;
    return (
      <Pressable
        onPress={() =>
          cambiarParte(
            signo === 'menos'
              ? Math.max(plan.rango.min, plan.parte - 100)
              : Math.min(plan.rango.max, plan.parte + 100),
          )
        }
        disabled={apagado}
        accessibilityRole="button"
        accessibilityLabel={signo === 'menos' ? t.menos : t.mas}
        testID={`pago-dividido-${signo}`}
        style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          borderWidth: 1,
          borderColor: COLOR.bordeFuerte,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: apagado ? 0.4 : 1,
        }}
      >
        <Icono nombre={signo === 'menos' ? 'remove' : 'add'} tamano={22} color={C.secundario} />
      </Pressable>
    );
  };
  return (
    <View style={{ gap: 8 }}>
      <Pressable
        onPress={elegir}
        accessibilityRole="radio"
        accessibilityState={{ checked: elegida }}
        aria-checked={elegida}
        accessibilityLabel={t.dividido}
        testID="pago-metodo-dividido"
        style={{
          padding: 12,
          borderRadius: 14,
          borderWidth: elegida ? 2 : 1,
          borderColor: elegida ? C.primario : '#D6D8DC',
          backgroundColor: '#fff',
        }}
      >
        <Text style={{ fontWeight: '700', color: elegida ? C.acento : C.secundario }}>
          {t.dividido}
        </Text>
        <Text style={{ color: '#666B73', fontSize: 12, marginTop: 2 }}>{t.ayudaDividido}</Text>
      </Pressable>
      {elegida ? (
        <View
          testID="pago-dividido"
          style={{
            borderWidth: 1,
            borderColor: COLOR.borde,
            borderRadius: 16,
            padding: 14,
            gap: 12,
          }}
        >
          <Text style={{ fontWeight: '700', color: C.secundario }}>{t.cuanto}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {boton('menos')}
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text
                testID="pago-dividido-parte"
                adjustsFontSizeToFit
                numberOfLines={1}
                style={{ fontSize: 26, fontWeight: '700', color: C.secundario }}
              >
                {dinero(plan.partes.pagoMovil)}
              </Text>
              {bs(plan.partes.pagoMovil) ? (
                <Text style={{ color: COLOR.textoSuave, fontSize: 13 }}>
                  {bs(plan.partes.pagoMovil)}
                </Text>
              ) : null}
            </View>
            {boton('mas')}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text style={{ color: COLOR.textoSuave, flexShrink: 1 }}>{t.enEfectivo}</Text>
            <Text style={{ fontWeight: '700' }} testID="pago-dividido-efectivo">
              {dinero(plan.partes.efectivo)}
              {bs(plan.partes.efectivo) ? ` · ${bs(plan.partes.efectivo)}` : ''}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}
