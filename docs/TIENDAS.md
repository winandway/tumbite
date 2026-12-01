# Divoox — Publicación en App Store y Google Play

> Estado (12 oct 2026, noche): 🟡 **todo listo de nuestro lado**. Bloqueado solo por las cuentas de desarrollador de Apple y Google a nombre de Windoce LLC y la cuenta de Expo (EAS) de la empresa. El día que existan, se compila y se sube el mismo día.

## Las tres apps

| App         | Nombre en la tienda | Identificador (no se cambia nunca) | Para quién                                      | Tablet |
| ----------- | ------------------- | ---------------------------------- | ----------------------------------------------- | ------ |
| Cliente     | Divoox              | `com.windoce.tumbite`              | quien pide comida                               | No     |
| Repartidor  | Divoox Driver       | `com.windoce.tumbite.driver`       | repartidores                                    | No     |
| Restaurante | Divoox Restaurants  | `com.windoce.tumbite.restaurants`  | el mostrador del restaurante (tablet o celular) | Sí     |

Versión de tienda: **1.0.0** el primer envío (en `app.json` dice 0.1.0; se sube a 1.0.0 al compilar para la tienda).

## Direcciones que piden las tiendas (ya están en vivo)

Todas en inglés, que es el idioma principal y el que rige en los textos legales. La misma página en español está bajo `/es` (por ejemplo `https://divoox.com/es/privacy`). A las tiendas se les dan las de abajo.

- Política de privacidad: `https://divoox.com/privacy`
- Términos: `https://divoox.com/terms`
- Términos para restaurantes: `https://divoox.com/restaurant-terms`
- Términos para repartidores: `https://divoox.com/driver-terms`
- Borrar la cuenta (Google Play → Seguridad de los datos → «enlace para borrar la cuenta»): `https://divoox.com/delete-account`
- Soporte: `https://divoox.com/support`
- Guías públicas (sirven de «marketing URL»): `https://divoox.com/docs`
- Sitio: `https://divoox.com`

## Permisos: cada app pide solo lo que usa (candado C-TIENDAS-PERMISOS)

Comprobado el 12 oct 2026 con la configuración final de Expo (lo que de verdad va dentro de la app):

| App         | iPhone pide                                           | Android pide                     | Para qué (texto que ve la persona, en inglés y en español)                                                                            |
| ----------- | ----------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Cliente     | Ubicación mientras se usa · Cámara y fotos (opcional) | Ubicación · Cámara (opcional)    | Mostrar los restaurantes cercanos y entregar el pedido · Foto de la puerta de una dirección guardada (15 nov 2026, C-FOTO-PUERTA)     |
| Repartidor  | Ubicación mientras se usa · Cámara                    | Ubicación · Cámara               | Ofrecer pedidos cercanos y mostrar la ruta · Foto del pedido al recogerlo y al entregarlo, y del documento y la cara para verificarse |
| Restaurante | Nada                                                  | Nada (solo el volumen del aviso) | —                                                                                                                                     |

- Se apagaron los textos genéricos que meten las librerías sin preguntar (Face ID, ubicación siempre, movimiento, micrófono) y los permisos de almacenamiento y grabación de Android. Apple rechaza los textos genéricos y Google pregunta por cada permiso de más.
- La app del restaurante no suena con la pantalla bloqueada (eso pediría «audio en segundo plano», que Apple revisa con lupa): con la app cerrada, el pedido llega como notificación con sonido.
- Los textos de los permisos están en español en `apps/<app>/idiomas/es.json`.

## Fichas de la tienda

> **Revisadas el 19 oct 2026:** Apple Pay y Google Pay se quitaron de la descripción hasta que estén encendidos (prometerlos haría rechazar la app); la ubicación del repartidor en segundo plano quedó declarada en la privacidad y en las notas para el revisor. Las capturas se sacan al final, del recorrido real.

Límites: Apple, nombre y subtítulo 30 caracteres, texto promocional 170, palabras clave 100; Google, descripción corta 80. Todo lo de abajo cabe.

### Divoox (cliente)

