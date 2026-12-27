# Autorización para tocar Verificaciones: el aviso de ciudad sin servicio (C-AVISO-SIN-SERVICIO)

Módulo: verificaciones
Tipo: normal
Autor: desarrollador (sesión fase-pedido-de-nuevo-se-sube-26dic)
Ordenó: Gerencia
Cita: «CONSTRUYE AHORA, solo servidor: que ese aviso salga cuando la persona no tiene ningún servicio que conectar ahí. […] no puede tapar la barra a quien sí tiene un servicio.» (Control de Gerencia, 27 dic 2026)
Commit: (los de la rama fase-aviso-sin-servicio-27dic que traen este papel)

## Qué se cambia

`apps/servidor/src/queTeFalta.ts`, todos los países, solo servidor. La persona queda «en espera de su ciudad» cuando ahí no tiene nada que conectar. Antes, además, tenía que ser apta solo para Comida. «Hay comercios» pasa a exigir una carta cargada.

## Por qué

Decenas de conductores aprobados, casi todos de Venezuela, están en una ciudad con su servicio cerrado (conteo de Control, 27 dic). No tienen barra para conectarse y Driver les dice que deslicen. El aviso que dice la verdad ya existe y no salía.

## Riesgo y consecuencias

Quien pase a espera deja de ver los pasos de trabajar hoy (saldo, conectarse, servicio por encender) y conserva los de su registro. Su WhatsApp de papeles añade «para cuando abramos en tu ciudad». Al desaparecer el paso del saldo, abrir esa pantalla ya no dispara el regalo de arranque en esas ciudades; las otras vías del regalo siguen. Lo peor posible sería enseñar el aviso a quien sí puede trabajar. El revisor encontró un caso (ficha en la ciudad de fábrica y cuenta en otra) y quedó arreglado: el aviso lee la misma ciudad que las tarjetas. Las tarjetas salen de memorias cortas y el aviso no: justo al abrir o cerrar un servicio pueden verse los dos, o ninguno, hasta minuto y medio. Al Gerente de Zona, quien espera con papeles pendientes deja de salirle en el filtro «le falta», y la barra de activación da por hechos el saldo y el pago móvil; las dos cosas ya pasaban con quien esperaba su ciudad y ahora alcanzan a más gente. No aprueba, no rechaza y no escribe a nadie.

## Cómo se vuelve atrás

Se revierte el commit y se publica. No hay tablas ni datos que deshacer: el aviso se calcula en cada consulta.

## Respuesta del dueño

Contesta: (pendiente)
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
