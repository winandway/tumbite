# Autorización para tocar Despacho: Comida cuenta como trabajo solo con carta (C-AVISO-SIN-SERVICIO)

Módulo: despacho
Tipo: normal
Autor: desarrollador (sesión fase-pedido-de-nuevo-se-sube-26dic)
Ordenó: Gerencia
Cita: «CONSTRUYE AHORA, solo servidor: que ese aviso salga cuando la persona no tiene ningún servicio que conectar ahí. […] no puede tapar la barra a quien sí tiene un servicio.» (Control de Gerencia, 27 dic 2026)
Commit: (los de la rama fase-aviso-sin-servicio-27dic que traen este papel)

## Qué se cambia

Tres archivos, todos los países, solo servidor. `apps/servidor/src/puedeTrabajar.ts`: Comida cuenta como trabajo solo si un comercio de su ciudad tiene carta. `apps/servidor/src/servicioSinOferta.ts`: esa pregunta queda en una sola pieza. `apps/servidor/src/rutas/servicios.ts`: al abrir un servicio, «ya había otro abierto» se contesta con la lista única. No se toca a quién le llega una oferta, ni el orden, ni el radio.

## Por qué

Decenas de conductores aprobados, casi todos de Venezuela, están en una ciudad con su servicio cerrado (conteo de Control, 27 dic). No tienen barra para conectarse y Driver les dice que deslicen. El aviso que dice la verdad ya existe y no salía.

## Riesgo y consecuencias

La ficha del equipo deja de decir «Puede trabajar» de quien solo tiene Comida en una ciudad con comercios sin carta. Es lo mismo que Driver ya hace desde el 25 de diciembre: no le dibuja esa tarjeta ni lo deja conectarse. El reparto de ofertas no lee esta regla, y el regalo de arranque tampoco cambia: mira para qué servicios es apta la persona, no si hay comercios. Si una ciudad tenía abierto solo un servicio de tienda, abrir ahora Moto sí avisa a sus conductores.

## Cómo se vuelve atrás

Se revierte el commit y se publica. No hay tablas ni datos que deshacer: el aviso se calcula en cada consulta.

## Respuesta del dueño

Contesta: (pendiente)
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
