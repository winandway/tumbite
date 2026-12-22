/**
 * C-AGUA-RECARGA (9 dic 2026): los mensajes de la recarga de agua en botellón (Merchant, Driver y
 * cliente), en inglés. Se suman a MENSAJES_EN (candado C-INGLES-PRINCIPAL).
 */
export const MENSAJES_EN_AGUA: [string, string][] = [
  [
    'En la recarga, tus botellones se buscan y se devuelven en la misma dirección: no se puede cambiar. Cancela y pide de nuevo.',
    'For a refill, your jugs are picked up and returned at the same address, so it can’t be changed. Cancel and order again.',
  ],
  [
    'La recarga es a domicilio: tu repartidor busca los botellones vacíos en tu casa.',
    'Refills are delivered: your courier picks up the empty jugs at your door.',
  ],
  [
    'Primero elige «Agua en botellón» como el tipo de tu negocio.',
    'First choose “Bottled water” as your business type.',
  ],
  ['Ese modo todavía no está disponible en tu país.', 'That mode isn’t available in your country.'],
  ['Ese tamaño de botellón no existe.', 'That jug size doesn’t exist.'],
  [
    'Activa al menos un tamaño de botellón con su precio.',
    'Turn on at least one jug size with its price.',
  ],
  [
    'Escribe el precio de cada botellón que tienes activo.',
    'Enter the price of every jug size you have on.',
  ],
  ['Ese pedido no es una recarga de agua.', 'That order isn’t a water refill.'],
  // C-PERMISO-IA-COMERCIO (22 dic 2026): sin el «sí» del comercio, la foto no va a la IA.
  [
    'Para leer la foto necesitamos tu permiso: actualiza Divoox Merchant o dalo en el panel de comercios, en Productos. Si no, escribe los datos a mano.',
    'To read the photo we need your permission: update Divoox Merchant or give it in the business dashboard, under Products. Otherwise, type the details yourself.',
  ],
  [
    'Ya recogiste los botellones vacíos de este pedido.',
    'You already picked up the empty jugs for this order.',
  ],
  [
    'La dirección del cliente no tiene ubicación en el mapa.',
    'The customer’s address has no map location.',
  ],
  [
    'Todavía no estás en la casa del cliente. Acércate y vuelve a tomar la foto.',
    'You’re not at the customer’s door yet. Get closer and take the photo again.',
  ],
  [
    'Todavía no estás en la casa del cliente. Acércate y vuelve a intentar.',
    'You’re not at the customer’s door yet. Get closer and try again.',
  ],
  [
    'Ese código no es el de este pedido. Pídele al cliente el código que sale en su app.',
    'That code isn’t for this order. Ask the customer for the code shown in their app.',
  ],
  [
    'Primero recoge los botellones vacíos en la casa del cliente.',
    'First pick up the empty jugs at the customer’s door.',
  ],
  [
    'Todavía no estás en la recargadora. Acércate y vuelve a intentar.',
    'You’re not at the refill station yet. Get closer and try again.',
  ],
  ['Esta recarga no está para devolver.', 'This refill isn’t set to be returned.'],
  ['Este pedido ya no se puede cerrar.', 'This order can’t be closed anymore.'],
  ['Ese pedido no es de tu comercio.', 'That order isn’t from your store.'],
  [
    'Solo se marca cuando ya tienes los botellones vacíos y todavía no están llenos.',
    'You can only mark this once you have the empty jugs and before they’re full.',
  ],
  [
    'Tus botellones ya van en camino a la recargadora: ya no se puede cancelar. Si hay un problema, repórtalo y te ayudamos.',
    'Your jugs are already on their way to the refill station, so it can’t be canceled. If something’s wrong, report it and we’ll help.',
  ],
  ['El código tiene cuatro números.', 'The code has four digits.'],
  [
    'Todavía no tienes los botellones vacíos de este pedido. Márcalos llenos cuando el repartidor te los entregue.',
    'You don’t have the empty jugs for this order yet. Mark them full once the courier hands them to you.',
  ],
];
