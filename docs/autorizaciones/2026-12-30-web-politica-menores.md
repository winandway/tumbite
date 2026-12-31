# Web pública de Divoox · la política de privacidad cuenta los datos de un menor en los viajes fijos

Módulo: web
Tipo: normal
Autor: desarrollador (rama fase-sin-viajes-de-menores)
Ordenó: Richard
Cita: «Sí, publicarlo» — respuesta de Richard, el 30 de diciembre de 2026, a la tarjeta que la sesión principal le puso para descongelar la web solo para el párrafo de la política de privacidad sobre datos de menores, en español y en inglés. La sesión principal la pasó a esta sesión. Alcance: solo ese tema.
Commit: 8c6a7323117 (versión 1), df487011cf7 (versión 2) y 80b24b46291 (fecha del día de publicación, el que se firma)

## Qué se cambia

Solo `apps/panel/src/sitio/legales.ts` y su prueba, en español e inglés:

- Sección 2: un párrafo nuevo dice qué se guarda de un menor en un viaje fijo (su nombre y un PIN de 4 números que da el adulto), para qué se usa y quién lo ve. Dice también que Divoox ya no ofrece viajes para un menor que va solo.
- Sección 6: un párrafo nuevo dice cuánto dura y qué se borra al borrar la cuenta.
- Sección 10: se reemplaza el párrafo de los menores, que decía que no recogemos datos de menores de 13 años a sabiendas.
- La fecha de la política pasa al 31 de diciembre de 2026.

Para quien firma: son tres párrafos sobre el mismo tema, no uno. El de la sección 2 nombra también los datos generales de ese viaje fijo (direcciones, días, horas, forma de pago y conductor de confianza), porque van en el mismo registro. Ningún otro texto de la web cambia y no hay nada que aceptar.

## Por qué

El auditor de tiendas encontró que la política no decía la verdad: un viaje fijo para un menor guarda su nombre y su PIN sin preguntar la edad. Pidió corregirla antes de mandar la app de clientes a Apple. En la misma rama, por orden de Richard («Quitarlo en todas»), se dejan de crear esos viajes; los que ya existían siguen, así que el dato sigue guardado y hay que contarlo.

## Riesgo y consecuencias

Es solo texto. El riesgo es que deje de ser cierto si el código cambia, o si la política se publica sin el cambio del servidor que impide crear viajes nuevos: por eso van en la misma rama y en el mismo tren.

## Cómo se vuelve atrás

Revertir el commit por el tren. No hay datos que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: La política deja de decir algo que no era cierto. Guardamos el nombre y el PIN de menores en los viajes fijos que ya existen, y ahora lo cuenta: qué se guarda, quién lo ve, cuánto dura y que no se crean nuevos.
Qué puede romper: No toca pantallas ni rutas, solo texto legal. El riesgo es que el texto diga más de lo que hace el sistema: debe salir en el mismo tren que el bloqueo del servidor, y la promesa de borrar esos datos a pedido hoy solo se puede cumplir a mano o borrando la cuenta.
¿Puede esperar a la 1.0?: No. Una política pública que afirma algo falso sobre datos de menores no puede seguir publicada, y la corrección se necesita antes de mandar la app de clientes a Apple.

(Escrita por el revisor de calidad, dueño del módulo, en su revisión del 30 de diciembre; el autor solo la copió. La versión 2 lleva los textos exactos del auditor de tiendas y el revisor también la leyó.)

## Firma

Dictamen de revisor-calidad del 30 de diciembre de 2026 sobre 80b24b46291, revisado dentro de cc0f87b5879. Lo pidió y lo transmitió la sesión principal; el autor solo lo copia:

«Firmo el cambio del módulo web: se limita a los datos de menores en la política (español e inglés) y su fecha, coincide con el servidor de la misma rama y debe publicarse en el mismo tren que el bloqueo de viajes nuevos de menores».

Después de la firma, y por un hueco que encontró el mismo revisor, el servidor tampoco deja poner a otro menor en un viaje que ya existía. No cambia ningún archivo del módulo web.
