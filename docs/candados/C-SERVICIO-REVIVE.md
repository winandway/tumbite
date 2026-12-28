# C-SERVICIO-REVIVE — el servicio de ubicación muerto se levanta sin abrir la app

- **Alcance:** todos los países · Driver Android (versión nueva de tienda) y servidor (causa del corte). Orden de Gerencia, 28 dic 2026: los viajes tienen que llegar.
- **Qué se rompía:** Driver seguía viva detrás y su tarea constaba como registrada, pero el servicio de ubicación había muerto. Nada lo levantaba hasta que el conductor abría la app.

## Causa

**Código leído** (no medido en teléfono):

- `rearmarDesdeFondo` preguntaba «¿la tarea está registrada?», y registrada no es viva.
- Con el proceso vivo, `TaskService` no restaura nada (`tasksExist()`), así que la librería no vuelve a pasar por `didRegister`.
- `startLocationUpdatesAsync` lanza un error si la app está detrás (`LocationModule.kt`), aunque Android sí lo dejara.
- Solo quedaba el pulso de 15 minutos, que arrancaba el servicio sin conectarlo a la tarea. Al desconectarse el conductor, ese servicio no se apagaba.

**Documentación oficial de Android y Firebase:**

- Desde Android 12 un servicio en primer plano solo arranca desde atrás en casos contados: aviso de Firebase de prioridad alta (si Google no se la bajó), encendido o actualización, app sin ahorro de batería, entre otros. El trabajo periódico (el pulso) NO es uno de ellos: sirve si el conductor quitó el ahorro de batería.
- Desde Android 14, además, hace falta «Permitir todo el tiempo».
- Firebase baja la prioridad a los avisos altos que no muestran nada. Las ofertas se ven; el aviso silencioso puede perderla.
- `getRunningServices` sigue contestando por los servicios de la propia app.

**Sin medir:** nada de esto se compiló ni se probó en un teléfono. No se sabe cuántos cortes vienen de aquí ni en cuántos Android dirá que no.

## Qué se hizo

- **Tercer parche a expo-location** (`scripts/parches/expoServicioRevive.cjs`, encima de los otros dos). `divooxLevantar(contexto, causa)` mira si el servicio está en primer plano según Android. Uno vivo no se toca. Si está muerto y la tarea sigue registrada, usa el arranque normal de la librería. Un turno impide pedir dos a la vez.
- **Quién lo llama:** el aviso silencioso y las ofertas que llegan como aviso de datos (`TAREA_DESPERTAR`), el pulso y el encendido (`RastreoRevivir`).
- **Al volver a pantalla** sigue la regla de C-SERVICIO-SE-REARMA. Uno vivo que levantó un aviso se toma como armado en vez de reiniciarse.
- **La oferta manda:** primero suena; levantar el servicio va después y un fallo suyo no la toca. Con el servicio vivo no hace nada.
- **Si Android lo niega:** no se cierra nada, sale una posición con su edad verdadera y se reintenta con la pausa de C-SERVICIO-NO-TUMBA. Con más de ochenta segundos no se manda: el servidor no la guarda.
- **Desconectarse lo apaga siempre,** lo haya levantado quien sea. Si el arranque venía en camino, se apaga al llegar, después de pasar por primer plano (si se para antes, Android cierra la app).
- **Una sola revisión** al abrir y al volver (`revisarAhora`): GPS encendido, permiso, ubicación precisa, «todo el tiempo» y servicio vivo. La muestra `AvisoServicioUbicacion` con un solo botón.
- **Ningún arranque fallido se traga:** queda anotado para el aviso y para la causa del corte.
- **Correcciones del revisor (28 dic 2026):** (1) un arranque que lanza un error se anota, pero ya no gasta la constancia diaria del registro de errores: esa es solo para lo que contesta el servicio; (2) la posición que sale al despertar lleva tope de cien metros también cuando es la de hasta ochenta segundos; (3) un servicio que Android había ignorado y seguía corriendo detrás ya no se para si después Android niega repetirle el primer plano (`mDivooxIgnorado` en el parche de C-SERVICIO-NO-TUMBA).
- **La causa del corte** viaja en el informe que ya salía (`/datos/cuentas/dispositivo/estado`): `aviso`, `pulso`, `encendido`, `conductor`, `gps`, `permiso`, `aproximada`, `negado` o `internet`.

