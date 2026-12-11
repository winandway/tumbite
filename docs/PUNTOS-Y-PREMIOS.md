# Puntos y premios del repartidor — la ecuación

Fecha: 5 dic 2026. Decisión de Richard. Documento de base antes de programar.

## 1. De dónde sale el dinero

Divoox cobra el **10 % de cada venta**: el 10 % del lado del restaurante y el 10 % del lado del
conductor. Es la única entrada.

De esa comisión, el **10 % va al fondo de premios**. Es decir, el premio es el **1 % de la venta**.
El otro 90 % de la comisión es de Divoox. El premio nunca sale del bolsillo de nadie más.

## 2. Qué es un punto

**Un punto = 0,10 de comisión de Divoox** (lo que deja una venta de 1 dólar). No se cuenta por
entregas: se cuenta por dinero que la venta le dejó a Divoox.
Lo pague quien lo pague: si en esa ciudad el pasajero paga la tarifa de servicio, esa tarifa
cuenta igual para el conductor que hizo la carrera (C-PUNTOS-QUIEN-PAGA, 11 dic 2026).

- Pedido de 20 dólares → comisión 2,00 → **20 puntos**
- Pedido de 40 dólares → comisión 4,00 → **40 puntos**
- Carrera corta de 3 dólares → comisión 0,30 → **3 puntos**
- Envío de 8 dólares → comisión 0,80 → **8 puntos**

Así, una entrega grande vale más que una chica, y no hay que hablar de «100 entregas» ni de metas
por cantidad.

El valor de un punto en cada ciudad (0,10 de dólar, o su equivalente en guaraníes) es un número de
configuración por ciudad, no un número escondido en el código.

## 3. La ecuación

    puntos = comisión de la venta / valor del punto
    premio de un tramo = puntos del tramo × 0,01

Porque 0,01 por punto es exactamente el 10 % de la comisión (el punto son 0,10 de comisión).

Ejemplo: 2.000 puntos = 200 dólares de comisión = 2.000 dólares vendidos. El premio es 20 dólares.
Divoox se queda con 180.

## 4. Los hitos, en puntos

| Puntos  | Comisión acumulada | Premio | Divoox se queda |
| ------- | ------------------ | ------ | --------------- |
| 2.000   | 200                | 20     | 180             |
| 5.000   | 500                | 50     | 450             |
| 10.000  | 1.000              | 100    | 900             |
| 20.000  | 2.000              | 200    | 1.800           |
| 50.000  | 5.000              | 500    | 4.500           |
| 100.000 | 10.000             | 1.000  | 9.000           |

Con pedidos de 20 dólares, 2.000 puntos son 100 pedidos. Con pedidos de 40, son 50. El hito es el
mismo; lo que cambia es cuánto tarda cada uno según lo que venda.

## 5. Quién cobra

El puntaje de 0 a 100 de las últimas entregas decide el nivel: Inicial (0 a 62), Plata (63 a 76),
Oro (77 a 84), Diamante (85 a 100).

- Plata o más: cobra el primer hito.
- Oro o más: desde el hito de 10.000 puntos.
- Diamante: todos los hitos.

El nivel no quita el trabajo a nadie: da prioridad y habilita premios.

## 6. Reglas para que no se pierda dinero

- Solo cuentan ventas completadas y sin reclamo aprobado.
- Una sola vez por hito y por persona.
- Tope mensual de premios por ciudad, con aviso antes de agotarse.
- Cuentas sospechosas (mismo cliente, mismo teléfono, mismo dispositivo) quedan retenidas.
- No hay reclutamiento ni niveles de referidos: **no es un multinivel ni una pirámide**. Cada quien
  cobra por sus propias ventas.

## 7. Lo que hay que programar (cuando se apruebe)

1. Guardar por entrega los puntos ganados (comisión / valor del punto) y el acumulado por persona.
2. Los hitos en puntos (los seis de la tabla) y el pago único por hito.
3. El nivel como condición para cobrar cada hito.
4. El tope mensual por ciudad.
5. El texto en la app y en Docs, con el ejemplo de la ecuación.

Hoy en el código existe **un solo hito**: 100 entregas → 30 dólares. Se cambia por esta ecuación.
