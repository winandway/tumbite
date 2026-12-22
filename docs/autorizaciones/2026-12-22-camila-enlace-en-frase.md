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

Contesta: pendiente

Qué gana: pendiente

Qué puede romper: pendiente

¿Puede esperar a la 1.0?: pendiente
