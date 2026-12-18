# Ficha: cómo los grandes parten su sistema por celda o región (para partir la base de Divoox por estado de Venezuela)

Fecha: 2026-12-16 · Puesto: investigador · País: Venezuela (y todos los que se abran después) · Nada se construye con esta ficha.

Paquete de evidencia: `docs/investigaciones-rea/evidencia-rea-celdas-region-2026-12-16.json`
Hash SHA-256 del paquete: `fa6e3630c073d70853b0aba99ae80e173b6410c1325ed75647a5d7433d5307b5`
(10 registros de REA: 1 lista de pestañas y 9 inspecciones de página; 4,17 MB).

## Etiquetas y límites del método

- [REA] = página pública abierta como visitante en un Chrome aparte con depuración local y inspeccionada con `inspect_web_page` (estructura, recursos, scripts). REA no devuelve el texto de lectura del artículo; el contenido salió de la lectura con WebFetch o curl de la misma URL y se etiqueta [DOC].
- [DOC] = documentación o blog de ingeniería publicado por la empresa. [OBS] = observación directa de la página. [INF] = inferencia mía. [NV] = no verificable.
- DoorDash: su blog estaba detrás de un desafío anti-robots de Cloudflare («Un momento…»). No se saltó. REA lo registra [OBS] como bloqueado; WebFetch recibió 403. El contenido de DoorDash viene de InfoQ (secundario) y de resúmenes de búsqueda: va como [DOC secundaria].
- Uber: no existe (o no se encontró) un artículo de Uber llamado «cellular architecture»; la URL que probé dio «Page Not Found» [OBS]. Lo que sí hay es Docstore, Kafka multirregión y la plataforma de cómputo. No se afirma que Uber use «celdas» con ese nombre.
- No se usó ninguna cuenta, no se descompiló nada, no se capturó tráfico ajeno.

## Fuentes

### 1. Uber, Docstore (antes Schemaless)

- URL: https://www.uber.com/us/en/blog/schemaless-sql-database/ (febrero de 2021)
- Etiquetas: [REA] inspección de la página (ev. en el paquete) + [DOC] contenido.
- Qué dice: cada tabla se parte en «shards» de unos cientos de GB; cada shard se asigna entero a una «partición»; la aplicación elige la clave de partición y, si no, se usa la clave primaria. Cada partición son 3 a 5 nodos, cada uno en una zona distinta, con consenso Raft, y se replica a varias ubicaciones geográficas. Un plano de control (aparte) asigna shards a particiones y los mueve tras fallas. Es un sistema que prefiere consistencia a disponibilidad.
- Lectura: la unidad de fallo es la partición, no la tabla; el plano de control es chico y separado de los datos. [INF] equivale a «mapa clave → partición» + movimiento de shards.

### 2. Uber, plataforma de cómputo

- URL: https://www.uber.com/np/en/blog/evolving-ubers-compute-platform/
- Etiquetas: [REA] + [DOC].
- Qué dice: más de 100 clústeres de cómputo en varios centros de datos y nubes; una capa de federación («Up») abarca zonas y regiones y el dueño de cada servicio declara qué dominio de fallo exige. Operan centros de datos activo-activo en distintas regiones: si uno cae, el tráfico se reencamina a otro, que necesita capacidad ociosa para absorberlo. Antes reservaban capacidad ociosa en cada centro (seguro pero caro); ahora la «piden prestada» bajando cargas de baja prioridad.
- No dice cómo reparte cargas por celda ni cómo despliega por celda. [NV].

### 3. Uber, Kafka multirregión

- URL: https://www.uber.com/us/en/blog/kafka/
- Etiquetas: [REA] + [DOC] (resumen de búsqueda y página abierta).
- Qué dice: servicios activo-activo (por ejemplo, precios dinámicos) que, si una región falla, otra región pasa a ser la principal; el estado grande se recalcula en cada región en vez de replicarse síncrono; los consumidores necesitan un mapa de posiciones entre regiones guardado en una base activo-activo.
- Lectura [INF]: Uber replica entre regiones lo que es global y recalcula lo que es local.

### 4. Uber, cuentas y viajes que cruzan regiones

- No hay documento público que lo explique. [NV]. No se inventa. Lo que existe es el patrón de AWS (fuente 6) y el de Shopify (fuente 7).

### 5. DoorDash, arquitectura por celdas

