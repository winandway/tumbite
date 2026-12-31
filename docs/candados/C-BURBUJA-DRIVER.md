## C-BURBUJA-DRIVER · Experimento apagado de fábrica: un círculo con el isotipo encima de las otras apps, para saber si con una ventana a la vista el teléfono deja de callar a Driver (31 dic 2026, autorizado por Richard) — todos los países · Driver Android y servidor

- **SIN MEDIR.** Ningún conductor la ha tenido. La idea de que ayude a la ubicación es una sospecha, no un resultado: no se escribe en ningún sitio que funciona.
- **Por qué se prueba:** Yango Pro, Ridery conductores, Yummy, Uber Driver e inDrive declaran «mostrar sobre otras aplicaciones» en Google Play. Driver lo tenía bloqueado desde el 16 nov (C-SIN-VENTANA-ENCIMA).
- **Está APAGADA en todas partes.** Se prueba con al menos cien conductores con burbuja y otro grupo de comparación. La enciende Gerencia.

### Qué se hizo

- **Servidor** (`burbujaDriver.ts`): ajuste `burbuja_driver` en `config` con dos listas de ids, `burbuja` y `control`: sin repetidos, nadie en las dos y como mucho 600 personas entre ambas. La respuesta de la posición (punto y lote) lleva `burbuja: { si }` solo a quien está en una lista. Viaja como el modo despierto: una columna más de la consulta de la zona, cada dos minutos y por servidor, y queda en memoria en un `Map`. Por posición no hay llamadas, sentencias, escrituras ni recorridos de la lista. Apagado o ilegible, la respuesta es la de siempre.
- **Driver** (`ModoBurbuja.kt` decide y se prueba en la Mac; `BurbujaVentana.kt` dibuja): la dueña es `ServicioRastreo`; no hay servicio nuevo. Se ve solo si el servidor la pide, está conectado, el servicio está en primer plano, hay permiso y Driver no está al frente. Tocarla abre Driver. Se arrastra y se pega al borde. En la ✕ de abajo se quita hasta la próxima conexión.
- **Con una oferta** se pone roja y dice «Oferta nueva» (`New offer`); tocarla hace lo mismo que tocar el aviso de la oferta. Solo LEE el aviso que ya pone `packages/oferta-bloqueo`: no cambia su sonido, su notificación ni el reparto, y no consulta nada. Mira una vez por segundo solo mientras ese aviso siga puesto; cuando Android lo quita (venció) o Driver lo quita (la respondió), vuelve a lo normal.
- **Permiso** (`TarjetaBurbuja.tsx`): una tarjeta en el inicio, solo a quien está en la lista `burbuja` y no lo ha dado. Se cierra con un toque, sale como mucho dos veces y nunca dos días seguidos (C-ANUNCIOS-CON-TOPE). Una salida solo se gasta cuando más de la mitad de la tarjeta estuvo dentro de la pantalla, con Driver delante y sin una oferta encima. No sale mientras está el aviso de la ubicación perdida. No frena «Conectarme» ni nada.
- **Registro, sin columnas nuevas**, dentro de `antes`: `burbuja` (`visible`, `oculta`, `sin_permiso`, `control`) y `durante.clase`, la clase del error de red contada (`dns`, `rechazada`, `tls`, `tiempo`, `otra`). La clase llega de TODOS los conductores con esta Driver, no solo de los dos grupos.
- **Un fallo de la burbuja no toca el rastreo:** todo va protegido y en el hilo de la pantalla; deja `burbuja_fallo` en el registro, y a los tres fallos no se vuelve a intentar en esa conexión.
- **El registro del teléfono guarda ochenta líneas y la burbuja casi no gasta:** solo los fallos, `burbuja · escondida` (la quitó la persona) y `burbuja · permiso_perdido`. Ponerla, quitarla, tocarla y la oferta van solo al registro de Android (`Bitacora.medir`).
- **Sin novedad en «Lo nuevo en tu app», a propósito:** a quien no está en el grupo no se le menciona.

### Cómo encender, apagar y leer

- **El servidor va antes o junto con Driver.** Necesita una Driver con esta pieza; las anteriores la ignoran.
- Encender: `PUT /datos/admin/burbuja-driver` con `{"modo":"lista","burbuja":[…],"control":[…]}`. **Los ids reales NUNCA van al repositorio, que es público.** Apagar: `{"modo":"apagado"}`. Ver lo puesto: `GET` en la misma ruta. Cada cambio queda en la auditoría.
- **La cuenta de revisión de la tienda entra en la lista `burbuja`** (aquí nunca se escribe su id ni su correo): Google tiene que poder ver la función que declara el permiso. No es trato especial: es la misma lista que usan conductores reales. La lista real completa se enciende **antes** de enviar la app, para que la función no exista solo para el revisor.
- **Esa cuenta se saca de la medición:** en las dos consultas de abajo se agrega `usuario_id <> '<id de la cuenta de revisión>'`, con el id puesto a mano.
- Llega con la siguiente respuesta de cada teléfono: unos cinco minutos, con internet. Sin internet se queda como estaba.
- Cortes de cada grupo (`sin_permiso` y `oculta` son del grupo de la burbuja, pero no la tenían a la vista):
  `SELECT json_extract(antes,'$.burbuja') grupo, COUNT(*) cortes, COUNT(DISTINCT usuario_id) personas FROM ubicacion_cortes WHERE json_extract(antes,'$.burbuja') IS NOT NULL GROUP BY 1`
