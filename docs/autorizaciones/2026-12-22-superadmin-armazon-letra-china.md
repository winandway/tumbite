# Letra china en los PDF de Flex: el panel dice desde dónde pide los archivos crudos

Módulo: superadmin-armazon
Tipo: normal
Autor: sesión Flex China (Claude)
Ordenó: Richard, por Gerencia
Cita: la sesión del manual de arranque de la importadora reportó que «手机壳 Phone cases» sale «??? Phone cases» en la etiqueta 4 × 6; Gerencia pidió arreglarlo junto con el chino mandarín del panel de empresas.
Commit: 5a01eb4625

## Qué se cambia

Una línea en la API del panel: `export const BASE_DATOS = ''`. Es la base desde donde se piden archivos crudos (la letra china de los PDF). En el panel general queda vacía, así que nada cambia ahí. El panel de empresas aparte la reemplaza por divoox.com.

## Por qué

La letra china de la etiqueta y del manifiesto vive en el almacén y se pide en `/datos/letras/`. El panel de empresas aparte corre en otro sitio y tiene que pedirla a divoox.com, como el resto de sus datos.

## Riesgo y consecuencias

Muy bajo: es una constante nueva y nadie del armazón la usa. Si falta, la letra china no baja y la etiqueta sale como antes, con «?».

## Cómo se vuelve atrás

Revertir el commit por el tren, en unos minutos.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la etiqueta 4 × 6 y el manifiesto de Flex dejan de mostrar «???» en el chino, y el panel de empresas aparte sabe desde dónde pedir la letra. Revisé el cambio 5a01eb4625: en el armazón es solo una constante nueva (`BASE_DATOS = ''`), sin efecto en el panel general; las pruebas de letrasPdf, fotos, permisosRutas y paqueteDieta pasan (39 de 39).
Qué puede romper: nada que ya exista, porque nadie del armazón la usa todavía. Si el panel aparte no la reemplaza, la letra no baja y la etiqueta sale como antes, con «?». Observación menor: el comentario de la línea anterior quedó pegado encima del nuevo; es solo de estilo.
¿Puede esperar a la 1.0?: no. Es un arreglo con causa clara que ya afecta a la importadora, es mínimo y se revierte por el tren.