- URLs: https://careersatdoordash.com/blog/ (bloqueada, [OBS]); resumen secundario en https://infoq.com/news/2024/01/doordash-service-mesh (23 de enero de 2024).
- Etiquetas: [REA] (la página de DoorDash mostró el desafío de Cloudflare; REA lo guardó con origen restringido, sin pasar el desafío) + [DOC secundaria] para el contenido.
- Qué dice (InfoQ): cada celda contiene varios clústeres de Kubernetes; cada microservicio va a un solo clúster dentro de su celda; cada clúster abarca varias zonas de disponibilidad; el enrutado consciente de zona en Envoy mantiene el tráfico local y limita el daño de un fallo a una celda. InfoQ no menciona la celda global ni el tráfico entre celdas.
- Además, un resumen de búsqueda del propio blog de DoorDash indica: los servicios únicos o aún no migrados corren en una sola «celda global»; routers Envoy internos conectan la celda global con las replicadas; no se permite tráfico entre celdas. [DOC secundaria, sin verificar el texto original por el bloqueo]. [NV] hasta poder leerlo con permiso.
- Lectura [INF]: DoorDash migra servicio por servicio y deja una celda global para lo que no se puede partir.

### 6. AWS Well-Architected, «Reducing the Scope of Impact with Cell-Based Architecture» (20 de septiembre de 2023)

- URL: https://docs.aws.amazon.com/wellarchitected/latest/reducing-scope-of-impact-with-cell-based-architecture/reducing-scope-of-impact-with-cell-based-architecture.html (texto completo en el PDF de la misma guía)
- Etiquetas: [REA] + [DOC].
- Qué dice, con mis palabras:
  - Una celda es una copia completa e independiente de la carga, con todo lo necesario para operar sola. La carga se parte con una clave de partición que debe seguir el «grano» natural del servicio, para tener pocas interacciones entre celdas. Si hay 10 celdas, una falla toca el 10 % de las peticiones.
  - El router de celdas es la capa «más delgada posible»: mapea clave → celda (por ejemplo con una función hash y aritmética modular, o con una tabla de mapeo completa), sin lógica de negocio, y debe seguir funcionando aunque una celda no responda. El router es lo único compartido y por eso no puede tener el mismo aislamiento.
  - Las celdas no deben depender entre sí. Si una llamada cruza celdas, debe volver a pasar por el router en vez de ir directo.
  - Cada celda tiene tamaño máximo fijo; se crece agregando celdas, no agrandándolas. Eso la hace probable en pruebas: se puede simular la carga máxima de una celda.
  - Clave de partición: ojo con clientes que no caben en una celda; se añade una segunda dimensión a la clave.
  - Migración de celdas: la guía pide tener el mecanismo desde el día uno. Fases típicas: clonar los datos en el destino como copia no autoritativa, volverla autoritativa, redirigir, y olvidar los datos del origen. Durante el traslado el mapeo se resuelve con redirecciones entre celdas o con dos versiones del mapa.
  - Despliegue: por olas, celda por celda o por grupos; la primera celda actúa como canario; si se ve una falla, se revierte y solo quedó expuesta esa parte de los clientes. Un plano de control (aparte del plano de datos) crea, mueve y vigila celdas.
  - Hacer un análisis de modos de falla de la celda.
- Cita corta: «the thinnest possible layer» (descripción del router).

### 7. Shopify (pods) y Slack (celdas por zona)

- Shopify: https://shopify.engineering/mysql-database-shard-balancing-terabyte-scale · [DOC] (resumen vía WebFetch; no se hizo REA de esta página). Cada «pod» es una copia aislada de Shopify con sus propios almacenes de datos. Una tienda se mueve entre pods en línea con una herramienta de código abierto (Ghostferry) en tres fases: copia por lotes más lectura del registro de cambios; corte corto (se frenan las escrituras de esa tienda, se aplica lo que falta); y actualización de la tabla de rutas (que vive en una base aparte sin partir) y limpieza. La única ventana de caída es el corte. Un balanceador consulta la tabla de rutas por tienda.
- Slack: https://slack.engineering/slacks-migration-to-a-cellular-architecture/ · [DOC]. La celda es una zona de disponibilidad; cada servicio solo habla con su misma zona; hay un control para «drenar» una zona (poner su peso en cero en los balanceadores de borde, en pasos hasta de 1 %, efecto en segundos, meta de mover la mayoría en 5 minutos). Lo que no se puede aislar (estado) queda aparte. El borde y el plano de control son regionales/globales.

### 8. Cloudflare D1 (números vigentes: ver la sección siguiente)

