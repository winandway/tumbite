# Autorización para tocar Zonas: qué abre una ciudad para los conductores (C-AVISO-SIN-SERVICIO)

Módulo: zonas-precios
Tipo: normal
Autor: desarrollador (sesión fase-pedido-de-nuevo-se-sube-26dic)
Ordenó: Gerencia
Cita: «CONSTRUYE AHORA, solo servidor: que ese aviso salga cuando la persona no tiene ningún servicio que conectar ahí. […] no puede tapar la barra a quien sí tiene un servicio.» (Control de Gerencia, 27 dic 2026)
Commit: (los de la rama fase-aviso-sin-servicio-27dic que traen este papel)

## Qué se cambia

`apps/servidor/src/ciudadSinAbrir.ts`, todos los países, solo servidor. Una sola lista de los servicios que abren una ciudad (envíos, moto, carro, carga, motocarga y motocarro) y una regla que decide si la persona tiene algo que conectar. Camiones y Ambulancia cuentan solo para quien tiene ese vehículo.

## Por qué

Decenas de conductores aprobados, casi todos de Venezuela, están en una ciudad con su servicio cerrado (conteo de Control, 27 dic). No tienen barra para conectarse y Driver les dice que deslicen. El aviso que dice la verdad ya existe y no salía.

## Riesgo y consecuencias

El aviso «ya abrimos en tu ciudad» que manda Camila sale con esos seis servicios. Antes salía con cualquiera que no fuera Comida, Ambulancia ni Camiones: abrir Mercado o Agua ya no avisa a los conductores, porque no les da nada que conectar. No cambia precios, zonas ni direcciones, y no abre ningún servicio.

## Cómo se vuelve atrás

Se revierte el commit y se publica. No hay tablas ni datos que deshacer: el aviso se calcula en cada consulta.

## Respuesta del dueño

Contesta: (pendiente)
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
