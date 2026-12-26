# Tumbite — Pendientes

## 👤 Solo Richard decide (repasado el 11 dic 2026)

Una línea por punto: por qué es suyo y qué se destraba. Lo demás de esta lista lo hace la IA sola.

- [ ] 👤 **Consentimiento de SMS en chino** (legal): en el panel de empresas en chino, la casilla de aceptar mensajes de texto sigue en inglés porque es el texto legal de EE. UU. aprobado por Twilio. Si Richard (o el abogado) aprueba una traducción, se pone en chino. Todos los países · C-FLEX-IDIOMA-CHINO.
- [ ] 👤 **Regalo de 5 US$ a los conductores de Guayana que quedaron fuera** (dinero): el regalo se apagó el 9 dic y se volvió a encender el 11 dic, y eso los dejó fuera; el arreglo ya impide que vuelva a pasar (C-REGALO-ENCENDIDO-FIJO). Hoy son siete aptos (unos 35 US$); Larry Pina y marvy rodriguez entran cuando se apruebe su carro. Con su «sí» se les da con el botón «Dar regalo de arranque» de Verificaciones. Venezuela.
- [ ] 👤 **Once viajes pagados con Saldo Divoox en revisión** (dinero: pagar al conductor o devolver al cliente). Tres eran viajes buenos donde el pasajero se bajó antes (la regla ya se corrigió, C-VIAJE-REAL-BAJO-ANTES); recomendado pagarlos. Los dos de El Vigía (Isabel → Juan Valero) y los dos de Rubén Aguilera duraron segundos: recomendado devolver. Los demás son viajes muy cortos: decide él. Pantalla: Saldo de clientes → Revisiones. Venezuela.
- [ ] 👤 **Primer camión de Carga** (persona real): la página de alta y el servicio están listos en cuatro ciudades; falta un camionero que se registre para probarlo en la calle. Venezuela.
- [ ] 👤 **Celular de José Martínez, Gerente de Valencia** (dato de una persona): sin él la zona no recibe conductores. Venezuela.
- [ ] 👤 **Fernando Bustillo (Gerente de Operaciones de Valencia) nunca entró** (persona real): que entre una vez al panel del Gerente con su celular; el código le llega por WhatsApp y así queda comprobado su número. Venezuela.
- [ ] 👤 **Promoción de lanzamiento** (dinero): elegir cuál se enciende (envío gratis, comisión 0 % por un tiempo u otra). Todos los países.
- [ ] 👤 **Las ocho preguntas de Camila y lo legal** (texto legal y de marca): las respuestas que solo él da, en el informe de Camila de Entregas. Todos los países.
- [ ] 👤 **Apple 5.6** (cuenta de Apple y respuesta firmada por la empresa): destraba las apps de iPhone. Todos los países.
- [ ] 👤 **Search Console, cambio de dirección** (su cuenta de Google): acelera que Google pase tumbite.com a divoox.com. Paso exacto en `docs/SEARCH-CONSOLE-DIVOOX.md`.
- [ ] 👤 **Solicitud de la marca en Venezuela** (firma y tasas): límite para conservar la prioridad, 14 de mayo de 2027.
- [ ] 👤 **Comisión de comida en Venezuela y cobro en mano** (dinero y legal): aprobar las tarifas de partida y la validación legal. Destraba el primer pedido real de comida.

## En cola

- [ ] **Cambiar el destino con tarjeta: ampliar la autorización en Stripe (punto abierto, Novi · Estados Unidos, 2 dic 2026).** Con «Cambiar destino» (C-CAMBIAR-DESTINO), si el precio nuevo supera lo autorizado en la tarjeta, hoy se rechaza con un mensaje claro (lo mismo que con las paradas). Falta ampliar la autorización en Stripe para aceptarlo. En Venezuela se paga en efectivo y con saldo, y la prueba piloto de Richard en Novi es en efectivo: no la frena.

- [ ] 👤 **Aprobar una moto o un carro sin su registro (25 nov 2026), decisión legal:** desde la ficha ya se aprueba un vehículo «sin enviar» que tiene fotos, placa y sus papeles (C-FICHA-VEHICULO-SIN-ENVIAR). Sin el registro (y, fuera del plazo de papeles, sin el seguro) la base no deja aprobar ningún vehículo motorizado; aflojar eso es decisión de Richard. Opciones: (a) dejarlo así (recomendado: el papel es la prueba de que la moto es suya); (b) permitir aprobar solo con fotos y placa dentro del plazo de papeles, y que el registro llegue después como hoy pasa con el seguro. Nada cambiado mientras tanto. Todos los países.
- [ ] 👤 **Regreso con pasajero (25 nov 2026), decisión de dinero:** hoy el conductor que va de regreso gana lo mismo de siempre (no se tocó precio ni comisión). Si se quiere que gane distinto (descuento al pasajero, comisión menor) o publicar el regreso como un producto aparte para pasajeros («entre ciudades»), lo decide Richard. Nada encendido distinto. Todos los países.
- [ ] 👤 **Comida en Venezuela (13 nov 2026), antes de la calle:** (1) aprobar o cambiar las tarifas de partida en dólares (envío 1,50 hasta 3 km, servicio 5 %, pedido pequeño 0,50, comisión al restaurante 15/18/20 %, propinas 0, 5, 10 y 15 %; ficha docs/investigaciones-rea/2026-11-13-comida-venezuela-tarifas.md); (2) un restaurante real de El Vigía y un repartidor del equipo para el piloto en la calle; (3) la validación legal de cobrar en mano en Venezuela sigue pendiente (docs/PILOTO-POR-PAIS.md). Destranca: el primer pedido real de comida en El Vigía. Nada encendido en producción. Venezuela.
- [x] ✅ (hecha por la IA el 14 nov con el sí de Richard) **Llave del mapa de Google para la web (13 nov 2026):** crear en Google Cloud (proyecto divoox-apps) una llave de navegador solo para «Maps JavaScript API», restringida por sitio web (divoox.com, www.divoox.com, tumbite.com, staging.tumbite.com), con cuota de 300 cargas de mapa al día; guardarla como variable del repositorio GOOGLE_MAPS_WEB_KEY. Destranca: que las direcciones de Google se muestren en el mapa de Google en la web (riesgo de términos, C-MAPA-GOOGLE-WEB). Todos los países.
- [x] HECHO 13 nov (comprobado con dos llamadas reales: Novi–Detroit y Caracas) **Habilitar Routes API en la llave del servidor de Google (13 nov, C-RUTA-POR-CALLES):** en Google Cloud, a la misma llave de Places agregarle «Routes API» y ponerle tope de 320 solicitudes al día. Sin eso la cotización de viajes sigue con la distancia estimada (funciona, pero no es por calles); el canario dice `rutas: estimada`. Todos los países.
- [ ] 👤 **Apple rechazó las tres apps de iPhone por «spam» (4.3 y 4.2.6), 3 nov 11:58:** Richard confirma que Divoox es producto propio de Windoce LLC y da el «sí» para mandar la respuesta escrita en docs/tiendas/RESPUESTA-APPLE-4.3.md en cada envío (no se reenvían las apps). Todos los países.
- [x] (23 oct, publicado con C-DOMINIO-DIVOOX; falta que Richard reenvíe el mapa 👤) **divoox.com en Google Search Console (Richard ya verificó el dominio):** quitar o redirigir los mapas del sitio viejos del dueño anterior (`/sitemap_index.xml` de 2024 y `http://www.divoox.com/sitemap.xml` de 2018), servir el nuestro en `https://divoox.com/sitemap.xml`, y que las direcciones canónicas apunten a divoox.com. Al terminar, avisarle a Richard para que vuelva a enviar el mapa del sitio.
- [x] (23 oct, rama fase-divoox-fotos) **Portada más profesional:** menos rojo y más blanco y negro, con balance. Un banner delgado animado hecho con código, como un juego: pasa de derecha a izquierda una moto con su caja o un carro, con el anuncio y el logo de Divoox que se mueve. Va después de terminar la identidad visual.
- [x] (23 oct) Fotos nuevas de marketing grandes en la portada: restaurante moderno y repartidora en bicicleta.
- [ ] 👤 Banner «Todo lo que necesitas, a un clic»: marketing debe corregir la mascota y el «bite» viejos, el «DivoooX» con tres o, «Detroit» y hacer la versión en inglés. La foto de McDonald's no se usa (marca ajena).
- [x] (23 oct) Correos visibles cambiados a go@windoce.com (decisión de Richard).
- [x] Remitente de los correos automáticos (en divoox.com desde el 27 oct): sigue saliendo de tumbite.com; pasarlo a divoox.com exige verificar el dominio en el proveedor de correo.
- [x] Auditoría y limpieza definitiva Tumbite → Divoox (29 oct, docs/AUDITORIA-MARCA-DIVOOX.md: lo visible ya estaba limpio) (pedida por Richard el 23 oct): inventario completo (archivo, línea, referencia, corrección), presentar hallazgos ANTES de tocar textos legales o configuraciones críticas, luego corregir, staging, producción e informe final.

