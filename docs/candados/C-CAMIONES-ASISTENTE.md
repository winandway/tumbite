## C-CAMIONES-ASISTENTE · pedir un camión son cuatro preguntas y un resumen (28 dic 2026, lámina aprobada por Richard: «Sí, así») — Venezuela, visible desde cualquier país · app del cliente, Driver y servidor

- **Qué pasaba:** el formulario era una sola pantalla larga con todo lo opcional en el medio, y quien ya tenía un pedido abierto no lo sabía.
- **Qué se hizo:** qué lleva, dónde se recoge, dónde se entrega, qué día y a qué hora; después el resumen, que ya se puede enviar. Lo opcional (fotos, tipo de camión, ayudantes, piso y ascensor, punto de referencia, quién recibe, peso y tipo de carga) se agrega desde ahí, cada cosa en su pantalla. Quien ya tiene un pedido abierto ve «Ya tienes un pedido hecho».
- **El número del botón es de verdad:** `GET /datos/camiones/alcance` cuenta con la misma función que manda los avisos, y mirar no avisa ni escribe. Si no contesta, el botón dice «Enviar mi pedido» y nunca frena.
- **Tocar un lugar pasa a la siguiente pregunta en ese mismo toque** (`alTocar` en `barrios.ts`), antes de que llegue su punto: Safari solo deja abrir el teclado dentro del toque. Un punto que llega tarde no pisa lo que la persona escribió al volver.
- **Nadie se queda trabado:** un lugar sin punto se manda con el nombre que escribió («Seguir sin marcarlo en el mapa»).
- **Las fotos son privadas** (`fotosCarga.ts`): sueltas las ve solo quien las subió; enviadas, solo los conductores que pueden contestar esa carga y el contratado. Se piden con la sesión, se borran solas y con la cuenta.
- **El tipo de camión filtra** los avisos, la lista del conductor, las ciudades cercanas y el número del botón. Con un camión en particular no se pregunta.
- **Límite:** nadie revisa si una foto muestra un teléfono o una dirección.
- **Cómo comprobar:** `npx vitest run apps/cliente/src/camiones apps/servidor/src/camiones/asistente.test.ts apps/repartidor/src/camiones/cargas.test.ts`. ROJO visto quitando el salto en el mismo toque, la guarda del punto tardío, las fotos del envío, «La misma persona», la puerta de las fotos y el filtro por tipo en los avisos y en la lista del conductor.
- **Qué NO tocar:** no volver obligatorio nada de «Si quieres, agrega»; no mandar a otra pantalla a quien tiene un pedido abierto; la ruta de alcance y las de fotos van antes de `/camiones/:id`.
