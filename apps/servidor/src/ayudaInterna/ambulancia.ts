import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-AMBULANCIA (17 dic 2026, Richard por Gerencia) — todos los países. Ayuda INTERNA (no va a Docs
 * públicos): encender o apagar Ambulancia por zona, revisar los papeles de la ambulancia y leer el
 * registro de solicitudes. La guía pública para el dueño y el cliente va en Docs.
 * Capturas: scripts/recorrido/capturas-ambulancia.mjs.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `ambulancia-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const ambulanciaAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'ambulance-service',
    titulo: 'Ambulancia: encender la zona, revisar los papeles y leer las solicitudes',
    resumen:
      'Ambulancia es un directorio: el dueño sube su ambulancia, el cliente de la zona la ve y le llama, y el precio lo acuerdan ellos. Divoox no cobra ni muestra tarifas.',
    explicacion: [
      'Dónde está: «Países y servicios», tarjeta «Ambulancia por zona». Cada zona tiene su botón «Encender» o «Apagar». Apagarla la quita de la app y de la web al instante; no borra nada.',
      'Aunque la zona esté encendida, el cliente solo ve «Ambulancia» si hay al menos una ambulancia aprobada, disponible y con celular en esa zona. Sin ninguna, no aparece nada: no hay botón vacío.',
      'Cómo se aprueba una ambulancia: el dueño la registra en Divoox Driver como carro con carrocería «Ambulancia», pone su celular y sube la foto del frente, la placa, el permiso sanitario y el seguro. Entra en «Documentos por revisar» como cualquier vehículo. Una ambulancia NUNCA se aprueba sola: una persona del equipo mira el permiso sanitario y el seguro (que sean de ese vehículo y estén vigentes) y aprueba. Sin los dos papeles la base no deja aprobarla.',
      'Una ambulancia nunca queda como vehículo activo del conductor: no recibe pedidos de comida, envíos ni viajes por tenerla registrada.',
      'Qué ve el cliente: el nombre de pila del dueño, el vehículo, su nota y los botones «Llamar» y «Enviar mi ubicación». Arriba va siempre la línea «En emergencias graves llama también al 911/171». No hay precios: los acuerdan por teléfono.',
      'Solicitudes: cuando el cliente toca «Enviar mi ubicación», el dueño recibe un aviso con el celular del cliente y el lugar, y la solicitud queda en el registro de esta misma tarjeta (últimas 200). Cada persona puede mandar hasta cinco por hora.',
      'Si el dueño deja de contestar o hay una queja, suspende la ambulancia desde la ficha del vehículo en Verificaciones: deja de verse en la zona.',
    ],
    capturas: [
      cap(
        'zonas',
        'es',
        'La tarjeta «Ambulancia por zona» de Países y servicios con cada zona apagada y ninguna ambulancia aprobada.',
        'Así nace: todas las zonas apagadas y cero ambulancias aprobadas.',
      ),
      cap(
        'encendida',
        'es',
        'La tarjeta «Ambulancia por zona» con El Vigía encendida y una ambulancia aprobada contada en su fila.',
        'La zona encendida con una ambulancia aprobada: desde aquí el cliente la ve.',
      ),
      cap(
        'solicitudes',
        'es',
        'La tarjeta «Ambulancia por zona» con el registro de solicitudes y una solicitud del cliente con su lugar.',
        'El registro de solicitudes: cuándo, de quién, a qué dueño y el lugar en el mapa.',
      ),
    ],
    preguntas: [
      '¿Cómo enciendo Ambulancia en una zona?',
      '¿Por qué la zona está encendida y el cliente no ve Ambulancia?',
      '¿Dónde veo las solicitudes de ambulancia?',
    ],
    pasos: [
      'Abre «Países y servicios» y baja a «Ambulancia por zona».',
      'Pulsa «Encender» en la zona (por ejemplo El Vigía).',
      'Aprueba al menos una ambulancia en Verificaciones, con su permiso sanitario y su seguro a la vista.',
      'Comprueba en la app del cliente de esa zona que aparece «Ambulancia» con su lista.',
    ],
    nota: 'Para encenderla en El Vigía hace falta una ambulancia aprobada: con el interruptor solo no se muestra.',
  },
  en: {
    id: 'ambulance-service',
    titulo: 'Ambulance: turning on a zone, reviewing papers and reading requests',
    resumen:
      'Ambulance is a directory: the owner uploads their ambulance, customers in the zone see it and call, and they agree on the price. Divoox does not charge or show fares.',
    explicacion: [
      'Where it is: “Countries and services,” the “Ambulance by zone” card. Each zone has its own “Turn on” or “Turn off” button. Turning it off removes it from the app and the web right away; nothing is deleted.',
      'Even with the zone turned on, customers only see “Ambulance” if there is at least one approved, available ambulance with a phone number in that zone. With none, nothing shows: there is no empty button.',
      'How an ambulance is approved: the owner registers it in Divoox Driver as a car with the “Ambulance” body type, adds their phone and uploads the front photo, the plate, the health permit and the insurance. It enters “Documents to review” like any vehicle. An ambulance is NEVER approved automatically: a team member checks that the health permit and insurance belong to that vehicle and are current, then approves. Without both papers the database does not allow approval.',
      'An ambulance never becomes the driver’s active vehicle: registering one does not bring food orders, deliveries or rides.',
      'What the customer sees: the owner’s first name, the vehicle, their note and the “Call” and “Send my location” buttons. The line “In a serious emergency, also call 911/171” is always on top. There are no prices: they agree by phone.',
      'Requests: when the customer taps “Send my location,” the owner gets a notice with the customer’s phone and place, and the request is saved in this same card’s log (last 200). Each person can send up to five per hour.',
      'If the owner stops answering or there is a complaint, suspend the ambulance from the vehicle’s record in Verifications: it stops showing in the zone.',
    ],
    capturas: [
      cap(
        'zonas',
        'en',
        'The “Ambulance by zone” card in Countries and services with every zone turned off and no approved ambulance.',
        'How it starts: every zone off and zero approved ambulances.',
      ),
      cap(
        'encendida',
        'en',
        'The “Ambulance by zone” card with Miami turned on and one approved ambulance counted in its row.',
        'The zone on with one approved ambulance: from here customers can see it.',
      ),
      cap(
        'solicitudes',
        'en',
        'The “Ambulance by zone” card with the request log and one customer request showing its place.',
        'The request log: when, from whom, to which owner and the place on the map.',
      ),
    ],
    preguntas: [
      'How do I turn Ambulance on in a zone?',
      'Why is the zone on but customers do not see Ambulance?',
      'Where do I see ambulance requests?',
    ],
    pasos: [
      'Open “Countries and services” and scroll to “Ambulance by zone.”',
      'Click “Turn on” for the zone (for example Miami).',
      'Approve at least one ambulance in Verifications, with its health permit and insurance in view.',
      'Check in the customer app for that zone that “Ambulance” shows up with its list.',
    ],
    nota: 'To turn it on in a zone you need one approved ambulance: the switch alone shows nothing.',
  },
};
