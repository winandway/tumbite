# Divoox · billetera · 22 dic 2026

Módulo: billetera
Tipo: normal
Autor: Desarrollo del panel de zona
Ordenó: Richard
Cita: «Haz push de Camila, Valencia y las tarifas especiales sin activar aumentos.»
Commit: b3b7fcb824738867df3b44433d0df1a9e6cb9689

## Qué se cambia

Separar caja y retiros pendientes en el panel, conservar permisos y agregar programación de tarifas deshabilitada.

## Por qué

El límite de cien retiros podía ocultar obligaciones. Incluir los pendientes y presentar importes comparables sin mostrar fondos privados a Operaciones.

## Riesgo y consecuencias

Mezclar USD con VES, omitir solicitudes o aplicar incrementos no autorizados. Sin órdenes previas ni habilitaciones en producción. No mover dinero ni activar tarifas. Calidad verificó 124 casos locales y la creación idempotente de las dos tablas vacías. Los circuitos de dinero siguen sin prueba real. No autoriza activar recargos.

## Cómo se vuelve atrás

Ante una regresión, restaurar por la compuerta de publicación el código previo 6c66507b45 y comprobar salud y permisos. Conservar ambas tablas y los datos. Mantener apagados los incrementos durante toda la recuperación. Requiere un ciclo de publicación.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: Separar caja y retiros pendientes en el panel, conservar permisos y agregar programación de tarifas deshabilitada.
Qué puede romper: Mezclar USD con VES, omitir solicitudes o aplicar incrementos no autorizados. Sin órdenes previas ni habilitaciones en producción. No mover dinero ni activar tarifas.
¿Puede esperar a la 1.0?: No, el límite existente puede ocultar solicitudes reales al decidir pagos.
