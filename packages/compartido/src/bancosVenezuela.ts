/**
 * C-GERENTE-CONTACTO (6 dic 2026) — Venezuela. Los bancos del pago móvil, con su código de cuatro
 * cifras (el que piden las apps de los bancos al hacer un pago móvil). Una sola lista: el panel del
 * Gerente la muestra para elegir y el servidor solo acepta un código de aquí.
 */
export const BANCOS_VENEZUELA = [
  { codigo: '0102', nombre: 'Banco de Venezuela' },
  { codigo: '0104', nombre: 'Venezolano de Crédito' },
  { codigo: '0105', nombre: 'Mercantil' },
  { codigo: '0108', nombre: 'Provincial' },
  { codigo: '0114', nombre: 'Bancaribe' },
  { codigo: '0115', nombre: 'Exterior' },
  { codigo: '0128', nombre: 'Banco Caroní' },
  { codigo: '0134', nombre: 'Banesco' },
  { codigo: '0137', nombre: 'Sofitasa' },
  { codigo: '0138', nombre: 'Banco Plaza' },
  { codigo: '0151', nombre: 'BFC Banco Fondo Común' },
  { codigo: '0156', nombre: '100% Banco' },
  { codigo: '0157', nombre: 'DelSur' },
  { codigo: '0163', nombre: 'Banco del Tesoro' },
  { codigo: '0166', nombre: 'Banco Agrícola de Venezuela' },
  { codigo: '0168', nombre: 'Bancrecer' },
  { codigo: '0169', nombre: 'R4 Banco Microfinanciero' },
  { codigo: '0171', nombre: 'Banco Activo' },
  { codigo: '0172', nombre: 'Bancamiga' },
  { codigo: '0174', nombre: 'Banplus' },
  { codigo: '0175', nombre: 'Banco Digital de los Trabajadores' },
  { codigo: '0177', nombre: 'Banfanb' },
  { codigo: '0191', nombre: 'BNC Banco Nacional de Crédito' },
] as const;

export type BancoVenezuela = (typeof BANCOS_VENEZUELA)[number];

export const bancoVenezuela = (codigo: string | null | undefined) =>
  BANCOS_VENEZUELA.find((b) => b.codigo === codigo) ?? null;

/** Países donde el Gerente cobra por pago móvil (los demás: lo que acepta en persona). */
export const PAISES_PAGO_MOVIL = ['VE'] as const;
export const usaPagoMovil = (pais: string | null | undefined) =>
  (PAISES_PAGO_MOVIL as readonly string[]).includes(String(pais ?? '').toUpperCase());

/**
 * Cédula o RIF de Venezuela: letra (V, E, J, G o P) y de cinco a nueve cifras, con o sin puntos y
 * guiones. Devuelve la forma limpia «V-12345678» (o null si no vale).
 */
export function documentoVenezuela(texto: string | null | undefined): string | null {
  const t = String(texto ?? '')
    .toUpperCase()
    .replace(/[\s.]/g, '');
  // Sin expresiones anidadas: la letra, y después solo cifras (el guion del dígito final del RIF se
  // acepta y se respeta).
  const letra = t.charAt(0);
  if (!'VEJGP'.includes(letra) || !letra) return null;
  const resto = t.slice(1).replace(/^-/, '');
  const partes = resto.split('-');
  if (partes.length > 2 || partes.some((p) => !/^\d+$/.test(p))) return null;
  const [cuerpo = '', digito] = partes;
  if (cuerpo.length < 5 || cuerpo.length > 9 || (digito !== undefined && digito.length !== 1))
    return null;
  return digito ? `${letra}-${cuerpo}-${digito}` : `${letra}-${cuerpo}`;
}

/**
 * El enlace de invitación a un GRUPO de WhatsApp, limpio (sin «?mode=…» ni nada detrás). null si no
 * es un enlace de grupo: un chat (wa.me), otra página o algo mal copiado.
 */
export function normalizarGrupoWhatsapp(texto: string | null | undefined): string | null {
  const t = String(texto ?? '')
    .trim()
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '');
  const m = /^https:\/\/chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9]{20,24})$/.exec(t);
  return m ? `https://chat.whatsapp.com/${m[1]}` : null;
}
