/** Dominios que no pueden existir: un correo ahí no es de una persona. */
const deNadie = (correo) => {
  const c = String(correo ?? '')
    .trim()
    .toLowerCase();
  return ['@ejemplo.com', '.test', '.invalid'].some((f) => c.endsWith(f));
};

/**
 * Por qué NO se puede publicar una carga de ejemplo en el sitio de pruebas (vacío: se puede). El aviso solo
 * puede llegarle al conductor de ejemplo: ni a otra persona, ni a un teléfono donde alguien tenga abierta otra
 * cuenta de prueba, ni por mensaje de texto. Nunca dice correos: solo cuántos.
 */
export function motivosParaNoAvisar({ smsActivo, otros }) {
  const personas = otros.filter((o) => !deNadie(o.correo)).length;
  const telefonos = otros.filter((o) => Number(o.telefonos) > 0).length;
  return [
    smsActivo !== false && 'los mensajes de texto de Camiones no están apagados',
    personas > 0 && `${personas} conductor(es) con un correo que puede ser de alguien`,
    telefonos > 0 && `${telefonos} conductor(es) con un teléfono que sonaría`,
  ].filter(Boolean);
}