- [ ] 👤 **Confirmar que los términos y la pantalla de pago cubren cobrar la tarjeta guardada cuando una retención vence (destraba «Volver a cobrar») (16 nov 2026, C-AUTORIZACION-VENCIDA).** Hoy los términos dicen: «If you allow it, Stripe saves your card for future orders; you can remove it at any time. You’re charged when you confirm the order.» (en español: «Si lo autorizas, Stripe guarda tu tarjeta para tus próximas compras… El cobro se hace al confirmar el pedido»). No mencionan que el cobro se hace al ENTREGAR ni que se puede volver a cobrar la tarjeta guardada si la retención vence. La pantalla de pago es la de Stripe (formulario dentro del carrito en la web y hoja de pago en el celular), con la opción de guardar la tarjeta; el pago se crea con permiso de uso futuro (`off_session`) y Stripe muestra su propio texto de permiso, que no habla de este caso. Richard decide: (a) agregar una frase a los términos («si la retención de tu tarjeta vence antes de la entrega, podemos cobrar el mismo monto a la tarjeta que guardaste y te avisamos por correo») y entonces se enciende, o (b) dejarlo apagado y cerrar sin cobro. Mientras tanto queda APAGADO y «Cerrar sin cobro» funciona. Todos los países con tarjeta.

- [x] **ANR en rojo en Play Console (5 dic 2026, urgente):** la app del cliente marcaba 0.64 % de ANR (el límite de Google es 0.47 %), «uso de memoria inadecuado» y 1 % de ofuscación. El rastro de Google: un usuario en un TECNO Spark 20C montando las 25 tarjetas de la portada en un solo cuadro. Arreglado: portada con lista virtualizada (FlatList) y R8 encendido en Android. Candado y detalles en CANDADOS.md (C-NO-RESPONDE-ANR).
- [ ] **Carta del restaurante, misma medicina que la portada:** la pantalla del menú dibuja todas las categorías y platos de una vez dentro de un ScrollView; es el mismo patrón que produjo el ANR. Pasarla a lista por secciones (SectionList) con ventana corta.

👤 = depende de Richard. Ordenado por importancia.

### Divoox Moto en Venezuela (13 nov 2026, rama `fase-moto-venezuela`) — Venezuela

- [ ] 👤 **La ciudad real de Venezuela** donde arranca Moto (hoy se prueba en «Caracas (pruebas)»). Abrirla es un paso del panel: superadmin → «Moto · Abrir y aprobar».
- [ ] 👤 **Abogado venezolano:** requisitos del INTT para transportar pasajeros en moto con app, edad mínima (hoy 21, igual que EE. UU.), seguro de pasajeros (hoy se pide la póliza RCV que cubra al pasajero) y si el registro de plataformas de reparto de agosto 2026 alcanza a las de pasajeros.
- [ ] 👤 **Quién vende y recibe las recargas** del saldo de los mototaxistas en Venezuela (los puntos de venta autorizados y la comisión del punto). Mientras tanto el equipo de Divoox puede ser su propio punto de venta.
- [x] **Marca Divoox presentada en Estados Unidos (14 nov 2026):** número de serie 50218051, clase 39, intención de uso, a nombre de Windoce LLC. Sigue: vigilar el buzón go@windoce.com por si el examinador pide algo, y presentar la declaración de uso cuando la app opere en EE. UU. (`docs/PLAN-REGISTRO-DE-MARCA.md`).
- [x] **Venezuela abierta en producción para el piloto (14 nov 2026):** Richard abrió Moto y Carro para Venezuela en el superadmin (solicitud 50218051) y la IA abrió El Vigía (VE-MER-ELVIGIA) para Moto y Carro, en dólares, con la tarifa de mercado. Falta aprobar y recargar a los conductores del piloto y compilar las apps.
- [ ] 👤 **Solicitud de la marca Divoox en Venezuela:** en paralelo, meta de un mes; ya no frena el piloto. Fecha límite para presentarla conservando la fecha de Estados Unidos: 14 de mayo de 2027.
- [x] **Tasa BCV automática** (14 nov 2026, C-TASA-BCV-AUTO y C-TASA-MODOS): la oficial llega sola cada día con respaldo de DolarApi, también en fin de semana; el equipo puede elegir por país oficial, flotante (±30 %) o fija en el panel. Cobrar en bolívares con tasa guardada por pedido (`docs/DISENO-TASA-VES.md`) sigue sin construir.
- [x] **Capturas reales** de Moto (Driver, cliente y panel) tomadas el 13 nov en local y cinco guías publicadas en Docs (C-DOCS-MOTO). Faltan las de las guías de seguridad.
- [x] **Escenarios del simulador** de Moto en Venezuela (`simulador/divoox/moto.ts`, etiqueta `moto`) y guion de punta a punta en cada rama (13 nov).
- [ ] 👤 **Distancia real por calles** para cotizar Moto (hoy línea recta por 1,3): elegir el proveedor de rutas y aprobar su costo.
- [x] ~~Quién escribe cada día la tasa del BCV~~: ya no hace falta, llega sola (C-TASA-MODOS, 14 nov 2026).
- [ ] 👤 **MontosVE como segunda fuente de la tasa BCV** (opcional): su API pide registrarse y una llave; abrir la cuenta lo decide Richard. Hoy alcanza con el BCV y DolarApi.

