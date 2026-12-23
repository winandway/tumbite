import { BANCOS_VENEZUELA } from './bancosVenezuela';
import { equivalenteLocal } from './tasaReferencia';
export type Lectura = {
  referencia?: string;
  banco?: string;
  moneda?: 'VES' | 'USD';
  centavos?: number;
};
const normal = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
const unico = (s: Set<string>) => (s.size === 1 ? [...s][0] : undefined);
// Solo valores con etiqueta. No adivinar dígitos, bancos de destino ni separadores ambiguos.
export function extraerComprobante(texto: string): Lectura {
  const refs = new Set<string>(),
    bancos = new Set<string>(),
    montos = new Set<string>();
  const lineas = normal(texto.slice(0, 8000))
    .split(/\r?\n/)
    .map((l) => l.trim().slice(0, 180))
    .filter(Boolean);
  for (const [i, l] of lineas.entries()) {
    const etiqueta = l.replace(/^(?:NUMERO DE |N[°ºO.]? )/, '');
    const linea =
      /^(?:REF|REFERENCIA|REFERENCIA BANCARIA|CONFIRMACION|OPERACION|CONFIRMATION NUMBER|REFERENCE|MONTO|AMOUNT|BANCO ORIGEN|BANCO DE ORIGEN)\s*[:#.]?$/.test(
        etiqueta,
      )
        ? etiqueta + ' ' + (lineas[i + 1] ?? '')
        : etiqueta;
    const ref =
      /^(?:REFERENCIA|REFERENCIA BANCARIA|REFERENCIA DE PAGO|REF|CONFIRMACION|OPERACION|CONFIRMATION NUMBER|CONFIRMATION|REFERENCE NUMBER|REFERENCE)[\s.:#-]+([A-Z0-9-]{4,40})$/.exec(
        linea,
      )?.[1];
    if (ref && /\d{4}/.test(ref)) refs.add(ref);
    const origen =
      /^(?:BANCO (?:DE )?(?:ORIGEN|EMISOR)|SENDING BANK|ORIGIN BANK)[\s:#-]+(.+)$/.exec(linea)?.[1];
    if (origen)
      for (const b of BANCOS_VENEZUELA) {
        const nombre = normal(b.nombre);
        if (
          origen === b.codigo ||
          origen === nombre ||
          origen === b.codigo + ' - ' + nombre ||
          origen === b.codigo + ' ' + nombre
        )
          bancos.add(b.codigo);
      }
    const importe = linea.replace(
      /^(?:MONTO PAGADO|MONTO TRANSFERIDO|MONTO|AMOUNT|TOTAL|IMPORTE)[\s:=]*/,
      '',
    );
    const m = /^(BS\.?S?\.?|VES|USD|US\$|\$)\s*([0-9.,]{1,22})$/.exec(importe);
    if (!m?.[1] || !m[2]) continue;
    const n = m[2];
    if (!/^\d{1,10}$/.test(n)) {
      const decimal = n.at(-3);
      if ((decimal !== ',' && decimal !== '.') || !/^\d{2}$/.test(n.slice(-2))) continue;
      const partes = n.slice(0, -3).split(decimal === ',' ? '.' : ',');
      const primera = partes.shift() ?? '';
      if (
        !/^\d{1,10}$/.test(primera) ||
        (partes.length && primera.length > 3) ||
        partes.some((g) => !/^\d{3}$/.test(g))
      )
        continue;
    }
    const cents = Number(n.replace(/[.,]/g, '')) * (/[.,]/.test(n) ? 1 : 100);
    if (Number.isSafeInteger(cents) && cents > 0)
      montos.add((/^(BS|VES)/.test(m[1]) ? 'VES' : 'USD') + cents);
  }
  const v = unico(montos);
  return {
    referencia: unico(refs),
    banco: unico(bancos),
    ...(v
      ? {
          moneda: v.startsWith('VES') ? ('VES' as const) : ('USD' as const),
          centavos: Number(v.slice(3)),
        }
      : {}),
  };
}
export function montoDeRecarga(d: Lectura, moneda: string, tasa?: number) {
  if (!d.centavos || moneda !== d.moneda) return '';
  if (moneda === 'USD') return (d.centavos / 100).toFixed(2);
  if (!tasa || !Number.isFinite(tasa) || tasa < 1) return '';
  const usd = Math.round(d.centavos / tasa);
  return equivalenteLocal(usd, tasa) === d.centavos ? (usd / 100).toFixed(2) : '';
}
export function avisoLectura(d: Lectura, en: boolean, moneda: string, esperado?: number | null) {
  const mensaje = en
    ? 'Review the suggested details before sending.'
    : 'Revisa los datos sugeridos antes de enviar.';
  if (d.centavos && (d.moneda !== moneda || (esperado && d.centavos !== esperado)))
    return en
      ? 'The amount or currency on the receipt differs. Check it before sending.'
      : 'El monto o la moneda de la captura no coincide. Verifica antes de enviar.';
  if (!d.referencia && !d.banco && !d.centavos)
    return en
      ? 'Could not read this image. Enter the details manually.'
      : 'No pudimos leer la captura. Completa los datos a mano.';
  const monto = d.centavos
    ? (d.moneda === 'VES' ? 'Bs ' : 'USD ') +
      (d.centavos / 100).toLocaleString(en ? 'en-US' : 'es-VE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }) +
      ' · '
    : '';
  return monto + mensaje;
}
