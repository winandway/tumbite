import { useEffect, useRef, useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { Insignia } from './diseno/Insignia';

/**
 * C-VERIFICACIONES-BANDEJA (22 nov 2026, Gerencia) — todos los países. Las piezas que comparten la
 * bandeja de Verificaciones y la ficha de una persona: los textos, las insignias de la comprobación
 * automática de cada foto, la foto en grande y el enlace a la ficha completa.
 */
export const T_VERIFICACIONES = {
  es: {
    titulo: 'Verificaciones',
    detalle:
      'La revisión automática mira cada foto y puede aprobar sola una identidad. Nunca rechaza. En la ficha puedes quitar lo que aprobó.',
    configuracion: 'Configuración',
    // C-MERCHANT-PESTANA: conductores y negocios, cada uno en su pestaña.
    tipos: { conductores: 'Divoox Driver', negocios: 'Divoox Merchant' } as Record<string, string>,
    tipoDetalle: {
      conductores: 'Conductores: identidad, vehículo y papeles.',
      negocios:
        'Negocios (restaurantes, ferreterías, supermercados, farmacias): zona, documento del dueño, cara y local, foto por foto.',
    } as Record<string, string>,
    comercios: {
      restaurante: 'Negocio',
      supermercado: 'Supermercado',
      farmacia: 'Farmacia',
      ferreteria: 'Ferretería',
      tienda: 'Tienda',
    } as Record<string, string>,
    // C-KYC-UN-SOLO-LUGAR: cada persona en una sola pestaña, según su estado real.
    // C-DOS-BANDEJAS (17 dic 2026, Richard): dos bandejas, y nadie sale en las dos.
    cuentasNuevas: 'Cuentas nuevas',
    cuentasNuevasDetalle:
      'Quien se registró y todavía no ha tenido su primera habilitación completa para trabajar: cualquier pendiente suyo (su identidad, un papel, la inspección) está aquí. Es la bandeja del día a día. Arriba va quien se registró más recientemente, y cada tarjeta dice cuándo se registró. Cuando se le activa la cuenta, sale de aquí; si le queda un documento suelto sin revisar, pasa a «Documentos por revisar».',
    porRevisar: 'Documentos por revisar',
    porRevisarDetalle:
      'Solo quien YA trabajaba (su cuenta ya fue activada) y subió un documento suelto después: la inspección, el seguro, una foto nueva de la moto. Arriba va lo último que subieron, con su fecha, y el filtro «Subió algo» deja ver solo a quien subió en los últimos 1, 3, 10 o 30 días. Mientras le quede un documento sin revisar, la persona sigue aquí; al revisarlo todo, sale sola y pasa a su lugar.',
    // C-ESPERANDO-AL-CONDUCTOR (18 dic 2026, Richard): lo que ya se pidió de nuevo no es del equipo.
    esperandoConductor: 'Esperando al conductor',
    esperandoConductorDetalle:
      'Documentos que ya se pidieron de nuevo: no hay ningún botón verde por tocar, así que no cuentan en el número del menú ni salen en las bandejas de trabajo. Cuando el conductor sube el documento nuevo, la tarjeta vuelve sola a su bandeja con «Nuevo».',
    esperandoDe: (lista: string) => `Esperando al conductor: ${lista}`,
    puedenTrabajar: 'Pueden trabajar',
    puedenTrabajarDetalle:
      'Pueden recibir viajes hoy. Quien trabaja con el plazo de papeles lleva cuántos días le quedan y lo que le falta.',
    noPueden: 'No pueden trabajar todavía',
    noPuedenDetalle:
      'Su identidad está aprobada, pero algo suyo los frena. Cada uno dice lo que le falta y nada espera por el equipo.',
    nuevo: 'Nuevo',
    // «subió Licencia · hace 2 min»
    subio: (que: string, cuando: string) => `Subió ${que} · ${cuando}`,
    hace: (min: number) =>
      min < 1
        ? 'ahora'
        : min < 60
          ? `hace ${min} min`
          : min < 24 * 60
            ? `hace ${Math.floor(min / 60)} h`
            : Math.floor(min / (24 * 60)) === 1
              ? 'hace 1 día'
              : `hace ${Math.floor(min / (24 * 60))} días`,
    subidas: {
      identidad: 'su identidad',
      cedula: 'su documento de identidad, que le pedimos de nuevo',
      cara: 'la foto de su cara, que le pedimos de nuevo',
      vehiculo: 'su vehículo',
      licencia_moto: 'licencia de moto',
      licencia_conducir: 'licencia de conducir',
      antecedentes_penales: 'antecedentes penales',
      certificado_medico: 'certificado médico',
      'doc_vehiculo:foto_frente': 'la foto del frente del vehículo',
      'doc_vehiculo:foto_placa': 'la foto de la placa',
      'doc_vehiculo:foto_lado': 'la foto del lado del vehículo',
      'doc_vehiculo:foto_interior': 'la foto del interior del vehículo',
      'doc_vehiculo:foto_equipo_frio': 'la foto del equipo de frío',
      'doc_vehiculo:registro': 'el registro del vehículo',
      'doc_vehiculo:seguro': 'el seguro del vehículo',
      'doc_vehiculo:seguro_pasajeros': 'el seguro del vehículo',
      'doc_vehiculo:inspeccion': 'la inspección del vehículo',
      'doc_vehiculo:permiso_sanitario': 'el permiso sanitario',
      'doc_vehiculo:rotc': 'el ROTC de su camión',
      'doc_vehiculo:permiso_camion': 'otro permiso de su camión',
      'doc_vehiculo:foto_aviso': 'una foto para su aviso en Camiones',
    } as Record<string, string>,
    otroPapel: 'un papel',
    comercioSinAprobar: 'Su comercio todavía no está aprobado',
    rechazadas: 'Rechazadas',
    sinEnviar: 'Sin enviar',
    sinEnviarDetalle:
      'Se registraron y todavía no mandan sus fotos. Aquí no hay nada que aprobar: sirve para saber quién se quedó a medias.',
    registro: (h: number) =>
      h < 1
        ? 'Se registró hace menos de 1 h'
        : h < 24
          ? `Se registró hace ${h} h`
          : Math.floor(h / 24) === 1
            ? 'Se registró hace 1 día'
            : `Se registró hace ${Math.floor(h / 24)} días`,
    sinFotos: 'No ha enviado sus fotos',
    fotosSinEnviar: (n: number) =>
      n === 1 ? 'Subió 1 foto y no la ha enviado' : `Subió ${n} fotos y no las ha enviado`,
    // C-LLEGA-SOLO-A-REVISION: lo que le falta para que su identidad llegue sola a revisión.
    falta: {
      doc_frente: 'Falta el documento por delante',
      doc_reverso: 'Falta el documento por detrás',
      cara: 'Falta la foto de la cara',
      consentimiento: 'Falta aceptar el consentimiento',
      local: 'Falta la foto del local',
    } as Record<string, string>,
    correoSinConfirmar: 'Correo sin confirmar',
    buscar: 'Nombre, ID, correo, teléfono o zona',
    zona: 'Zona',
    todasZonas: 'Todas las zonas',
    vacio: {
      por_revisar: 'No hay nada por revisar.',
      esperando_conductor: 'Ningún documento espera al conductor.',
      pueden_trabajar: 'Nadie puede trabajar todavía con estos filtros.',
      no_pueden: 'Nadie está frenado: todos pueden trabajar o tienen algo por revisar.',
      rechazado: 'No hay verificaciones rechazadas.',
      sin_enviar: 'Nadie se quedó sin enviar sus fotos.',
    } as Record<string, string>,
    sinResultados: 'Nada coincide con esa búsqueda en esta pestaña.',
    enOtra: (n: number, pestana: string) =>
      n === 1 ? `Hay 1 en ${pestana}.` : `Hay ${n} en ${pestana}.`,
    verEn: (pestana: string) => `Ver ${pestana}`,
    resultados: (n: number, mas: boolean) =>
      `${n}${mas ? '+' : ''} ${n === 1 ? 'persona' : 'personas'}`,
    cargando: 'Cargando…',
    error: 'No pudimos cargar las verificaciones. Revisa tu conexión.',
    reintentar: 'Reintentar',
    verMas: 'Ver más',
    // C-VERIFICACION-UNICA: un pendiente por conductor, lo que espera de él y aprobar en verde.
    porDecidir: 'Por decidir',
    decidir: {
      identidad: 'Cédula y cara',
      papeles: 'Licencia y papeles',
      vehiculo: 'Vehículo y sus fotos',
    } as Record<string, string>,
    orden: 'Orden',
    // C-VERIFICACIONES-FLOTA: la franja de filtros (en el celular se pliega) y el filtro por vehículo.
    filtros: (n: number) => (n ? `Filtros (${n})` : 'Filtros'),
    soloGrupo: (grupo: string) =>
      `Viendo solo a quienes tienen ${grupo.toLowerCase()} con vehículo aprobado.`,
    quitarGrupo: 'Quitar filtro',
    // C-DOS-BANDEJAS: la primera opción («lo más nuevo primero») es la de por defecto.
    ordenNuevo: 'Lo más nuevo primero',
    // C-BANDEJAS-ORDEN-REGISTRO: en cada pestaña «lo más nuevo» significa algo distinto, y se dice.
    ordenNuevoCuentas: 'Registrados más recientes primero',
    ordenNuevoDocumentos: 'Último documento subido primero',
    registroEl: (fecha: string, cuando: string) => `Se registró ${cuando} · ${fecha}`,
    subioFiltro: 'Subió algo',
    subioCualquiera: 'en cualquier fecha',
    subioDias: (n: number) => (n === 1 ? 'en el último día' : `en los últimos ${n} días`),
    soloSubio: (n: number) =>
      n === 1
        ? 'Viendo solo a quien subió un documento en el último día.'
        : `Viendo solo a quien subió un documento en los últimos ${n} días.`,
    quitarSubio: 'Ver todos',
    ordenEspera: 'Más tiempo esperando',
    ordenCerca: 'Más cerca de activarse',
    elegir: (n: string) => `Elegir a ${n}`,
    // C-REGALO-ARRANQUE-LOTE: el regalo de arranque a varios conductores marcados.
    darRegalo: (n: number) =>
      n === 1 ? 'Dar regalo de arranque a 1' : `Dar regalo de arranque a ${n}`,
    confirmarRegalo: (n: number) =>
      n === 1
        ? '¿Dar el regalo de arranque de su ciudad a 1 conductor? Se da una sola vez en la vida y sale del presupuesto de su ciudad.'
        : `¿Dar el regalo de arranque de su ciudad a ${n} conductores? Se da una sola vez en la vida y sale del presupuesto de cada ciudad.`,
    regaloHecho: (dados: number, ya: number, sin: number) =>
      [
        dados === 1 ? 'Regalo dado a 1 conductor.' : `Regalo dado a ${dados} conductores.`,
        ya ? (ya === 1 ? '1 ya lo tenía.' : `${ya} ya lo tenían.`) : '',
        sin
          ? sin === 1
            ? '1 no lo recibió: su ciudad no tiene el regalo encendido o se acabó el presupuesto.'
            : `${sin} no lo recibieron: su ciudad no tiene el regalo encendido o se acabó el presupuesto.`
          : '',
      ]
        .filter(Boolean)
        .join(' '),
    regaloFallo: (e: string) => `No se pudo dar el regalo: ${e}`,
    enVerde: 'En verde',
    porRobot: 'Aprobada por el robot',
    revision: 'Revisión automática',
    revisionTodas: 'Todas',
    revisionAprobo: 'Aprobó sola',
    revisionDudas: 'Marcó dudas',
    revisionAproboAyuda:
      'Aprobó sola porque cada foto salió en verde y la cara coincide con la del documento. Toca el nombre para ver las fotos y, si falló, quitar la aprobación.',
    revisionDudasAyuda:
      'Camila dejó dudas para el equipo. Abre la ficha para revisar la foto antes de pedir otra.',
    aprobarVerdes: (n: number) =>
      n === 1 ? 'Aprobar 1 identidad en verde' : `Aprobar ${n} identidades en verde`,
    aprobarVerdesAyuda:
      'Solo se pueden elegir las identidades con todas sus comprobaciones en verde y nada más por decidir. Un vehículo o un papel se revisan en la ficha de la persona.',
    confirmarVerdes: (n: number) =>
      n === 1
        ? '¿Aprobar la identidad de 1 conductor? Miraste sus fotos y decides tú.'
        : `¿Aprobar la identidad de ${n} conductores? Miraste sus fotos y decides tú.`,
    verdesHechas: (n: number) =>
      n === 1 ? 'Aprobaste 1 identidad.' : `Aprobaste ${n} identidades.`,
    verdesFallo: (n: number, e: string) => `Aprobaste ${n}; la siguiente no se pudo: ${e}`,
    revisar: 'Revisar',
    ficha: 'Ficha completa',
    verFoto: (n: string) => `Ver la foto de ${n} en grande`,
    sinFoto: 'Sin foto',
    cerrar: 'Cerrar',
    lupa: 'Lupa',
    acercar: 'Acercar',
    alejar: 'Alejar',
    original: 'Original',
    repartidor: 'Conductor',
    restaurante: 'Comercio',
    sinZona: 'Sin zona',
    lejos: 'El local está lejos de su dirección',
    espera: (h: number) =>
      h < 1
        ? 'Llegó hace menos de 1 h'
        : h < 48
          ? `Espera hace ${h} h`
          : `Espera hace ${Math.floor(h / 24)} días`,
    aprobadaEl: (f: string) => `Aprobada · ${f}`,
    rechazadaEl: (f: string) => `Rechazada · ${f}`,
    motivoRechazo: 'Motivo',
    piezas: {
      doc_frente: 'Documento (frente)',
      doc_reverso: 'Documento (reverso)',
      selfie: 'Cara',
      local: 'Local',
    } as Record<string, string>,
    motivos: {
      cuadra: 'todo cuadra',
      otra_clase: 'parece otra cosa',
      vencido: 'parece vencido',
      ilegible: 'no se lee bien',
      foto_de_foto: 'parece foto de una pantalla o de otra foto',
      confianza_baja: 'poca confianza, míralo',
      repetir: 'se le pidió repetirla',
      a_mano: 'a mano',
      aprobada: 'Aprobada',
      por_revisar: 'por revisar',
      rechazada: 'Rechazada',
      falta: 'falta',
      cerca: 'en su dirección',
      lejos: 'lejos de su dirección',
    } as Record<string, string>,
    clases: {
      identidad_frente: 'el frente de un documento',
      identidad_reverso: 'el reverso de un documento',
      licencia_frente: 'el frente de una licencia',
      licencia_reverso: 'el reverso de una licencia',
      seguro: 'un seguro',
      cara: 'una cara',
      otra_cosa: 'otra cosa',
    } as Record<string, string>,
    cara: 'Cara y documento',
    caras: {
      misma: 'misma persona',
      dudoso: 'dudoso',
      distinta: 'no parece la misma persona',
      sin_ia: 'sin comparar',
    } as Record<string, string>,
    comprobacion: 'Comprobación automática',
  },
  en: {
    titulo: 'Verifications',
    detalle:
      'An automatic check looks at every photo and can approve an identity on its own. It never rejects. On the profile you can remove what it approved.',
    configuracion: 'Settings',
    tipos: { conductores: 'Divoox Driver', negocios: 'Divoox Merchant' } as Record<string, string>,
    tipoDetalle: {
      conductores: 'Drivers: identity, vehicle and documents.',
      negocios:
        'Businesses (restaurants, hardware stores, supermarkets, pharmacies): area, owner ID, face and storefront, photo by photo.',
    } as Record<string, string>,
    comercios: {
      restaurante: 'Business',
      supermercado: 'Supermarket',
      farmacia: 'Pharmacy',
      ferreteria: 'Hardware store',
      tienda: 'Store',
    } as Record<string, string>,
    // C-DOS-BANDEJAS (Dec 17, 2026, Richard): two inboxes, and nobody shows up in both.
    cuentasNuevas: 'New accounts',
    cuentasNuevasDetalle:
      'Anyone who signed up and has not yet had their first full approval to work: any pending item of theirs (their ID, a document, the inspection) is here. The everyday inbox. The most recent sign-ups are on top, and each card says when the person signed up. Once their account is activated, they leave here; if a loose document is still unreviewed, they move to “Documents to review”.',
    porRevisar: 'Documents to review',
    porRevisarDetalle:
      'Only people who were ALREADY working (their account was already activated) and uploaded a loose document afterwards: the inspection, the insurance, a new photo of the bike. The latest upload is on top, with its date, and the “Uploaded something” filter shows only people who uploaded in the last 1, 3, 10 or 30 days. As long as one document is left unreviewed, the person stays here; once everything is reviewed, they leave and move to where they belong.',
    // C-ESPERANDO-AL-CONDUCTOR (Dec 18, 2026, Richard): what was already asked again is not the team's.
    esperandoConductor: 'Waiting on the driver',
    esperandoConductorDetalle:
      'Documents that were already asked for again: there is no green button to press, so they do not count in the menu number and do not show in the work inboxes. When the driver uploads the new document, the card goes back to its inbox on its own with “New”.',
    esperandoDe: (lista: string) => `Waiting on the driver: ${lista}`,
    puedenTrabajar: 'Can work',
    puedenTrabajarDetalle:
      'They can get rides today. Anyone working within the document grace period shows how many days are left and what’s missing.',
    noPueden: 'Can’t work yet',
    noPuedenDetalle:
      'Their identity is approved, but something on their side holds them back. Each one shows what’s missing, and nothing is waiting on the team.',
    nuevo: 'New',
    subio: (que: string, cuando: string) => `Uploaded ${que} · ${cuando}`,
    hace: (min: number) =>
      min < 1
        ? 'just now'
        : min < 60
          ? `${min} min ago`
          : min < 24 * 60
            ? `${Math.floor(min / 60)} h ago`
            : Math.floor(min / (24 * 60)) === 1
              ? '1 day ago'
              : `${Math.floor(min / (24 * 60))} days ago`,
    subidas: {
      identidad: 'their ID',
      cedula: 'the ID document we asked for again',
      cara: 'the face photo we asked for again',
      vehiculo: 'their vehicle',
      licencia_moto: 'motorcycle license',
      licencia_conducir: 'driver’s license',
      antecedentes_penales: 'criminal background check',
      certificado_medico: 'medical certificate',
      'doc_vehiculo:foto_frente': 'the vehicle’s front photo',
      'doc_vehiculo:foto_placa': 'the license plate photo',
      'doc_vehiculo:foto_lado': 'the vehicle’s side photo',
      'doc_vehiculo:foto_interior': 'the vehicle’s interior photo',
      'doc_vehiculo:foto_equipo_frio': 'the cooling equipment photo',
      'doc_vehiculo:registro': 'the vehicle registration',
      'doc_vehiculo:seguro': 'the vehicle insurance',
      'doc_vehiculo:seguro_pasajeros': 'the vehicle insurance',
      'doc_vehiculo:inspeccion': 'the vehicle inspection',
      'doc_vehiculo:permiso_sanitario': 'the health permit',
      'doc_vehiculo:rotc': 'the truck’s ROTC',
      'doc_vehiculo:permiso_camion': 'another truck permit',
      'doc_vehiculo:foto_aviso': 'a photo for the Trucks listing',
    } as Record<string, string>,
    otroPapel: 'a document',
    comercioSinAprobar: 'Their business isn’t approved yet',
    rechazadas: 'Rejected',
    sinEnviar: 'Not submitted',
    sinEnviarDetalle:
      'They signed up and haven’t sent their photos yet. There’s nothing to approve here: it shows who stopped halfway.',
    registro: (h: number) =>
      h < 1
        ? 'Signed up less than 1 h ago'
        : h < 24
          ? `Signed up ${h} h ago`
          : Math.floor(h / 24) === 1
            ? 'Signed up 1 day ago'
            : `Signed up ${Math.floor(h / 24)} days ago`,
    sinFotos: 'Hasn’t sent their photos',
    fotosSinEnviar: (n: number) =>
      n === 1
        ? 'Uploaded 1 photo but hasn’t submitted it'
        : `Uploaded ${n} photos but hasn’t submitted them`,
    falta: {
      doc_frente: 'Missing the front of the ID',
      doc_reverso: 'Missing the back of the ID',
      cara: 'Missing the face photo',
      consentimiento: 'Missing the consent',
      local: 'Missing the storefront photo',
    } as Record<string, string>,
    correoSinConfirmar: 'Email not confirmed',
    buscar: 'Name, ID, email, phone or area',
    zona: 'Area',
    todasZonas: 'All areas',
    vacio: {
      por_revisar: 'Nothing to review.',
      esperando_conductor: 'No document is waiting on a driver.',
      pueden_trabajar: 'No one can work yet with these filters.',
      no_pueden: 'No one is held back: everyone can work or has something to review.',
      rechazado: 'No rejected verifications.',
      sin_enviar: 'No one is missing their photos.',
    } as Record<string, string>,
    sinResultados: 'Nothing in this tab matches that search.',
    enOtra: (n: number, pestana: string) => `${n} in ${pestana}.`,
    verEn: (pestana: string) => `See ${pestana}`,
    resultados: (n: number, mas: boolean) =>
      `${n}${mas ? '+' : ''} ${n === 1 ? 'person' : 'people'}`,
    cargando: 'Loading…',
    error: 'We couldn’t load the verifications. Check your connection.',
    reintentar: 'Try again',
    verMas: 'Show more',
    porDecidir: 'To decide',
    decidir: {
      identidad: 'ID and face',
      papeles: 'License and documents',
      vehiculo: 'Vehicle and its photos',
    } as Record<string, string>,
    orden: 'Order',
    filtros: (n: number) => (n ? `Filters (${n})` : 'Filters'),
    soloGrupo: (grupo: string) =>
      `Showing only people with an approved vehicle in ${grupo.toLowerCase()}.`,
    quitarGrupo: 'Remove filter',
    ordenNuevo: 'Newest first',
    ordenNuevoCuentas: 'Most recently signed up first',
    ordenNuevoDocumentos: 'Latest document uploaded first',
    registroEl: (fecha: string, cuando: string) => `Signed up ${cuando} · ${fecha}`,
    subioFiltro: 'Uploaded something',
    subioCualquiera: 'any time',
    subioDias: (n: number) => (n === 1 ? 'in the last day' : `in the last ${n} days`),
    soloSubio: (n: number) =>
      n === 1
        ? 'Showing only people who uploaded a document in the last day.'
        : `Showing only people who uploaded a document in the last ${n} days.`,
    quitarSubio: 'Show everyone',
    ordenEspera: 'Waiting longest',
    ordenCerca: 'Closest to activation',
    elegir: (n: string) => `Select ${n}`,
    darRegalo: (n: number) =>
      n === 1 ? 'Give the starter gift to 1' : `Give the starter gift to ${n}`,
    confirmarRegalo: (n: number) =>
      n === 1
        ? 'Give their city’s starter gift to 1 driver? It’s given once in a lifetime and comes out of their city’s budget.'
        : `Give their city’s starter gift to ${n} drivers? It’s given once in a lifetime and comes out of each city’s budget.`,
    regaloHecho: (dados: number, ya: number, sin: number) =>
      [
        dados === 1 ? 'Gift given to 1 driver.' : `Gift given to ${dados} drivers.`,
        ya ? (ya === 1 ? '1 already had it.' : `${ya} already had it.`) : '',
        sin
          ? sin === 1
            ? '1 didn’t get it: their city has no gift turned on or the budget ran out.'
            : `${sin} didn’t get it: their city has no gift turned on or the budget ran out.`
          : '',
      ]
        .filter(Boolean)
        .join(' '),
    regaloFallo: (e: string) => `The gift couldn’t be given: ${e}`,
    enVerde: 'In green',
    porRobot: 'Approved by the robot',
    revision: 'Automatic check',
    revisionTodas: 'All',
    revisionAprobo: 'Approved on its own',
    revisionDudas: 'Flagged doubts',
    revisionAproboAyuda:
      'It approved these on its own because every photo came out green and the face matches the ID. Tap the name to see the photos and, if it got it wrong, remove the approval.',
    revisionDudasAyuda:
      'Camila flagged these cases for the team. Open the profile to review the photo before requesting another one.',
    aprobarVerdes: (n: number) =>
      n === 1 ? 'Approve 1 identity in green' : `Approve ${n} identities in green`,
    aprobarVerdesAyuda:
      'You can only select identities with every check in green and nothing else to decide. A vehicle or a document is reviewed in the person’s file.',
    confirmarVerdes: (n: number) =>
      n === 1
        ? 'Approve the identity of 1 driver? You looked at their photos and you decide.'
        : `Approve the identity of ${n} drivers? You looked at their photos and you decide.`,
    verdesHechas: (n: number) =>
      n === 1 ? 'You approved 1 identity.' : `You approved ${n} identities.`,
    verdesFallo: (n: number, e: string) => `You approved ${n}; the next one failed: ${e}`,
    revisar: 'Review',
    ficha: 'Full profile',
    verFoto: (n: string) => `See ${n}’s photo full size`,
    sinFoto: 'No photo',
    cerrar: 'Close',
    lupa: 'Zoom',
    acercar: 'Zoom in',
    alejar: 'Zoom out',
    original: 'Original',
    repartidor: 'Driver',
    restaurante: 'Merchant',
    sinZona: 'No area',
    lejos: 'The storefront is far from its address',
    espera: (h: number) =>
      h < 1
        ? 'Arrived less than 1 h ago'
        : h < 48
          ? `Waiting ${h} h`
          : `Waiting ${Math.floor(h / 24)} days`,
    aprobadaEl: (f: string) => `Approved · ${f}`,
    rechazadaEl: (f: string) => `Rejected · ${f}`,
    motivoRechazo: 'Reason',
    piezas: {
      doc_frente: 'ID (front)',
      doc_reverso: 'ID (back)',
      selfie: 'Face',
      local: 'Storefront',
    } as Record<string, string>,
    motivos: {
      cuadra: 'all good',
      otra_clase: 'looks like something else',
      vencido: 'looks expired',
      ilegible: 'hard to read',
      foto_de_foto: 'looks like a photo of a screen or another photo',
      confianza_baja: 'low confidence, check it',
      repetir: 'asked to retake',
      a_mano: 'by hand',
      aprobada: 'Approved',
      por_revisar: 'to review',
      rechazada: 'Rejected',
      falta: 'missing',
      cerca: 'at its address',
      lejos: 'far from its address',
    } as Record<string, string>,
    clases: {
      identidad_frente: 'the front of an ID',
      identidad_reverso: 'the back of an ID',
      licencia_frente: 'the front of a license',
      licencia_reverso: 'the back of a license',
      seguro: 'an insurance card',
      cara: 'a face',
      otra_cosa: 'something else',
    } as Record<string, string>,
    cara: 'Face and ID',
    caras: {
      misma: 'same person',
      dudoso: 'unsure',
      distinta: 'doesn’t look like the same person',
      sin_ia: 'not compared',
    } as Record<string, string>,
    comprobacion: 'Automatic check',
  },
};

/** Un texto de una tabla por su clave (sin acceso dinámico a objetos). */
export const deTabla = (tabla: Record<string, string>, clave: string, porDefecto = clave) =>
  new Map(Object.entries(tabla)).get(clave) ?? porDefecto;

export type Comprobacion = {
  pieza: string;
  tono: 'hecho' | 'pendiente' | 'apagado' | 'problema';
  motivo: string;
  clase?: string;
};
export type ResumenCara = { resultado: string; tono: 'hecho' | 'pendiente' | 'apagado' } | null;

/** El texto de la comprobación de una foto: «Documento (frente): todo cuadra». */
export function textoComprobacion(c: Comprobacion, idioma: Idioma): string {
  const t = enIdioma(T_VERIFICACIONES, idioma);
  const pieza = t.piezas[c.pieza] ?? c.pieza;
  const motivo = t.motivos[c.motivo] ?? c.motivo;
  const clase = c.motivo === 'otra_clase' && c.clase ? ` (${t.clases[c.clase] ?? c.clase})` : '';
  return `${pieza}: ${motivo}${clase}`;
}

/** Las insignias de la comprobación automática de cada foto (y de la cara contra el documento). */
export function InsigniasComprobacion({
  comprobaciones,
  cara,
  idioma,
}: {
  comprobaciones: Comprobacion[];
  cara: ResumenCara;
  idioma: Idioma;
}) {
  const t = enIdioma(T_VERIFICACIONES, idioma);
  if (!comprobaciones.length && !cara) return null;
  return (
    <ul className="kyc-comprobaciones" aria-label={t.comprobacion}>
      {comprobaciones.map((c) => (
        <li key={c.pieza}>
          <Insignia tono={c.tono} testId={`comprobacion-${c.pieza}`}>
            {textoComprobacion(c, idioma)}
          </Insignia>
        </li>
      ))}
      {cara ? (
        <li>
          <Insignia tono={cara.tono} testId="comprobacion-cara">
            {t.cara}: {t.caras[cara.resultado] ?? cara.resultado}
          </Insignia>
        </li>
      ) : null}
    </ul>
  );
}

/** La foto en grande, en una capa que se cierra con Escape o tocando fuera. */
/**
 * C-LUPA-DOCUMENTOS (1 dic 2026, Richard: una póliza de seguro no se podía leer). El documento abre con
 * su ORIGINAL (la misma dirección del archivo, sin achicar) y con lupa:
 * - un toque lo agranda (×2), otro más (×4) y el tercero vuelve al tamaño normal;
 * - agrandado se mueve arrastrando; en el celular se pellizca; con el ratón, la rueda;
 * - botones «+» y «−» siempre a la vista.
 * Pieza pura de la escala: `siguienteZoom`, `zoomConRueda` (llevan su prueba).
 */
export const ZOOMS = [1, 2, 4] as const;
export const ZOOM_MAXIMO = 6;
export function siguienteZoom(z: number): number {
  const i = ZOOMS.findIndex((x) => Math.abs(x - z) < 0.01);
  // Desde una escala intermedia (rueda o pellizco) un toque vuelve al tamaño normal.
  return i < 0 || i === ZOOMS.length - 1 ? 1 : (ZOOMS.at(i + 1) ?? 1);
}
export function zoomConRueda(z: number, deltaY: number): number {
  const nuevo = z * (deltaY < 0 ? 1.2 : 1 / 1.2);
  return Math.min(ZOOM_MAXIMO, Math.max(1, Math.round(nuevo * 100) / 100));
}

export function FotoGrande({
  foto,
  cerrar,
  idioma,
}: {
  foto: { src: string; titulo: string } | null;
  cerrar: () => void;
  idioma: Idioma;
}) {
  const t = enIdioma(T_VERIFICACIONES, idioma);
  const [zoom, setZoom] = useState(1);
  const [mover, setMover] = useState({ x: 0, y: 0 });
  // Los dedos (o el ratón) que tocan la foto ahora; con dos, se pellizca.
  const punteros = useRef(new Map<number, { x: number; y: number }>());
  const gesto = useRef<{
    desde: { x: number; y: number };
    mover: { x: number; y: number };
    arrastro: boolean;
    distancia: number;
    zoom: number;
  } | null>(null);
  useEffect(() => {
    if (!foto) return;
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cerrar();
      if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(ZOOM_MAXIMO, z * 1.5));
      if (e.key === '-') setZoom((z) => Math.max(1, z / 1.5));
    };
    window.addEventListener('keydown', alTecla);
    return () => window.removeEventListener('keydown', alTecla);
  }, [foto, cerrar]);
  // Otra foto: tamaño normal.
  const [antes, setAntes] = useState(foto?.src ?? null);
  if ((foto?.src ?? null) !== antes) {
    setAntes(foto?.src ?? null);
    setZoom(1);
    setMover({ x: 0, y: 0 });
  }
  if (!foto) return null;
  const poner = (z: number) => {
    const n = Math.min(ZOOM_MAXIMO, Math.max(1, z));
    setZoom(n);
    if (n === 1) setMover({ x: 0, y: 0 });
  };
  const distancia = () => {
    const [a, b] = [...punteros.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  return (
    <div
      className="foto-grande"
      role="dialog"
      aria-modal="true"
      aria-label={foto.titulo}
      data-testid="foto-grande"
      onClick={cerrar}
    >
      <div className="foto-grande-barra" onClick={(e) => e.stopPropagation()}>
        <strong>{foto.titulo}</strong>
        <div className="foto-grande-zoom" role="group" aria-label={t.lupa}>
          <button
            type="button"
            className="boton secundario chico"
            aria-label={t.alejar}
            data-testid="lupa-menos"
            disabled={zoom <= 1}
            onClick={() => poner(zoom / 1.5)}
          >
            −
          </button>
          <span className="foto-grande-escala" data-testid="lupa-escala">
            {Math.round(zoom * 100)} %
          </span>
          <button
            type="button"
            className="boton secundario chico"
            aria-label={t.acercar}
            data-testid="lupa-mas"
            disabled={zoom >= ZOOM_MAXIMO}
            onClick={() => poner(zoom * 1.5)}
          >
            +
          </button>
          <a
            className="boton secundario chico"
            href={foto.src}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t.original}
          </a>
          <button type="button" className="boton secundario chico" onClick={cerrar}>
            {t.cerrar}
          </button>
        </div>
      </div>
      <div
        className="foto-grande-lienzo"
        data-testid="lupa-lienzo"
        onClick={(e) => e.stopPropagation()}
        onWheel={(e) => poner(zoomConRueda(zoom, e.deltaY))}
        onPointerDown={(e) => {
          punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          gesto.current = {
            desde: { x: e.clientX, y: e.clientY },
            mover,
            arrastro: false,
            distancia: distancia(),
            zoom,
          };
        }}
        onPointerMove={(e) => {
          const g = gesto.current;
          if (!g || !punteros.current.has(e.pointerId)) return;
          punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (punteros.current.size >= 2) {
            // Pellizco: la escala sigue la distancia entre los dos dedos.
            const d = distancia();
            if (g.distancia > 0 && d > 0) {
              g.arrastro = true;
              poner(g.zoom * (d / g.distancia));
            } else g.distancia = d;
            return;
          }
          const dx = e.clientX - g.desde.x;
          const dy = e.clientY - g.desde.y;
          if (Math.hypot(dx, dy) > 4) g.arrastro = true;
          if (zoom > 1 && g.arrastro) setMover({ x: g.mover.x + dx, y: g.mover.y + dy });
        }}
        onPointerUp={(e) => {
          punteros.current.delete(e.pointerId);
          const g = gesto.current;
          if (punteros.current.size === 0) {
            // Un toque (sin arrastrar): ×1 → ×2 → ×4 → ×1.
            if (g && !g.arrastro) poner(siguienteZoom(zoom));
            gesto.current = null;
          }
        }}
        onPointerCancel={(e) => {
          punteros.current.delete(e.pointerId);
          gesto.current = null;
        }}
      >
        <img
          loading="lazy"
          decoding="async"
          src={foto.src}
          alt={foto.titulo}
          draggable={false}
          data-testid="lupa-imagen"
          style={{
            transform: `translate(${mover.x}px, ${mover.y}px) scale(${zoom})`,
            cursor: zoom > 1 ? 'grab' : 'zoom-in',
          }}
        />
      </div>
    </div>
  );
}

