import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-CONTRATO-FIRMA (6 dic 2026, orden de Richard por Gerencia) — todos los países. La sección
 * «Contratos» del superadmin: crear el contrato del Gerente de Zona desde la plantilla, mandarle el
 * enlace privado, ver su firma, contrafirmar, el escaneo en papel y borrar lo no firmado. Ayuda
 * INTERNA (nunca va a Docs públicos: allí solo va cómo FIRMA el Gerente).
 *
 * Capturas en la carpeta privada (~/Divoox-privado/ayuda-interna/capturas), tomadas con
 * `scripts/docs/capturas-contratos.mjs` contra el servidor local, con datos neutros.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `contratos-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const contratosZona: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'zone-agreements',
    titulo: 'Contratos de Gerente de Zona: crear, mandar el enlace y contrafirmar',
    resumen:
      'Desde «Contratos» preparas el contrato de un Gerente de Zona con la plantilla, le mandas su enlace privado para que lo lea y lo firme desde el celular, y lo contrafirmas a nombre de Windoce LLC. Al contrafirmar, los dos reciben el PDF final por correo.',
    explicacion: [
      'Dónde está: menú, al final, en Sistema y configuración, «Contratos». Se ve con el permiso de ver dinero; para crear, editar, contrafirmar o borrar hace falta el de configurar dinero.',
      'La plantilla es una sola: el contrato del Gerente de Zona. Escribes el nombre del Gerente, la ciudad, el estado, el país, la moneda, el aporte semanal, el total estimado del aporte y el regalo de bienvenida (cuánto por persona o vehículo y para cuántos clientes, motos y autos). Los porcentajes de sus ganancias salen solos del acuerdo de fundador. A la derecha ves el contrato tal como lo va a leer, mientras escribes. Si el texto llevara una palabra que no se usa en Divoox, sale un aviso y no se guarda.',
      'Al tocar «Crear contrato» sale el enlace privado para firmar. Cópialo y mándaselo al Gerente por WhatsApp o por correo. El enlace es largo, imposible de adivinar, y no aparece en buscadores. Si se pierde o se manda a quien no era, «Copiar un enlace nuevo» crea otro y el anterior deja de funcionar.',
      'Los estados, en la lista: Enviado (todavía no lo abrió), Visto (ya lo abrió), Firmado (falta tu contrafirma), Contrafirmado (completo) y Alterado (en rojo: el texto guardado no coincide con su huella; no se puede contrafirmar y hay que avisar a Richard).',
      'Mientras está Enviado o Visto lo puedes editar (el enlace sigue siendo el mismo) o borrar desde los tres puntos. Una vez firmado ya no se edita ni se borra: se puede ver y descargar. Lo protege la base de datos, no solo la pantalla.',
      'Cuando el Gerente firma, en el detalle ves su nombre, su cédula, su correo, su celular, la fecha y hora, su dirección de internet, el aparato desde donde firmó y la huella SHA-256 del texto. Revisa que los datos tengan sentido y toca «Contrafirmar». Antes de contrafirmar, el sistema vuelve a calcular la huella: si el texto cambió, el contrato pasa a Alterado y no se contrafirma.',
      'Al contrafirmar, al Gerente y a ti les llega un correo con el enlace para descargar el PDF final con las dos firmas. Si algún correo no salió, el aviso lo dice: descarga el PDF desde el detalle y mándalo tú.',
      'Si el Gerente prefiere firmar en papel: «Descargar para firmar a mano» da el contrato con líneas para firmar. Cuando te lo devuelva firmado, sube el escaneo (PDF, JPG o PNG) o tómale una foto con «Tomar foto». El escaneo queda guardado en el contrato y desde ese momento ya no se edita ni se borra.',
    ],
    capturas: [
      cap(
        'nuevo',
        'es',
        'El formulario de un contrato nuevo con el nombre del Gerente de Zona, la ciudad, el país, el aporte semanal, el total estimado y el regalo, y a la derecha el contrato como queda.',
        'A la izquierda escribes; a la derecha ves el contrato como lo va a leer.',
      ),
      cap(
        'enlace',
        'es',
        'El aviso verde «Contrato creado» con el enlace privado para firmar y el botón «Copiar enlace».',
        'Copia el enlace y mándaselo al Gerente de Zona.',
      ),
      cap(
        'detalle',
        'es',
        'El detalle de un contrato firmado con los datos del Gerente, la fecha, la huella del texto y los botones Contrafirmar, Descargar PDF firmado y Descargar para firmar a mano.',
        'Firmado: revisa sus datos y toca «Contrafirmar».',
      ),
      cap(
        'contrafirmado',
        'es',
        'El contrato con el estado Contrafirmado y el aviso de que el PDF final salió por correo a las dos partes.',
        'Contrafirmado: el contrato está completo.',
      ),
    ],
    preguntas: [
      '¿Cómo le hago el contrato a un Gerente de Zona?',
      '¿Dónde copio el enlace para que firme?',
      '¿Cómo sé si ya firmó?',
      '¿Cómo contrafirmo un contrato?',
      '¿Qué hago si firma en papel?',
      '¿Se puede cambiar un contrato ya firmado?',
    ],
    pasos: [
      'Abre el menú y, en Sistema y configuración, toca «Contratos».',
      'Llena el nombre del Gerente, el lugar, la moneda, el aporte y el regalo. Revisa el contrato a la derecha.',
      'Si la zona tiene dos ciudades, llena «Segunda ciudad» y su estado. Si el Gerente compra los derechos de la zona, marca «Derechos de operación sin plazo»: el contrato dice que puede cederlos, traspasarlos o venderlos.',
      'Toca «Crear contrato», luego «Copiar enlace», y mándaselo al Gerente.',
      'Cuando en la lista diga Firmado, toca «Abrir», revisa sus datos y toca «Contrafirmar».',
      'Si firmó en papel, abre el contrato y sube el escaneo o toma la foto.',
    ],
    nota: 'Los montos de cada contrato los decide Richard. Un contrato firmado no se cambia: si hace falta otro acuerdo, se hace un contrato nuevo.',
  },
  en: {
    id: 'zone-agreements',
    titulo: 'Zone Manager agreements: create, send the link and countersign',
    resumen:
      'From “Agreements” you prepare a Zone Manager’s agreement from the template, send them their private link so they can read and sign it on their phone, and countersign it on behalf of Windoce LLC. Once countersigned, both parties get the final PDF by email.',
    explicacion: [
      'Where it is: the menu, at the bottom, under System and settings, “Agreements”. Viewing it takes the view-money permission; creating, editing, countersigning or deleting takes the configure-money permission.',
      'There is one template: the Zone Manager agreement. You enter the Zone Manager’s name, city, state, country, currency, weekly contribution, estimated total contribution and the welcome gift (how much per person or vehicle, and for how many customers, motorcycles and cars). Their earnings percentages come from the founder agreement automatically. On the right you see the agreement exactly as they will read it, as you type. If the text had a word Divoox doesn’t use, a warning shows up and it isn’t saved.',
      'When you tap “Create agreement”, the private signing link appears. Copy it and send it to the Zone Manager by WhatsApp or email. The link is long, impossible to guess and kept out of search engines. If it gets lost or goes to the wrong person, “Copy a new link” creates another one and the old one stops working.',
      'The statuses in the list: Sent (not opened yet), Viewed (opened), Signed (waiting for your countersignature), Countersigned (complete) and Altered (in red: the stored text doesn’t match its fingerprint; it can’t be countersigned, so tell Richard).',
      'While it is Sent or Viewed you can edit it (the link stays the same) or delete it from the three dots. Once signed it can’t be edited or deleted: it can only be viewed and downloaded. The database enforces this, not just the screen.',
      'When the Zone Manager signs, the detail shows their name, ID number, email, mobile number, date and time, internet address, the device they signed from and the SHA-256 fingerprint of the text. Check that the details make sense and tap “Countersign”. Before countersigning, the system recalculates the fingerprint: if the text changed, the agreement becomes Altered and isn’t countersigned.',
      'When you countersign, the Zone Manager and you each get an email with a link to download the final PDF with both signatures. If an email didn’t go out, the notice says so: download the PDF from the detail and send it yourself.',
      'If the Zone Manager prefers paper: “Download to sign by hand” gives the agreement with lines to sign. When they hand it back signed, upload the scan (PDF, JPG or PNG) or take a picture with “Take photo”. The scan is stored with the agreement, and from then on it can’t be edited or deleted.',
    ],
    capturas: [
      cap(
        'nuevo',
        'en',
        'The new agreement form with the Zone Manager’s name, city, country, weekly contribution, estimated total and welcome gift, with the agreement preview on the right.',
        'Type on the left; the right shows the agreement as they will read it.',
      ),
      cap(
        'enlace',
        'en',
        'The green “Agreement created” notice with the private signing link and the “Copy link” button.',
        'Copy the link and send it to the Zone Manager.',
      ),
      cap(
        'detalle',
        'en',
        'A signed agreement’s detail with the Zone Manager’s details, the date, the text fingerprint and the Countersign, Download signed PDF and Download to sign by hand buttons.',
        'Signed: check the details and tap “Countersign”.',
      ),
      cap(
        'contrafirmado',
        'en',
        'The agreement with the Countersigned status and the notice that the final PDF was emailed to both parties.',
        'Countersigned: the agreement is complete.',
      ),
    ],
    preguntas: [
      'How do I prepare a Zone Manager’s agreement?',
      'Where do I copy the signing link?',
      'How do I know if they already signed?',
      'How do I countersign an agreement?',
      'What if they sign on paper?',
      'Can a signed agreement be changed?',
    ],
    pasos: [
      'Open the menu and, under System and settings, tap “Agreements”.',
      'Fill in the Zone Manager’s name, the place, currency, contribution and gift. Check the agreement on the right.',
      'If the zone has two cities, fill in “Second city” and its state. If the Zone Manager holds the zone rights, check “Operating rights with no time limit”: the agreement says they may assign, transfer or sell them.',
      'Tap “Create agreement”, then “Copy link”, and send it to the Zone Manager.',
      'When the list says Signed, tap “Open”, check their details and tap “Countersign”.',
      'If they signed on paper, open the agreement and upload the scan or take the photo.',
    ],
    nota: 'Richard decides the amounts of each agreement. A signed agreement never changes: if a different deal is needed, a new agreement is created.',
  },
};
