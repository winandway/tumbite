# Autorización: viajes · el reparto sin quien pide

Módulo: viajes
Tipo: normal
Autor: sesión «Documentos pedidos y reparto», rama fase-reparto-sin-quien-pide-28dic
Ordenó: Gerencia (28 dic 2026)
Cita: «ARREGLO URGENTE DE REPARTO, es un fallo real (no es función nueva, entra en el congelamiento como arreglo)… QUÉ ARREGLAR, de raíz y para todos los países»
Commit: fb083ef8aeb4a21499a00a64a9be2b3b7c30d781

## Qué se cambia

Solo servidor, todos los países (candado C-REPARTO-SIN-QUIEN-PIDE). Sin tablas, sin dinero, sin textos.

1. Quien pide un viaje ya no puede salir como conductor de su propio viaje: ni en la consulta de candidatos (operaciones.ts), ni entre los conductores de visita, ni en el turno del conductor de confianza o del viaje directo, ni en el sondeo del conductor libre (`viajePorMoverSql` en rutas/viajes.ts).
2. Si la base no crea la oferta, la misma vuelta prueba con el siguiente candidato, hasta cinco. Si nadie la recibe, queda escrito el motivo `oferta_no_creada`.
3. La oferta solo se crea si el viaje no tiene ya otra abierta, para que dos vueltas a la vez no lo ofrezcan a dos conductores.
4. El llamado a los desconectados (sinConductoresCerca.ts) y el agente de oferta (agenteOferta.ts) no avisan a quien pide de su propio viaje.

## Por qué

Una persona con los dos papeles pedía un viaje estando conectada como conductora del mismo servicio. Salía primera por estar a cero kilómetros, la base ignoraba la oferta sin dar error y la vuelta se perdía. Nadie más recibía el viaje durante unos tres minutos y no quedaba motivo escrito. Lo reportaron en vivo y Gerencia lo comprobó en producción: les pasa mucho más a los pedidos de quien también tiene cuenta de conductor. Las cifras las tiene Gerencia (el repositorio es público).

## Riesgo y consecuencias

Es la consulta por la que pasan todos los viajes: un error de SQL ahí dejaría el reparto parado. Por eso se corrieron en esta máquina las pruebas del reparto, de visitantes, de viaje directo, de confianza, de envíos, de carga y de lecturas, y falta la nube completa antes de subir. En el camino normal no hay ninguna consulta nueva. Solo cuando una oferta no se crea hay una comprobación por clave por cada intento fallido, y hasta cuatro intentos más. Lo que cambia para un conductor: puede recibir en la primera vuelta un viaje que antes le llegaba minutos después.

## Cómo se vuelve atrás

Revertir el commit y publicar por el tren (unos minutos). No hay datos que deshacer. Al volver atrás vuelve también el fallo.

## Respuesta del dueño

Contesta: jefe-operaciones
Qué gana: El pasajero que además es conductor recibe conductores desde la primera vuelta, también con conductor de confianza, viaje directo o visitantes. No se le avisa ni se le llama por su propio viaje.
Qué puede romper: El sondeo del conductor libre y el turno de confianza o directo de Moto y Carro. Un programado que tuviera como preferido a quien lo pide ya no se guarda para él y pasa a los demás, que es lo correcto. Queda fuera de este cambio que la cotización todavía puede contar a quien pide como conductor cercano o con Pago Móvil.
¿Puede esperar a la 1.0?: No. Hay pasajeros que esperan y cancelan sin que ningún conductor haya visto su viaje.
