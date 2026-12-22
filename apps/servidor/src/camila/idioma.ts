/**
 * C-CAMILA-IDIOMA-DEL-MENSAJE (30 nov 2026, caso de Richard: le escribió a Camila en español desde la
 * página en inglés y le contestó en inglés). Camila contesta en el idioma del MENSAJE, no en el de la
 * página ni en el que quedó guardado. Si el mensaje no lo deja claro («ok», «Divoox», un número),
 * sigue en el idioma que venía usando.
 */
const ES = [
  'hola',
  'que',
  'qué',
  'como',
  'cómo',
  'para',
  'por',
  'una',
  'uno',
  'los',
  'las',
  'con',
  'mi',
  'el',
  'la',
  'de',
  'es',
  'en',
  'y',
  'quiero',
  'puedo',
  'tengo',
  'tienen',
  'tiene',
  'donde',
  'dónde',
  'cuanto',
  'cuánto',
  'gracias',
  'buenas',
  'buenos',
  'dias',
  'días',
  'pedir',
  'viaje',
  'necesito',
  'ayuda',
  'cual',
  'cuál',
  'hay',
  'me',
  'no',
  'si',
  'sí',
  'pero',
  'cuenta',
  'registro',
  'registrarme',
];
const EN = [
  'the',
  'and',
  'how',
  'my',
  'is',
  'you',
  'what',
  'hello',
  'hi',
  'please',
  'do',
  'can',
  'i',
  'where',
  'want',
  'your',
  'thanks',
  'thank',
  'does',
  'have',
  'need',
  'help',
  'is',
  'are',
  'it',
  'to',
  'of',
  'with',
  'order',
  'ride',
  'sign',
  'up',
  'account',
  'why',
  'when',
  'which',
  'there',
  'get',
];

export function idiomaDelMensaje(texto: string): 'es' | 'en' | 'zh' | null {
  if (esChino(texto)) return 'zh';
  const t = texto.toLowerCase();
  if (/[ñ¿¡]|[áéíóú]/.test(t)) return 'es';
  const palabras = t.split(/[^a-z]+/).filter(Boolean);
  const es = palabras.filter((p) => ES.includes(p)).length;
  const en = palabras.filter((p) => EN.includes(p)).length;
  if (es === en) return null;
  return es > en ? 'es' : 'en';
}

/**
 * C-CAMILA-CHINO (22 dic 2026, Gerencia por orden de Richard: la importadora Somos China escribe en
 * chino, inglés o español). Un mensaje es chino si lo escribe sobre todo en caracteres chinos: al menos
 * dos, y no menos que la mitad de las palabras con letras latinas (un «Divoox Flex» suelto no lo cambia).
 */
export function esChino(texto: string): boolean {
  const han = (texto.match(/[\u3400-\u4dbf\u4e00-\u9fff]/g) ?? []).length;
  if (han < 2) return false;
  const latinas = texto.split(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]+/).filter((p) => p.length > 1).length;
  return han * 2 >= latinas;
}