- [ ] **Monetización prepago multiservicio** (requisito de Richard, 27 oct 2026, `docs/REQUISITO-MONETIZACION-PREPAGO-MULTISERVICIO.md`): unificar Food en cobro directo con la capa de políticas sin cambiar su resultado; política de cancelaciones por servicio; enchufar Express, Grocery y Flex conductor cuando existan.
- [x] **Autorización comercial y legal por mercado** para el prepago de conductores: Richard dijo «Sí» el 2 nov 2026. Encendido en Venezuela y Colombia al 10 % en Moto, Carro y Envíos (C-PREPAGO-MERCADOS); EE. UU. sigue con Stripe.
- [x] **Divoox Flex · Fase 3** (27 oct 2026, rama `fase-flex-3` sobre la 2, solo staging): ofertas que vencen solas en el reloj existente, avisos al celular a conductor y empresa, integraciones firmadas con anti-SSRF, orden sugerido, capacidad de vehículos, indicadores de operación, retención con simulación, escala medida (10/100/1000 empresas), protocolo de piloto y cuentas de revisores resueltas en el código. Informe: `docs/DIVOOX-FLEX-FASE-3-RESULTADOS.md`; piloto: `docs/DIVOOX-FLEX-PROTOCOLO-PILOTO.md`. 👤 Autorizar la Fase 4 (dinero).
- [ ] **Llave `FLEX_LLAVE_WEBHOOKS` en producción** (el día que Flex pase a producción, con autorización). En staging ya está cargada (27 oct 2026, `scripts/staging/cargar-llave-flex.sh`).
- [ ] **Piloto de Flex en la calle** (20 a 40 paquetes, Android y iPhone) según `docs/DIVOOX-FLEX-PROTOCOLO-PILOTO.md`. Necesita personas y celulares; los avisos esperan Firebase (Android) y Apple.
- [ ] Al publicar Flex en producción: tocar «Crear cuentas de revisión» en el superadmin para confirmar las 3 cuentas viejas (con autorización).
- [x] **Divoox Flex · Fase 2** (27 oct 2026, rama `fase-flex-2` sobre la 1, solo staging): rutas operativas con la ruta como una sola ocupación del conductor, «Mi ruta» en Divoox Driver, escaneo, entrega con pruebas, incidencias, devoluciones, cierre, cola sin conexión y panel de rutas. Informe: `docs/DIVOOX-FLEX-FASE-2-RESULTADOS.md`. 👤 Autorizar la Fase 3 y decidir cuándo Flex pasa a producción (antes: marcar confirmadas las 3 cuentas de revisores).
- [x] **Divoox Flex · Fase 1** (27 oct 2026, rama `fase-flex-1`, solo staging): empresas, invitaciones seguras, claves de API, envíos y paquetes con custodia, importación CSV, etiquetas, base de lotes y rutas, panel en /panel/business, Docs. Informe: `docs/DIVOOX-FLEX-FASE-1-RESULTADOS.md`. 👤 Autorizar la Fase 2 (rutas operativas, conductores, escaneo, entregas y devoluciones) y decidir si Flex pasa a producción antes o después del lanzamiento de Comida.

> **Estado vigente:** el registro único es `docs/RECONCILIACION-FASE-2.md` (fallos F5–F20, puntos 1–67, compuerta del MVP y estado por país y método). Si este documento dice otra cosa, manda el registro.

## La fila de la IA — Fase 2 (18 oct 2026)

Lista única en `docs/PLAN-MAESTRO-FASE-2.md`. Hecho el 18 oct (en producción o en la rama lista para publicar): F1–F8, F10, F11, F13, F14, F16, F19, F21; puntos 7, 12, 13, 14, 15, 16, 19, 20, 21, 22, 23, 24, 26, 27, 28, 32, 33, 34; bloque B (libro, prepago, cobro directo, cuentas del repartidor, recargas); impuesto, devoluciones y disputas; pantallas del cobro directo y guías.

- [ ] B.7 Conectores reales por país (Wompi/dLocal, pago móvil): solo con contrato y decisión de Richard.
- [x] Recorrido internacional completo (18 oct, noche): pago de la comida en el local con monto, ticket y método; diferencias, excedente, transferencia por verificar y comida comprada sin entregar en el libro (C-COBRO-DIRECTO-LOCAL). Quién absorbe la comida comprada es la decisión 20 (👤).
- [x] F9 llamada con número oculto (método del puente) y F18 notas por culpa del restaurante (18 oct, noche). F9 se prueba de verdad con la cuenta de Twilio (👤).
- [x] Foto del ticket del restaurante en el pago en el local (19 oct, C-FOTO-TICKET).
- [x] Ruta interna para consultar y crear los avisos de Stripe (19 oct, C-STRIPE-AVISOS). Comprobado: falta el de cuentas conectadas en prueba y en real; crearlo espera la autorización (B).
- [x] Clave expuesta del cliente de pruebas rotada y comprobada (19 oct). Falta la de Expo (C, Richard).
- [ ] Montos en moneda local: el formato está listo (C-MONEDA-LOCAL); falta construir las tarifas por país, que dependen de la decisión 12 (D).
- [x] F17 (29 oct, C-CIUDADES-WEB): ciudades de la web desde el servidor, con un interruptor público de lanzamiento por ciudad (hoy la lista fija es intencional; Miami «muy pronto»).
- [x] Panel del superadmin para países, puntos de venta y libro (18 oct, en la rama fase-2-bloque-c; probado a mano en local).
- [x] E.2 Recorrido visual de lo nuevo con capturas en Docs (18 oct, 1ff9eb6f): reseñas con respuesta, equipo, festivos, orden del menú, favoritos, direcciones, cupón, pago al recibir y saldo prepago. Lo que falta es verlo en un celular real (Expo, 👤).
- [ ] 35 / E.4 Fichas de App Store y Google Play con capturas del recorrido (al final).
- Después del MVP: puntos 36 a 67 (sección F del plan maestro).

## Clasificación por quién lo resuelve (19 oct 2026)

Ver `docs/RECONCILIACION-FASE-2.md`, sección 5: A (lo hace la IA), B (preparado, falta una autorización), C (Richard en persona) y D (decisión o abogado).

## 👤 Lo que solo puede hacer Richard

- [ ] 👤 **Motor de verificación automática (repartidores):** aprobar dónde corre (contenedores de Cloudflare, unos 5 dólares al mes más el uso; es un recurso nuevo con costo) y que el abogado apruebe el consentimiento biométrico. Diseño: docs/investigaciones-rea/2026-10-29-kyc-automatico.md. El código lo construyo mientras tanto.
- [ ] 👤 **Comparación de caras con IA (repartidores):** elegir el proveedor y aprobar el costo; y que el abogado apruebe el texto de consentimiento biométrico por país y estado (Illinois, Texas, Washington son estrictos). Recomendación y precios en docs/investigaciones-rea/2026-10-29-identidad-repartidores.md. Lo mecánico (foto bloqueada, correo y teléfono únicos, bloqueados) ya está hecho.
- [ ] 👤 **Marketing: una pizza recortada sin fondo, en buena calidad**, para el saludo del inicio de la app del cliente (la marca va con pizzas; la hamburguesa se quitó el 29 oct). Formato PNG transparente de unos 700 × 440 px.
- [ ] 👤 **Tiendas (Mercado, Farmacia, Licores):** elegir el país donde se encienden. La compra de prueba ya está hecha. Plan: docs/ROADMAP-DIVOOX.md, etapa 2.
- [ ] 👤 **Carro (ya construido en pruebas, con Carro XL, 30 oct):** las mismas decisiones que Moto (país, aprobación legal, seguro del pasajero, tarifas reales). Plan: etapa 4.
- [ ] 👤 **Envíos de persona a persona (ya construido en pruebas, 30 oct):** valor máximo declarado por país (hoy 100 dólares por defecto), seguro del paquete y precio. Plan: etapa 5.
- [ ] 👤 **Mapa moderno de Google en la web:** sí o no (tope de 300 cargas al día, dentro de lo gratis). Ficha: docs/investigaciones/2026-10-29-mapa-de-la-web.md.
- [ ] 👤 **Restaurar un respaldo de verdad en el sitio de pruebas:** sí o no (borra lo creado en pruebas después de esa copia). Guía: docs/RESTAURAR-RESPALDO.md.
- [ ] 👤 **Precios para crecer:** suscripción tipo DashPass, tarjetas de regalo, anuncios pagados y pago por tiempo al repartidor. Plan: etapa 7.
- [ ] 👤 **Varios locales en una cuenta (cadenas):** sí o no a reconstruir la tabla de restaurantes en producción (hoy un dueño solo puede tener uno). Con respaldo, ensayo en pruebas y punto de restauración. Ficha: docs/investigaciones-rea/2026-10-29-varios-locales.md.

- [ ] 👤 **Google Play, accesos:** (de mi lado todo listo; falta que abras tu sesión de administrador en divoox.com/panel) confirmar administrador real, preparar escenario aislado de revisión, comprobar los tres accesos en los Android de la tienda y guardar las credenciales directamente en Google Play. Crear cuentas por sí solo no cierra este punto. Véase [Acceso de revisores](docs/ACCESO-REVISORES.md).

