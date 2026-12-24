# Web pública de Divoox · Vencimiento de lanzamientos

Módulo: web
Tipo: normal
Autor: sesión SEO Actualización de Web, rama fase-tren-vencimiento-portada-24dic
Ordenó: Richard
Cita: «si ya pasó, ya pasó» (comunicada por Gerencia)
Commit: 711fd654374e85aa54d70e11c580cc3c2ec10f6b

## Qué se cambia

La portada en ambos idiomas conserva los lanzamientos del día y los futuros. Al cambiar el día en Caracas se retiran las tarjetas vencidas tanto de la pestaña abierta como del HTML servido, aunque se haya compilado antes. La respuesta con anuncios fechados no se guarda en caché. Se conservan el historial de lanzamientos, las fotos y la invitación a Gerente de Zona.

## Por qué

La regla de 60 días mantenía dos anuncios venezolanos del 12 de diciembre en la portada del 24 de diciembre. Los visitantes veían como novedades aperturas que ya habían pasado.

## Riesgo y consecuencias

Una fecha mal calculada puede ocultar una apertura vigente. Una modificación del marcado puede impedir que el servidor reconozca las tarjetas o dejar sin título accesible la invitación. Mientras haya lanzamientos vigentes se reduce el uso de caché de la portada. No cambia cobros ni datos operativos.

## Cómo se vuelve atrás

Revertir solo 711fd654374e85aa54d70e11c580cc3c2ec10f6b mediante Trenes y comprobar ambas portadas y el enlace a Gerente de Zona. El retroceso restablecería la ventana anterior de 60 días. Corregir la causa antes de volver a publicar el filtro.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: los anuncios vencidos se retiran sin borrar la historia y el HTML inicial conserva los lanzamientos vigentes.
Qué puede romper: el corte local del día, la identificación de tarjetas en el HTML servido y la invitación a Gerente de Zona cuando la lista queda vacía.
¿Puede esperar a la 1.0?: No. Dos lanzamientos vencidos seguían anunciándose en la portada pública y confundían a los visitantes.

## Revisión independiente

APROBADO por revisor-calidad para 711fd654374e85aa54d70e11c580cc3c2ec10f6b. Revisé el cambio frente a 8684eb1 y los registros de cinco fallos previos. Repetí las 46 pruebas de cinco archivos en verde. Comprobé los HTML compilados en español e inglés, sin tarjetas vencidas, con un título principal cada uno, referencia accesible y enlace de zona por idioma. El registro de navegador muestra el destino de ambas invitaciones y 70 enlaces del pie a 375 y 1440 px. La comprobación pública corresponde al tren después de publicar.