/** C-LUPA-DOCUMENTOS: una foto que se abre en grande, con lupa (Soporte, la ficha completa). */
export function FotoConLupa({
  src,
  alt,
  idioma,
  className,
  testId,
  style,
}: {
  src: string;
  alt: string;
  idioma: Idioma;
  className?: string;
  testId?: string;
  style?: React.CSSProperties;
}) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <button
        type="button"
        className="foto-con-lupa"
        aria-label={alt}
        data-testid={testId ? `${testId}-abrir` : undefined}
        onClick={() => setAbierta(true)}
      >
        <img
          loading="lazy"
          decoding="async"
          className={className}
          src={src}
          alt={alt}
          data-testid={testId}
          style={style}
        />
      </button>
      <FotoGrande
        foto={abierta ? { src, titulo: alt } : null}
        cerrar={() => setAbierta(false)}
        idioma={idioma}
      />
    </>
  );
}

/** El enlace a la ficha completa de la persona (correo, teléfono, vehículo, papeles). */
export function enlaceFicha(
  base: string,
  p: { id: string; rol: string; restauranteId?: string | null },
): string | null {
  if (p.rol === 'repartidor') return `${base}/drivers/${p.id}`;
  if (p.rol === 'restaurante')
    return p.restauranteId ? `${base}/restaurants/${p.restauranteId}` : null;
  if (p.rol === 'cliente') return `${base}/customers/${p.id}`;
  return null;
}

/**
 * C-KYC-UN-SOLO-LUGAR: «licencia de conducir», «su vehículo»… en palabras, desde lo que mandó el servidor
 * («identidad», «vehiculo:moto», el tipo del papel).
 */
export function queSubio(t: { subidas: Record<string, string>; otroPapel: string }, que: string) {
  const clave = que.startsWith('vehiculo') ? 'vehiculo' : que;
  return new Map(Object.entries(t.subidas)).get(clave) ?? t.otroPapel;
}

/** Minutos desde una fecha del servidor («AAAA-MM-DD HH:MM:SS», UTC). */
export function minutosDesde(fecha: string, ahora = Date.now()): number {
  const ms = Date.parse(`${fecha.replace(' ', 'T')}${/Z|[+-]\d\d:?\d\d$/.test(fecha) ? '' : 'Z'}`);
  return Number.isFinite(ms) ? Math.max(0, Math.floor((ahora - ms) / 60_000)) : 0;
}