- [ ] 👤 **Leer la auditoría final** (`docs/AUDITORIA-FINAL-2026-10-18.md`) y decidir: cuándo publicar en tiendas (recomendación: al cerrar la lista MVP), qué hacer con el banner del kit de la web (pantalla dibujada, no real), y ordenar la fila si quiere otro orden.
- [ ] 👤 **Probar en el simulador las dos apps nuevas** (cliente e inicio «como los grandes»; repartidor con oferta completa, calificaciones, ganancias, campana, pausa, llegué y ayuda) y decir qué falta. Cuentas en `docs/CUENTAS-DE-PRUEBA.md`.

- [ ] 👤 **Condiciones comerciales de las franquicias** (cuota de entrada, porcentaje sobre ingresos, cuota mensual, plazo y exclusividad territorial). El sistema ya las guarda por franquicia, pero quedan «pendientes de definición comercial» y ningún cobro las usa. Detalle en `docs/TERRITORIO-Y-FRANQUICIAS.md`.
- [x] 👤 Autorizar en producción la arquitectura multiciudad: publicada el 17 oct (bac14e2a).
- [ ] 👤 **Revisar como superadmin en tumbite.com** Zonas → Áreas y Franquicias → Territorio y equipo (solo Richard puede entrar).

- [x] (27 oct 2026, comprobado en la API de Expo: las tres apps tienen la llave FCM V1) **Proyecto de Firebase** (gratis) para los avisos al celular en Android: registrar las tres apps (com.windoce.tumbite, .driver, .restaurants) y subir la llave de FCM a Expo. Sin él, los APK no reciben avisos. Detalle en `docs/APPS-MOVILES-FASE-4.md`.

- [ ] 👤 **URGENTE — cambiar las contraseñas de prueba** que estaban en el archivo de contraseñas de las apps (la de Expo y las de las cuentas de prueba de cliente, repartidor y restaurante). El archivo entró por error al repositorio público el 16 oct y **sí está en el historial de main** (no en lo publicado). La clave del cliente de pruebas ya se cambió el 19 oct; falta la de Expo. Detalle en `docs/PUBLICACION-RELOJ-SEGURO-2026-10-17.md`. Borrarlo del historial de GitHub es destructivo y espera su decisión.

### Lo primero para lanzar (al 12 oct 2026, noche), en orden

- [ ] 👤 **Compra real con tarjeta** (plato de 1,00: la tarjeta autoriza 4,99), **otra igual cancelada antes de aceptar** (se anula la autorización) y **una devolución parcial de 1,00**. Guion y límites en `docs/PRUEBA-REAL-1-DOLAR.md`. No es lo único que falta: después quedan la entrega con repartidor, la liquidación al restaurante y la devolución total.
- [ ] 👤 **Prueba en la calle** con tres cuentas: cliente, restaurante y repartidor (`docs/PLAN-DE-PRUEBA-EN-CALLE.md`). **Destrancada el 14 oct:** las brechas 1 a 7 de `docs/COMPARACION-CICLO-PEDIDO.md` quedaron cerradas; la prueba en la calle ahora también comprueba el radio de 200 m, el código QR, el chat y la entrega en mano.
- [x] **Cuenta de Twilio** (31 oct): subcuenta «Divoox» con número gratuito +1 866 569 5258, claves en producción, solo EE. UU. (C-SMS-PAISES). Falta que Twilio apruebe la verificación del número (enviada el 31 oct con los datos de Windoce LLC; suele tardar de uno a tres días hábiles). Al aprobarse, se prueba un SMS al +1 408 415 1033. **9 nov:** Twilio la rechazó (30513, falta la prueba del consentimiento). Hecho de nuestro lado: casilla de SMS aparte y sin marcar en registro y cuenta, página pública divoox.com/sms-consent con la captura (divoox.com/sms-consent/opt-in.png) y sección SMS en Privacidad y Términos (C-SMS-CONSENTIMIENTO). Falta reenviar la verificación a Twilio con esas direcciones (sesión principal). **11 nov: APROBADA por Twilio.** Comprobado el 14 nov: canario de SMS en verde en producción, casilla y página de consentimiento en vivo, y un SMS real de producción entregado el 12 nov.
- [ ] 👤 **Apple Pay y Google Pay:** (1) en el panel de Stripe → Configuración → Métodos de pago, encender Apple Pay y Google Pay (dos interruptores); (2) el dominio tumbite.com se registra solo con el botón «Activar Apple Pay y Google Pay en la web» del superadmin (o lo hago yo cuando digas); (3) Apple Pay en la app del iPhone necesita el identificador de comercio `merchant.com.tumbite.cliente` creado en la cuenta de Apple Developer (la misma que falta para publicar). Google Pay ya queda listo con la app.
- [ ] 👤 **Cuenta de Checkr** (antecedentes de repartidores, como DoorDash): abrir la cuenta a nombre de Windoce LLC en Checkr, elegir el paquete con antecedentes penales y récord de manejo (cuesta por repartidor verificado, del orden de 30 a 50 dólares cada uno; lo paga Tumbite), y pegar UN valor en YaDominios Cloud → sitio tumbite → Variables de entorno: `CHECKR_API_KEY` (la llave secreta de producción). En Checkr → Developer → Webhooks, poner la dirección de avisos `https://tumbite.com/datos/checkr/aviso`. Destranca: el botón «Iniciar la verificación de antecedentes» de la app del repartidor (hoy dice que se activa pronto).
- [x] 👤 Decidir el primer pedido de 7.18 dólares: marcado entregado por decisión de Richard (15 oct), sin reembolso.
- [ ] 👤 **Cuentas de desarrollador de Apple y Google** a nombre de Windoce LLC: sin ellas las apps no llegan a las tiendas. (La Etapa 2½ quedó cerrada el 14 oct; solo falta la prueba en la calle.) Guía paso a paso con croquis en `docs/Guia-publicar-apps-Apple-Google.pdf` (Apple como organización con correo @windoce.com, llave Admin; Google: comprobar que la cuenta sea de organización; Expo: organización windoce-llc y su llave).
- [ ] 👤 Número de WhatsApp de soporte (ver el punto con el detalle más abajo).
- [x] Llave de Google Places (28 oct; en los dos sitios, con topes diarios).
- [ ] 👤 Abogado: revisar los textos legales y la marca.
- [x] Modelo de dinero en punto de equilibrio aplicado el 13 oct 2026 (envío desde 3,99, servicio con mínimo 1,99; `docs/MODELO-DE-DINERO.md`).
- [x] Retiro mínimo para restaurantes y repartidores: decidido como el mercado el 13 nov, 10 dólares (C-DECISIONES-MERCADO, ficha `docs/investigaciones-rea/2026-11-13-decisiones-mercado.md`). Todos los países.
- [ ] 👤 Cuándo se vuelve obligatoria la verificación de identidad (interruptor `KYC_OBLIGATORIO`).
- [ ] 👤 **Regalo que cubre todo el plato:** hoy el cliente igual paga envío, servicio y el cargo por pedido pequeño (en la prueba, un regalo de 3 dólares dejó el pedido en 6.58). Decidir si el cargo por pedido pequeño se perdona cuando el regalo cubre la comida.
- [ ] 👤 **Parte del franquiciado:** qué porcentaje de lo que deja la plataforma en su ciudad le toca a quien abre Tumbite allí (cuota de entrada, porcentaje y derechos). La calculadora pública ya muestra lo que mueve una ciudad y dice que esa parte se acuerda por contrato.
- [ ] 👤 Nombre público del negocio en Stripe (hoy sale «Windoce, LLC» en el cobro).
- [ ] 👤 Tope mensual de gasto en IA (propuesto 20 dólares prepago) y si el Manager puede dar regalos de disculpa.
- [ ] 👤 Mirar las ideas de «Lo que viene» en la página Cómo funciona.
- [ ] 👤 Antes del lanzamiento abierto: apagar o borrar los datos de prueba (Orlando y Tampa de prueba, cuentas `prueba.%@ejemplo.com`; la consulta está en `CANDADOS.md`).
- [x] 👤 (13 nov: sí; encendido como `tumbite-reloj-produccion`, C-RELOJ-PRODUCCION-CLOUDFLARE) Sí o no a un reloj exacto en Cloudflare (hoy el reloj de GitHub es impuntual; el Manager ya no depende de él para cancelar a tiempo).

