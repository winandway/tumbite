# La letra Poppins 900 pasa a woff2 para que lo público no pase de 50 MB

Módulo: web
Tipo: normal
Autor: sesión Flex China (Claude)
Ordenó: Richard, por Gerencia
Cita: Gerencia: «Mezcla main en fase-flex-china-parte1, resuelve esos choques (capturasMedidas: quedan las medidas de las dos ramas; package-lock: regenéralo con npm install, no a mano), corre el verify completo con pantallas y pásale la punta nueva a trenes». Al mezclar main, lo público quedó en 50,02 MB y el candado C-PAQUETE-DIETA salió en rojo.
Commit: c9c8e91c36

## Qué se cambia

`apps/panel/public/letras/poppins-900.woff` (68 KB) se reemplaza por `poppins-900.woff2` (8 KB). Lleva las mismas 217 letras del alfabeto latino que las otras pesas de Poppins (600, 700 y 800), que ya estaban en woff2. `apps/panel/index.html` y `apps/flex/index.html` la declaran como woff2. El candado C-LETRAS-PROPIAS anota el cambio.

## Por qué

Main ya pesa 49,9 MB en lo público, y las letras propias de la rama (sin Google Fonts, para que el panel abra desde China) lo llevaban a 50,02 MB. Con este cambio baja a 49,96 MB sin quitar nada visible.

## Riesgo y consecuencias

Bajo: es la misma letra, con el mismo peso y las mismas letras latinas, en el formato que todos los navegadores modernos leen. Pasan las pruebas de letras propias y del peso del paquete, y el panel de empresas se arma bien.

## Cómo se vuelve atrás

Revertir el commit por el tren, en unos minutos. Vuelve el archivo woff y lo público queda otra vez por encima de 50 MB.

## Respuesta del dueño

Contesta: revisor-calidad

Qué gana: lo público baja de 50,02 MB a 49,96 MB y el candado C-PAQUETE-DIETA vuelve a verde, sin quitar nada visible. Comprobado con fontTools: poppins-900.woff2 trae las mismas 217 letras que la 800 (idénticas), y todas son letras que ya tenía el archivo viejo.

Qué puede romper: casi nada. El diff toca solo la declaración de la letra en los dos index.html, el archivo y la nota del candado. Las pruebas de letras propias y de peso del paquete pasan (5 de 5). Queda el límite de que se pierden letras no latinas del archivo viejo (por ejemplo europeas extendidas), que ya faltaban en las otras pesas.

¿Puede esperar a la 1.0?: No. Sin este cambio el tren de Flex China queda en rojo por el peso.