- **Subtítulo** EN: Local food, delivered fast · ES: Comida local, rápido a tu puerta
- **Texto promocional** EN: Order from local restaurants, see the full price before you pay, and follow your driver live. Changed your mind? Cancel before it’s cooking and get it all back.
- **Texto promocional** ES: Pide a restaurantes locales, ve el precio completo antes de pagar y sigue a tu repartidor en vivo. ¿Cambiaste de idea? Cancela antes de que cocinen y te devolvemos todo.
- **Descripción corta (Google)** EN: Local restaurants, honest prices, and live tracking to your door. · ES: Restaurantes locales, precios claros y seguimiento en vivo hasta tu puerta.
- **Descripción** EN:
  Divoox brings you the best local restaurants with prices you can trust.
  • See every cost before you pay: food, delivery, service, and tip. No surprises.
  • Pay with your card right inside the app.
  • Save your favorite restaurants and your addresses, and use coupons at checkout.
  • Follow your order live: in the kitchen, on the way, and on the map until it reaches your door.
  • 100% of your tip goes to your driver.
  • Changed your mind? Cancel before the restaurant accepts and get a full refund. If a restaurant doesn’t confirm within 10 minutes, we cancel and refund you automatically.
  • Every restaurant and driver is identity-verified by our team.
  • Rewards for coming back: birthday gifts, punch cards, and welcome-back offers.
  • In English and Spanish.
- **Descripción** ES:
  Divoox te trae los mejores restaurantes locales con precios en los que puedes confiar.
  • Ves cada costo antes de pagar: comida, envío, servicio y propina. Sin sorpresas.
  • Pagas con tarjeta dentro de la app.
  • Guardas tus restaurantes favoritos y tus direcciones, y usas cupones al pagar.
  • Sigues tu pedido en vivo: en la cocina, en camino y en el mapa hasta tu puerta.
  • El 100 % de la propina es para tu repartidor.
  • ¿Cambiaste de idea? Cancela antes de que el restaurante acepte y te devolvemos todo. Si un restaurante no confirma en 10 minutos, lo cancelamos y te devolvemos el dinero solos.
  • Cada restaurante y cada repartidor está verificado por nuestro equipo.
  • Premios por volver: regalo de cumpleaños, tarjeta de sellos y ofertas de bienvenida.
  • En inglés y en español.
- **Palabras clave** EN: food delivery,restaurants,takeout,order food,pizza,local,dinner,lunch,delivery app,Miami
- **Palabras clave** ES: comida a domicilio,restaurantes,pedir comida,delivery,pizza,cena,almuerzo,local,Miami
- **Categoría:** Food & Drink · **Clasificación:** 4+ / Everyone (ver respuestas abajo)

### Divoox Driver

- **Subtítulo** EN: Deliver on your schedule · ES: Reparte a tu ritmo
- **Texto promocional** EN: See what you earn before you accept, keep 100% of your tips, and cash out to your bank. Declining an order never lowers your level.
- **Texto promocional** ES: Ves cuánto ganas antes de aceptar, el 100 % de la propina es tuyo y retiras a tu banco. Rechazar un pedido nunca te baja de nivel.
- **Descripción corta (Google)** EN: Deliver with Divoox: clear pay, full tips, and cash out anytime. · ES: Reparte con Divoox: pago claro, propina completa y retiros cuando quieras.
- **Descripción** EN:
  Deliver with Divoox whenever you want.
  • See the pay and distance of every order before you accept.
  • Keep 100% of your tips. They never top up your base pay.
  • A bank-style wallet: balance, earnings, tips, and every movement. Cash out to your bank anytime.
  • Declining an order never hurts your level. Levels unlock perks as you grow.
  • Your ID is verified once, right from the app, so customers know who’s at their door.
  • Report a problem in one tap and a real person answers.
  • In English and Spanish.
- **Descripción** ES:
  Reparte con Divoox cuando quieras.
  • Ves el pago y la distancia de cada pedido antes de aceptar.
  • El 100 % de la propina es tuyo. Nunca se usa para completar tu pago.
  • Una billetera como la de un banco: saldo, ganancias, propinas y cada movimiento. Retiras a tu banco cuando quieras.
  • Rechazar un pedido nunca te baja de nivel. Los niveles te dan beneficios a medida que creces.
  • Verificas tu identidad una sola vez desde la app, para que el cliente sepa quién toca su puerta.
  • Reportas un problema con un toque y te contesta una persona.
  • En inglés y en español.