- URLs: https://developers.cloudflare.com/d1/platform/limits/ , /d1/platform/pricing/ , /d1/configuration/data-location/ , /d1/best-practices/read-replication/ , https://developers.cloudflare.com/workers/platform/pricing/
- Etiquetas: [REA] (las 5 páginas inspeccionadas) + [DOC] (texto leído en la versión Markdown oficial de cada página, descargada el 16 dic 2026).

## Números exactos de D1 y Workers (leídos el 16 de diciembre de 2026)

Límites (página «Limits», modificada el 30 nov 2026):

- Bases de datos por cuenta: Workers Paid 1.000.000; las primeras 100.000 incluidas; cada una por encima cuesta 0,10 USD al mes. Free: 10.
- Tamaño máximo por base: 10 GB (Paid) y 500 MB (Free). El texto dice que el tope de 10 GB no se puede aumentar.
- Almacenamiento máximo por cuenta: 1 TB (Paid, ampliable por solicitud) y 5 GB (Free).
- Recuperación a un punto del tiempo (Time Travel): 30 días (Paid), 7 días (Free); máximo 10 restauraciones cada 10 minutos por base.
- Consultas por invocación de un Worker: 1000 (Paid), 50 (Free); un `batch()` cuenta como una.
- Conexiones simultáneas de un Worker a D1: 6.
- Enlaces (bindings) por script de Worker: unos 5.000 en total; sin contar variables, hasta unas 5.000 bases D1 en un solo script.
- Tamaño máximo de fila o texto: 2 MB. Sentencia SQL: 100 KB. Parámetros enlazados por consulta: 100. Columnas por tabla: 100.
- Duración máxima de una consulta: 30 s. Resultado máximo: 50 MB (rige desde el 4 nov 2026). Importación máxima: 5 GB.
- Rendimiento: cada base procesa una consulta a la vez (un solo hilo, respaldada por un Durable Object). Con consultas de 1 ms, hasta unas 1.000 por segundo; con 100 ms, unas 10 por segundo. Si se llena la cola, devuelve error de «sobrecargada».
- Cambios grandes masivos hay que hacerlos por lotes (ejemplo de la guía: 1.000 filas).

Precios (página «Pricing», modificada el 30 oct 2026; Workers Paid):

- Filas leídas: primeras 25.000 millones al mes incluidas, luego 0,001 USD por millón.
- Filas escritas: primeras 50 millones al mes incluidas, luego 1,00 USD por millón.
- Almacenamiento: primeros 5 GB incluidos, luego 0,75 USD por GB-mes (suma de todas las bases de la cuenta).
- Bases: 100.000 incluidas, luego 0,10 USD por base al mes aunque esté vacía.
- Free: 5 millones de filas leídas por día, 100.000 escritas por día, 5 GB en total, 10 bases.
- Sin cobro por salida de datos ni por ancho de banda. Los índices suman una fila escrita por escritura. Las réplicas de lectura no cuestan extra: solo se cobran las filas leídas/escritas.

Workers Paid (página «Pricing» de Workers, modificada el 8 dic 2026):

- Cargo mínimo de 5 USD al mes por cuenta; incluye 10 millones de peticiones al mes y 30 millones de ms de CPU; luego 0,30 USD por millón de peticiones y 0,02 USD por millón de ms de CPU. Sin cobro de datos de salida.

Ubicación y réplicas (páginas «Data location» y «Read replication», modificadas el 8 dic 2026):

- Pistas de ubicación para la base principal: wnam (oeste de Norteamérica), enam (este de Norteamérica), weur (Europa occidental), eeur (Europa oriental), apac (Asia-Pacífico), oc (Oceanía). **No hay Suramérica.** La pista no se garantiza: se usa la ubicación más cercana por latencia.
- Jurisdicciones (solo al crear la base): eu, fedramp, us.
- Réplicas de lectura: se crean solas en cada región soportada (ENAM, WNAM, WEUR, EEUR, APAC, OC), sujetas a cambio; requieren la API de Sesiones (`withSession`, con marcadores) para tener consistencia secuencial; las escrituras siempre van a la principal.
- [INF] Para Venezuela, la región más cercana es enam. Una base por estado no cambia la latencia (todas caerían en enam), cambia el aislamiento de fallos.

## Lo que aplica a Divoox

