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
