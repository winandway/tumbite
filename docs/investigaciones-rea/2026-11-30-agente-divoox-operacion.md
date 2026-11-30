# Agente Divoox — la operación diaria (paquete E, 30 nov 2026)

Orden de Richard por Gerencia («haz la lista y hazlo»). Completa la ficha del 18 nov
(`2026-11-18-agente-divoox-redes-de-agentes.md`). Todos los países con prepago; arranca en Venezuela.

## Referencias y evidencia

- **M-Pesa (Safaricom), retiro con agente** [DOC]: el retiro exige el número del agente, el de la
  tienda, el monto y el PIN; los datos se validan para que el dinero salga del agente correcto.
  Fuente: safaricom.co.ke, preguntas frecuentes «M-PESA Agent Withdrawal».
- **M-Pesa, reversos** [DOC]: un reverso solo procede si quien recibió no usó el dinero; desde la app
  solo se pide justo después de la operación, no para operaciones viejas. Fuente: safaricom.co.ke,
  «M-PESA Reversal». Safaricom redujo los pedidos de reverso diarios con cambios de producto [OBS]
  (TechCabal).
- **Fondo del agente (float)** [DOC]: el agente compra su saldo electrónico por adelantado (depósito o
  súper agente). Fuente: safaricom.co.ke, «Responsibilities of an M-PESA Agent».
- **Topes diarios por agente** [DOC]: el banco central de Nigeria fija un tope de retiro diario por
  cliente y uno acumulado por agente en la banca por agentes. Fuente: cbn.gov.ng, circular de 2024.
- **Doble firma (control dual) y cierre del día con arqueo** [INF]: práctica estándar de caja; no
  encontramos documentación pública de un proveedor concreto.

## Comparación con Divoox y decisión

| Pieza                                | Mercado                  | Divoox (candado)                                                                  |
| ------------------------------------ | ------------------------ | --------------------------------------------------------------------------------- |
| PIN del agente en cada operación     | [DOC] M-Pesa             | C-AGENTE-PIN: 4 números, 5 equivocados bloquean                                   |
| Reverso solo si no se usó el dinero  | [DOC] M-Pesa             | C-AGENTE-DESHACER: 10 minutos y saldo sin gastar                                  |
| Fondo prepago del agente             | [DOC] M-Pesa             | ya existía (C-AGENTE-DIVOOX)                                                      |
| Tope diario por agente               | [DOC] CBN                | C-AGENTE-LIMITES: tope de ventas del día                                          |
| Cierre del día y arqueo              | [INF]                    | C-AGENTE-CIERRE: foto de la caja en un toque                                      |
| Liquidación periódica con referencia | [INF]                    | C-AGENTE-LIQUIDACION: semanal, lunes a domingo                                    |
| Alertas de patrones raros            | [INF]                    | C-AGENTE-ALERTAS: venta rara, mismo conductor, fondo bajo, PIN                    |
| Control dual de fondos grandes       | [INF]                    | C-AGENTE-DOBLE-FIRMA: desde 500 dólares por defecto                               |
| Comisión del agente                  | cada red la fija         | C-AGENTE-COMISION: configurable por ciudad, SIN VALOR hasta que Richard la decida |
| Mapa de agentes cercanos             | [OBS] apps de billeteras | C-AGENTES-CERCA: lista por distancia con WhatsApp                                 |

Los umbrales de las alertas (tres ventas al mismo conductor en 24 horas, tres veces el promedio de sus
últimas 30 ventas) son nuestros [INF], para empezar; se ajustan con lo que pase en el piloto.

## Pruebas de aceptación

`apps/servidor/src/agentesCaja.test.ts` (12 pruebas, cada candado visto en rojo),
`apps/servidor/src/rutas/agentes.test.ts` (29, ahora con PIN), `apps/panel/src/agente/Caja.test.tsx`
y `apps/repartidor/src/grandes/agentesCerca.test.ts`.
