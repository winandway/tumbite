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

/** Dominios que no existen: los mismos que el servidor omite (`esCorreoDePrueba`, correo.ts). */
const TERMINACIONES = ['.test', '.invalid', '.example', '.localhost'];
const DOMINIOS = ['example.com', 'example.net', 'example.org', 'ejemplo.com'];
const correoImposible = (correo) => {
  const dominio = String(correo).trim().toLowerCase().split('@').pop();
  // El de una cuenta de negocio parece imposible, pero el servidor se lo manda a su dueño real.
  if (dominio === 'negocio.divoox.invalid') return false;
  return (
    TERMINACIONES.some((t) => dominio.endsWith(t)) ||
    DOMINIOS.some((d) => dominio === d || dominio.endsWith(`.${d}`))
  );
};

/**
 * Una carga para TODOS (C-PRUEBAS-SOLO-AUTORIZADOS): le llega a otros camiones, así que solo sale si el sitio
 * filtra y nada de ellos puede sonar. El correo no pasa por ese filtro: los suyos tienen que ser imposibles.
 *   filtro   lo que dice la salud del sitio; lista, las huellas autorizadas que se leyeron de la base
 *   camiones cada conductor que podría recibirla: { id, correo (null: sin confirmar), aparatos, autorizados }
 */
export function motivosParaNoPublicarATodos({ filtro, lista, camiones, conductorId }) {
  if (filtro?.filtra !== true || filtro.lista !== 'ok')
    return ['el sitio de pruebas no dice que solo avisa a teléfonos autorizados'];
  if (!Array.isArray(lista) || lista.length !== filtro.destinos)
    return ['la lista de teléfonos autorizados no se pudo leer entera'];
  if (!Array.isArray(camiones)) return ['no se sabe a quién le llegaría'];
  const mio = camiones.find((c) => c.id === conductorId);
  const otros = camiones.filter((c) => c.id !== conductorId);
  const suenan = otros.filter((c) => c.autorizados !== 0).length;
  const conCorreo = otros.filter((c) => c.correo && !correoImposible(c.correo)).length;
  const sinFiltro = (filtro.sinFiltro ?? ['no se sabe']).filter((c) => c !== 'correo');
  return [
    sinFiltro.length > 0 && `el sitio no filtra: ${sinFiltro.join(', ')}`,
    !mio && 'el conductor de ejemplo no la recibiría',
    mio &&
      (mio.aparatos !== 1 || mio.autorizados !== 1) &&
      'el conductor de ejemplo tiene que tener un solo aparato, y autorizado',
    !otros.length && 'no hay más camiones: no se mediría el reparto entre varios',
    suenan > 0 && `le sonaría a ${suenan} cuenta(s) más, con un teléfono autorizado`,
    conCorreo > 0 &&
      `le llegaría un correo a ${conCorreo} cuenta(s) con un correo que puede ser real`,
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
