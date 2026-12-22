# Letra china en los PDF de Flex: el servidor la entrega desde el almacén

Módulo: web
Tipo: normal
Autor: sesión Flex China (Claude)
Ordenó: Richard, por Gerencia
Cita: la sesión del manual de arranque de la importadora reportó que «手机壳 Phone cases» sale «??? Phone cases» en la etiqueta 4 × 6; Gerencia pidió arreglarlo junto con el chino mandarín del panel de empresas.
Commit: 5a01eb4625

## Qué se cambia

Una ruta nueva de solo lectura en `apps/servidor/src/rutas/fotos.ts`: `GET` y `HEAD` de `/datos/letras/<archivo>.ttf`. Entrega desde el almacén la letra china Noto Sans SC, licencia OFL. Solo acepta dos nombres fijos, `noto-sans-sc-400.ttf` y `noto-sans-sc-700.ttf`. Lleva su prueba en `fotos.test.ts`.

## Por qué

La letra son 5 MB y no cabe en el paquete del sitio (C-PAQUETE-DIETA: el tope de 50 MB ya está casi lleno). Va al almacén, como las presentaciones en PDF y el kit de marca. Se sirve bajo `/datos` para que el panel de empresas aparte (flex.divoox.com) también la pida, con su CORS.

## Riesgo y consecuencias

Bajo: es una ruta nueva y no cambia ninguna página ni ruta existente. Los nombres raros o con barras dan 404. Los dos archivos ya están subidos al almacén de pruebas y de producción con `scripts/flex/subir-letra-china.mjs`.

## Cómo se vuelve atrás

Revertir el commit por el tren, en unos minutos. La etiqueta vuelve a mostrar «?» en el chino.
