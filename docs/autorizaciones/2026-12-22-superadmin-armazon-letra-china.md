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
