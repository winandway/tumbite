# Web pública de Divoox · Política de privacidad: lo que se guarda al cambiar el celular

Módulo: web
Tipo: normal
Autor: sesión Cambiar celular (M5), rama fase-privacidad-cambio-celular-25dic
Ordenó: Gerencia
Cita: «Escribe el párrafo en español e inglés en legales.ts (qué se guarda, para qué, cuánto tiempo, que se borra con la cuenta), comprobado campo por campo contra tu ruta, con su prueba, y suma de paso lo que quedó anotado del cambio anterior (cuántos cortes de ubicación hubo y sus fechas)»
Commit: e7dd14fc053eebd29f5c529336d69faaabdde2ed

## Qué se cambia

Solo texto de la política de privacidad pública, en español e inglés, en `apps/panel/src/sitio/legales.ts`, sección 2. Entra una viñeta nueva, «Cambio de número de celular», que dice que al cambiar el celular de la cuenta con la opción «Cambiar número» se guardan el número anterior, el número nuevo, la fecha y la hora y la dirección IP; que se usa para proteger la cuenta, para el tope de tres cambios por día y para ayudar a recuperarla; que se avisa del cambio al correo; que solo lo puede consultar el equipo, no se comparte ni se usa para publicidad; que se guarda mientras la cuenta exista y se borra con ella; y que un número sin confirmar también se corrige en la pantalla del código o en «Mis datos», donde el número nuevo reemplaza al anterior (esas dos vías no anotan nada, y el texto no promete que lo hagan). Además, la viñeta «Datos técnicos» suma que en Divoox Driver para Android se guarda cuántos cortes de ubicación lleva el teléfono y la fecha del último. La fecha de la política sigue siendo el 25 de diciembre de 2026. La prueba `legales.test.tsx` fija las dos cosas en los dos idiomas. No cambia ninguna ruta, pantalla, estilo ni comportamiento. Aplica a todos los países.

## Por qué

El cambio de número de celular está en producción desde hoy (C-CAMBIAR-CELULAR, main 7f4445a) y la tabla `cambios_telefono` guarda el número anterior, el nuevo, la IP y la fecha. La política publicada no lo nombraba. El auditor de tiendas lo avisó: aplica a Divoox 0.1.107, Divoox Merchant 0.1.48 y Driver 0.1.196, que están en revisión de Google, y la regla de Google pide divulgar de forma completa los datos que la app recoge. Lo de los cortes es la observación que el dueño del módulo web dejó al firmar el cambio anterior de la política, anotada en `FILA.md`.

## Riesgo y consecuencias

Riesgo bajo de romper algo: es una viñeta nueva y media frase dentro de otra. Lo que podría salir mal es que el texto no coincida con lo que el servidor hace; por eso se comparó campo por campo con `hacerElCambio` (`apps/servidor/src/cambiarCelular.ts`: columnas `anterior`, `nuevo`, `ip`, `creado_en`), con el tope `MAX_CAMBIOS_CELULAR_DIA = 3`, con el aviso por correo `avisarCelularCambiado`, con el borrado en `borrarCuenta.ts` y con las columnas `cortes` y `corte_en` de `dispositivos`. No hay ninguna limpieza por tiempo de `cambios_telefono`: por eso dice «mientras tu cuenta exista». Si no entra, tres apps en revisión tienen una política que no cuenta un dato que el servidor guarda. No toca dinero.

## Cómo se vuelve atrás

Revertir los commits a1c095ba042 y e7dd14fc053 por el tren; la política vuelve al texto anterior en la siguiente publicación (unos diez minutos). No se revierte sin apagar antes el cambio de número en el servidor, porque el dato se seguiría guardando sin estar contado.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la política pública cuenta lo que el servidor guarda al usar «Cambiar número» (número anterior, número nuevo, fecha, hora e IP, como en `hacerElCambio`), con su tope de tres, su aviso al correo y su borrado en `borrarCuenta.ts`, en los dos idiomas. También nombra cuántos cortes de ubicación lleva el teléfono y la fecha del último, que quedó anotado en mi firma anterior. La primera versión la devolví porque prometía registro, tope y aviso también al corregir un número sin confirmar; el texto ya no lo promete. Pasan 80 de 80 en `legales.test.tsx` y `borrarConSaldo.test.ts`, y el typecheck del panel.
Qué puede romper: poco, porque solo cambian una viñeta y media frase; no cambia rutas, pantallas ni comportamiento. El riesgo es que el texto deje de ser cierto si el dato se muestra o se comparte con alguien. No frena: hoy ninguna pantalla del equipo muestra `cambios_telefono`, solo se consulta en la base; y el hueco de recuperación al corregir un número sin confirmar es del código, no del texto, y va en rama aparte.
¿Puede esperar a la 1.0?: No. El cambio de número ya está en producción y la política publicada no lo nombraba, con tres apps en revisión de Google.
