/**
 * Las reglas de la demostración de Camiones en el sitio de pruebas (Gerencia, 27 dic 2026): no le puede sonar
 * a nadie que no sea el teléfono de la prueba. Lo que no se sabe cuenta como «no». Vacío: se puede.
 */

/** Las cuentas del guion: solo el conductor de ejemplo puede tener un teléfono, uno. */
export function motivosParaNoMontar({ smsActivo, propias }) {
  return [
    smsActivo !== false && 'los mensajes de texto de Camiones no están apagados',
    propias?.equipo !== 0 && 'la cuenta del equipo tiene un teléfono o un navegador que sonaría',
    propias?.cliente !== 0 && 'el cliente de ejemplo tiene un teléfono o un navegador que sonaría',
    propias?.celularCliente !== null && 'el cliente de ejemplo tiene un celular en su cuenta',
    ![0, 1].includes(propias?.conductor) &&
      'el conductor de ejemplo tiene más de un teléfono: solo puede estar el de la prueba',
  ].filter(Boolean);
}

/** Los destinatarios de la carga: uno, el conductor de ejemplo, con un solo aparato. */
export function motivosParaNoPublicar(destinatarios, conductorId) {
  if (destinatarios?.length !== 1)
    return [
      `la carga le llegaría a ${destinatarios?.length ?? 'no se sabe cuántas'} cuentas, no a una`,
    ];
  const [uno] = destinatarios;
  return [
    (!conductorId || uno.id !== conductorId) && 'la carga le llegaría a otra cuenta',
    uno.telefonos !== 1 &&
      `el conductor de ejemplo tiene ${uno.telefonos} aparatos: tiene que estar solo el de la prueba`,
  ].filter(Boolean);
}
