# Ficha: el pasajero se bajó antes del destino (C-FIN-ANTICIPADO)

Fecha: 9 dic 2026. Aplica a todos los países, Moto y Carro. Orden de Gerencia.

## El caso

Tres viajes de Ciudad Guayana, pagados con Saldo Divoox. En los tres el pasajero se bajó antes y el conductor lo confirmó en la app. Los tres quedaron en revisión y al conductor no se le pagó. Producción, consultada solo con SELECT:

- Modesto Farfan, Carro: recorrió 4,2 km (cotizados 2,6). Terminó a 533 m del destino. Precio de sector 2,50 más 0,25 de tarifa de servicio.
- Kriss Keiner Gutiérrez, Moto: recorrió 762 m (cotizados 10,9 km). Terminó a 8,9 km del destino. Precio calculado 3,71.
- Aicardo José Ramírez García, Carro: recorrió 316 m en 68 s (cotizados 2,2 km). Precio de sector 2,50 más 0,25.

Los dos de Juan Valero en El Vigía (4 dic) no se movieron (0 y 55 m): siguen en revisión, con razón.

## Cómo lo hacen los grandes

- [DOC] Uber, en su ayuda para conductores y pasajeros: el viaje termina donde se baja el pasajero; si el recorrido cambia mucho o el viaje termina antes, el precio se ajusta a la distancia y el tiempo reales.
- [DOC] DiDi, en su ayuda: el precio estimado o cerrado se recalcula si el viaje termina antes o cambia de ruta; se cobra lo realizado.
- [INF] Los dos mandan a revisión solo lo raro: viaje sin moverse, ubicación del pasajero lejos del conductor, patrones repetidos. No hay umbrales públicos.
- [NV] Cómo tratan un precio fijo por sector (como el tabulador de Guayana): ninguno lo publica.

Falta la evidencia con REA sobre la ayuda pública (paquete de evidencia). Queda anotado en FILA.md.

## Comparación con Divoox antes

- La app ya preguntaba «¿El pasajero se bajó antes del destino?» (C-VIAJE-DESTINO-TOLERANTE), pero la respuesta no cambiaba nada del dinero.
- Se cobraba el total cotizado entero.
- La regla del viaje real mandaba a revisión todo viaje terminado lejos del destino.

## Decisión

1. Con «se bajó antes» confirmado, ni «lejos del destino» ni «demasiado corto» mandan a revisión. Siguen contando: sin moverse, sin ubicación y pasajero lejos.
2. Se cobra lo recorrido con la tarifa copiada del viaje, su multiplicador y su noche, con la tarifa mínima. La distancia es la medida o, si el GPS se cortó, la línea recta por el factor de calle (lo mayor de las dos).
3. Precio de sector, como en Guayana: se decide como DiDi, cobrando lo realizado, sin prorratear el precio fijo por kilómetro. Se busca el sector donde se bajó (de la recogida al punto de fin) y se cobra el de ese sector, con la regla de la cotización. Sin sector, la tarifa de la ciudad sobre lo recorrido, con su mínimo. Ejemplo: Aicardo se bajó a 316 m y paga 2,50, el mínimo de Carro. Modesto recorrió de más y paga 2,50, lo pedido.
4. Nunca más que lo pedido.
5. La comisión apartada baja con el precio nuevo antes de cobrarse. El sobrante del saldo vuelve al pasajero.
6. Una app vieja sin la pregunta sigue yendo a revisión y paga lo pedido.

## Paso 2

El código de llegada del pasajero para zonas cerradas. Sería una prueba fuerte de que iba con el conductor al terminar y podría reemplazar a «pasajero lejos». No resuelve el cobro proporcional.

## Pruebas de aceptación

`apps/servidor/src/finAnticipado.test.ts`. Se comprobó en rojo con el código de antes.