- **Palabras clave** EN: delivery driver,courier,gig work,earn money,flexible job,food delivery,tips,side income
- **Palabras clave** ES: repartidor,trabajo flexible,ganar dinero,delivery,propinas,reparto,ingreso extra
- **Categoría:** Business · **Clasificación:** 4+ / Everyone

### Divoox Restaurants

- **Subtítulo** EN: Orders for your restaurant · ES: Pedidos para tu restaurante
- **Texto promocional** EN: A loud alarm for every new order, a traffic light that shows what’s late, and a clear breakdown of what you earn. Lower commissions, no lock-in.
- **Texto promocional** ES: Una alarma fuerte para cada pedido nuevo, un semáforo que muestra lo atrasado y el desglose claro de lo que ganas. Comisiones más bajas, sin permanencia.
- **Descripción corta (Google)** EN: Receive Divoox orders with an alarm, a traffic light, and clear payouts. · ES: Recibe pedidos de Divoox con alarma, semáforo y pagos claros.
- **Descripción** EN:
  Run your Divoox orders from a tablet or phone at the counter.
  • A loud alarm until someone accepts the order. Choose the prep time in one tap.
  • A traffic light on every order: green on time, yellow running late, red needs attention.
  • Mark orders ready and we send the closest driver.
  • Your dashboard: orders, sales, top dishes, real kitchen time vs. promised, and ratings.
  • Rewards your regulars love: birthday gifts, punch cards, and welcome-back offers.
  • Lower commissions and a full breakdown of every order. No lock-in contracts.
  • In English and Spanish.
- **Descripción** ES:
  Maneja los pedidos de Divoox desde una tablet o un celular en el mostrador.
  • Una alarma fuerte hasta que alguien acepta el pedido. Eliges el tiempo de preparación con un toque.
  • Un semáforo en cada pedido: verde a tiempo, amarillo atrasándose, rojo necesita atención.
  • Marcas el pedido listo y enviamos al repartidor más cercano.
  • Tu tablero: pedidos, ventas, platos más vendidos, tiempo real de cocina contra el prometido y calificación.
  • Premios que tus clientes fieles valoran: cumpleaños, tarjeta de sellos y bienvenida.
  • Comisiones más bajas y el desglose de cada pedido. Sin contratos de permanencia.
  • En inglés y en español.
- **Palabras clave** EN: restaurant orders,order manager,tablet POS,delivery orders,kitchen,restaurant app,merchant
- **Palabras clave** ES: pedidos restaurante,tablet,delivery,cocina,app restaurante,comercio,gestión de pedidos
- **Categoría:** Business · **Clasificación:** 4+ / Everyone

## Respuestas de los cuestionarios

### Clasificación por edad (Apple y Google, las tres apps)

Sin violencia, sin contenido sexual, sin apuestas, sin compras de alcohol o tabaco dentro de la app (si un restaurante vende alcohol más adelante, se revisa esta respuesta antes). Resultado esperado: **4+ / Everyone** (Google: IARC «Everyone» o «Teen» según el cuestionario; se acepta lo que salga).

**Respuestas verdaderas del cuestionario de Google (IARC), actualizadas el 16 nov 2026** por el chat, las reseñas y la ubicación compartida (C-MODERACION, C-BORRADO-CHAT):

| Pregunta del cuestionario                                           | Cliente | Driver | Restaurants | Por qué                                                                                                                                                     |
| ------------------------------------------------------------------- | ------- | ------ | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ¿Los usuarios pueden comunicarse o interactuar entre sí?            | Sí      | Sí     | Sí          | Chat solo entre el cliente y el repartidor (o conductor) de un pedido o viaje en curso; se cierra al terminar. El restaurante responde reseñas.             |
| ¿Hay contenido generado por usuarios que otros ven?                 | Sí      | Sí     | Sí          | Reseñas públicas con comentario, fotos y mensajes del chat. Hay botón «Reportar», bloqueo, filtro de palabras y bandeja del equipo (respuesta en 24 horas). |
| ¿La app comparte la ubicación del usuario con otros usuarios?       | Sí      | Sí     | No          | El punto de entrega va al repartidor asignado; la posición del repartidor la ve el cliente de ese pedido. Solo mientras dura el pedido.                     |
| ¿Permite compras digitales?                                         | No      | No     | No          | Comida, entregas y viajes: bienes y servicios físicos, cobrados con Stripe.                                                                                 |
| Violencia, sexo, lenguaje vulgar, drogas, alcohol, tabaco, apuestas | No      | No     | No          | No hay. El filtro tapa las palabras ofensivas del chat.                                                                                                     |

