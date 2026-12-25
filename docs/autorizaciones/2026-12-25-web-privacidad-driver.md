# Web pública de Divoox · Política de privacidad: lo que Driver guarda del teléfono

Módulo: web
Tipo: normal
Autor: sesión Driver R8 y permisos (M5), rama fase-tren-25dic-guia-permisos
Ordenó: Gerencia
Cita: «Driver 0.1.194 sube a Play después de que la política esté en vivo, como pidió el auditor» y «tu rama de la política de privacidad y la guía va en el TREN 2»
Commit: a6e3c7f23eef2e97ccbd9b55e6d4bf4f800bec40

## Qué se cambia

Solo texto de la política de privacidad pública, en español e inglés, en `apps/panel/src/sitio/legales.ts`: la viñeta «Datos técnicos» de la sección 2 suma un párrafo que dice qué guarda Divoox Driver para Android del teléfono (versión de Android, si está dado el permiso de ubicación «todo el tiempo», si la app está bajo el ahorro de batería o el teléfono en modo ahorro, y cuánto duró cada corte de ubicación y cómo volvió), para qué se usa, que no se comparte ni se usa para publicidad y que se borra con la cuenta. La fecha de la política pasa del 23 al 25 de diciembre de 2026. La prueba `legales.test.tsx` comprueba el párrafo y la fecha en los dos idiomas. No cambia ninguna ruta, pantalla, estilo ni comportamiento de la web. Aplica a todos los países.

## Por qué

Desde hoy el servidor guarda ese dato de diagnóstico (C-CONEXION-CON-PERMISOS, en producción desde el commit 14ad79a9ac3), y la política publicada el 23 de diciembre no lo menciona. El auditor de tiendas dio a Driver 0.1.194 un APTO con una sola condición: que la política en vivo lo cuente antes de subir a Google Play (dictamen del 25 dic 2026, regla de Google sobre divulgar de forma completa los datos que la app recoge). Esa versión lleva la puerta de permisos que ataca el corte de ubicación de los conductores, reportado por el Gerente de Guayana y abierto desde hace casi un mes. En la medición de hoy por la tarde, 6 de 32 conductores conectados estaban sin ubicación al día.

## Riesgo y consecuencias

Riesgo bajo de romper algo: es un párrafo dentro de una viñeta que ya existe y una fecha. Lo que podría salir mal es que el texto no coincida con lo que la app hace; por eso copia la redacción que dio el auditor y la prueba lo fija. Si no entra, Driver 0.1.194 no puede subir a la tienda y los conductores siguen con la versión que se queda sin ubicación con la pantalla apagada. No toca dinero.

## Cómo se vuelve atrás

Revertir el commit a6e3c7f23ee por el tren; la política vuelve al texto del 23 de diciembre en la siguiente publicación (unos diez minutos). Si ya se subió Driver 0.1.194, no se revierte el texto sin apagar antes el envío del dato en el servidor.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
