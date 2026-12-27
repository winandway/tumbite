# Web pública de Divoox · la política dice que la ubicación se envía también en los viajes con Saldo Divoox

Módulo: web
Tipo: normal
Autor: desarrollador (rama fase-motivo-codigo-y-ubicacion-27dic)
Ordenó: Richard
Cita: «Autorizo» a «¿Autorizas romper el congelamiento de web para que la política de privacidad diga que la ubicación se envía también en los viajes pagados con Saldo Divoox, no solo en los que llevan regalo?» — respondido por Richard con botón el 27 de diciembre de 2026, hacia las 22:33 UTC, y pasado a esta sesión por Gerencia.
Commit: de12b67c891

## Qué se cambia

Una frase de «4. Ubicación» en `apps/panel/src/sitio/legales.ts`, en español e inglés, y su prueba. Donde decía «si tu viaje lleva un regalo de Divoox» agrega «o lo pagas, todo o en parte, con Saldo Divoox». Ninguna pantalla nueva ni nada que aceptar.

## Por qué

Se comprobó en el código: `apps/cliente/src/viajes/useUbicacionConRegalo.ts` la envía con regalo o con saldo mayor que cero, una vez por minuto, con el viaje en curso y solo si la persona ya dio el permiso. El servidor (`POST /viajes/:id/mi-ubicacion`) no guarda el punto: suma uno a «cerca» o a «lejos». La política solo nombraba el regalo.

## Riesgo y consecuencias

Es solo texto y describe lo que ya pasa. No cambia qué se envía.

## Cómo se vuelve atrás

Revertir el commit por el tren. No hay datos que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la política dice lo que la app ya hace con la ubicación en los viajes con Saldo Divoox.
Qué puede romper: nada en el funcionamiento; es solo texto.
¿Puede esperar a la 1.0?: no. Hoy la política calla un envío de ubicación que ya ocurre.
Decisión del revisor de calidad: firmo de12b67c891.
