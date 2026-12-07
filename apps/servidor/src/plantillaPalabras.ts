/**
 * C-PLANTILLA-UTILITY (6 dic 2026, orden de Richard): las palabras que NUNCA van en una plantilla de
 * WhatsApp UTILITY o AUTHENTICATION. Meta pasó a marketing «verificar celular» y otras seis por tono
 * promocional; como marketing cuestan más, tienen tope por persona, no se entregan en Estados Unidos y
 * la persona las puede silenciar. Cada plantilla habla solo de algo que la persona hizo o tiene en
 * curso: su cuenta, su viaje, su pago, su turno o su documento. El regalo de bienvenida y la tarjeta
 * regalo se anuncian SOLO dentro de la app y en las campañas pagadas.
 *
 * Este archivo no importa nada: lo leen el servidor, las pruebas y los guiones de scripts/whatsapp.
 */
export const PALABRAS_PROHIBIDAS: readonly { palabra: string; patron: RegExp }[] = [
  // Español
  { palabra: 'regalo', patron: /\bregal(o|os|ar|amos)\b/i },
  { palabra: 'gratis / gratuito', patron: /\bgratis\b|\bgratuit[oa]s?\b/i },
  { palabra: 'bono / bonificación', patron: /\bbono(s)?\b|\bbonificaci[oó]n/i },
  { palabra: 'bienvenida con monto', patron: /bienvenida[^.]{0,40}(\d|\$|usd|bs)/i },
  { palabra: 'tarjeta regalo / saldo de regalo', patron: /tarjeta(s)? regalo|saldo de regalo/i },
  { palabra: 'promo / promoción', patron: /\bpromo(s|ci[oó]n|ciones)?\b/i },
  { palabra: 'oferta', patron: /\bofertas?\b/i },
  { palabra: 'descuento', patron: /\bdescuentos?\b/i },
  { palabra: 'aprovecha', patron: /\baprovech/i },
  { palabra: 'no te lo pierdas', patron: /no te lo pierdas/i },
  { palabra: 'últimos días', patron: /[uú]ltimos d[ií]as/i },
  { palabra: 'campaña', patron: /\bcampa[ñn]as?\b/i },
  // Montos de regalo
  { palabra: '$5 / 5 USD', patron: /\$\s?5\b|\b5\s?usd\b/i },
  // Inglés
  { palabra: 'gift', patron: /\bgifts?\b/i },
  { palabra: 'free', patron: /\bfree\b/i },
  { palabra: 'bonus', patron: /\bbonus(es)?\b/i },
  { palabra: 'welcome with amount', patron: /welcome[^.]{0,40}(\d|\$|usd)/i },
  { palabra: 'promo / promotion', patron: /\bpromo(s|tion|tions)?\b/i },
  { palabra: 'offer', patron: /\boffers?\b/i },
  { palabra: 'discount', patron: /\bdiscounts?\b/i },
  { palabra: "don't miss", patron: /don.?t miss/i },
  { palabra: 'last days', patron: /last days/i },
  { palabra: 'campaign', patron: /\bcampaigns?\b/i },
  // Emojis de oferta
  { palabra: 'emoji de oferta', patron: /🎁|🔥|💸|🎉/u },
];

/** Las palabras prohibidas que trae un texto (vacío = se puede mandar como UTILITY). */
export function palabrasProhibidasEn(texto: string): string[] {
  return PALABRAS_PROHIBIDAS.filter((p) => p.patron.test(texto)).map((p) => p.palabra);
}