- [x] Republicado por Richard (10 oct 2026): base y almacén en vivo.
- [x] Republicación automática arreglada por YaDominios Cloud (11 oct 2026, 03:34 UTC). Ya no hay que republicar a mano.
- [x] Sitio de pruebas `tumbite-pruebas` creado por la IA con el acceso para IA (11 oct 2026). Semáforo activo (`URL_PRUEBAS` en GitHub).
- [x] `YAD_TOKEN` puesto en tumbite y en tumbite-pruebas (11 oct 2026): canario `correo: ok` en los dos.
- [ ] 👤 Número de WhatsApp de soporte (con prefijo, solo dígitos). Ya está todo cableado: la IA lo pone como variable `WHATSAPP_SOPORTE` y el botón aparece en la landing y las tres apps sin publicar código.
- [x] (comprobado 13 nov 2026) **Llave de Google Maps para Android:** existe desde el 26 oct (`~/.config/tumbite/google-maps-android-key`) y EAS la entrega a las compilaciones como secreto (`GOOGLE_MAPS_ANDROID_KEY`, ver `apps/cliente/app.config.js`). No depende de Richard.
- [ ] 👤 ¿Promociones de lanzamiento? Cupón de envío gratis para la lista de espera y comisión 0 % por 3 meses para restaurantes (sugerencias en docs/EXPANSION-Y-LANDING.md). Son decisiones de dinero.
- [x] ~~Plataforma no republica~~ resuelto. Texto viejo: **La plataforma no está republicando.** Desde las 21:12 (hora UTC) del 10 oct 2026 la rama `yapanel-build` recibió 4 publicaciones nuevas y tumbite.com sigue con la primera. Esa primera versión da error en todas las páginas menos la portada. Entrar a YaDominios Cloud → sitio tumbite → «Registro de errores», y volver a publicar. Con eso se ven la landing nueva, las páginas legales, el panel y el color nuevo.

