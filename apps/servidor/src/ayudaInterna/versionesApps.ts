import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-AVISO-ACTUALIZAR (6 dic 2026) — todos los países. «Versiones de las apps» en Configuración: la
 * última versión aprobada en la tienda y la mínima que sirve, el aviso «Actualizar» en las apps y el
 * aviso al celular. Ayuda INTERNA (no va a Docs públicos).
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `versiones-apps-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const versionesApps: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'app-versions-update-notice',
    titulo: 'Versiones de las apps y el aviso de actualizar',
    resumen:
      'Cuando la tienda aprueba una versión de Divoox, Divoox Driver o Divoox Merchant, se pone aquí su número. Quien tiene una más vieja ve «Actualizar» al abrir la app y recibe un aviso en el celular, una sola vez por versión.',
    explicacion: [
      'Dónde está: Configuración, tarjeta «Versiones de las apps». Hay una fila por app: Divoox (clientes), Divoox Driver (conductores) y Divoox Merchant (comercios). Cada una tiene dos casillas: «Última aprobada en la tienda» y «Mínima que sigue sirviendo», que es opcional.',
      'Cuándo se toca: solo cuando Google Play (o el App Store) APRUEBA la versión, no cuando se sube. La versión de cada compilación se ve abajo del menú de la app y en la consola de la tienda, con tres números, como 0.1.52. Si se pone antes de que la tienda la apruebe, la gente toca «Actualizar» y la tienda todavía no tiene nada nuevo.',
      'Qué pasa con la «Última»: al abrir la app (o al volver a ella), quien tiene una versión más vieja ve una tarjeta arriba: «Hay una versión nueva de Divoox Driver. Actualiza para recibir lo último», con el botón «Actualizar», que abre la ficha de la tienda. Se puede cerrar con «Ahora no». En Divoox y Merchant no vuelve a salir para esa misma versión; en Driver vuelve la próxima vez que abra la app, porque la tarjeta se queda mientras haya versión nueva. Además, en los minutos siguientes, cada teléfono con una versión más vieja recibe ese mismo aviso en el celular, en su idioma, una sola vez por versión.',
      'Qué pasa con la «Mínima»: quien tiene una versión más vieja que la mínima ve una pantalla completa que NO se puede cerrar: «Actualiza Divoox Driver para seguir», con el botón «Actualizar». Úsala solo cuando una versión vieja ya no funciona bien (por ejemplo, cuando cambió algo del servidor que la versión vieja no entiende). La mínima nunca puede ser más nueva que la última: el panel no lo deja guardar.',
      'A un conductor que está trabajando nunca se le corta: la mínima normal (de rutina) se le exige solo al ir a conectarse. Volver en el mismo turno no cuenta: si se desconectó hace menos de media hora, o lo desconectó el sistema hace menos de cuatro horas, entra sin actualizar. Tampoco se le pide nada mientras cobra y califica un viaje que acaba de terminar. Si ya está conectado, o lleva un viaje, un pedido o una oferta, sigue recibiendo todo y solo ve la tarjeta de arriba del Inicio, con el día desde el que la necesitará. En esa tarjeta, «Actualizar» baja la versión nueva dentro de la app mientras sigue trabajando, y la instala cuando no lleva nada. Si Google Play no puede bajarla ahí (o es un iPhone), abre la tienda.',
      'Desde cuándo obliga en Driver: la mínima normal empieza a pedirse de madrugada, entre las 3 y las 5 a. m. de la ciudad de cada conductor, aunque la guardes al mediodía. Hasta entonces entra con la versión que tiene. Después sigue pidiéndose a cualquier hora. A esa hora hay menos viajes y el teléfono suele estar en casa, con wifi. La crítica no espera. Divoox, Divoox Merchant y el iPhone siguen como siempre: obliga al guardar.',
      'Lo nuevo de cada versión: la tarjeta de Driver dice qué mejora y deja «Actualizar ahora» o «Esperar al wifi». Después de actualizar sale una sola vez «Lo nuevo en tu app», con tres mejoras como mucho; también queda en «Avisos», y el Gerente de Zona la ve en el Inicio de su panel, lista para copiar a su grupo. No se manda ninguna notificación por esto. El texto y el orden de las mejoras los pone el equipo de desarrollo con cada versión.',
      'La casilla «Crítica» (solo Divoox Driver, solo a mano; el sistema nunca la marca): quien esté por debajo de esa mínima deja de recibir ofertas nuevas aunque esté conectado, y no puede conectarse. Tampoco se le puede asignar una ruta nueva de Flex. Si lleva un viaje o un pedido, lo termina hasta el cobro. Es para una versión que hace daño, como un cobro mal hecho o un problema de seguridad. La casilla sale siempre desmarcada, y marcarla pide confirmar. Guardar otra mínima no quita la crítica puesta; dejar la mínima vacía o más baja sí, y el panel lo pregunta antes. La fila dice qué crítica está vigente, y «Quitar la marca de crítica» les devuelve las ofertas sin cambiar ninguna versión.',
      'A cuántos toca, antes de guardar: cada fila muestra cuántos teléfonos usados en las últimas 24 horas hay en cada versión y, en Driver, cuántos conductores conectados quedan por debajo de la mínima que escribiste. Al guardar una mínima, el panel pide confirmar con ese número a la vista. La noche del 25 de diciembre de 2026, una mínima dejó sin ofertas a 21 de 22 conductores conectados: por eso existen este número y esta confirmación.',
      'El instalador directo: los teléfonos que instalaron Driver o Merchant con el instalador directo (sin Google Play) ven la tarjeta «Pásate a la app de Google Play», que les explica que la desinstalen y la bajen de Google Play. Su cuenta y su saldo se quedan igual. La tarjeta se cierra, pero vuelve a salir la próxima vez que abran la app.',
      'El iPhone: mientras una app no tenga su ficha pública en el App Store, en el iPhone no sale el aviso (no hay a dónde mandarlo). El aviso al celular igual llega.',
      'Puesta a mano y «Volver al automático»: guardar aquí una mínima la hace obligatoria sin aviso ni plazo (en Driver, desde la madrugada de cada ciudad). Mientras una app sigue «puesta a mano», el sistema no avisa con plazo ni sube nada solo, y la fila lo dice. El botón «Volver al automático» le devuelve el mando: en los minutos siguientes avisa a quienes van atrás que la última será necesaria en ocho horas, y la hace obligatoria cuando ya actualizó la mitad. El botón no cambia ningún número. Cuando una versión ya está anunciada, la fila dice desde cuándo será obligatoria.',
      'Quién lo cambia: cualquiera del equipo con permiso de configuración. Quien solo puede ver, ve las casillas apagadas.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'es',
        'La tarjeta «Versiones de las apps» de Configuración con las tres filas (Divoox, Divoox Driver y Divoox Merchant), cada una con «Última aprobada en la tienda», «Mínima que sigue sirviendo» y el botón «Guardar».',
        'Una fila por app: la última aprobada y, si hace falta, la mínima.',
      ),
      cap(
        'guardado',
        'es',
        'La fila de Divoox Driver con la última versión puesta y el mensaje verde «Guardado. Los avisos salen en los próximos minutos».',
        'Al guardar, los avisos salen solos en los próximos minutos.',
      ),
    ],
    preguntas: [
      '¿Cómo aviso a los conductores que hay una versión nueva de Driver?',
      '¿Cómo obligo a actualizar una app vieja?',
      '¿Qué pasa con un conductor conectado cuando sube la mínima?',
      '¿Cuándo se marca «Crítica»?',
      '¿Por qué un conductor no ve el aviso de actualizar?',
      '¿Cómo se pasan a Google Play los que tienen el instalador directo?',
    ],
    pasos: [
      'Espera a que la tienda apruebe la versión y copia su número (tres números, como 0.1.52).',
      'Abre Configuración y baja a «Versiones de las apps».',
      'En la fila de esa app, escribe el número en «Última aprobada en la tienda».',
      'Solo si la versión vieja ya no sirve, escribe en «Mínima que sigue sirviendo» la primera versión que sí funciona.',
      'Toca «Guardar». Los avisos salen solos en los próximos minutos.',
      'Si escribiste una mínima, mira cuántos conductores conectados quedan por debajo y confirma.',
    ],
    nota: 'Nunca pongas una versión que la tienda todavía no aprobó.',
  },
  en: {
    id: 'app-versions-update-notice',
    titulo: 'App versions and the update notice',
    resumen:
      'When the store approves a version of Divoox, Divoox Driver or Divoox Merchant, enter its number here. Anyone on an older version sees “Update” when opening the app and gets a notification on their phone, once per version.',
    explicacion: [
      'Where it is: Settings, the “App versions” card. There is one row per app: Divoox (customers), Divoox Driver (drivers) and Divoox Merchant (merchants). Each has two boxes: “Latest approved in the store” and “Minimum that still works,” which is optional.',
      'When to change it: only when Google Play (or the App Store) APPROVES the version, not when it is uploaded. Each build’s version shows at the bottom of the app menu and in the store console, with three numbers, like 0.1.52. If you enter it before the store approves it, people tap “Update” and the store has nothing new yet.',
      'What “Latest” does: when opening the app (or coming back to it), anyone on an older version sees a card at the top: “A new version of Divoox Driver is available. Update to get the latest,” with an “Update” button that opens the store listing. It can be closed with “Not now.” In Divoox and Merchant it doesn’t come back for that same version; in Driver it comes back the next time the app is opened, because the card stays while there is a new version. Also, within the next few minutes, every phone on an older version gets the same message as a notification, in its language, once per version.',
      'What “Minimum” does: anyone on a version older than the minimum sees a full screen that CANNOT be closed: “Update Divoox Driver to continue,” with an “Update” button. Use it only when an old version no longer works well (for example, when something changed on the server that the old version doesn’t understand). The minimum can never be newer than the latest: the panel won’t save it.',
      'A driver who is working is never cut off: the normal (routine) minimum is asked for only when going online. Coming back in the same shift doesn’t count: if they went offline less than half an hour ago, or the system took them offline less than four hours ago, they get in without updating. Nothing is asked either while they collect payment and rate a trip they just finished. If they are already online, or have a trip, an order or an offer, they keep getting everything and only see the card at the top of Home, with the day from which they will need it. On that card, “Update” downloads the new version inside the app while they keep working, and installs it when they have nothing in progress. If Google Play can’t download it there (or it’s an iPhone), it opens the store.',
      'When it starts for Driver: the normal minimum starts being asked for early in the morning, between 3 and 5 a.m. in each driver’s city, even if you save it at noon. Until then they get in with the version they have. After that it is asked for at any time. At that hour there are fewer trips and phones are usually at home on Wi-Fi. Critical doesn’t wait. Divoox, Divoox Merchant and iPhone stay as always: required as soon as you save.',
      'What’s new in each version: the Driver card says what gets better and offers “Update now” or “Wait for Wi-Fi.” After updating, “What’s new in your app” shows once, with three improvements at most; it also stays in “Alerts,” and the Zone Manager sees it on the Home of their panel, ready to copy to their group. No notification is sent for this. The development team sets the text and order of the improvements with each version.',
      'The “Critical” box (Divoox Driver only, by hand only; the system never marks it): anyone below that minimum stops getting new offers even if they are online, and can’t go online. They can’t be assigned a new Flex route either. If they have a trip or an order, they finish it, payment included. It is for a version that does harm, like a wrong charge or a safety problem. The box always starts unchecked, and checking it asks you to confirm. Saving another minimum doesn’t remove the critical one in effect; leaving the minimum empty or lower does, and the panel asks first. The row says which critical minimum is in effect, and “Remove the critical mark” gives them offers again without changing any version.',
      'Who it affects, before saving: each row shows how many phones used in the last 24 hours are on each version and, for Driver, how many online drivers are below the minimum you typed. When saving a minimum, the panel asks you to confirm with that number in view. On the night of December 25, 2026, a minimum left 21 of 22 online drivers without offers: that is why this number and this confirmation exist.',
      'The direct installer: phones that installed Driver or Merchant with the direct installer (outside Google Play) see the “Switch to the Google Play app” card, which tells them to uninstall it and get it from Google Play. Their account and balance stay the same. The card can be closed, but it shows again the next time they open the app.',
      'iPhone: while an app doesn’t have its public App Store listing, the notice doesn’t show on iPhone (there is nowhere to send people). The phone notification still arrives.',
      'Set by hand and “Back to automatic”: saving a minimum here makes it required with no notice or deadline (for Driver, starting early morning in each city). While an app stays “set by hand”, the system gives no notice with a deadline and raises nothing on its own, and the row says so. The “Back to automatic” button hands control back: within minutes it tells people on older versions that the latest one will be required in eight hours, and makes it required once half have updated. The button changes no number. Once a version is announced, the row says from when it will be required.',
      'Who can change it: anyone on the team with settings permission. People who can only view see the boxes turned off.',
    ],
    capturas: [
      cap(
        'tarjeta',
        'en',
        'The “App versions” card in Settings with three rows (Divoox, Divoox Driver and Divoox Merchant), each with “Latest approved in the store,” “Minimum that still works” and the Save button.',
        'One row per app: the latest approved and, if needed, the minimum.',
      ),
      cap(
        'guardado',
        'en',
        'The Divoox Driver row with the latest version entered and the green message “Saved. Notifications go out in the next few minutes.”',
        'After saving, the notifications go out on their own within minutes.',
      ),
    ],
    preguntas: [
      'How do I tell drivers there is a new version of Driver?',
      'How do I force an old app to update?',
      'What happens to an online driver when the minimum goes up?',
      'When should I mark “Critical”?',
      'Why doesn’t a driver see the update notice?',
      'How do people with the direct installer move to Google Play?',
    ],
    pasos: [
      'Wait for the store to approve the version and copy its number (three numbers, like 0.1.52).',
      'Open Settings and scroll to “App versions.”',
      'In that app’s row, type the number in “Latest approved in the store.”',
      'Only if the old version no longer works, type the first version that does work in “Minimum that still works.”',
      'Click “Save.” The notifications go out on their own within minutes.',
      'If you typed a minimum, check how many online drivers are below it and confirm.',
    ],
    nota: 'Never enter a version the store hasn’t approved yet.',
  },
};
