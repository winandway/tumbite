# Billetera · la casilla del código de recarga dice el motivo verdadero

Módulo: billetera
Tipo: normal
Autor: desarrollador (rama fase-motivo-codigo-y-ubicacion-27dic)
Ordenó: Richard
Cita: «Autorizo» a «¿Autorizas romper el congelamiento de billetera para que la casilla del código de recarga diga el motivo verdadero (otra moneda, código anulado, o que esa casilla es solo para códigos de recarga)?» — respondido por Richard con botón el 27 de diciembre de 2026, hacia las 22:33 UTC, y pasado a esta sesión por Gerencia.
Commit: 6dea7150fd0

## Qué se cambia

`motivoDeNoCanje` en `apps/servidor/src/internacional/recargas.ts`, sus tres textos en español e inglés (`mensajesEn.ts`) y su prueba. Solo cambia el mensaje cuando un código no entra. No toca saldos, montos ni validaciones. El archivo está en las rutas del módulo «recargas»; Richard lo autorizó nombrando «billetera».

## Por qué

El mensaje era siempre «Ese código no sirve o ya se usó», también cuando el motivo era otro, y la persona no sabía qué corregir.

## Riesgo y consecuencias

Una lectura más, solo cuando el código falla y después de contar el intento. Saber que un código está anulado o es de otra moneda exige escribir el código entero, de doce letras o números al azar, con el mismo tope de diez fallos por hora. No se dice la otra moneda, el monto, el punto ni quién lo tiene.

## Cómo se vuelve atrás

Revertir el commit por el tren. No hay datos que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la persona sabe por qué no entró su código y no gasta sus intentos a ciegas.
Qué puede romper: nada de dinero. Confirma, a quien ya tenga el código entero, que está anulado o es de otra moneda.
¿Puede esperar a la 1.0?: sí, podría, porque nadie pierde dinero. Entra ahora porque Richard lo autorizó.
Decisión del revisor de calidad: firmo 6dea7150fd0.