- [x] ~~Base de datos en vivo~~ resuelto (salud: base ok). `https://tumbite.com/datos/salud` dice `base: pendiente`: el sitio no tiene base de datos. Revisar en YaDominios Cloud → sitio tumbite que el plan incluya base de datos y mirar «Registro de errores». Sin esto, nada de cuentas ni pedidos funciona en vivo.
- [x] (en pruebas desde el 28 oct: compras con 4242 de punta a punta) **Stripe de Windoce LLC** con Connect activado, y sus llaves de PRUEBA puestas en YaDominios Cloud → Variables de entorno: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SITIO_URL`. Pasos exactos en `VERIFICAR-PAGOS.md`. Destranca la prueba del circuito de pagos.
- [x] `ADMIN_CORREOS` (tumbite.com@gmail.com) y `ADMIN_SEMILLA` puestos (11 oct 2026; la semilla está en el llavero de esta Mac).
- [x] Llave de IA de tumbite-pruebas recibida (11 oct 2026): variables puestas, correo en verde. Las llaves de prueba de Stripe se ponen ahí en cuanto lleguen.
- [x] `staging.tumbite.com` conectado al sitio de pruebas (YaDominios lo arregló el 11 oct 2026, 19:26 UTC). El semáforo (`URL_PRUEBAS`) y `SITIO_URL` de pruebas apuntan ahí.
- [ ] 👤 **Cuentas de desarrollador** de Apple y Google a nombre de Windoce LLC, y cuenta de Expo (EAS) de la empresa. Destranca la publicación en tiendas (`docs/TIENDAS.md`).
- [x] (simulador de iPhone funcionando) **Abrir Xcode una vez** en esta Mac para que termine de instalarse. Destranca probar las apps en el simulador de iPhone.
- [ ] 👤 Turnstile (escudo anti-robots): las DOS claves de Cloudflare (pública `TURNSTILE_SITE_KEY` y secreta `TURNSTILE_SECRET_KEY`) en YaDominios Cloud → sitio tumbite → Variables, con `tumbite.com` y `staging.tumbite.com` en los dominios del widget. Desde el 18 oct la web y las tres apps ya mandan el pase (F5). Opcional; sin ellas el login funciona con el límite de intentos.
- [ ] 👤 Aprobar el modelo de dinero de los cuatro bolsillos (construido; se edita en el panel → Dinero).
- [ ] 👤 Nombre del programa de música y porcentaje para el fondo (sugerido 5 %).
- [ ] 👤 Nombres de los planes (hoy: Inicial / Crece / Élite) y de los cuatro niveles (hoy: Bronce / Plata / Oro / Diamante).
- [x] Legales listos para las tiendas (12 oct 2026): privacidad, términos para clientes, restaurantes y repartidores, página de borrar cuenta y aviso al crear cuenta. Ver `docs/LEGALES-TIENDAS.md`.
- [ ] 👤 Revisión de marca «Divoox» con abogado (USPTO, clases 9, 39, 42 y 43) y revisión legal de los textos ya publicados.
- [ ] 👤 Contador: impuesto de ventas en Florida; repartidores empleados e independientes.
- [x] Empresa: Windoce LLC. Nombre: Tumbite. Dominio tumbite.com conectado y en vivo (10 oct 2026).

## Fase 1 (10 oct 2026, detalle en PLAN.md)

- [x] Base y blindaje, landing con legales, cuentas, panel, tres apps, restaurantes y menús, carrito, cobros, ciclo del pedido, regalos, niveles, calificaciones, borrar cuenta, selector de idioma estilo Amazon, preparación de tiendas.

## Siguiente fila — en el orden de docs/ROADMAP.md (no se adelanta nada)

- [x] Etapa 0.1 (11 oct 2026): el Action empuja a `yapanel-pruebas` y luego a `yapanel-build`, con semáforo `scripts/semaforo.sh` que se activa al poner la variable `URL_PRUEBAS` en GitHub.
- [x] Etapa 0.2a (11 oct 2026): pieza de correo con canario y recuperar contraseña. Falta activar el dominio y `YAD_TOKEN` para que salga en vivo.
- [x] Etapa 0.2b (11 oct 2026): confirmar correo al registrarse, recibo del pedido, aviso al restaurante, aviso al admin y bienvenida a la lista de espera. Candado C-AVISOS.
- [x] Etapa 0.4a (11 oct 2026): reloj externo con GitHub Actions cada 5 min (candado C-RELOJ). Cero costo.
- [x] Etapa 0.4b (11 oct 2026): copia de seguridad diaria al almacén del sitio, 30 días (candado C-RESPALDO).
- [x] Sección Docs pública en tumbite.com/docs, 20 guías bilingües (candado C-DOCS).
- [x] Pie de página profesional con países, ciudades y comidas, cada uno con su página para SEO (12 oct 2026, candado C-PIE).
- [x] Prerender: las 50 páginas públicas llegan armadas en HTML (12 oct 2026, candado C-PRERENDER).
- [ ] 👤 **Franquicias por ciudad:** investigación en la sesión de Laboratorio AI (prompt entregado el 12 oct). Con el resultado se construye la página de franquicias y la calculadora por ciudad. Decisiones de dinero (cuota, porcentaje, derechos) son de Richard.
- [x] Etapa 2 (11 oct 2026): mapa en vivo del repartidor, pin de dirección en el mapa, WhatsApp cableado, avisos al celular preparados (candado C-ETAPA-2). Falta: ubicación del repartidor en segundo plano (requiere build propio).
- [ ] Ubicación del repartidor en segundo plano (build propio con EAS + video para Apple). Revisado el 17 oct: hoy solo con la app abierta; es función nueva, espera orden.
- [x] Fotos de restaurantes y platos (11 oct 2026; se adelantó a la Etapa 0).
- [ ] Etapas 3 y 4: tiendas, lanzamiento cerrado, entrar con Google/Apple/teléfono, impresora, música, zonas nuevas.
- [ ] Etapa 5 — Tumbite AI (estudio hecho el 12 oct 2026, `docs/TUMBITE-AI.md`). Fase A, primera parte hecha el 12 oct (C-MANAGER-1: recordatorios, cancelación con devolución, alerta sin repartidor, bitácora). Semáforo y «Pedidos en curso» hechos el mismo día: Fase A completa.
- [ ] 👤 Tumbite AI: tope mensual de gasto en IA (propuesto 20 USD prepago) y si el Manager puede dar regalos de disculpa solo y hasta cuánto.

## Fase 0 · Seguridad financiera (15 oct 2026)

- [x] Retiros sin doble pago, bandera de seguridad, conciliación y pruebas (rama `fase-0-seguridad-financiera`, `docs/FASE-0-SEGURIDAD-FINANCIERA.md`).
- [x] S2, S3, S5 y S7 en la base real del sitio de pruebas, sin compartir ningún token (corren desde GitHub con el secreto del reloj).
- [x] «En proceso» en la app y en el panel; retiros apagados por defecto.
- [x] Anulación del Manager verificada en Stripe antes de revivir un pedido (C-ANULACION-VERIFICADA).
- [x] (hecho; compras de prueba en staging el 28 oct) Cargar en el panel de YaDominios, **en el sitio de pruebas**, las llaves de **modo prueba** de Stripe y su aviso de prueba (con `transfer.created`). Destraba S11 y el recorrido completo de Comida en pruebas. Nunca en el chat.

## Fase 1 · Multiservicio (15 oct 2026, rama `multiservicio-fase-1`, solo local)

- [x] Catálogo de servicios, vehículos, habilitaciones, requisitos y preferencias, con Moto y Carro bloqueados (`docs/FASE-1-MULTISERVICIO.md`).
- [x] Migraciones M4 y M5 preparadas y probadas sobre una base de prueba (no ejecutadas sobre datos reales).
- [ ] Prueba de los disparadores del catálogo en D1 real (después de publicar en pruebas).
- [ ] M6: el despacho de Comida lee la elegibilidad (con bandera), más la edad por estado y la licencia y el seguro según el vehículo (brechas de los estudios).
- [ ] Permisos finos y doble aprobación del panel (obligatorio antes de encender pasajeros).

## Fase 2 · Tiempo real (15 oct 2026, rama `multiservicio-fase-2`, solo local)

- [x] M5 corregida: identidad solo con verificación real, y la base lo exige siempre.
- [x] Puerta interna firmada, reloj por minuto, lote de ubicaciones, pases cortos, Workers externos y conexión de apps con recuperación (`docs/FASE-2-TIEMPO-REAL.md`). Sin desplegar.
- [ ] Conectar las apps al tiempo real (repartidor y seguimiento del cliente) y los avisos de Comida, con el recorrido completo.

## Validación en staging de las fases 0, 1 y 2 (15 oct 2026, `docs/VALIDACION-STAGING-FASES-0-1-2.md`)

- [x] Ramas integradas solo en staging; S2–S7, F1, M4/M5 (también con datos temporales) y F2 en D1 real, todo en verde.
- [x] Los dos relojes comparten el candado por minuto (C-RELOJ-UNA-VEZ).
- [x] Sesión de Cloudflare de windoce1 en la sesión aparte; los dos Workers desplegados SOLO para pruebas (15 oct).
- [x] Variables del tiempo real cargadas en el sitio de pruebas por su API; prueba en vivo en verde (15 oct).
- [ ] 👤 Revocar la llave de Acceso para IA del sitio de pruebas que pasó por el chat y crear otra cuando termine la validación.
- [x] Con lo anterior: prueba en vivo del tiempo real, S11 y el recorrido de Comida en staging → decisión de empezar la Fase 3.

## Stripe Connect (15 oct 2026)

- [ ] Alta de restaurantes y repartidores con los **componentes de onboarding integrados** de Stripe (dentro de la app y del panel, con los colores de Tumbite), en lugar de mandarlos a la página de Stripe. Decisión de Richard del 15 oct. Hoy funciona con la página alojada por Stripe (`/datos/billetera/conectar`, enlace de cuenta). Requiere sesión de cuenta en el servidor, el componente en el panel web y en las apps, guía en Docs y su prueba.
- [ ] 👤 Terminar la activación de Connect en la cuenta de prueba «Tumbite test» (modelo: los clientes le compran a Tumbite, transferencias divididas, servicios on demand, alta integrada). Destraba S11.

## Después de la validación (15 oct 2026)

- [x] Validación en pruebas de las fases 0, 1 y 2: TODO EN VERDE (corrida 38812353874).
- [x] Apps de pruebas con la dirección de pruebas: los perfiles de pruebas de las tres apps (eas.json) ya apuntan a staging.tumbite.com (comprobado el 29 oct 2026).
- [ ] 👤 Twilio también en el sitio de pruebas (la llamada con número oculto no se prueba allí).
- [x] 👤 Autorizar la Fase 3 (exclusividad y asignación). Autorizada el 15 oct; hecha en la rama fase-3-exclusividad, solo en el sitio de pruebas.

## Verificación previa a producción (15 oct 2026, `docs/VERIFICACION-PREVIA-PRODUCCION.md`)

- [x] Etapa A (corrección de publicación) validada en pruebas: corrida 38822612288, todo en verde.
- [x] Respaldo completo de producción (51 tablas, 166 filas) y verificaciones de solo lectura.
- [x] Publicación controlada a producción (16 oct, versión f5b2b1a, docs/RESULTADO-PUBLICACION-CONTROLADA.md).
- [ ] 👤 Revocar y volver a crear la llave del sitio de pruebas que pasó por el chat.
- [ ] 👤 Probar «Conectarme» en tumbite.com con una cuenta de repartidor suya (en producción no hay cuenta de prueba de repartidor).

## Orden aprobado desde el 16 oct 2026 (Richard)

- [x] Publicar la Fase 3. Versión `36f4e35`, 16 oct; verificador «después» VERDE.
- [ ] Integrar el reloj seguro con la Fase 3 (rama `fase-reloj-seguro`) y validarlo en el sitio de pruebas. Sin publicar.
- [ ] 👤 Autorizar la publicación del reloj seguro.
- [x] 👤 (13 nov: autorizado y encendido, C-RELOJ-PRODUCCION-CLOUDFLARE) Autorizar el trabajador del reloj de producción (`docs/EVALUACION-RELOJ-CLOUDFLARE.md` §B).
- [ ] Hito 1 del cliente: catálogo y sesión, dos correcciones independientes (`docs/PLAN-CATALOGO-Y-RELOJ.md`).
- [ ] Validar el MVP de Comida.
- [x] HECHO 3 nov (NXT-1, C-DINERO-30-DIAS) Tarea aparte (aprobada en concepto): la salud no oculta discrepancias viejas; excepciones auditables en una tabla propia, sin tocar las conciliaciones. Incluye los 10 pedidos de prueba de Novi del 11 y 12 oct, que nunca se conciliaron.

## Requisitos registrados para próximos hitos (16 oct 2026, Richard; NO implementar todavía)

- [ ] **A. Versionado automático y visible** en la web, el panel y las tres apps:
  - el mismo número de versión en todas, que salga solo de cada publicación (hoy existe la etiqueta `version` de la web, con el commit);
  - visible para la persona en un lugar discreto: el pie de la web, «Acerca de» del panel y la pantalla de cuenta de cada app;
  - en las apps de celular, también el número de compilación de la tienda.
  - Sirve para soporte («¿qué versión tienes?») y para comprobar que una publicación llegó.
- [ ] **B. Optimización automática de imágenes al subirlas:**
  - pasarlas a WebP con buena calidad y en varios tamaños adaptados (miniatura, tarjeta, pantalla completa);
  - quitar los datos ocultos de la foto (ubicación y cámara), salvo las fotos de entrega, cuya ubicación se usa como prueba y se guarda aparte;
  - conservar el original solo donde hace falta como evidencia;
  - aplica a las fotos de platos, de restaurantes, de documentos y de entregas.
  - Hay que decidir dónde se convierte: en el teléfono antes de subir, en el servidor o con un servicio de imágenes. Va con su prueba de peso y de calidad.

## Flex en producción (28 oct 2026)

- [x] Flex Fases 1 a 4 publicadas en producción (21702c4), verificador verde. Restaurar: etiqueta `restauracion-antes-flex-fase4-2026-10-28`.
- [x] Versión nueva del Driver (build 32d18083) subida el 28 oct 2026.
- [ ] 👤 Encender las recargas de empresa en producción (dinero real): orden de Richard y una compra real de 1 dólar.

## Divoox Moto, pasajeros (28 oct 2026) — en producción 7ce5503 con Moto APAGADA; encendida solo en el sitio de pruebas — plan en docs/PLAN-MOTO-PASAJEROS.md

- [x] (28 oct, rama fase-moto-1) M1 Tarifa por ciudad y cotización con precio fijo guardada en el servidor; Moto encendida solo en el sitio de pruebas.
- [x] (28 oct) M2a Candado C-VIAJE-PASOS-REALES: llegada por radio, espera cumplida y tope del código (fallo encontrado con REA).
- [x] (28 oct) M2 Pedir viaje en efectivo con cotización de un solo uso, código de inicio, cancelación con ventana desde la asignación, «sin conductor» a los 10 min y deuda del pasajero (la tarjeta pasa a M7).
- [x] (28 oct) M3 Oferta completa (ganancia, recogida, destino, duración, pago) y despacho al pedir, al rechazar, al soltar y al consultar.
- [x] (28 oct) M4 App del Driver: oferta, viaje activo, espera, casco, PIN, terminar, no se presentó.
- [x] (28 oct) M5 App del cliente: pedir Moto con precio fijo (recotiza solo), buscando, conductor y moto, mapa, código, cancelar con su precio, pagar en efectivo.
- [x] (28 oct) M6 Seguridad: emergencia en las dos apps con aviso al equipo y número del país, viaje compartido en vivo que se apaga al terminar, casco confirmado por el conductor. (Pendiente para más adelante: contactos de emergencia, aviso de desvío, límite de horas y pausa del chat.)
- [x] (28 oct) M7 Dinero: comisión del prepago apartada al aceptar, cobrada al terminar y devuelta si no se hace; espera por minuto; deudas en la cuenta final; conciliación en la salud. (El pago con tarjeta de los viajes queda para una fase propia con Stripe de prueba.)
- [x] (28 oct) M8 Calificación de ambos lados (cuenta en el promedio del conductor). La propina va con el pago con tarjeta.
- [x] (28 oct) M9 Panel del superadmin «Moto · Viajes»: emergencias abiertas para atender, viajes recientes y tarifa por ciudad (versión nueva con motivo). (Los interruptores por ciudad —PIN de noche, selfie con casco, pausa del chat— quedan para después.)
- [x] (28 oct) M10 Viaje de punta a punta en el sitio de pruebas en cada publicación (scripts/staging/probar-moto.mjs + herramienta interna moto/armar y limpiar), informe. Las guías públicas en Docs se escriben al encender Moto (antes prometerían algo que el público no puede usar).
- [ ] Moto después de M10: pago con tarjeta (Stripe de prueba) y propina; cargo de cancelación al conductor afectado; contactos de emergencia, aviso de desvío, límite de horas, pausa del chat; interruptores por ciudad (PIN de noche, selfie con casco); oferta del pasajero tipo inDrive; Carro con lo mismo.
- [ ] 👤 Aseguradora para el seguro de accidentes del pasajero.
- [ ] 👤 Tarifas y comisión reales por ciudad (el sistema arranca con valores de prueba).
- [x] Versión 7 del Driver subida y enviada a revisión el 28 oct 2026 (Google ya había publicado la 6).

## Divoox Flex · Fase 5: ubicación exacta, Venezuela y la web (28 oct 2026) — rama fase-flex-5

- [x] Investigación REA de MRW, Zoom, Tealca y del estándar de ubicación (docs/investigaciones-rea/2026-10-28-flex-venezuela.md).
- [x] Perfil por país de Flex; ubicación confirmada obligatoria en Venezuela; cédula/RIF y punto de referencia; código plus en la etiqueta.
- [x] Enlace «confirma dónde recibes» por WhatsApp; «Mis paquetes» en la app del cliente; marcar la casa una vez.
- [x] Rastreo público /track; página /flex con capturas reales; «Flex» en el menú de arriba y en el pie; guías de Docs.
- [x] **Tiendas · Fase 1: catálogo** (28 oct 2026, C-TIENDAS-CATALOGO): tipo de negocio, ficha y oferta, planilla estándar con vista previa, buscador y agotar; guía en Docs y bloque en la portada. El público todavía no ve las tiendas.
- [x] **Tiendas · Fases 2 a 4** (28 oct 2026, C-TIENDAS-VITRINA, C-TIENDAS-COMPRA, C-TIENDAS-CODIGO): vitrina por servicio con pasillos y buscador, búsqueda entre tiendas cercanas, compra con el circuito de comida (precio rebajado, pesables, edad, qué hacer si falta), la tienda ve la preferencia, y alta por código de barras con Open Food Facts. Encendido solo en el sitio de pruebas; en producción, «muy pronto».
- [ ] Tiendas, después: reemplazo con otro producto elegido en la app y cobro del ajuste por peso real (hoy solo se devuelve, nunca se cobra de más); fotos subidas a Divoox desde el panel de productos.
- [x] (29 oct 2026, C-ESQUEMA-SIN-ATASCO: la revisión del esquema de cada arranque ya no puede colgar las peticiones) Sitio de pruebas: una consulta exacta (por ejemplo la de la sesión) puede quedarse colgada minutos en el navegador por staging.tumbite.com y responder al instante por tumbite-pruebas.sitios.dev; parece el mismo atasco del superadmin del recorrido. Investigar con REA y con la plataforma.
- [x] (29 oct 2026: Richard pagó el pedido #5A2F; autorizado 29,60, faltante quitado, capturado 24,11 al entregar) 👤 Tiendas: una compra de prueba en el sitio de pruebas con la tarjeta 4242 (Mercado Demo ya está abierta) para cerrar el circuito de cobro de tiendas.
- [ ] 👤 Tiendas: confirmar la edad mínima para alcohol en Colombia y Venezuela (el informe supone 18, sin norma leída) y cuándo se encienden las tiendas para el público por país.
- [x] (29 oct 2026, misma causa, C-ESQUEMA-SIN-ATASCO) **El sitio de pruebas a veces no contesta en más de 20 s** (visto 3 veces el 28 oct en el recorrido: la ficha de un caso de dinero del superadmin se queda «Cargando…»). En el rastro, `/datos/cuentas/yo` y `/datos/admin/resumen` quedaron sin respuesta mientras otra lectura contestó en 224 ms: algo tuvo la base ocupada. Hay solo 1 ciudad, 0 franquicias y 1.757 pedidos, así que el resumen no es pesado por sí solo. Falta el registro de cada petición del sitio de pruebas para ver qué la ocupa. El arreglo de direcciones se publicó igual porque este fallo ya existía antes y no toca esa parte.
- [x] (29 oct 2026: 102 guías en español e inglés, todas las pantallas del público con su guía; capturas reales nuevas de tiendas, sugerencias de direcciones, Flex, cobro en mano y app del restaurante; solo «compare» sin captura porque es una tabla) **Docs como tutorial completo** (pedido de Richard, 28 oct 2026): todo lo que se construye queda explicado en Docs para estudiarlo, para empleados y usuarios, y para que Google y su IA lo indexen. Con todas las capturas reales posibles por guía. Al terminar se le pasa a Richard el link de Docs.
- [x] **Llave de Google Places para el servidor** (hecha el 28 oct 2026: creada en divoox-apps, topes de 2000 búsquedas y 1000 puntos al día, puesta en los dos sitios). (Richard la quiere: sugerencias de direcciones mientras se escribe, con coordenadas reales). La llave guardada de Android sirve en el mismo proyecto de Google, pero solo desde la app Android (probado el 28 oct: «API_KEY_ANDROID_APP_BLOCKED»). Falta UNA llave nueva del mismo proyecto, limitada a «Places API (New)», con tope diario. Va en la variable `GOOGLE_PLACES_KEY` del sitio y se guarda en `~/.config/tumbite/google-places-key`.
- [x] Cobro contra entrega en Venezuela (Fase 6, 28 oct 2026, C-FLEX-COBRO): cobro en el envío, registro al entregar con cédula, caja de la ruta y «Recibí el efectivo». Informe en `docs/DIVOOX-FLEX-FASE-6-RESULTADOS.md`.
- [x] Doble moneda en Venezuela (28 oct 2026, C-FLEX-TASA): tasa oficial del día del Banco Central y la propia de la empresa; la caja muestra todo en dólares.
- [x] Retiro en un punto con plazo (28 oct 2026, C-FLEX-RETIRO): centro como agencia, 5 días hábiles, cédula o tercero autorizado, cobro al retirar, devolución al vencer.
- [ ] Siguiente para Venezuela (de la investigación): pagos locales en la billetera (pago móvil, transferencia, Zelle, efectivo) con comprobante; seguro. (Los avisos al destinatario van por push con sonido propio desde el 28 oct, C-AVISO-PAQUETE; el SMS se descartó por costo.)

- [x] (29 oct 2026) Versiones nuevas de las tres apps subidas a Google Play, a la revisión en curso: cliente versión 6 (tiendas, Moto, sugerencias de direcciones, entrega en mano con alcohol), restaurante versión 5 (faltantes de tienda), Driver versión 8 (cobro al entregar en Mi ruta y reintentos). Ninguna app está aprobada todavía: las tres siguen en su primera revisión desde el 27 oct.

- [x] 👤 HECHO 13 nov (C-RELOJ-PRODUCCION-CLOUDFLARE, Worker `tumbite-reloj-produccion` cada minuto). **Reloj de Cloudflare en producción (2 nov, 21:30):** GitHub deja huecos de 6 a 7 horas en el reloj de cada 5 minutos; mientras tanto se retrasan cobros al entregar, avisos del Manager y pedidos abandonados. Encenderlo es tu decisión (regla del proyecto). Con tu sí, la IA apunta el reloj ya probado en pruebas a producción. Todos los países.

- 👤 (3 nov, SIG-5) En el tablero de Stripe (modo prueba y modo real), en el nombre público del negocio, poner «Divoox». Hoy el formulario de alta de cobros dice «Tumbite test uses Stripe…». Es un ajuste de la cuenta de Richard.

- [ ] 👤 🟡 **Fleet Partner que maneja en su propia flota: ¿cobra el 3 % de sus propios viajes? (26 dic, C-FLOTA-DUENO-MANEJA).** Hoy NO lo cobra: paga el 15 % como cualquier conductor de la flota y su 3 % cuenta solo a los demás (así lo pidió el tesorero y lo aceptó Gerencia, sin frenar). Si decides que sí lo cobre, dilo y se cambia; mientras tanto queda así.

- [ ] 👤 **Flota propia: reparto del dinero (10 nov, C-FLOTA-PROPIA).** El modo «Mis propios repartidores» ya funciona en el sitio de pruebas. Para encenderlo en producción falta tu decisión de dinero: con flota propia, quién se queda la tarifa de envío y la propina (en DoorDash Self-Delivery y Uber Eats se las queda el restaurante) y qué comisión paga el restaurante (DoorDash cobra menos comisión con flota propia). Hoy el pedido conserva la misma tarifa y el mismo pago al repartidor. Ficha: `docs/investigaciones-rea/2026-11-10-flota-propia-restaurante.md`. Chile y todos los países.

- [ ] 👤 **Chile: cuenta de cobro local (10 nov, C-PERFIL-CHILE).** El perfil de Chile ya está en el código, apagado (peso chileno, RUT, celular, comuna y región, documentos). Para encenderlo falta lo tuyo: abrir una cuenta con un procesador chileno (dLocal, Mercado Pago o Transbank; Stripe no da cuentas conectadas a comercios chilenos) y que un contador y un abogado de Chile confirmen el IVA, quién emite la boleta y la Ley 21.431 de repartidores. Ficha: `docs/investigaciones-rea/2026-11-10-perfil-chile.md`. Chile.

- [ ] 👤 **Cancelación de un pedido listo: el dinero de la comida (10 nov, C-CANCELAR-LISTO).** 13 nov: la regla quedó decidida como el mercado y se anota en cada aprobación (C-DECISIONES-MERCADO): el cliente que cancela con la comida hecha recupera envío y propina; por causa del restaurante, todo y el restaurante no cobra; por causa de Divoox, todo y Divoox paga la comida. Lo único tuyo: encender que ese reparto mueva dinero (hoy el cliente recibe todo). Ya funciona: el restaurante pide la cancelación a soporte con motivo, soporte aprueba y el cliente recibe TODO su dinero. Lo que queda registrado, pero todavía no mueve dinero, es quién asume la comida preparada (regla de DoorDash: el restaurante la cobra solo si la causa no fue suya). Falta tu decisión: si Divoox le paga la comida al restaurante cuando la causa es de Divoox o del reparto, si se le cobra al cliente cuando él cancela con la comida hecha, y si el repartidor recibe una compensación. Ficha: `docs/investigaciones-rea/2026-11-10-cancelar-pedido-listo.md`. Todos los países.

- [ ] [para: desarrollador] F1000 · **Recibo de viaje para entregar al cliente (pedido de los clientes, Richard, 25 dic).** Ficha con la decisión: `docs/investigaciones-rea/2026-12-25-recibo-de-viaje.md`. Paso 1: pieza única `reciboViaje` (pantalla, PDF vertical con logo, texto para térmica) sobre la función `recibo()` de `apps/servidor/src/rutas/viajesHistorial.ts`; «Descargar PDF» y «Compartir» en Mis viajes; pregunta «¿Quieres tu recibo?» al cierre con preferencia recordada; correo; «Entregar recibo» con QR en Driver; Docs y web con capturas. Paso 2: plantilla de WhatsApp de utilidad con tope diario. Paso 3: impresora térmica en Driver con interruptor «Tengo impresora» (espera el aparato, P318). Antes de construir: leer el texto oficial de la ley de Michigan y confirmar la tarifa de WhatsApp en la tabla de Meta. Candados C-RECIBO-UNA-SOLA-PIEZA y C-RECIBO-SOLO-SI-LO-PIDE. Todos los países; en EE. UU. el correo sale siempre.

- [ ] 👤 **Recibo de viaje: la frase legal en Venezuela (25 dic).** Preguntar al contador si el recibo puede decir «Este recibo no es una factura fiscal» y si el viaje por app cuenta como transporte público de pasajeros para la norma de facturación (hay norma nueva desde abril de 2027). No frena el paso 1: se construye con esa leyenda y se ajusta el texto. Ficha: `docs/investigaciones-rea/2026-12-25-recibo-de-viaje.md`. Venezuela.

- [ ] 👤 **Recibo impreso: una impresora térmica Bluetooth de 58 mm para probar (25 dic).** Hace falta un aparato real en Novi (y saber cuál usan los conductores de Venezuela) para construir y probar la impresión en Driver. Destraba el paso 3 del recibo. Todos los países.
