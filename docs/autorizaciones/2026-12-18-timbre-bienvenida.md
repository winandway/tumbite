# Autorización para tocar un módulo congelado

Módulo: timbre-bienvenida
Tipo: normal
Autor: sesión «angry-allen» (rama fase-timbre-bienvenida), por encargo de Gerencia
Ordenó: Richard (vía Gerencia)
Cita: «la prueba de timbre es una buena idea, pero no para hacerla de forma masiva… cuando una persona crea una cuenta… la aplicación tiene que estar preparada para hacer una prueba de timbre… Decirle, te vamos a mandar una oferta en unos 20 segundos, prepárate y comienzas a contarle 1, 2, 3, ¡pam! … la prueba de timbre se le tiene que hacer apenas la persona crea la cuenta, nosotros se la aprobamos, ahí va la prueba de timbre… tiene que estar registrada. De qué funcionó, qué no funcionó, le llegó… hay que hacerlo en caliente… le llega un mensaje que le dice, está disponible para hacer una prueba de timbre, pero que el sistema detecte que está conectado. Y ahí le manda.»
Commit: los de la rama fase-timbre-bienvenida (C-TIMBRE-BIENVENIDA)

## Qué se cambia

Es una función nueva, sin tocar ningún módulo congelado (billetera, Camila, superadmin-armazon, web, respaldo, candado). El conductor con la cuenta aprobada y conectado ve la tarjeta «Vamos a probar que te lleguen los viajes»; al tocarla hay una cuenta regresiva de 20 segundos y el servidor manda una oferta de prueba por el mismo camino que una real. Queda registrado por conductor si salió el aviso, si la app la mostró y si aceptó y en cuántos segundos. La ficha del conductor en el panel dice «Timbre: probado» o «falló» con la fecha. Archivos: un módulo y sus rutas en el servidor, una línea en la ficha del panel, una tarjeta y una hoja en Driver, y el aviso al aprobar la cuenta. El botón masivo de Operación de ciudad no cambia.

## Por qué

El botón masivo de prueba de timbre tumbó la base de datos en Valencia (130 conductores, 213 errores de base ocupada) y no es lo que Richard quiere: la prueba debe hacerse a cada conductor al aprobarlo, en caliente y estando conectado, para saber de verdad si le llegan los viajes.

## Riesgo y consecuencias

Bajo. La prueba no crea viaje, operación, cobro ni bono; solo toca la tabla de pruebas de timbre. Un conductor a la vez, con espera de 20 segundos entre intentos y tope de 8 al día, así que no puede cargar la base como el botón masivo. Si la app es vieja, no ve la tarjeta y el aviso al aprobar no habla de la prueba.

## Cómo se vuelve atrás

Revertir los commits de la rama. La tarjeta de la app desaparece al apagar la ruta en el servidor (devuelve «no mostrar tarjeta»); no hay migración que deshacer.

## Respuesta del dueño

Contesta: Gerencia (por orden directa de Richard, «arranca sin esperar»)
Qué gana: cada conductor nuevo sabe antes de su primer viaje si el aviso y el sonido le funcionan, y soporte ve quién falló sin tumbar la base.
Qué puede romper: nada de dinero ni de viajes reales; en el peor caso una tarjeta que no sale.
¿Puede esperar a la 1.0?: No: es pedido expreso de Richard, que autoriza esta excepción al congelamiento.
