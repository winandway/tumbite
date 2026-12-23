# Autorización: verificaciones · segunda mirada de la cara (C-SEGUNDA-MIRADA)

Módulo: verificaciones
Tipo: normal
Autor: desarrollador (rama fase-kyc-segunda-mirada-23dic)
Ordenó: Gerencia
Cita: «CONSTRUYE una segunda mirada, solo cuando la primera salió «dudoso» y todo lo demás está en verde […] Interruptor con tres estados: apagado, observar, activo. Nace en «observar»: hace la segunda mirada y guarda el resultado, pero NO aprueba a nadie. Encenderlo es decisión de Richard.»
Commit: 1582b8c114f78dac35078f9296dc4b9fde247ceb

## Qué se cambia

Cuando la primera comparación de la cara queda en «dudoso» y es lo único que frena a un conductor, el robot de verificación pide una segunda comparación con una pregunta más precisa, al mismo proveedor y modelo, una sola vez por foto. El resultado se guarda aparte y el equipo lo ve junto al primero. Tiene tres estados: apagado, observar y activo. Nace en observar, que no aprueba a nadie. Cambian la regla del robot (kycAutoRegla.ts, robotIdentidad.ts), el lector (verificacionIa.ts), la ficha (kycSimple.ts), la tarjeta de Configuración, la tarjeta de la cara y la ayuda interna, en español e inglés. Países: todos los que tengan la verificación automática encendida; hoy, Venezuela.

## Por qué

En los últimos siete días el robot aprobó 127 identidades y una persona 95. En 51 de esas 95 la cédula estaba bien leída y la única duda era la cara. En 14 días hubo 105 «dudoso» y el equipo aprobó 102. Cada conductor que espera a una persona tarda más en empezar a trabajar.

## Riesgo y consecuencias

En observar el riesgo es de privacidad y gasto: las dos fotos del conductor salen una segunda vez al mismo proveedor, solo con su permiso guardado, y cuesta cerca de una décima de centavo por mirada (con los números de hoy, unas ocho al día), dentro del mismo tope diario. En activo el riesgo es aprobar a otra persona, por ejemplo un hermano con la cédula del otro: el candado del lector anota que este modelo confundió 8 de 16 parejas parecidas. Por eso activarla queda en manos del dueño, después de mirar la tabla. Nunca rechaza y nunca levanta una cara que la primera vio distinta. La precisión con fotos reales no está medida.

## Cómo se vuelve atrás

En Verificaciones → Configuración, poner «Segunda mirada de la cara» en Apagada: vale desde la próxima vuelta del robot. Para quitarla del todo, revertir el commit y publicarlo por el tren. Lo aprobado con ella queda marcado como «segunda_mirada» en el registro del robot y una persona puede quitar la aprobación en la ficha.

## Respuesta del dueño

<!-- Pendiente: la escribe revisor-calidad (dueño) o guardia-produccion (suplente), nunca el autor. -->

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
