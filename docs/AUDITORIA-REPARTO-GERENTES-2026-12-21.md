# Auditoría del reparto de comisiones de los Gerentes de Zona

Fecha: 21 de diciembre de 2026 · País: Venezuela (vale para todos) · Pedido de Richard.

## 1. La respuesta corta

- **No hay trampa en lo que se paga hoy.** El sistema paga a cada Gerente el 15 % de la comisión que Divoox cobra a los conductores de su equipo, y el 10 % del saldo que él vende (ese se lo queda en su caja al vender, una sola vez). Es exactamente lo que dice su acuerdo en la app y el contrato de José: «por cada 100 USD en carreras, Divoox gana 10 USD y el Gerente 1,50 USD».
- **La suma cuadra al centavo.** Divoox no se anota su parte aparte: es lo que queda de la comisión después de pagar al Gerente. Gerente + Divoox = comisión descontada, siempre. El redondeo es hacia abajo sobre el total de la semana: el Gerente pierde como mucho un centavo por semana, nunca por viaje.
- **Sí había una trampa escondida, y ya quedó cerrada:** el modo «puntos de cada viaje» (el que se usaría para dar «5 de 15») tomaba la comisión escrita a mano y no la real de la ciudad. En Ciudad Guayana, que cobra 10 %, «5 de 15» le habría dado un tercio de la comisión (3,33 puntos) en vez de la mitad (5 puntos). Nadie lo tenía cargado: nadie cobró mal. Candado C-PUNTOS-COMISION-REAL.
- **Lo que queda para Richard es una decisión de negocio, no un error:** hoy el Gerente gana 15 % de la comisión, no 5 puntos del precio del viaje. Pasar a «5 de 15» triplica su parte por viaje.

## 2. Qué cobra Divoox en cada ciudad (reglas vigentes en producción)

| Ciudad                                              | Comisión de Divoox por viaje  |
| --------------------------------------------------- | ----------------------------- |
| Ciudad Guayana (Puerto Ordaz y San Félix)           | 10 % del precio del conductor |
| El Vigía, Valencia, Maracay y el resto de Venezuela | 15 % del precio del conductor |

En Guayana la paga el pasajero encima del precio (tarifa de servicio): un viaje de 2,50 USD del conductor cuesta 2,75 al pasajero; los 0,25 salen del saldo prepago del conductor, que los cobró en efectivo.

## 3. Las cuentas con el ejemplo del documento (viaje de 16,67 USD)

### Como funciona hoy (15 % de la comisión + 10 % del saldo vendido)

|                                                                    | Zona al 15 %           | Guayana al 10 %       |
| ------------------------------------------------------------------ | ---------------------- | --------------------- |
| Comisión descontada al conductor                                   | 2,50                   | 1,67                  |
| Gerente: 15 % de la comisión                                       | 0,37                   | 0,25                  |
| Gerente: 10 % del saldo que pagó esa comisión (si se lo vendió él) | 0,25                   | 0,17                  |
| **Gerente en total**                                               | **0,62 (3,75 puntos)** | **0,42 (2,5 puntos)** |
| **Divoox**                                                         | **1,88**               | **1,25**              |

Por eso en Guayana el Gerente se lleva en total 2,5 de cada 10 que cobra Divoox (la cuarta parte): 1,5 por la comisión y 1 por el saldo.

### Si se pasa a «5 puntos de cada viaje» (5 % del precio)

|                                              | Zona al 15 %     | Guayana al 10 % |
| -------------------------------------------- | ---------------- | --------------- |
| Gerente: 5 puntos del precio                 | 0,83 (un tercio) | 0,83 (la mitad) |
| Divoox, si se quita el 10 % del saldo        | 1,67             | 0,84            |
| Divoox, si se deja también el 10 % del saldo | 1,42             | 0,67            |

Ojo: con 5 puntos, el 10 % del saldo vendido se pagaría además sobre el mismo dinero. Hay que decir si se queda o se quita.

## 4. Lo que cobró Yuswaldo (Ciudad Guayana), en producción

| Semana              | Comisión de su equipo | Su 15 %  | Divoox se queda |
| ------------------- | --------------------- | -------- | --------------- |
| 30 nov              | 1,26                  | 0,18     | 1,08            |
| 7 dic               | 14,84                 | 2,22     | 12,62           |
| 14 dic              | 13,83                 | 2,07     | 11,76           |
| **Total por pagar** | **29,93**             | **4,47** | **25,46**       |

Además, la semana del 14 dic vendió 10,00 USD de saldo y se quedó 1,00 en su caja.

Con «5 puntos» habría cobrado la mitad de la comisión: 14,96 en esas tres semanas.

Los demás Gerentes (José en Valencia, Elensi y Rubén en El Vigía, Heriberto en Tucaní) cobran igual: 15 % de la comisión de su equipo. El reparto de El Vigía que se habló el 9 dic (Elensi 5 puntos, Rubén 15 % de toda la zona) nunca se cargó: sigue esperando la decisión de Richard.

## 5. Qué se corrigió en el código

- `comisionesViajeDeZona` lee la comisión real de la zona (Moto y Carro) de las mismas reglas que cobran.
- Al guardar puntos de un Gerente, si la comisión escrita no es la real, se rechaza y se dice cuál escribir. Si Moto y Carro cobran distinto, no deja usar puntos.
- Al liquidar, la parte en puntos se calcula siempre con la comisión real, aunque la ciudad la cambie después. Nunca pasa la comisión entera.
- Pruebas: viaje de 16,67 USD al 10 % → comisión 1,67, Gerente 0,83, Divoox 0,84. Probado en rojo: sin el arreglo el Gerente cobraba 0,75 en vez de 0,50 cuando la ciudad cambió del 10 al 15 %.