1. **Router delgado, sin lógica de negocio.** Un solo punto de entrada que, con la clave de partición (el estado de la zona), elige la base. Solo tabla clave → base. Tiene que seguir sirviendo a los demás estados si un estado no responde (AWS, fuente 6). [INF] Hoy el servidor ya es ese punto; falta que la elección de base salga de una función única.
2. **La clave de partición es el estado.** Sigue el grano del negocio (un pedido, un conductor y un restaurante viven en una zona). Lo que cruza estados debe ser la minoría; AWS dice que se resuelva volviendo a pasar por el router y no por llamadas directas entre celdas.
3. **Qué queda global (como la «celda global» de DoorDash, la tabla de rutas de Shopify y el plano de control de AWS):** el mapa zona → base, cuentas y credenciales de acceso, configuración, catálogo de países y servicios, el interruptor de anuncios, y la contabilidad central. Debe ser pequeño, de solo lectura casi siempre y con caché, porque es la única parte que no se aísla.
4. **Cuentas que se mudan de estado (un conductor o restaurante cambia de zona):** copiar el patrón de cuatro fases de AWS y las tres de Shopify: copia no autoritativa, corte corto con escrituras frenadas, cambiar la fila en el mapa y limpiar el origen. Tener el mecanismo desde el día uno, aunque se use poco.
5. **Despliegue por olas.** Primero un estado pequeño (canario), luego el resto por grupos; si falla, se revierte y solo ese estado lo sintió. Debe encajar con el flujo actual (staging, pruebas, producción) y con el candado de «una subida a la vez».
6. **Tamaño de celda.** D1 tiene tope duro de 10 GB por base y una sola consulta a la vez por base. Una base por estado está muy por debajo de eso hoy; hay que medir crecimiento por estado y decidir un tamaño máximo con margen (AWS: se prueba la celda a su tamaño máximo). Un estado muy grande (Caracas, Zulia) puede necesitar partirse en dos celdas con una segunda dimensión en la clave, como sugiere AWS para clientes grandes.
7. **Costo.** Con los precios vigentes, 24 estados caben dentro de las 100.000 bases incluidas y el costo extra es solo uso: filas leídas y escritas con las cuotas incluidas gigantes (25.000 millones y 50 millones al mes) y almacenamiento a 0,75 USD por GB-mes sobre 5 GB. La cuenta del Worker no cambia (5 USD al mes más uso). El costo no es el obstáculo.
8. **Límites de enlaces.** Un script puede enlazar unas 5.000 bases, y un Worker 6 conexiones simultáneas a D1 por invocación. 24 o 25 bases entran con holgura; hay que decidir si cada petición abre solo la base de su estado (lo normal).
9. **Cruces entre celdas, dónde duelen.** Reportes de todo el país, soporte, contabilidad y paneles de superadmin atraviesan estados. Opción de los grandes: ejecutar la consulta por celda desde el plano de control y juntar los resultados (dispersar y reunir), nunca unir bases a la fuerza; y las cifras globales de solo lectura en la base central.
10. **Aislamiento y recuperación.** Time Travel de D1 es por base (30 días en Paid): permite restaurar un estado sin tocar a los demás. Es la ventaja real de partir. La región (enam) no mejora latencia pero tampoco la empeora; no hay réplica en Suramérica. Réplicas de lectura son opcionales y exigen la API de Sesiones.
11. **Análisis de modos de falla antes de construir** (AWS): qué pasa si falla la base central, si falla el mapa de rutas, si una base de estado no responde. Ninguno debería tumbar a otro estado.
12. **Pendiente de evidencia:** el texto original de DoorDash no se pudo leer (bloqueo anti-robots, no saltado) y Uber no publica detalle de cuentas cruzando regiones. Ambos [NV].

## Comparación con lo nuestro (resumen)

- Hoy: una sola base D1 por entorno, con estado como columna (zona). [INF, según CLAUDE.md del proyecto: «una base por entorno»; no se leyó el código en esta ficha.]
- Brecha: no hay router de celdas ni mapa zona → base, ni mecanismo de mudanza ni despliegue por olas por base.

## Pruebas de aceptación sugeridas para la fase de construcción (no se ejecutan ahora)

1. Con una base de estado detenida a propósito, los pedidos de otros estados siguen entrando (prueba en rojo si se rompe).
2. El router no contiene ninguna regla de negocio (prueba de forma: solo lee el mapa).
3. Una mudanza de zona de un conductor termina sin perder ni duplicar filas y con el origen limpio.
4. Una consulta global recorre cada celda y devuelve el total correcto con una celda caída marcada como faltante.
5. Un cambio de esquema se aplica en el estado canario primero y se frena si falla.