- Clases del error de red: `SELECT j.key clase, SUM(j.value) veces FROM ubicacion_cortes, json_each(ubicacion_cortes.antes,'$.durante.clase') j GROUP BY 1`
- **La comparación honesta es por persona y por hora conectada, lista contra lista**, no «visible» contra «control»: quien da el permiso puede ser distinto de quien no lo da.

### Límites

- **Android la oculta en sus Ajustes y en sus ventanas de permisos.** Medido en el emulador: la ventana sigue ahí con `mForceHideNonSystemOverlayWindow=true` e `isVisible=false`, y al salir vuelve a verse sola. En ese rato el registro dice `visible`.
- **La oferta en la burbuja depende del aviso de `oferta-bloqueo`.** Si ese teléfono no puede ponerlo (Android 14 o más nuevo sin el permiso de pantalla completa), la oferta llega por el aviso normal y la burbuja no cambia.
- El texto sale en el idioma del teléfono, igual que el aviso fijo del servicio, no en el elegido dentro de Driver.
- Con el permiso quitado en los ajustes, la burbuja desaparece enseguida y Driver lo anota en el siguiente repaso, de treinta segundos como mucho.
- En Android 15 o más nuevo, tener el permiso y la ventana a la vista también deja arrancar un servicio desde atrás. Si el grupo mejora, puede ser por eso y no porque el fabricante la respete: https://developer.android.com/about/versions/15/behavior-changes-15

### Google Play

- «Mostrar sobre otras aplicaciones» es un permiso especial: se pide llevando a la pantalla del sistema, como hace la tarjeta. Google pide que los permisos delicados sirvan a una función **que se cuente en la ficha de la app**: https://support.google.com/googleplay/android-developer/answer/9888170 . La ficha de Driver ya la nombra en los dos idiomas (`scripts/tiendas/fichas-google-play.json`, texto del auditor de tiendas); hay que publicarla con la versión. A la ficha de Apple esas líneas «(Android…)» no pasan (`textosDeFicha`).
- La política de privacidad dice que cada corte guarda si el botón flotante estaba a la vista y si dio ese permiso (sección 2).

### Cómo comprobar

- `bash scripts/rastreo-nativo/casos-kotlin.sh --todo` y `npx vitest run --coverage=false apps/servidor/src/burbujaDriver.test.ts apps/servidor/src/bitacoraCortes.test.ts apps/servidor/src/tiendasPermisos.test.ts apps/repartidor/src/burbuja apps/servidor/src/fichasSinAsistenteVirtual.test.ts apps/panel/src/sitio/legales.test.tsx apps/repartidor/src/motorNativo.test.ts apps/repartidor/src/ofertaNoSeQuedaMuda.test.ts packages/compartido/src/rastreoNativoManifiesto.test.ts`.
- **Vistas en ROJO, una por una:** sin el campo sale; el grupo de comparación la tiene; sale sin permiso, con Driver al frente, desconectado o después de parar; un fallo se escapa o se repite sin fin; escondida, vuelve antes de reconectar; la clase del error no llega; una lista con repetidos o con más de 600 personas entra; apagado, el servidor lo dice; cliente o Merchant declaran el permiso; la tarjeta sale más de dos veces o dos días seguidos; la oferta no se pinta, no vuelve a lo normal o se sigue mirando sin burbuja; se avisa a la burbuja sin aviso puesto; la oferta de fondo no se lo dice a la burbuja; la respuesta del servidor no llega a la burbuja; el grupo no llega a la bitácora; **la tarjeta sale a quien no está en el grupo**; la tarjeta gasta una salida sin verse o sale con la ubicación perdida; poner y quitar la burbuja gasta líneas del registro.
- **En el emulador (Android 16, servidor local, no un teléfono de verdad):** sin permiso, con permiso, quitado y devuelto; encima de Maps, Chrome y YouTube; tocarla; arrastrarla a los dos lados y a la ✕; girar; desconectarse y volver; tumbar el proceso (Android repuso el servicio y la burbuja volvió); quitar Driver de recientes; sesión cerrada por entrar en otro teléfono; apagar y pasar a comparación desde el servidor; oferta en español e inglés, tocada y vencida. Las posiciones siguieron llegando.

- **Qué NO tocar:** no encenderla sin orden de Gerencia; no pedir el permiso a quien no está en la lista ni bloquear «Conectarme» por él; no leer el ajuste por posición; no poner la burbuja fuera del hilo de la pantalla ni sin protección; no usar la burbuja para poner, quitar o cambiar el aviso de una oferta; no declarar el permiso en Divoox ni en Merchant.
