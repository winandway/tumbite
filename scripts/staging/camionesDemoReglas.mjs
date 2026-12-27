/** Dominios que no pueden existir: un correo ahí no es de una persona. */
const correoDeNadie = (correo) => {
  const c = String(correo ?? '')
    .trim()
    .toLowerCase();
  return ['@ejemplo.com', '.test', '.invalid'].some((f) => c.endsWith(f));
};
/** Sin celular, o de una serie que ninguna compañía da: +58 400 o los 555-01XX de ejemplo. */
const celularDeNadie = (telefono) => {
  const n = String(telefono ?? '').replace(/[\s()-]/g, '');
  return n === '' || /^\+58400\d{7}$/.test(n) || /^\+1\d{3}55501\d{2}$/.test(n);
};

/**
 * Por qué NO se puede publicar una carga de ejemplo en el sitio de pruebas (vacío: se puede). El aviso solo
 * puede llegarle al conductor de ejemplo: ni a otra persona, ni a un teléfono donde alguien tenga abierta otra
 * cuenta de prueba, ni por SMS o WhatsApp. Las propias del guion también se miran: solo el conductor de ejemplo
 * puede tener un teléfono, uno. Lo que no se sabe cuenta como «no». Nunca dice correos ni
 * celulares: solo cuántos.
 */
export function motivosParaNoAvisar({ smsActivo, whatsappActivo, propias, otros }) {
  const correos = otros.filter((o) => !correoDeNadie(o.correo)).length;
  const celulares = otros.filter((o) => !celularDeNadie(o.telefono)).length;
  const abiertos = otros.filter((o) => Number(o.telefonos) !== 0).length;
  return [
    smsActivo !== false && 'los mensajes de texto de Camiones no están apagados',
    whatsappActivo !== false && 'WhatsApp no está apagado',
    correos > 0 && `${correos} conductor(es) con un correo que puede ser de alguien`,
    celulares > 0 &&
      `${celulares} conductor(es) con un celular o WhatsApp que puede ser de alguien`,
    abiertos > 0 && `${abiertos} conductor(es) con un teléfono o un navegador que sonaría`,
    propias?.equipo !== 0 && 'la cuenta del equipo tiene un teléfono o un navegador que sonaría',
    propias?.cliente !== 0 && 'el cliente de ejemplo tiene un teléfono o un navegador que sonaría',
    ![0, 1].includes(propias?.conductor) &&
      'el conductor de ejemplo tiene más de un teléfono: solo puede estar el de la prueba',
  ].filter(Boolean);
}
