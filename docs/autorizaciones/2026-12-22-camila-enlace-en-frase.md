# La frase con su dirección queda completa en los correos de Camila (C-ENLACE-EN-FRASE)

Módulo: camila
Tipo: normal
Autor: sesión del manual de Somos China (Claude)
Ordenó: Gerencia
Cita: «Sí, cierra el hueco de la frase en una rama fase-* nueva, cortada de origin/main, para español, inglés y chino: cuando la dirección es parte de la frase, la frase tiene que quedar completa y el botón también sale.»
Commit: 2df88e394c

## Qué se cambia

Solo `apps/servidor/src/correo.ts`, la plantilla de todos los correos, que es una dependencia de Camila. No se toca nada dentro de `apps/servidor/src/camila/`.

- En `aHtml`, una dirección suelta solo se quita del texto cuando está sola al final de la línea, tras «:», «：» o «→», o sola en su línea. Así pasa con «Entra aquí: https://…» o «Ver la guía con capturas → https://…».
- Si la dirección es parte de la frase, o hay dos en la misma línea, se queda escrita como enlace y el botón sale igual debajo. La puntuación que cierra la frase queda fuera del enlace.
- Entre paréntesis, la dirección se va con ellos, como antes.
- La dirección se limpia igual para el enlace escrito y para el botón: corta en «<», «>» o comillas y quita la puntuación final, así un botón tras «¿Ya viste https://…?» no lleva el signo de pregunta.
- Hay una prueba nueva, `apps/servidor/src/correoEnlaceEnFrase.test.ts`, y el candado C-ENLACE-EN-FRASE.

## Por qué

En la prueba en producción del 22 dic, Camila escribió en chino «企业面板是 https://divoox.com/panel/business。用平时的…». La dirección pasó al botón y la frase quedó «企业面板是 。», con un hueco. Pasaba igual en español e inglés desde antes.

## Riesgo y consecuencias

No toca dinero, la base, las cuentas ni el cerebro de Camila. En los correos donde la dirección iba dentro de la frase, ahora la frase la muestra escrita, además del botón. Los correos donde la dirección va al final, tras «:» o «→», no cambian, ni el enlace de baja de los recordatorios. Pasan las 481 pruebas de correos, tickets, Camila, editarLinea y recuperar.

## Cómo se vuelve atrás

Revertir los commits cdf4ed4ac0 y 2df88e394c. La frase vuelve a quedar con el hueco cuando la dirección es parte de ella.

## Respuesta del dueño

Contesta: revisor-calidad

Qué gana: cuando la dirección es parte de la frase, la persona lee la frase completa, en español, inglés y chino, y el botón sale igual. El enlace escrito y el botón ya no se llevan comillas, «<…>» ni el signo de pregunta del final.

Qué puede romper: es la plantilla de todos los correos, no solo los de Camila. Si sale mal, una frase o un botón se verían raros o un enlace no abriría. En los correos con la dirección dentro de la frase, la dirección se ve dos veces (en la frase y en letra gris bajo el botón). El enlace de baja no cambia. No toca dinero, base ni cuentas.

¿Puede esperar a la 1.0?: no. El botón funciona, pero hoy salen correos con la frase cortada, también a una empresa nueva que está empezando con Flex. El cambio es pequeño, tiene pruebas vistas en rojo y se revierte con sus dos commits.

## Firma

Aprobado por Gerencia (sesión local_aab4a3ed), 22 dic 2026, sobre 2df88e394c: «Gerencia revisó el diff: cuando la dirección es parte de la frase, la frase queda completa en español, inglés y chino, y el botón sale igual».
