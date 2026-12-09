# Radio de despacho de una oferta de viaje (8 dic 2026, caso de Guayana)

Origen: la oferta de Moto d0985277 (Guayana, 3,44 USD para el conductor) se ofreció en fila a tres
conductores, del más cerca al más lejos: 8,1 km, 10,7 km y 12,2 km. El tercero la aceptó y el pasajero
canceló al minuto y medio. No había nadie más cerca: el despacho ya va por cercanía.

## Lo que tenemos

- `KM_MAXIMO_OFERTA = 15` en `apps/servidor/src/operaciones.ts`, igual para Moto, Carro, Envíos y Carga,
  en todos los países. Se mide en línea recta, no en tiempo de manejo.
- La ganancia no cambia con la distancia a la recogida: los 8 km de ida al pasajero no se pagan.

## Lo que hacen los grandes

- [DOC] Uber asigna por tiempo estimado de llegada (ETA) al pasajero, no por kilómetros, y cuando la
  recogida es larga le paga aparte al conductor la «recogida larga» (Long Pickup Premium) a partir de
  un umbral de minutos o millas que varía por ciudad. Fuente: páginas públicas de ganancias de
  conductores de Uber.
- [DOC] DoorDash muestra al repartidor la distancia total (incluida la ida al comercio) y el pago
  garantizado antes de aceptar; el pago base sube con la distancia y el tiempo estimados.
- [INF] Un viaje corto y barato con 8 km de ida no le conviene al conductor (en moto son unos 15
  minutos sin cobrar): por eso lo dejan vencer o lo rechazan, y el pasajero espera de más y cancela.
- [NV] Los umbrales internos exactos de Uber por ciudad no son públicos.

## Recomendación (para la fila; no se cambió en este arreglo de emergencia)

1. Radio por servicio y por tiempo de manejo: Moto alrededor de 10 minutos de recogida en ciudad.
2. Pago de «recogida larga» cuando la ida pasa el umbral (como Uber), sumado a la ganancia mostrada.
3. Mostrar en la oferta la distancia de ida y la del viaje por separado (ya se muestra la de ida).

Lo de cuánto se paga por la recogida larga toca dinero: se fija por país con los números del mercado
y entra con su prueba en rojo, como función propia.