## Android le quitó el primer plano (28 dic 2026)

**Medido** en la 0.1.200 (Android 16, emulador): al poner la batería de Driver en «Restringida», Android le quitó el primer plano al servicio. El servicio y el proceso siguieron vivos. Al quitar la restricción no volvió, y el pulso terminaba en «éxito» sin arreglar nada.

**Causa:** el servicio guardaba su propia marca de «ya estoy en primer plano». Android no avisa cuando lo quita, la marca seguía en verdadero y el código salía sin pedirlo otra vez.

**Qué se hizo:**

- La marca se borra en cada arranque y el primer plano se vuelve a pedir siempre. Repetirlo en uno vivo no lo reinicia.
- Si está o no en primer plano lo dice Android (`getRunningServices`). Pedirlo no cuenta como tenerlo.
- Uno que se quedó sin primer plano sigue corriendo detrás: no se para aunque Android niegue repetirlo.
- El pulso espera hasta cinco segundos y solo dice «éxito» si de verdad quedó. Si no, termina en «fallo» (un trabajo periódico que falla sigue corriendo a su hora) y anota la causa: `bateria_restringida`, `quitado`, `ignorado`, `detras` u otra que dijo el servicio. El encendido comprueba lo mismo en otro hilo.
- Esa causa se le cuenta al equipo la próxima vez que Driver se abre, con el tope de una al día.
- `bateriaRestringida()` en el módulo nativo (`isBackgroundRestricted`, Android 9 en adelante). El conductor ve «Quita la restricción de batería de Driver» con el botón que abre los ajustes de Driver; ahí toca «Batería». La causa del corte suma `bateria`.

**Dos correcciones del revisor:**

- El aviso de la batería se borra al volver Driver al frente si Android dice que ya no está restringida, aunque el conductor la haya quitado sin usar el botón. El servicio se arma en ese momento, sin esperar la pausa.
- Sin «Permitir todo el tiempo» el pulso no pide nada: anota `mientras_se_usa` (no `detras`), no espera, no termina en fallo y no se cuenta como servicio caído.

**Abrir la app tampoco lo reponía** (medido en la 0.1.200). La pantalla decía «Conectado a 2 servicios» y solo volvió al desconectarse y conectarse a mano.

- **Causa (código leído):** al volver al frente sí corre `iniciarUbicacionFondo`, pero preguntaba por la nota del servicio («vivo»), que nadie corrige cuando Android quita el primer plano. Con «vivo» no arrancaba nada, así que pedir el primer plano en cada arranque no alcanzaba.
- **Ahora** esa lectura incluye lo que dice Android: sin primer plano se apaga y se arma de nuevo, el mismo camino de desconectarse y conectarse. Lo que Android negó con la app detrás ya no hace esperar la pausa al abrirla. Tocar la notificación fija abre la app y sigue el mismo camino.
- **«Conectado» no puede mentir:** `servicioEnPrimerPlano()` en Driver da la lectura y `estadoConectado` en compartido decide lo que se puede decir. La pantalla la pone C-CONECTADO-DE-VERDAD.

**Sin medir:** el arreglo no se compiló ni se probó. Mientras la batería siga restringida, Android ignora el pedido con la app detrás: no hay código que lo evite. Quitada la restricción, el pulso lo pide otra vez, pero desde atrás Android puede negarlo si Driver tiene ahorro de batería; entonces vuelve al abrir la app.

**Cómo comprobar en el emulador:** `adb shell cmd appops set com.windoce.tumbite.driver RUN_ANY_IN_BACKGROUND ignore`, ver que se pierde el primer plano; ponerlo en `allow`, forzar el pulso y ver `isForeground=true` en `dumpsys activity services`.

## Cómo comprobar

- `npx vitest run apps/repartidor/src/servicioRevive.test.ts packages/compartido/src/servicioRevive.test.ts` (con el Driver de antes fallan nueve).
- **Falta en teléfono:** compilar; con Driver detrás, matar solo el servicio y ver que un aviso lo levanta; desconectarse y ver que la notificación fija se va.

## Qué NO tocar

- No detener ni reiniciar un servicio vivo para «armarlo mejor».
- No decidir que vive porque la tarea está registrada.
- No poner nada delante de la oferta.
- No volver a fiarse de `mEnPrimerPlano` ni dar por bueno un pulso sin mirar el estado de Android.
- No llamar a `stopService` con un arranque en camino.