### Privacidad de Apple («App Privacy») y Seguridad de los datos de Google

Datos que se recogen, todos **ligados a la cuenta**. En Apple: **ninguno para rastrear** (el SDK de Meta es solo de Android y la vista web de la app no carga el píxel de Meta: C-META-MEDICION). En Google, Divoox y Divoox Driver para Android **comparten con Meta** datos para medir los anuncios (ver abajo); Divoox Merchant no.

| Dato                                                       | Cliente                                               | Repartidor                                           | Restaurante        | Para qué                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nombre, correo, teléfono                                   | Sí                                                    | Sí                                                   | Sí                 | La cuenta y el soporte                                                                                                                                                                                                                                                                                                    |
| Dirección de entrega                                       | Sí                                                    | —                                                    | Sí (local)         | Entregar el pedido                                                                                                                                                                                                                                                                                                        |
| Ubicación precisa                                          | Sí, solo con la app abierta                           | Sí, también en segundo plano mientras está conectado | —                  | Restaurantes cercanos; seguimiento del pedido en curso y ofertas cercanas                                                                                                                                                                                                                                                 |
| Historial de compras                                       | Sí                                                    | —                                                    | Sí (ventas)        | El servicio y los recibos                                                                                                                                                                                                                                                                                                 |
| Pagos                                                      | Lo maneja Stripe; Divoox no guarda números de tarjeta | Banco por Stripe                                     | Banco por Stripe   | Cobrar y pagar                                                                                                                                                                                                                                                                                                            |
| Fotos (documento y cara)                                   | —                                                     | Sí                                                   | Sí (dueño y local) | Verificar la identidad; las ve solo nuestro equipo                                                                                                                                                                                                                                                                        |
| Fotos del pedido (al recogerlo y al entregarlo)            | —                                                     | Sí                                                   | —                  | Probar la recogida y la entrega; las ven el cliente, el restaurante y el repartidor de ese pedido                                                                                                                                                                                                                         |
| Fotos de la puerta (opcionales, en una dirección guardada) | Sí                                                    | Las ve                                               | —                  | Que el repartidor encuentre la puerta; las ve solo el repartidor del pedido en curso; se borran con la dirección o con la cuenta (C-FOTO-PUERTA, C-BORRADO-DIRECCIONES). En Apple: «Fotos o videos», ligadas a la cuenta, sin rastreo. En Google: Fotos, recogidas, opcionales, funcionalidad de la app, se pueden borrar |
| Identificadores del dispositivo (notificaciones)           | Sí                                                    | Sí                                                   | Sí                 | Avisos del pedido                                                                                                                                                                                                                                                                                                         |
| Mensajes de soporte                                        | Sí                                                    | Sí                                                   | Sí                 | Atender quejas                                                                                                                                                                                                                                                                                                            |
| Mensajes del chat (texto y fotos)                          | Sí                                                    | Sí                                                   | —                  | Coordinar la entrega con la otra persona del pedido en curso; los ve esa persona y, si hay reporte, el equipo. Se borran con la cuenta (C-BORRADO-CHAT). En Google: «Mensajes → Otros mensajes en la app» y «Fotos», recogidos, funcionalidad de la app                                                                   |
| Reseñas, reportes y bloqueos                               | Sí                                                    | Sí                                                   | Sí (respuestas)    | Calificar, y moderar lo que publican otros. En Google: «Actividad en la app → Otro contenido generado por el usuario», recogido, funcionalidad y seguridad                                                                                                                                                                |
| Idioma del teléfono                                        | Sí                                                    | Sí                                                   | Sí                 | Mandar los avisos en el idioma de cada teléfono (C-AVISOS-IDIOMA). No es un dato que Google pida declarar aparte; va con el identificador del dispositivo                                                                                                                                                                 |

Google, además: los datos viajan cifrados; la persona puede pedir borrarlos (botón dentro de la app y en `https://divoox.com/delete-account`).

