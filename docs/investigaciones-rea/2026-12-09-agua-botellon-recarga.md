# Agua en botellón (recarga de ida y vuelta y venta directa): investigación y decisión

**Fecha:** 2026-12-09 · **Rama:** fase-agua-botellon · **Quién pidió:** Gerencia (orden de Richard) · **Candado:** C-AGUA-RECARGA
**Países:** todos. Venezuela primero (recarga y venta). Colombia y Perú igual que Venezuela. Estados Unidos solo venta directa.

## 1. Referencias estudiadas

- **Culligan** (EE. UU. y Canadá): reparto de botellones de 5 galones a casa y oficina, por suscripción. Página pública de su servicio, estudiada con REA como visitante.
- **ReadyRefresh** (Primo Brands) y **water.com**: misma categoría en EE. UU. Las dos responden «Access Denied» al navegador automático; no se insistió (no se saltan anti-robots). Quedan como [NV].
- **Práctica de Venezuela** (recargadoras de barrio y repartidores en moto que llevan los vacíos y los traen llenos): descrita por Richard y por Yuswaldo, Gerente de Zona de Puerto Ordaz y vendedor mayorista de agua. Es [OBS] de campo, no de una app.
- **Apps de recogida y entrega de dos tramos** (lavandería a domicilio): mismo patrón de «recoger, procesar, devolver» en una sola orden. Se usó como patrón, no como fuente de cifras [INF].

## 2. Evidencia y límites

- [REA] Culligan, página «Water Delivery Services». Paquete `evidencia-rea-2026-12-09-agua-botellon.json.gz`, SHA-256 `844766f52bca35d0dea31c38f9f0dafcb34d65dd58a5ad45af2a08fc80d2d5cb`, evidencia `ev_6933e5d5…`. Inspección pasiva del DOM y de la accesibilidad, y captura de la pantalla visible, en un Chrome aislado y sin cuenta.
  - Tamaño: los botellones son de 5 galones (18,9 litros).
  - Pedido: «A minimum of three jugs per order is typically required» (mínimo de tres por pedido).
  - El cliente elige cuántos botellones quiere y la frecuencia: mensual, cada dos semanas o una sola vez.
  - Los botellones se entregan desinfectados: el cliente no tiene que lavarlos.
  - La cancelación del servicio va por un formulario y un experto local la confirma.
- [OBS] En EE. UU. el modelo es **canje**: el repartidor deja los llenos y se lleva los vacíos en la misma visita. El cliente nunca espera a que se recarguen _sus_ botellones.
- [OBS] En Venezuela el cliente es dueño de su botellón y la recargadora llena **ese** botellón. Por eso hace falta ir y volver: recoger los vacíos, llevarlos a la recargadora, esperar el llenado y devolverlos.
- [NV] No hay una app grande que publique cómo cobra la recarga de ida y vuelta en moto. El precio de dos tramos sale de la regla del envío de Divoox, multiplicada por dos [INF].
- Límite de método: no se usaron cuentas, apps de terceros ni tráfico ajeno. No se descompiló nada.

## 3. Diagrama

```
Cliente pide (1 a 4 botellones, tamaño)  ─┐
                                          ▼
 [ir_cliente] Parada 1: el repartidor llega a la puerta del cliente
        │   foto de los vacíos  o  código de 4 números del cliente
        │   (si espera y no se los dan: «No me entregó» → cancelada con cargo)
        ▼
 [vacios_recogidos] ── aviso a la recargadora: «los vacíos van en camino»
        │   Parada 2: los deja en la recargadora («Los dejé en la recargadora»)
        ▼
 [en_recargadora] ── la recargadora: «Ya están llenos» (= Listo)  o  «No pude recargar» + motivo
        │                                                   │
        ▼                                                   ▼
 [llenos] Parada 3: entrega de siempre             [sin_recarga] devolver los vacíos con foto
        (foto + deslizador)                         (al cliente no se le cobra; el viaje lo paga
        ▼                                            la recargadora desde su saldo)
     entregado                                              ▼
                                                        cancelado
```

La base rechaza cualquier salto de etapa fuera de esta lista: un disparador en `recargas_pedido`.

## 4. Comparación con Divoox antes de este trabajo

| Pieza                   | Antes                                  | Ahora                                                                                        |
| ----------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------- |
| Tipo de comercio «agua» | No existía                             | Tipo «agua» en el alta, con su servicio en el inicio del cliente                             |
| Modo por comercio       | —                                      | «Recarga» o «Venta directa», que elige el vendedor en Merchant (Configuración) y en el panel |
| Tamaños por país        | —                                      | Latinoamérica: 18,9 L, 20 L y 12 L. Estados Unidos: 5 y 3 galones                            |
| Operación de dos tramos | Un pedido = una recogida y una entrega | Una sola operación con tres paradas; el repartidor queda ocupado de punta a punta            |
| Envío                   | Un tramo                               | Ida y vuelta: el envío y el pago mínimo del repartidor van por dos tramos                    |
| Tope                    | —                                      | De 1 a 4 botellones por viaje en moto                                                        |

## 5. Decisión

1. **Una sola operación con tres paradas**, montada sobre la máquina del pedido de siempre. La parada 3 es la entrega normal (foto y deslizador), así no se duplica nada.
2. **Prueba de recogida**: foto de los vacíos en la puerta o el código de cuatro números que ve el cliente en su seguimiento. Es el mismo criterio que el código de entrega de los grandes.
3. **Cancelación por parada.** El cliente cancela gratis hasta que el repartidor llega a su puerta; después aplica la regla de cancelación del país. Cuando los vacíos ya van a la recargadora, ya no se cancela: se reporta. Si el cliente no entrega los vacíos tras la espera, se cancela con el cargo de «no se presentó». Si la recargadora no puede recargar, se devuelven los vacíos, el cliente no paga y la recargadora paga el viaje.
4. **Comisión**: la misma del comercio sobre la recarga. El envío se cobra completo por los dos tramos.
5. **Estados Unidos solo venta directa**: allá la costumbre es el canje, que es un pedido normal.

## 6. Pruebas de aceptación

- `apps/servidor/src/aguaRecarga.test.ts` (C-AGUA-RECARGA):
  - el tope de botellones;
  - el envío de dos tramos;
  - el pago mínimo del repartidor por tramo;
  - las tres paradas de punta a punta con pago en mano;
  - la recarga fallida (devueltos, cancelado, caso para el equipo si no hay saldo);
  - la cancelación gratis del cliente;
  - el disparador que rechaza los saltos de etapa.
- La prueba se vio en rojo con el envío de un solo tramo.
