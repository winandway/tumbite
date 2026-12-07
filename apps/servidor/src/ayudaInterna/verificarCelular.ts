import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-CODIGO-LLEGA (6 dic 2026, urgente de Richard por Gerencia) — todos los países. Cómo ayuda el equipo a
 * que la gente confirme su celular cuando el código no le llega: «Verificar por WhatsApp», el enlace
 * de la ficha y del ticket, el filtro «Celular sin verificar» y el envío a todos. Ayuda INTERNA (no va
 * a Docs públicos). Las capturas se toman con la pantalla real y se suben con la ayuda interna.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `verificar-celular-equipo-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const verificarCelularEquipo: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'phone-verification-team',
    titulo: 'Celular sin verificar: «Verificar por WhatsApp», el enlace y el envío a todos',
    resumen:
      'Qué hacer cuando a alguien no le llega el código del celular: la persona puede confirmarlo mandándonos su código por WhatsApp, el equipo le puede mandar el enlace desde su ficha o su ticket, y en Clientes y Conductores está el filtro «Celular sin verificar» con el envío a todos.',
    explicacion: [
      '«Verificar por WhatsApp»: en la pantalla de confirmar el celular (las apps y la web) hay un botón que abre WhatsApp con el mensaje «Mi código Divoox: …» ya escrito, dirigido al número oficial de Divoox. Cuando la persona lo envía desde el MISMO número de su cuenta, su celular queda confirmado y la pantalla avanza sola. El código vence a los 30 minutos y es distinto del que va por SMS.',
      'Lo que nunca pasa: si el mensaje llega desde otro número, o con un código vencido o equivocado, no se confirma nada y la respuesta no dice de quién es la cuenta. Un número que ya confirmó OTRA cuenta del mismo tipo no puede confirmar una segunda, ni por código ni por WhatsApp: se le dice «Este número ya está confirmado en otra cuenta de Divoox. Entra con esa cuenta o escribe a Soporte». El celular sigue siendo obligatorio: esto solo abre otro camino para confirmarlo.',
      '«Mandarle el enlace para verificar»: está en la ficha del cliente y del conductor (junto a su celular) y en el ticket, cuando la cuenta no confirmó su celular. Le manda por WhatsApp la plantilla «divoox_confirmar_cuenta» con un botón que abre la app. Se puede mandar una vez cada 24 horas por persona. Si no sale, el botón dice por qué en palabras.',
      '«Celular sin verificar»: en Clientes y en Conductores, el botón con el número de personas que no han confirmado su celular. Al tocarlo, la lista deja solo a esas personas; «Ver todos» lo quita. No cuenta las cuentas internas o de prueba, la zona de revisión de las tiendas ni a quien pidió la baja.',
      '«Enviar a todos los sin verificar»: manda el enlace poco a poco (por defecto cinco por minuto y 250 al día) y se frena solo si demasiados mensajes no salen o si Meta baja la calidad del número de WhatsApp. Tiene su barra de avance, el registro de los últimos envíos y el botón «Parar». Pide confirmación antes de empezar.',
      'El interruptor: el envío a todos está APAGADO de fábrica y solo se enciende con la orden de Richard, en Configuración («Enviar a todos el enlace para confirmar el celular»). Ahí también están los mensajes por minuto, el tope del día y cuándo se frena. Si se apaga mientras corre, la tanda se para en la siguiente vuelta.',
      'Antes de que salga cualquier enlace, Meta tiene que aprobar como utilidad la plantilla «divoox_confirmar_cuenta» (en español e inglés de Estados Unidos). Si no, sale la vieja «divoox_verificar_celular», solo mientras siga siendo de utilidad: nunca sale como publicidad. Mientras no esté aprobada, el botón de la ficha lo dice y la tanda se frena con ese motivo.',
    ],
    capturas: [
      cap(
        'lista',
        'es',
        'La lista de Clientes con el botón «Celular sin verificar» y su número, y el botón «Enviar a todos los sin verificar» al lado.',
        'El filtro con su número y el envío a todos, arriba de la lista.',
      ),
      cap(
        'ficha',
        'es',
        'La ficha de un cliente con su celular sin verificar y el botón «Mandarle el enlace para verificar» debajo.',
        'En la ficha, el enlace sale junto al celular sin verificar.',
      ),
    ],
    preguntas: [
      '¿Qué hago si a un cliente no le llega el código?',
      '¿Cómo le mando el enlace para que confirme su celular?',
      '¿Cómo veo a los que no han confirmado su celular?',
      '¿Por qué no puedo enviar a todos los sin verificar?',
    ],
    pasos: [
      'A la persona: dile que toque «Verificar por WhatsApp» en la pantalla de confirmar su celular y que envíe el mensaje tal cual, desde el número de su cuenta.',
      'Para mandarle el enlace: abre su ficha (o su ticket) y toca «Mandarle el enlace para verificar».',
      'Para ver a los que faltan: en Clientes o en Conductores, toca «Celular sin verificar».',
      'Para mandar a todos (solo con el interruptor encendido): toca «Enviar a todos los sin verificar», confirma y mira la barra; «Parar» lo detiene.',
    ],
    nota: 'El envío a todos solo se enciende con la orden de Richard.',
  },
  en: {
    id: 'phone-verification-team',
    titulo: 'Phone not verified: “Verify with WhatsApp”, the link and sending to everyone',
    resumen:
      'What to do when someone does not get their phone code: they can confirm it by sending us their code on WhatsApp, the team can send them the link from their profile or their ticket, and Customers and Drivers have the “Phone not verified” filter with sending to everyone.',
    explicacion: [
      '“Verify with WhatsApp”: the confirm-your-phone screen (apps and web) has a button that opens WhatsApp with the message “My Divoox code: …” already typed, addressed to the official Divoox number. When the person sends it from the SAME number on their account, their phone is confirmed and the screen moves on by itself. The code expires after 30 minutes and is different from the text code.',
      'What never happens: if the message comes from another number, or with an expired or wrong code, nothing is confirmed and the reply does not say whose account it is. A number that already confirmed ANOTHER account of the same type cannot confirm a second one, by code or by WhatsApp: they are told “This number is already confirmed on another Divoox account. Sign in with that account or contact Support.” The phone is still required: this only opens another way to confirm it.',
      '“Send them the link to verify”: it is on the customer and driver profile (next to their phone) and on the ticket, when the account has not confirmed its phone. It sends the “divoox_confirmar_cuenta” template on WhatsApp with a button that opens the app. It can be sent once every 24 hours per person. If it does not go out, the button says why in plain words.',
      '“Phone not verified”: in Customers and in Drivers, the button with the number of people who have not confirmed their phone. Tapping it leaves only those people in the list; “See everyone” clears it. It does not count internal or test accounts, the app store review zone or anyone who opted out.',
      '“Send to everyone not verified”: it sends the link a few at a time (five per minute and 250 a day by default) and stops on its own if too many messages fail or if Meta lowers the WhatsApp number’s quality. It has a progress bar, the log of the latest sends and a “Stop” button. It asks for confirmation before starting.',
      'The switch: sending to everyone is OFF by default and is only turned on by Richard’s order, in Configuration (“Send everyone the link to confirm their phone”). The messages per minute, the daily cap and when it stops are there too. If it is turned off while running, the batch stops on the next round.',
      'Before any link goes out, Meta has to approve the “divoox_confirmar_cuenta” template as utility (in Spanish and US English). Otherwise the old “divoox_verificar_celular” goes out, only while it is still utility: it never goes out as marketing. Until it is approved, the profile button says so and the batch stops with that reason.',
    ],
    capturas: [
      cap(
        'lista',
        'en',
        'The Customers list with the “Phone not verified” button and its count, and the “Send to everyone not verified” button next to it.',
        'The filter with its count and sending to everyone, above the list.',
      ),
      cap(
        'ficha',
        'en',
        'A customer profile with an unverified phone and the “Send them the link to verify” button below it.',
        'On the profile, the link shows next to the unverified phone.',
      ),
    ],
    preguntas: [
      'What do I do if a customer does not get the code?',
      'How do I send them the link to confirm their phone?',
      'How do I see who has not confirmed their phone?',
      'Why can’t I send to everyone not verified?',
    ],
    pasos: [
      'To the person: tell them to tap “Verify with WhatsApp” on the confirm-your-phone screen and send the message as is, from their account’s number.',
      'To send them the link: open their profile (or their ticket) and tap “Send them the link to verify.”',
      'To see who is missing: in Customers or in Drivers, tap “Phone not verified.”',
      'To send to everyone (only with the switch on): tap “Send to everyone not verified,” confirm and watch the bar; “Stop” halts it.',
    ],
    nota: 'Sending to everyone is only turned on by Richard’s order.',
  },
};
