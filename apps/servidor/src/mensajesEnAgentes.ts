/**
 * C-AGENTE-DIVOOX (18 nov 2026): los mensajes del Agente Divoox en inglés. Se suman a MENSAJES_EN
 * (candado C-INGLES-PRINCIPAL).
 */
export const MENSAJES_EN_AGENTES: [string, string][] = [
  // C-FONDO-PROPIO-GERENTE. La constancia de fondos propios se mantiene separada del recibo bancario.
  [
    'La imagen no corresponde a este tipo de carga.',
    'This image does not match the funding source.',
  ],
  [
    'No encontramos la imagen de este Gerente. Vuelve a subirla.',
    'We couldn’t find this manager’s image. Upload it again.',
  ],
  [
    'Indica si adjuntas una constancia interna.',
    'Indicate whether you’re attaching an internal record.',
  ],
  [
    'Esa constancia o el comprobante ya corresponde a otra carga.',
    'The internal record or receipt is already linked to another deposit.',
  ],
  [
    'La constancia solo corresponde al fondo propio.',
    'This record is only for funds provided by the manager.',
  ],
  [
    'La constancia solo sirve para una carga de fondo propio.',
    'You can only use this record for funds provided by the manager.',
  ],
  ['El seguimiento cambió. Actualiza la lista.', 'Follow-up changed. Refresh the list.'],
  ['Conductor no válido.', 'Invalid driver.'],
  ['No tienes acceso a este seguimiento.', 'You cannot access this follow-up.'],
  ['Este conductor no pertenece a tu equipo.', 'This driver is not on your team.'],
  // C-FICHA-ZONA
  ['No encontramos al conductor en tu zona.', 'We couldn’t find this driver in your zone.'],
  ['Sin permiso para consultar fichas.', 'You don’t have permission to view driver records.'],
  ['Sin permiso para pedir correcciones.', 'You don’t have permission to request corrections.'],
  ['Ya se pidió esa corrección.', 'This correction has already been requested.'],
  [
    'Solo se puede pedir corregir un documento en revisión.',
    'You can only request a correction for a document under review.',
  ],
  ['Documento no disponible.', 'Document unavailable.'],
  // C-GERENTE-OPERACIONES (8 dic 2026).
  [
    'Solo el Gerente de Zona maneja su equipo de operaciones.',
    'Only the Zone Manager manages their operations team.',
  ],
  [
    'Tu panel está bloqueado. Pídele a tu Gerente de Zona que lo reactive.',
    'Your panel is locked. Ask your Zone Manager to reactivate it.',
  ],
  [
    'Tu panel quedó bloqueado por varios PIN equivocados. Pídele a tu Gerente de Zona que lo reactive.',
    'Your panel was locked after several wrong PINs. Ask your Zone Manager to reactivate it.',
  ],
  [
    'Esa venta pasa tu tope de ventas del día. Habla con tu Gerente de Zona.',
    'That sale goes over your daily sales limit. Talk to your Zone Manager.',
  ],
  [
    'Ese pago pasa tu tope de pagos del día. Habla con tu Gerente de Zona.',
    'That payment goes over your daily payment limit. Talk to your Zone Manager.',
  ],
  ['La parte va de 0 % a 50 %.', 'The share goes from 0% to 50%.'],
  ['Ese tope diario está fuera de los límites.', 'That daily limit is out of range.'],
  ['Escribe un celular válido.', 'Enter a valid mobile number.'],
  [
    'Ese celular ya entra a un panel de Gerente. Usa otro número.',
    'That mobile number already signs in to a Manager panel. Use another number.',
  ],
  [
    'Llegaste al máximo de Gerentes de Operaciones. Quita uno para agregar otro.',
    'You’ve reached the maximum number of Operations Managers. Remove one to add another.',
  ],
  ['Ese Gerente de Operaciones no es de tu equipo.', 'That Operations Manager isn’t on your team.'],
  // C-OPERACIONES-DESDE-SUPERADMIN (10 dic 2026).
  [
    'Ese Gerente de Zona está suspendido. Reactívalo antes de agregarle un Gerente de Operaciones.',
    'That Zone Manager is suspended. Reactivate them before adding an Operations Manager.',
  ],
  [
    'Este Gerente de Zona ya tiene el máximo de Gerentes de Operaciones.',
    'This Zone Manager already has the maximum number of Operations Managers.',
  ],
  ['Es más de lo que tiene en mano.', 'That’s more than they have on hand.'],
  ['Escribe su nombre y apellido.', 'Enter their first and last name.'],
  // C-OPERACIONES-PERFIL (8 dic 2026): «Mi perfil» del Gerente de Operaciones.
  [
    'Para vender saldo, carga tu pago móvil en «Mi perfil». Lo demás lo puedes seguir haciendo.',
    'To sell balance, add your Pago Móvil details in “My profile.” Everything else still works.',
  ],
  [
    '«Mi perfil» es del Gerente de Operaciones. Tus datos van en «Datos para mi equipo».',
    '“My profile” is for Operations Managers. Your details go in “Details for my team.”',
  ],
  [
    'Escribe tu horario, por ejemplo los días y las horas.',
    'Enter your hours, for example the days and times.',
  ],
  ['En tu país no se cobra por pago móvil.', 'Pago Móvil isn’t used in your country.'],
  ['Elige tu banco.', 'Choose your bank.'],
  [
    'Escribe la cédula con su letra, por ejemplo V-12345678.',
    'Enter the ID with its letter, for example V-12345678.',
  ],
  ['En tu país no se pide el RIF.', 'A RIF isn’t required in your country.'],
  ['Esa persona no es de tu equipo.', 'That person isn’t on your team.'],
  ['Elige una de las ciudades de tu zona.', 'Choose one of the cities in your zone.'],
  ['Solo puedes anular las ventas que hiciste tú.', 'You can only void sales you made.'],
  ['El cierre del día lo hace tu Gerente de Zona.', 'Your Zone Manager closes the day.'],
  // C-CARGAR-SALDO-GERENTE (8 dic 2026).
  ['Escribe el monto.', 'Enter the amount.'],
  [
    'El monto en bolívares es solo para cargar saldo.',
    'The amount in bolívares is only for loading balance.',
  ],
  [
    'Hoy no hay tasa del día para convertir los bolívares. Escribe el monto en dólares.',
    'There’s no exchange rate today to convert the bolívares. Enter the amount in dollars.',
  ],
  ['La billetera es solo del Gerente de Zona.', 'The wallet is for the Zone Manager only.'],
  [
    'No pudimos abrir tu billetera. Revisa tu conexión e inténtalo otra vez.',
    'We couldn’t open your wallet. Check your connection and try again.',
  ],
  ['No encontramos esa captura.', 'We couldn’t find that screenshot.'],
  // C-REABRIR-CIUDAD (7 dic 2026).
  [
    'No pudimos guardar la ciudad. Revisa sus datos.',
    'We couldn’t save the city. Check its details.',
  ],
  // C-REGISTRO-GERENTE (7 dic 2026).
  [
    'Solo el Gerente de Zona registra conductores desde aquí.',
    'Only the Zone Manager can register drivers from here.',
  ],
  // C-VENTA-DOS-MONEDAS (13 dic 2026).
  ['Solo en Venezuela se cobra en bolívares.', 'Only in Venezuela can you collect in bolívares.'],
  [
    'Todavía no hay tasa del día. Intenta de nuevo en unos minutos.',
    'Today’s exchange rate isn’t available yet. Try again in a few minutes.',
  ],
  [
    'Cobrar en efectivo todavía no está disponible en tu ciudad.',
    'Cash out isn’t available in your city yet.',
  ],
  [
    'Ya tienes un código vivo. Úsalo o cancélalo antes de pedir otro.',
    'You already have an active code. Use it or cancel it before getting another one.',
  ],
  ['Ese monto está por debajo del mínimo.', 'That amount is below the minimum.'],
  [
    'En efectivo solo se entregan dólares enteros. El resto se queda en tu billetera.',
    'Cash is paid in whole dollars only. The rest stays in your wallet.',
  ],
  [
    'No tienes ganancias suficientes para ese monto.',
    'You don’t have enough earnings for that amount.',
  ],
  [
    'Ese monto pasa lo que puedes cobrar en efectivo hoy.',
    'That amount is more than you can cash out today.',
  ],
  ['No tienes un código vivo.', 'You don’t have an active code.'],
  [
    'Tu venta de saldo está suspendida. Habla con Divoox.',
    'Your balance sales are suspended. Contact Divoox.',
  ],
  [
    'Los pagos están bloqueados por varios códigos equivocados. Habla con Divoox para reactivarlos.',
    'Payouts are locked after several wrong codes. Contact Divoox to turn them back on.',
  ],
  [
    'Ese código no sirve, ya se usó o se venció. Pídele al conductor que te lo muestre de nuevo.',
    'That code isn’t valid, was already used, or expired. Ask the driver to show it to you again.',
  ],
  ['Ese código no sirve.', 'That code isn’t valid.'],
  [
    'Ese código ya se pagó. No entregues el dinero otra vez.',
    'That code was already paid. Don’t hand over the money again.',
  ],
  [
    'Ese código ya se venció o el conductor lo canceló.',
    'That code expired or the driver canceled it.',
  ],
  ['Ese pago pasa tu tope por pago.', 'That payout is over your per-payout limit.'],
  [
    'Tu fondo no alcanza para este pago. Pídele a Divoox que te recargue el fondo.',
    'Your float doesn’t cover this payout. Ask Divoox to top up your float.',
  ],
  ['Ese pago pasa tu tope del día.', 'That payout is over your daily limit.'],
  [
    'No encontramos a un conductor de tu ciudad con ese dato. Revísalo con él.',
    'We couldn’t find a driver in your city with that information. Check it with the driver.',
  ],
  [
    'La venta de saldo del Gerente de Zona todavía no está encendida en tu ciudad.',
    'Zone Manager balance sales aren’t turned on in your city yet.',
  ],
  [
    'Busca de nuevo al conductor antes de venderle saldo.',
    'Look up the driver again before selling balance.',
  ],
  [
    'Llegaste al tope de saldo vendido sin entregar a Divoox. Entrega lo vendido para seguir.',
    'You’ve reached the limit of balance sold but not yet handed over to Divoox. Hand it over to keep selling.',
  ],
  ['No encontramos a ese conductor en tu ciudad.', 'We couldn’t find that driver in your city.'],
  [
    'Ese monto pasa el máximo permitido de Divoox por anotación.',
    'That amount is over the Divoox maximum per entry.',
  ],
  ['Escribe el número del comprobante.', 'Enter the receipt number.'],
  ['Ese Gerente de Zona no vende saldo.', 'That Zone Manager doesn’t sell balance.'],
  // C-PALANCA-KYC
  [
    'Tu cuenta no tiene permiso para registrar ni verificar conductores. Si lo necesitas, pídeselo a Divoox.',
    'Your account doesn’t have permission to register or verify drivers. If you need it, ask Divoox.',
  ],
  ['Ese Gerente de Zona no tiene panel.', 'That Zone Manager doesn’t have a panel.'],
  // C-PALANCAS-GERENTE
  [
    'Tu cuenta no tiene permiso para ver esta sección. Si lo necesitas, pídeselo a Divoox.',
    'Your account doesn’t have permission to see this section. If you need it, ask Divoox.',
  ],
  ['Ese permiso no existe.', 'That permission doesn’t exist.'],
  [
    'Ese permiso todavía no tiene su pantalla: sigue cerrado para todos.',
    'That permission doesn’t have its screen yet: it stays closed for everyone.',
  ],
  [
    'Ese permiso no aplica a ese tipo de gerente.',
    'That permission doesn’t apply to that kind of manager.',
  ],
  ['Esa persona ya no tiene panel de gerencia.', 'That person no longer has a management panel.'],
  ['Elige una ciudad o un tipo de gerente.', 'Choose a city or a kind of manager.'],
  ['Ese gerente de operaciones no existe.', 'That Operations Manager doesn’t exist.'],
  [
    'Ese comprobante ya se usó para este Gerente de Zona. Escribe el número del pago nuevo.',
    'That receipt was already used for this Zone Manager. Enter the number of the new payment.',
  ],
  ['El Gerente de Zona no tiene tanto fondo.', 'The Zone Manager doesn’t have that much float.'],
  [
    'El Gerente de Zona no debe tanto por saldo vendido.',
    'The Zone Manager doesn’t owe that much for balance sold.',
  ],
  [
    'Ese código ya no sirve. Vuelve a entrar para recibir uno nuevo.',
    'That code no longer works. Sign in again to get a new one.',
  ],
  [
    'Ese enlace ya se usó o se venció. Pide uno nuevo.',
    'That link was already used or expired. Ask for a new one.',
  ],
  ['Ya hay un Gerente de Zona con ese correo.', 'There’s already a Zone Manager with that email.'],
  [
    'Solo las ciudades de Venezuela pagan en bolívares.',
    'Only cities in Venezuela pay out in bolívares.',
  ],
  [
    'En dólares el mínimo tiene que ser un número entero.',
    'In dollars, the minimum has to be a whole number.',
  ],
  [
    'La contraseña debe tener al menos 10 caracteres.',
    'Your password must be at least 10 characters long.',
  ],
  [
    'Demasiadas búsquedas sin resultado. Espera una hora o habla con Divoox.',
    'Too many lookups with no result. Wait an hour or contact Divoox.',
  ],
  [
    'Esa venta ya quedó hecha. Empieza una venta nueva.',
    'That sale was already completed. Start a new sale.',
  ],
  ['Escribe el teléfono o el código del conductor.', 'Enter the driver’s phone number or code.'],
  // Paquete E (30 nov 2026): PIN, anular, caja, liquidación, doble firma y nombrar desde una cuenta.
  [
    'Tu panel está bloqueado. Habla con Divoox para reactivarlo.',
    'Your panel is locked. Contact Divoox to unlock it.',
  ],
  ['Esa venta pasa tu tope de ventas del día.', 'That sale goes over your daily sales limit.'],
  ['El PIN son 4 números.', 'The PIN is 4 digits.'],
  [
    'Ese PIN es muy fácil de adivinar. Elige otro.',
    'That PIN is too easy to guess. Choose another one.',
  ],
  ['Primero crea tu PIN de 4 números.', 'First create your 4-digit PIN.'],
  [
    'Tu panel quedó bloqueado por varios PIN equivocados. Habla con Divoox para reactivarlo.',
    'Your panel was locked after several wrong PINs. Contact Divoox to unlock it.',
  ],
  [
    'PIN equivocado. Con cinco seguidos tu panel se bloquea.',
    'Wrong PIN. Five in a row lock your panel.',
  ],
  ['Esa alerta ya se revisó.', 'That alert was already reviewed.'],
  ['Esa venta no existe.', 'That sale doesn’t exist.'],
  ['Esa venta ya se anuló.', 'That sale was already reversed.'],
  [
    'Una venta solo se anula en sus primeros 10 minutos. Habla con Divoox.',
    'A sale can only be reversed within its first 10 minutes. Contact Divoox.',
  ],
  [
    'El conductor ya usó ese saldo. La venta no se puede anular desde aquí. Habla con Divoox.',
    'The driver already used that balance. The sale can’t be reversed from here. Contact Divoox.',
  ],
  ['Esa liquidación no existe.', 'That settlement doesn’t exist.'],
  ['Esa liquidación ya está pagada.', 'That settlement is already paid.'],
  ['Escribe la referencia del pago.', 'Enter the payment reference.'],
  [
    'Ese comprobante ya está esperando su segunda firma.',
    'That receipt is already waiting for its second signature.',
  ],
  ['Ese fondo ya no espera firma.', 'That float is no longer waiting for a signature.'],
  [
    'La segunda firma tiene que ser de otra persona del equipo.',
    'The second signature must come from another team member.',
  ],
  ['Esa cuenta no existe o está apagada.', 'That account doesn’t exist or is turned off.'],
  ['Esa cuenta ya vende saldo.', 'That account already sells balance.'],
  [
    'Ya hay un Gerente de Zona con el correo de esa cuenta.',
    'There’s already a Zone Manager with that account’s email.',
  ],
  // C-AGENTE-SOLO-CELULAR
  [
    'No pudimos mandarte el código por WhatsApp. Intenta de nuevo en un minuto.',
    'We couldn’t send your code on WhatsApp. Try again in a minute.',
  ],
  [
    'Esa cuenta no tiene celular. El Gerente de Zona entra con su celular: agrégalo primero.',
    'That account has no phone number. Zone Managers sign in with their phone: add it first.',
  ],
  [
    'Ya hay un Gerente de Zona con ese celular.',
    'There’s already a Zone Manager with that phone number.',
  ],
  [
    'Escribe el celular con su código de país (+58…, +1…).',
    'Enter the phone number with its country code (+58…, +1…).',
  ],
  [
    'Escribe el celular del Gerente de Zona: entra con él.',
    'Enter the Zone Manager’s phone number: they sign in with it.',
  ],
  // C-UN-GERENTE-VENDE
  [
    'Primero nombra al Gerente de Zona de esa zona: quien vende saldo es él.',
    'First name the Zone Manager for that zone: they are the one who sells balance.',
  ],
  [
    'Esa cuenta no es la del Gerente de Zona de esa zona. Vende saldo solo el Gerente.',
    'That account isn’t the Zone Manager for that zone. Only the Zone Manager sells balance.',
  ],
  [
    'Esa zona ya tiene a su Gerente de Zona vendiendo saldo.',
    'That zone already has its Zone Manager selling balance.',
  ],
  [
    'Quien vende saldo es el Gerente de Zona: nómbralo desde su cuenta.',
    'The Zone Manager is the one who sells balance: name them from their account.',
  ],
  // C-PROMO-GERENTE (6 dic 2026): el saldo promocional del Gerente.
  ['El tope por persona y por día no es válido.', 'The per-person daily limit is not valid.'],
  ['Escribe el motivo (mínimo 10 letras).', 'Write the reason (at least 10 letters).'],
  [
    'Ese movimiento ya se registró con otros datos.',
    'That entry was already recorded with different details.',
  ],
  [
    'No puedes retirar más saldo promocional del que le queda sin usar.',
    'You cannot take back more promotional balance than they have left unused.',
  ],
  [
    'No encontramos a un cliente con ese dato. Revísalo con él.',
    'We could not find a customer with that detail. Check it with them.',
  ],
  ['El enlace de prueba debe empezar por https://', 'The proof link must start with https://'],
  [
    'No puedes darte saldo promocional a ti mismo.',
    'You cannot give promotional balance to yourself.',
  ],
  [
    'En tu ciudad el saldo promocional solo se da a conductores.',
    'In your city promotional balance can only be given to drivers.',
  ],
  [
    'Esa entrega ya quedó hecha. Empieza una nueva.',
    'That grant is already done. Start a new one.',
  ],
  [
    'Busca de nuevo a la persona antes de darle saldo.',
    'Look the person up again before giving them balance.',
  ],
  [
    'No te alcanza el saldo promocional. Pide a Divoox que te cargue más.',
    'You do not have enough promotional balance. Ask Divoox to load more.',
  ],
  [
    'Esa persona ya llegó al tope de saldo promocional de hoy.',
    "That person already reached today's promotional balance limit.",
  ],
  ['Escribe el teléfono o el código de la persona.', "Write the person's phone number or code."],
  // C-GERENTE-COMPLETA-VERIFICACION
  [
    'Solo el Gerente de Zona ve las verificaciones.',
    'Only the Zone Manager can see verifications.',
  ],
  [
    'Solo el Gerente de Zona completa verificaciones.',
    'Only the Zone Manager can complete verifications.',
  ],
  ['No llegaron las fotos.', 'The photos did not arrive.'],
  [
    'Marca la casilla: la persona está contigo y aceptó que tomes sus fotos para verificarla.',
    'Check the box: the person is with you and agreed to have their photos taken to verify them.',
  ],
  ['Toma al menos una foto.', 'Take at least one photo.'],
  [
    'La identidad de esta persona ya está aprobada. Solo falta lo de su vehículo.',
    "This person's identity is already approved. Only their vehicle is left.",
  ],
  // C-CAJA-GERENTE (8 dic 2026)
  [
    'Sube la captura del pago que le hiciste al Gerente. Sin captura no se anota.',
    'Upload the screenshot of the payment you sent the Zone Manager. Without it, nothing is recorded.',
  ],
  [
    'No encontramos la captura. Vuelve a subirla.',
    'We couldn’t find the screenshot. Upload it again.',
  ],
  [
    'Ese envío ya tiene su captura o no existe.',
    'That transfer already has its screenshot, or it doesn’t exist.',
  ],
  // C-GERENTE-DOS-CAJAS (8 dic 2026)
  [
    'El fondo para pagar conductores solo recibe cargas y devoluciones.',
    'The fund to pay drivers only takes loads and returns.',
  ],
  [
    'Hoy no hay tasa del día para pasar los dólares a bolívares. Escribe el monto en bolívares.',
    'There’s no exchange rate today to convert dollars to bolívares. Enter the amount in bolívares.',
  ],
  ['El monto en bolívares no es válido.', 'The amount in bolívares isn’t valid.'],
  [
    'El Gerente de Zona no tiene tanto fondo en bolívares.',
    'The Zone Manager doesn’t have that much in their bolívar fund.',
  ],
  // C-SALDO-PREPAGO-GERENTE (8 dic 2026)
  [
    'Tu saldo para vender no alcanza para esta venta. Pídele a Divoox que te lo recargue.',
    'Your balance to sell isn’t enough for this sale. Ask Divoox to top it up.',
  ],
  [
    'Tu fondo para pagar no alcanza para este pago. Pídele a Divoox que te lo recargue.',
    'Your fund to pay drivers isn’t enough for this payout. Ask Divoox to top it up.',
  ],
  // C-GERENTE-POR-CIUDAD (11 dic 2026).
  [
    'Ese conductor no es de tu tipo de vehículo. Lo atiende tu Gerente de Zona.',
    'That driver is not your vehicle type. Your Zone Manager takes care of them.',
  ],
  // C-CAJA-SIN-NEGATIVO y C-EFECTIVO-EN (9 dic 2026)
  [
    'Tu fondo para pagar no alcanza para este retiro. No transfieras de tu bolsillo: el retiro espera y Divoox ya sabe que debe recargarte.',
    'Your fund to pay drivers isn’t enough for this withdrawal. Don’t pay it out of your own pocket: the withdrawal waits and Divoox already knows it has to top you up.',
  ],
  [
    'Tu fondo para pagar está en bolívares, pero en tu ciudad el efectivo se entrega en dólares. No pagues este código: Divoox ya está avisado para arreglarlo.',
    'Your fund to pay drivers is in bolívares, but cash in your city is paid in dollars. Don’t pay this code: Divoox has been notified to fix it.',
  ],
  [
    'Tu fondo para pagar está en dólares, pero en tu ciudad el efectivo se entrega en bolívares. No pagues este código: Divoox ya está avisado para arreglarlo.',
    'Your fund to pay drivers is in dollars, but cash in your city is paid in bolívares. Don’t pay this code: Divoox has been notified to fix it.',
  ],
  // C-FONDO-PROPIO-GERENTE (23 dic 2026)
  [
    'Tu fondo propio anotado no alcanza para este pago. Dile a Divoox cuánto agregas de tu cuenta para que lo anote.',
    'Your own recorded fund isn’t enough for this payout. Tell Divoox how much you’re adding from your account so it can be recorded.',
  ],
  [
    'Tu fondo propio anotado no alcanza para este retiro. Todavía no transfieras: dile a Divoox cuánto agregas de tu cuenta para que lo anote.',
    'Your own recorded fund isn’t enough for this withdrawal. Don’t send it yet: tell Divoox how much you’re adding from your account so it can be recorded.',
  ],
  [
    'El fondo propio del Gerente se carga en bolívares y sin captura.',
    'The Manager’s own fund is loaded in bolívares and without a screenshot.',
  ],
  [
    'El fondo propio del Gerente solo se carga, con su nota y sin captura.',
    'The Manager’s own fund can only be loaded, with its note and no screenshot.',
  ],
  [
    'El fondo propio del Gerente es solo para la caja «Para pagar conductores».',
    'The Manager’s own fund is only for the “To pay drivers” account.',
  ],
  [
    'Escribe la nota: por qué el Gerente pone este fondo.',
    'Write the note: why the Manager is providing this fund.',
  ],
  [
    'Ese número de comprobante no sirve para esta carga. Escribe el del pago.',
    'That receipt number doesn’t work for this load. Enter the one from the payment.',
  ],
  [
    'En esa ciudad los bolívares los transfiere Divoox. Sube la captura del pago.',
    'In that city Divoox sends the bolívares. Upload the payment screenshot.',
  ],
  [
    'Hoy no hay tasa del día para medir el tope del fondo propio. Inténtalo más tarde.',
    'There’s no exchange rate today to check the limit for the Manager’s own fund. Try again later.',
  ],
  [
    'Ese monto pasa el máximo por carga del fondo propio en esta ciudad.',
    'That amount is over the limit per load for the Manager’s own fund in this city.',
  ],
  [
    'Esa carga ya quedó anotada. Mira el historial antes de repetirla.',
    'That load is already recorded. Check the history before repeating it.',
  ],
  [
    'Una devolución a Divoox no puede salir del fondo propio del Gerente.',
    'A return to Divoox can’t come out of the Manager’s own fund.',
  ],
  // C-OPERACIONES-BIENVENIDA (12 dic 2026)
  [
    'Ese Gerente de Operaciones no es de este Gerente.',
    'That Operations Manager isn’t on this Manager’s team.',
  ],
  ['Escribe el motivo.', 'Write the reason.'],
  // C-VENTA-MOTIVO (13 dic 2026)
  [
    'Ese conductor tiene su cuenta en pausa. Que escriba a soporte desde su app.',
    'That driver’s account is paused. Ask them to write to support from their app.',
  ],
  [
    'Ese conductor es de otra ciudad: le vende saldo el Gerente de Zona de su ciudad.',
    'That driver is from another city: their city’s Zone Manager sells them balance.',
  ],
  // C-DELEGAR-GERENTE (13 dic 2026)
  ['Esa herramienta solo la da Divoox.', 'Only Divoox can grant that tool.'],
  [
    'Tu cuenta de gerente no está completa para dar herramientas. Escríbele a Divoox.',
    'Your manager account isn’t complete enough to share tools. Write to Divoox.',
  ],
  [
    'Solo puedes dar a tu equipo las herramientas que tú tienes encendidas.',
    'You can only give your team the tools you have turned on.',
  ],
  [
    'Divoox dejó esta herramienta solo para ti: no se puede pasar a tu equipo.',
    'Divoox kept this tool for you only: it can’t be passed to your team.',
  ],
  ['Esa herramienta no se puede pasar al equipo.', 'That tool can’t be passed to the team.'],
  // C-RECARGA-PAGO-MOVIL (13 dic 2026).
  ['Tu cuenta todavía no tiene ciudad.', 'Your account has no city yet.'],
  [
    'La recarga con tu Gerente todavía no está encendida en tu ciudad.',
    'Top-ups with your Manager are not on in your city yet.',
  ],
  [
    'Tu ciudad todavía no tiene quién confirme recargas. Escribe a soporte.',
    'Your city has no one to confirm top-ups yet. Write to support.',
  ],
  [
    'Tu Gerente todavía no cargó su pago móvil. Escríbele por WhatsApp.',
    'Your Manager has not added their mobile payment yet. Message them on WhatsApp.',
  ],
  [
    'Tu Gerente no tiene saldo para vender en este momento. No le pagues todavía: ya le avisamos.',
    'Your Manager has no balance to sell right now. Do not pay yet: we already let them know.',
  ],
  [
    'Escribe la referencia del pago tal como sale en tu banco.',
    'Write the payment reference exactly as your bank shows it.',
  ],
  ['Elige el banco desde donde pagaste.', 'Choose the bank you paid from.'],
  ['Adjunta la captura del pago.', 'Attach the payment screenshot.'],
  [
    'La tasa BCV cambió mientras pagabas. Revisa el monto en bolívares y envíalo de nuevo.',
    'The BCV rate changed while you were paying. Check the bolívar amount and send it again.',
  ],
  [
    'Ya tienes recargas esperando a tu Gerente. Espera a que las confirme.',
    'You already have top-ups waiting for your Manager. Wait for them to confirm.',
  ],
  // C-RECARGA-SIN-COMPROBANTE (30 dic 2026).
  [
    'Ese pago ya lo registró tu Gerente. Revisa tu saldo y, si no lo ves, escríbele a tu Gerente.',
    'Your Manager already registered this payment. Check your balance and, if you don’t see it, write to your Manager.',
  ],
  [
    'Ese pago ya lo registraste y el saldo ya está en la cuenta del conductor. No hace falta hacer nada más.',
    'You already registered this payment and the balance is in the driver’s account. There is nothing else to do.',
  ],
  [
    'Registrar un pago sin el comprobante del conductor está apagado. No se acreditó nada.',
    'Registering a payment without the driver’s receipt is turned off. Nothing was credited.',
  ],
  [
    'Este pago lo escribiste tú: para cambiar el monto, marca que no llegó y regístralo de nuevo.',
    'You entered this payment: to change the amount, mark that it did not arrive and register it again.',
  ],
  ['Esto solo lo puede hacer el Gerente de Zona.', 'Only the Zone Manager can do this.'],
  [
    'Las recargas de esa ciudad las confirma otra persona.',
    'Someone else confirms top-ups for that city.',
  ],
  ['Busca de nuevo al conductor.', 'Find the driver again.'],
  [
    'Escribe la referencia completa, como sale en tu banco: al menos seis cifras.',
    'Enter the full reference as your bank shows it: at least six digits.',
  ],
  [
    'La tasa BCV cambió mientras escribías. Revisa el saldo y confirma de nuevo.',
    'The BCV rate changed while you were typing. Check the balance and confirm again.',
  ],
  [
    'Ese pago ya quedó registrado. Empieza uno nuevo.',
    'That payment is already registered. Start a new one.',
  ],
  [
    'Esa referencia ya se usó en otra recarga. No se acreditó nada. Revisa el número en tu banco.',
    'That reference was already used in another top-up. Nothing was credited. Check the number in your bank.',
  ],
  [
    'Ese conductor ya tiene un pago esperando en «Pagos reportados». Atiende primero esa tarjeta.',
    'That driver already has a payment waiting in “Reported payments.” Handle that card first.',
  ],
  [
    'Adjunta la captura de este pago: esa ya se usó.',
    'Attach this payment’s screenshot: that one was already used.',
  ],
  [
    'Esa referencia ya se usó con tu Gerente. Revisa el número en tu banco.',
    'That reference was already used with your Manager. Check the number in your bank.',
  ],
  ['Esa recarga no está en tu bandeja.', 'That top-up is not in your inbox.'],
  ['Esa recarga ya la marcaste como no llegó.', 'You already marked that top-up as not arrived.'],
  [
    'Esa recarga ya quedó aprobada y el saldo acreditado.',
    'That top-up was already approved and the balance credited.',
  ],
  [
    'Escribe por qué no llegó, para que el conductor lo corrija.',
    'Write why it did not arrive, so the driver can fix it.',
  ],
  // C-RECARGA-MONTO-RECIBIDO (24 dic 2026).
  ['Escribe el monto que llegó a tu banco.', 'Enter the amount that reached your bank.'],
  [
    'Esa llave es solo para recargas por pago móvil. Empieza una venta nueva.',
    'That key is only for mobile payment top-ups. Start a new sale.',
  ],
  [
    'Esa recarga tiene anotada una venta que no es de ese conductor. No se cambió nada: escríbele a Divoox para revisarla.',
    'That top-up has a sale on record that is not for that driver. Nothing was changed: write to Divoox to review it.',
  ],
  [
    'Esa recarga cambió. Actualiza la lista y revísala de nuevo.',
    'That top-up changed. Refresh the list and check it again.',
  ],
  ['Esa recarga no existe.', 'That top-up does not exist.'],
  ['Elige a un Gerente activo de esa ciudad.', 'Choose an active Manager in that city.'],
  ['Primero guarda el ajuste de esa ciudad.', 'Save that city’s settings first.'],
  // C-KYC-ZONA (15 dic 2026): las verificaciones de la ciudad del Gerente.
  [
    'Esto no es parte de las verificaciones de tu ciudad.',
    'This is not part of your city’s verifications.',
  ],
  [
    'No encontramos esa verificación en tu ciudad.',
    'We couldn’t find that verification in your city.',
  ],
  ['El servidor todavía está arrancando.', 'The server is still starting. Try again in a moment.'],
];