**SDK de Meta EN PAUSA en las apps (C-META-PAUSA-PLAY, 1 dic 2026, decisión de Gerencia).** Para que Driver con «Mi equipo» y Divoox lleguen hoy a Google Play, las versiones de este día salen SIN el SDK de Meta: el módulo `@tumbite/meta-eventos` no se enlaza (`expo.autolinking.exclude` en `apps/repartidor/package.json` y `apps/cliente/package.json`) y el plugin `meta-sdk-android` no está en sus `app.json`. La campaña mide con el píxel de la web, adonde llegan los anuncios. El SDK vuelve en la versión siguiente, junto con los formularios de abajo, que tramita Gerencia con Richard: primero Google aprueba la «Seguridad de los datos» y el «ID de publicidad»; después se quita la exclusión, se repone el plugin, se invierte el candado de `packages/movil/src/candadoMetaMedicion.test.ts` y se compila. Mientras siga en pausa, la «Seguridad de los datos» publicada («No data shared») es cierta.

**Formularios de Google Play (dictamen del auditor, 1 dic 2026, SDK de Meta: C-META-MEDICION).** Comunes a Divoox y Driver: cifrado en tránsito Sí; borrado Sí, con el enlace `https://divoox.com/delete-account`; nada efímero. Contenido de la app → ID de publicidad: **Sí**, para Estadísticas y Publicidad o marketing. Anuncios: **No** (la app no muestra anuncios). Meta cuenta como «compartido», no como proveedor de servicio, porque usa los datos de medición también para sus propios fines. Lo que sale a Meta desde la app: el SDK (instalación, aperturas, registro, viaje o envío pedido, compra del primer viaje en el cliente, documentos enviados y conductor activo en Driver, ID de publicidad, datos del aparato, IP). **No** salen correo, teléfono ni nombre: la API de Conversiones solo corre en registros de la web y el emparejamiento automático está apagado. Si se enciende, se marcan Correo y Teléfono como compartidos ese mismo día.

App del cliente (Divoox), filas que tocan a Meta (las demás quedan como están publicadas):

1. Ubicación aproximada: recogida y compartida, **obligatoria**. Recoger: funcionalidad, comunicaciones del desarrollador, prevención de fraude, estadísticas, publicidad o marketing. Compartir: estadísticas, publicidad o marketing. (Ubicación precisa: recogida, opcional, sin cambio.)
2. Historial de compras: recogido y compartido, obligatorio. Recoger: funcionalidad, publicidad o marketing. Compartir: publicidad o marketing.
3. Interacciones con la app: recogidas y compartidas, obligatorias. Recoger y compartir: estadísticas, publicidad o marketing.
4. ID del dispositivo u otros IDs (token de avisos, huella antifraude, ID de publicidad, ID de Meta): recogido y compartido, obligatorio. Recoger: funcionalidad, comunicaciones del desarrollador, prevención de fraude, estadísticas, publicidad o marketing. Compartir: estadísticas, publicidad o marketing.
5. Se recogen y no se comparten (sin cambio): nombre, correo, teléfono, ID de usuario, dirección, otra información, información de pago (la tarjeta la toma Stripe), mensajes del chat, fotos, historial de búsqueda, otro contenido del usuario, contactos e información de salud, tal como figuran en la ficha publicada.

App del conductor (Divoox Driver), filas que tocan a Meta (las demás quedan como están publicadas):

1. Ubicación aproximada: recogida y compartida, obligatoria. Recoger: funcionalidad, comunicaciones del desarrollador, prevención de fraude, estadísticas, publicidad o marketing. Compartir: estadísticas, publicidad o marketing.
2. Interacciones con la app: recogidas y compartidas, obligatorias. Recoger: funcionalidad, estadísticas, publicidad o marketing. Compartir: estadísticas, publicidad o marketing.
3. ID del dispositivo u otros IDs: recogido y compartido, obligatorio. Recoger: funcionalidad, comunicaciones del desarrollador, prevención de fraude, estadísticas, publicidad o marketing. Compartir: estadísticas, publicidad o marketing.
4. Información financiera: sin cambio, no se comparte.

Divoox Merchant: sin SDK de Meta. Mientras su vista web cargue el píxel, su formulario también tiene que declarar ID del dispositivo e interacciones como compartidos; con el arreglo de la vista web, «no se comparte nada» vuelve a ser cierto.

**Acceso a la app (Play Console → Contenido de la app → Acceso a la app):** usuario y contraseña de la cuenta de revisión del cliente (están fuera del repositorio, en la carpeta de configuración de la computadora; nunca aquí) y estas instrucciones:

