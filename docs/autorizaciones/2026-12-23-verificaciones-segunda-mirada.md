# Autorización: verificaciones · segunda mirada de la cara (C-SEGUNDA-MIRADA)

Módulo: verificaciones
Tipo: normal
Autor: desarrollador (rama fase-kyc-segunda-mirada-23dic)
Ordenó: Gerencia
Cita: «CONSTRUYE una segunda mirada, solo cuando la primera salió «dudoso» y todo lo demás está en verde […] Interruptor con tres estados: apagado, observar, activo. Nace en «observar»: hace la segunda mirada y guarda el resultado, pero NO aprueba a nadie. Encenderlo es decisión de Richard.»
Commit: 1582b8c114f78dac35078f9296dc4b9fde247ceb

## Qué se cambia

Cuando la primera comparación de la cara queda en «dudoso» y es lo único que frena a un conductor, el robot de verificación pide una segunda comparación con una pregunta más precisa, al mismo proveedor y modelo, una sola vez por cada par de foto de la cara y documento. El resultado se guarda aparte y el equipo lo ve junto al primero. Tiene tres estados: apagado, observar y activo. Nace en observar, que no aprueba a nadie. Cambian la regla del robot (kycAutoRegla.ts, robotIdentidad.ts), el lector (verificacionIa.ts), la ficha (kycSimple.ts), la tarjeta de Configuración, la tarjeta de la cara y la ayuda interna, en español e inglés. Países: todos los que tengan la verificación automática encendida; hoy, Venezuela.

## Por qué

En los últimos siete días el robot aprobó 127 identidades y una persona 95. En 51 de esas 95 la cédula estaba bien leída y la única duda era la cara. En 14 días hubo 105 «dudoso» y el equipo aprobó 102. Cada conductor que espera a una persona tarda más en empezar a trabajar.

## Riesgo y consecuencias

En observar el riesgo es de privacidad y gasto: las dos fotos del conductor salen una segunda vez al mismo proveedor, solo con su permiso guardado, y cuesta cerca de una décima de centavo por mirada (con los números de hoy, unas ocho al día), dentro del mismo tope diario. En activo el riesgo es aprobar a otra persona, por ejemplo un hermano con la cédula del otro: el candado del lector anota que este modelo confundió 8 de 16 parejas parecidas. Por eso activarla queda en manos del dueño, después de mirar la tabla. Nunca rechaza y nunca levanta una cara que la primera vio distinta. La precisión con fotos reales no está medida.

## Cómo se vuelve atrás

En Verificaciones → Configuración, poner «Segunda mirada de la cara» en Apagada: vale desde la próxima vuelta del robot. Para quitarla del todo, revertir el commit y publicarlo por el tren. Lo aprobado con ella queda marcado como «segunda_mirada» en el registro del robot y una persona puede quitar la aprobación en la ficha.

## Respuesta del dueño

Contesta: revisor-calidad (dueño de verificaciones). Visto bueno solo para «observar».
Qué gana: datos reales para saber si una segunda comparación puede quitarle trabajo al equipo en las caras «dudoso». El equipo ve las dos miradas juntas y el panel cruza lo que se habría aprobado con lo que decidió una persona. En «observar» todavía no ahorra trabajo ni aprueba a nadie.
Qué puede romper: en «observar» no cambia decisiones; las dos fotos salen una segunda vez al mismo proveedor, solo con permiso guardado, y suma gasto dentro del tope diario (el costo por mirada es estimado, sin medir). En «activo» puede aprobar a otra persona, por ejemplo un familiar parecido; el acierto con fotos reales no está medido. Cada foto repetida abre otra mirada. Al encenderlo se aprueban de una vez las miradas verdes ya guardadas que sigan pendientes. Un administrador que no sea el dueño no puede encenderlo, pero con él encendido sí puede cambiar países, zonas y topes. Si el almacén de fotos falla, cada caso que toque en esa vuelta (hasta 30) gasta su única mirada y lo decide una persona.
¿Puede esperar a la 1.0?: Sí puede esperar: nada está roto. Entra ahora por orden de Gerencia, porque en «observar» no cambia decisiones y sin estar en vivo no se juntan datos. Pasar a «activo» es una decisión aparte de Richard, con la tabla delante y revisando una por una las que el equipo rechazó.
