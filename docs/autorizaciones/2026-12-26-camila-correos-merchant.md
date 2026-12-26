# Plantilla de correo: el botón dice qué app se descarga y el enlace no se repite

Módulo: camila
Tipo: normal
Autor: sesión de Merchant en la Mac 2019 (rama fase-merchant-correos-26dic)
Ordenó: Richard
Cita: «arregla los correos y prueba Merchant en un teléfono real» (26 dic 2026, en el chat de la sesión de Merchant de la Mac 2019, después de ver el correo de soporte con el botón «Abrir Divoox» y el enlace repetido).
Commit: e3c21186c8 y el commit de correcciones que le sigue en la misma rama

## Qué se cambia

Todos los países, en español, inglés y chino.

- `apps/servidor/src/correo.ts` (dependencia del módulo camila), dos puntos de la plantilla `aHtml`:
  - `etiquetaBoton`: el enlace a la ficha de una app en la tienda (lista única `GOOGLE_PLAY` y `APP_STORE`) lleva «Descargar Divoox Merchant», «Descargar Divoox Driver» o «Descargar Divoox», en vez de «Abrir Divoox». También «Abrir Divoox Merchant» para la app web de comercios. Las demás etiquetas no cambian.
  - Si la dirección quedó escrita dentro de la frase, el botón ya no la repite debajo. El enlace solo en su línea conserva la dirección bajo el botón.
- Fuera de este módulo, en la misma rama: el aviso de tienda sin señal (`pausa.ts`, `notificaciones.ts`), la guía de Docs, las pruebas y el candado C-CORREOS-MERCHANT.

## Por qué

Un correo de soporte a un comercio mostró el botón «Abrir Divoox» apuntando a la tienda de Divoox Merchant y la misma dirección tres veces. El dueño no sabe qué va a abrir ni qué app descargar.

## Riesgo y consecuencias

- La plantilla es la de todos los correos, también los de Camila: un error en `etiquetaBoton` cambiaría el texto de un botón en cualquier correo. Las etiquetas viejas se conservan y sus pruebas siguen verdes (295 pruebas vecinas corridas por el autor; 165 en 7 archivos por el revisor).
- Un correo cuya frase lleva la dirección escrita ya no la muestra una segunda vez bajo el botón; sigue visible en la frase.

## Cómo se vuelve atrás

Se revierten los commits de la rama. No hay datos que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: el botón dice qué app es.
Qué puede romper: la etiqueta del botón en cualquier correo, incluidos los de Camila.
¿Puede esperar a la 1.0?: No, si la orden es la de Richard de «arregla los correos».