```
Sign in with the customer account provided (no two-step verification). Test area: Novi, Michigan (address 27500 Novi Rd, Novi, MI 48377). Restaurant: Divoox Review Kitchen (open 24 hours). Payments are for physical goods (food and delivery) and use Stripe, not Google Play Billing; everything up to the payment sheet can be reviewed without a charge.
User-generated content and safety: chat exists only between the customer and the courier of an active order and closes when it ends. Every message from the other person and every public review has a "Report" button (reason + optional note); our team reviews reports within 24 hours. From the three-dots menu in the chat the user can block the other person; blocked people are listed under Account > Blocked people, with Unblock. An English/Spanish word filter masks offensive words in chat and holds offensive reviews for review. Contact: soporte+divoox@windoce.com.
Door photos: optional, up to three per saved address (My addresses). Only the courier assigned to an order sees them, only while the order is on its way. They are deleted with the address or the account.
Account deletion: My account > three dots > Delete my account (in the app), or https://divoox.com/delete-account. Chat messages and photos are deleted with the account.
```

### Notas para el revisor (se pegan en «App Review Information»)

EN: Divoox is a food delivery marketplace. Payments are for physical goods (food and delivery) and use Stripe, not in-app purchases. Customers’ location is only used while the app is open. Drivers’ location is also used in the background, only while they are online to receive or deliver orders (shown by a persistent notification on Android); it stops when they go offline. To test: sign in with the demo account below; a demo restaurant is open and approved in the test area. Account deletion: three-dot menu → “Delete my account.” Drivers photograph the closed order at pickup (the restaurant confirms it on its screen) and the delivery at the door; delivery is only allowed near the address, so the reviewer driver account is exempt from the distance check (it still needs the photos).

Cuentas de prueba para el revisor: una de cliente, una de repartidor y una de restaurante, con un restaurante de prueba aprobado. El correo de la de repartidor va en la variable `CORREOS_REVISOR` del sitio (YaDominios Cloud → Variables de entorno), para que pueda recoger y entregar desde otra ciudad. **Se crean el día del envío** con contraseñas nuevas que van solo en el formulario de Apple y Google, nunca en el repositorio.

## Capturas de pantalla de la tienda

Se sacan solas con `npm run recorrido:tiendas`: corre el recorrido completo (Apple y Google, inglés y español) con las apps armadas como en producción y la base de prueba local, y guarda cada foto al tamaño exacto. Quedan en la carpeta `capturas-tiendas/` del proyecto (fuera de git por peso):

`capturas-tiendas/<app>/<Apple App Store | Google Play>/<English | Español>/<Celular | Tableta>/NN-que-pantalla-es.png`

Tamaños: Apple, iPhone 6,9" 1320 × 2868 y iPad 13" acostado 2752 × 2064 (solo Divoox Restaurants, que funciona en tableta); Google, celular 1080 × 1920 y tableta 1920 × 1080 (9:16 y 16:9; Google no acepta un lado más del doble del otro).

**Con su frase arriba (25 oct 2026), como las fichas de las apps grandes:** `node scripts/marca/fichas-tiendas.mjs` toma esas capturas reales y arma cada una al mismo tamaño exacto, con fondo negro, una frase corta en blanco con una palabra en rojo, y la pantalla real debajo sin estirarla. Quedan en `capturas-tiendas-con-titulo/` (misma estructura). Son las que se suben: cliente 5 (restaurantes, menú, precio completo, en vivo, entregado con foto), repartidor 5 (pago antes de aceptar, conectarse, cómo llegar, propina completa, retiro al banco) y restaurante 3 (pedido nuevo, a tiempo, entrega con foto). Ojo: en el inicio del cliente salen los servicios que todavía no están encendidos con la etiqueta «Pronto» y las ofertas de muestra con «Ejemplo»; es honesto y Apple lo acepta, pero la descripción no los promete.

| App         | Capturas (en este orden)                                                                                                                                                                                 |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cliente     | Inicio con restaurantes cercanos · Menú · Carrito con el precio completo · Pago recibido · Pedido en vivo en el mapa · Pedido sellado con foto · Chat con el repartidor · Entregado con foto y calificar |
| Repartidor  | Conectado buscando pedidos · Oferta con el pago antes de aceptar · Entrega en camino · Billetera · Retiro al banco                                                                                       |
| Restaurante | Pedido nuevo con los tiempos para aceptar · En preparación · Listo para el repartidor · Entrar                                                                                                           |

