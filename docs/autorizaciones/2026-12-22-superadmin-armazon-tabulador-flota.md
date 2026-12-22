# Acceso al tabulador de Fleet Partner

Módulo: superadmin-armazon
Tipo: normal
Autor: sesión de acceso al tabulador de Divoox
Ordenó: Richard
Cita: «Sí, verificar y habilitar solo el tabulador» y «Sí, publicar solo la corrección de acceso»
Commit: 10e0b42eca12e84a1a40fa9498d78b07c73a39e9

## Qué se cambia

El menú de la cuenta comprueba por separado los permisos de precios y de gerencia. La ficha del tabulador indica Fleet Partner y ciudad. Las cuentas sin autorización no reciben precios de otra flota.

## Por qué

El 22 de diciembre un Fleet Partner con cuenta activa abrió la página de su ciudad y recibió el aviso de que debía ser gerente. El acceso a recorridos requiere un permiso individual sin cambiar su cargo.

## Riesgo y consecuencias

Confundir permisos permitiría administrar recorridos de otra zona o mostrar el equipo de gerencia. El servidor verifica titular, flota activa, zona y autorización en cada petición. Una prueba local cubre la sustitución del titular y el rechazo de una tarifa general.

## Cómo se vuelve atrás

Revisar C-TABULADOR-FLOTA y revocar el permiso de la flota en la configuración. Se comprueba en la siguiente petición sin cambiar el cargo ni los precios vigentes. Para retirar el menú, revertir el cambio de acceso con el flujo normal de verificación.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: El Fleet Partner autorizado ve el tabulador de su ciudad sin que se le muestre la gestión del equipo. El servidor comprueba por separado la flota activa, la cuenta y la zona.
Qué puede romper: Unificar los permisos de equipo y precios daría acceso indebido. La prueba del servidor reproduce el rechazo original y verifica el cambio de titular, la desactivación de la flota, otra ciudad y la denegación de cambios a la tarifa general.
¿Puede esperar a la 1.0?: No. Una cuenta activa ya recibió un rechazo al intentar trabajar. Apruebo el cambio de menú para la verificación completa. La publicación sigue pendiente del resultado general.
