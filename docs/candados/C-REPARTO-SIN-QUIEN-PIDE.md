## C-REPARTO-SIN-QUIEN-PIDE · quien pide un viaje nunca es candidato de su propio viaje, y una oferta que no se crea pasa al siguiente (28 dic 2026, orden de Gerencia) — todos los países · servidor

- **Qué se rompía:** una persona con los dos papeles (cliente y conductor en una sola cuenta) pedía Moto o Carro estando conectada como conductora del mismo servicio. Nadie más recibía su viaje durante unos tres minutos, y no quedaba escrito por qué. Muchos de esos viajes se cancelaban sin que ningún conductor los viera.
- **Causa real:** dos fallos juntos.
  1. `candidatosParaOperacion` no excluía a quien pide: está a 0 km y salía de primera. El disparador `cu_oferta_operacion_no_propia` (C-CUENTA-UNICA-AUTOVIAJE) ignora esa oferta sin dar error.
  2. Con la oferta sin crear, el bucle de `repartirOperaciones` hacía `continue`: se perdía la vuelta entera, sin probar con nadie más y sin guardar motivo. En la vuelta siguiente pasaba lo mismo, hasta que su ubicación dejaba de ser fresca.
- **Qué se hizo:**
  - Quien pide queda fuera en `candidatosParaOperacion`, en los conductores de visita (`candidatosVisitantes`), en el turno del conductor de confianza y del viaje directo (`turnoExclusivo`) y en el sondeo del conductor libre (`viajePorMoverSql`, que también usa la pregunta corta).
  - Si la base no crea la oferta, o no se puede copiar el reflejo del conductor de visita, se prueba con el siguiente candidato en la misma vuelta (hasta `PRUEBAS_POR_VUELTA`, cinco). Cada intento fallido se cuenta como `oferta_no_creada`; si nadie la recibe, el motivo guardado (C-SIN-OFERTA-MOTIVO) es la razón que más descartó, con la cuenta de todas al lado.
  - La inserción exige además que el viaje no tenga ya una oferta abierta. Sin eso, al probar con el siguiente, dos vueltas a la vez podrían ofrecerlo a dos conductores.
  - El llamado a los desconectados (`llamarConductoresCerca`) y el agente de oferta (`candidatosAgente`) no avisan a quien pide de su propio viaje, y el agente no lo cuenta como cobertura.
- **Ya estaba bien (revisado, sin cambios):** comida (`repartirOfertas` filtra `d.id !== p.cliente_id`), el viaje directo con código (`e.conductor_id <> ?6`) y el tablón de cargas de camiones (`g.cliente_id != ?1`). Envíos y carga usan `candidatosParaOperacion`, así que quedan cubiertos.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/servidor/src/repartoSinQuienPide.test.ts apps/servidor/src/rutas/despachoVisitante.test.ts`. Con el código de antes fallan las trece de la primera (Moto, Carro, Envíos y Carga). La de «otra vuelta ya lo ofreció» cuida lo nuevo y también falla si se quita de la inserción la condición de una sola oferta abierta.
- **Lecturas:** en el camino normal no hay ninguna consulta nueva; las condiciones son una comparación más sobre filas ya leídas. Solo cuando una oferta no se crea hay una lectura más por intento fallido, por la clave del viaje. Siguen en verde C-DESPACHO-LIVIANO y C-REOFERTA-LECTURAS, sin tocar sus topes.
- **Qué NO tocar:**
  - El disparador de la base se queda: es la última defensa. El reparto no debe depender de él.
  - Nunca volver a poner un `continue` mudo cuando la oferta no se crea.
  - No quitar de la inserción la condición de una sola oferta abierta por viaje.
- **Límites conocidos (28 dic 2026):** ninguno de los dos que quedaron al cerrar sigue en pie. La cotización y el «Avísame» dejaron de contar a quien pide en C-REPARTO-SIN-ESPERAS (`disponibilidadCerca`), y Pago Móvil en el paquete de menores del mismo día (`hayConductorQueRecibe` recibe `clienteId`; prueba en `rutas/motoVenezuela.test.ts`). La memoria entre vueltas de a quién no se le pudo guardar la oferta también está en C-REPARTO-SIN-ESPERAS.