La app del restaurante es el tablero de pedidos; el menú, los regalos, el semáforo y los beneficios están en el panel web, por eso no salen en sus capturas. En el modo de tiendas el inicio muestra además tres restaurantes de prueba (Sakura Sushi Bar, Taquería El Sol, Green Bowl Kitchen) que solo existen en la base local. Son las mismas apps en su versión web (la que también está en divoox.com/app y /driver); cuando el simulador de iPhone funcione en esta Mac se pueden repetir desde ahí con la barra de estado del teléfono.

## Lo que Apple y Google revisan con lupa (ya resuelto)

- **Ubicación:** solo «mientras se usa la app» en las tres. (La ubicación en segundo plano queda para después del lanzamiento: Apple la revisa muy duro y exige video.)
- **Permisos con su motivo:** ver la tabla de arriba; textos genéricos eliminados.
- **Pagos:** comida y entregas son bienes físicos, así que se cobran con Stripe, no con las compras dentro de la app de Apple ni de Google.
- **Borrar la cuenta:** dentro de la app (menú de 3 puntos → «Borrar mi cuenta») y página web `/delete-account`. Borra también las fotos de verificación (candado C-BORRADO-COMPLETO).
- **Cancelar y devolver:** el cliente cancela antes de que acepten y recibe todo; a los 10 minutos sin respuesta se cancela solo (candado C-MANAGER-1). Coincide con los términos publicados.
- **Cuenta de prueba para el revisor:** se crea el día del envío.

## Pasos (quién hace qué)

Guía para Richard, paso a paso y con croquis de cada formulario: `docs/Guia-publicar-apps-Apple-Google.pdf` (fuente en `docs/pdf/guia-tiendas.html`; se rehace con Playwright en horizontal). Comprobado en las páginas oficiales el 13 oct 2026.

1. 👤 Richard: cuenta de Apple nueva con un correo `@windoce.com` (Apple exige correo del dominio de la empresa y sitio funcionando; windoce.com cumple) e inscripción de Windoce LLC como organización con su D-U-N-S. 99 dólares al año. Apple puede llamar al teléfono de D&B.
2. 👤 Richard: en App Store Connect, «Request Access» a la API y una llave de equipo con acceso **Admin** (`Divoox EAS`). Me pasa Team ID, Issuer ID, Key ID y deja el archivo `.p8` en Descargas.
3. 👤 Richard: comprobar que la cuenta de Google Play es de **organización** a nombre de Windoce LLC (si es personal creada después del 13 nov 2023, Google exige 12 probadores por 14 días: mejor cuenta nueva de organización). Crear las tres apps y la llave de servicio JSON (`tumbite-eas`) con los permisos de la guía.
4. 👤 Richard: cuenta de Expo y organización `windoce-llc` (plan gratis: 15 fabricaciones de iPhone y 15 de Android al mes) y una llave de acceso para mí.
5. 👤 Richard: llave de Google Maps para Android (sin ella el mapa del cliente solo se ve en iPhone).
6. Yo: `eas init` en cada app, versión 1.0.0, credenciales con la llave de Apple (variables `EXPO_ASC_API_KEY_PATH`, `EXPO_ASC_KEY_ID`, `EXPO_ASC_ISSUER_ID`, `EXPO_APPLE_TEAM_ID`, `EXPO_APPLE_TEAM_TYPE=COMPANY_OR_ORGANIZATION`) y la de Google cargada en Expo; `eas build --profile production` para iOS y Android. Las llaves nunca van al repositorio.
7. 👤 Richard, después de mi primera fabricación de iPhone (que registra los identificadores): crear las tres apps en App Store Connect (Name, English (U.S.), Bundle ID, SKU).
8. Yo: capturas desde el simulador, fichas, cuestionarios, cuentas de prueba del revisor; `eas submit` a TestFlight y a la prueba interna de Google Play; pruebas en teléfonos reales; enviar a revisión.

Apple no exige «Sign in with Apple»: las apps no tienen entrada con Google ni con otras redes (comprobado el 13 oct 2026).
