## C-INGLES-SOLO · C-ASISTENTE-COMERCIO · C-ALTA-CON-PUNTO · C-AGUA-FOTO · C-FILA-CABE (14 dic 2026, Richard por Gerencia) — todos los países

**Qué se rompió.** Richard grabó cómo sube una pizza en Merchant: la pantalla «Añadir producto» era
larga, con el nombre en inglés, la descripción en inglés, calorías, marcas y opciones a la vista, y al
tocar Guardar no se veía si había funcionado. En la app en inglés la casilla obligatoria se llamaba
«Item name in Spanish». Además, el negocio nuevo no tenía un camino claro hasta recibir pedidos: la
portada, el horario y el encendido estaban repartidos en otras pantallas y en el panel web.

**Historial en git (nadie volvió obligatorio el inglés).** El formulario nació el 14 oct 2026
(fb21c955dd) con los campos en inglés a la vista; se le sumaron las marcas de dieta (3201d21520, 29 oct),
las opciones (0cd9c76d7f, 30 oct) y las calorías (66e8917b5a, 2 nov, de EE. UU., aplicadas a todos). El
alta pasó al panel web el 19 nov (b1ce01cc6f). El servidor siempre pidió solo nombre y precio. Lo que
trababa era la pantalla: el error salía abajo, fuera de la vista; guardar mientras la foto subía dejaba
el plato sin foto sin avisar; y el rótulo en inglés decía «in Spanish».

**Qué se hizo.**

- C-INGLES-SOLO: el inglés (nombre, descripción y categoría) lo escribe solo el servidor después de
  guardar (`apps/servidor/src/traduccionMenu.ts`, con el modelo barato, el tope del catálogo y el gasto
  anotado). Nunca pisa lo que el dueño escribió (`CASE WHEN … = ''`). Sin llave, guarda igual. El
  formulario muestra arriba nombre, precio, descripción y categoría; el inglés, las calorías, las marcas
  y las opciones van plegados en «+ Más detalles». El error sale arriba; si la foto sigue subiendo, avisa
  y no guarda. Prueba: `apps/servidor/src/inglesSolo.test.ts`.
- C-ASISTENTE-COMERCIO: un solo asistente en Merchant para todo tipo de comercio
  (`apps/restaurante/src/Asistente.tsx`): después del alta, productos con foto, nombre y precio viendo
  «Así te ven tus clientes», portada, horario simple y «Encender mi negocio». El inicio muestra «Termina
  de preparar tu negocio» mientras falte algo. `POST /datos/mi-restaurante/encender` pasa el revisor y
  abre el negocio solo si está aprobado y su lista de activación completa; si no, devuelve `faltan` (lo
  del revisor y lo de la lista, juntos). En una zona sin abrir queda «en revisión», nunca encendido. El
  teléfono del negocio es el celular de la cuenta si no se escribe otro. Pruebas:
  `apps/servidor/src/asistenteComercio.test.ts`, `apps/restaurante/src/asistenteLogica.test.ts`.
- C-ALTA-CON-PUNTO: el alta no se guarda sin tocar una sugerencia de dirección (sin el punto, el negocio
  caía en la ciudad por defecto y una recargadora de Venezuela veía tamaños y moneda de EE. UU.).
  Prueba: `apps/restaurante/src/altaRapidaLogica.test.ts`.
- C-AGUA-FOTO: cada botellón lleva su foto en la configuración del agua; guardar sin foto conserva la
  que tenía. En el asistente, la recargadora pone primero el precio de cada botellón (la recarga de ida y
  vuelta sale de ahí, no de un producto suelto). Prueba en `asistenteComercio.test.ts`.
- Capturas de la guía (C-CAPTURAS-ALMACEN): las 16 del asistente (`recorrido-asistente-*`,
  `recorrido-carga-rapida-revisar-*`) viven en `docs/capturas-almacen/` y se suben al almacén con
  `node scripts/docs/subir-capturas-almacen.mjs [pruebas|produccion]` ANTES de publicar.
- C-FILA-CABE: en «Mi catálogo» y «Menú» el título va en una línea y los botones bajan si no caben
  (antes «Mi catálogo» se partía en dos renglones a 375 px).

**Cómo comprobar.** `npx vitest run apps/servidor/src/asistenteComercio.test.ts
apps/servidor/src/inglesSolo.test.ts apps/restaurante/src/asistenteLogica.test.ts
apps/restaurante/src/altaRapidaLogica.test.ts`. A mano: cuenta nueva en Merchant, alta, cinco pasos,
«Encender mi negocio».

**Qué NO tocar.** No volver a poner el inglés, las calorías o las opciones a la vista ni obligatorios.
No encender el negocio sin el revisor ni saltar la lista de activación. No encender servicios de una
zona desde el asistente: eso lo decide Richard. No nombrar al proveedor de la traducción en ninguna
pantalla.

### C-AVISO-CARRO-SIN-CAMIONETA (13 dic 2026) — todos los países · app de clientes

- **Qué se rompió:** al pedir Carro, la app decía «Para 6, elige Camioneta» aunque la ciudad no tenía Camioneta (Valencia solo tiene Carro). Lo vio el auditor de tiendas en las fotos para Apple.
- **Causa real:** el aviso era un texto fijo; no miraba qué categorías traía la cotización.
- **Qué se hizo:** `avisoCarro()` (`apps/cliente/src/viajes/avisoCarro.ts`) elige el texto: con la categoría `xl` en `cotizacion.opciones`, el de siempre; sin ella, «Hasta 4 pasajeros con equipaje de mano» (en inglés, «Up to 4 riders with carry-on bags»).
- **Cómo comprobar:** `npx vitest run apps/cliente/src/viajes/avisoCarro.test.ts` (dos pruebas en rojo con el texto fijo).
- **Qué NO tocar:** no volver a nombrar una categoría que la ciudad no ofrece.
