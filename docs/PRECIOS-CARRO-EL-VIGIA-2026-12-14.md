# Precios de Carro en El Vigía · aprobada el 14 dic 2026 (emergencia)

> Venezuela · zona `VE-MER-ELVIGIA` · solo **Carro** (Moto, Motocarga y Motocarro no se tocan).
> Estado: **APROBADA por Richard el 14 dic 2026** («queda aprobada para que la cargue de emergencia en El Vigía»).
> La tarifa nueva está en vivo desde el 14 dic por la ruta del panel (Traki → Junior comprobado: 2,50 de
> día y 3,24 de noche). Las 81 rutas y el exacto solo para carro los carga `sembrarCarroVigia` al publicar
> (C-PRECIOS-CARRO-VIGIA, C-TABULADOR-EXACTO-SERVICIO). El SQL de la sección 7 queda solo como referencia:
> nunca se corre a mano.
> Entrega impresa: `~/Documents/Entregas/Divoox/El Vigia - Lista de precios para imprimir/Divoox - Nueva lista de precios El Vigia - CARROS.pdf`.
> Cálculo reproducible: `scripts/tabulador/carro-vigia/` (`datos.py` = las tres hojas, `calcular.py`, `armar.py` = el PDF).

## 1. El encargo

Richard, 14 dic 2026: «La gente se está quejando mucho… los precios están muy altos… pásame la nueva lista
de precios para yo mostrársela a ellos con los cálculos». Los conductores llenaron a mano la lista impresa
(tres hojas, columna «Precio nuevo» de DÍA y NOCHE). Un conductor se quejó del viaje Traki El Vigía → Junior
Mall: la app cobraba **4,03 $** y él pide **2,50 $** («menos de 1 km, 2 $; de 1 a 3 km, 2,50 $; un poco debajo
de Diku»).

Reglas que puso Gerencia: el cliente paga el precio del conductor **más** la comisión de Divoox; el total no
debe verse alto; del Traki al Junior el cliente paga unos 2,50 con la comisión incluida; lo que recibe el
conductor no baja de lo que él escribió.

## 2. Cómo cobra hoy (leído en producción, solo lectura, 14 dic)

- Tarifa de carro activa: base 1,50 · 0,45 por km · 0,06 por minuto · mínimo 3,50 · factor de calle 1,3 ·
  24 km/h · redondeo al centavo. **Sin recargo de noche** (`recargo_noche_pb` vacío).
- **Ninguna ruta fija de carro** en El Vigía: las 126 de `rutas_precio_zona` son todas de **moto**. Todo
  viaje de carro sale por kilómetro y minuto.
- Comisión: 15 % (`politicas_financieras` carro USD de El Vigía). En Venezuela la paga el **cliente**
  (`quien_paga_viajes` VE = cliente; la regla «conductor» de El Vigía es solo de moto): se suma como
  «Tarifa de servicio» = redondeo de 15 % del precio del viaje.
- Por eso el Traki → Junior marcaba 4,03: el viaje cae en el mínimo (3,50) y se le suma 0,53.
- La hoja impresa vieja mostraba el precio **sin** la comisión (3,50), y la app mostraba 4,03.

## 3. Traki El Vigía → Junior Mall, medido como la app

Cotización real de producción del 13 dic (fuente `calles`, Google Routes): desde el Traki
(8,6078 / −71,6749) hasta el Junior Mall (8,611 / −71,661) = **2,19 km y 5,6 min**. La fórmula de respaldo
(línea recta × 1,3) da 2,05 km y 5,1 min. Ni el Traki ni el Junior caen dentro de un barrio del tabulador,
así que ese viaje sale por la tarifa.

## 4. La tarifa propuesta (lo que recibe el conductor)

| Pieza      |         Hoy |                       Propuesta |
| ---------- | ----------: | ------------------------------: |
| Base       |        1,50 |                        **0,80** |
| Por km     |        0,45 |                        **0,45** |
| Por minuto |        0,06 |                        **0,05** |
| Mínimo     |        3,50 | **2,17** (el cliente paga 2,50) |
| Noche      | sin recargo |      **+30 %, de 10 pm a 6 am** |

- Traki → Junior: 0,80 + 0,99 + 0,28 = 2,07 → mínimo **2,17**; comisión 0,33; **el cliente paga 2,50**.
  De noche: 2,82 + 0,42 = **3,24**. Hoy: 3,50 + 0,53 = 4,03.
- **Comisión por viaje corto: 0,33 en vez de 0,53** (Divoox deja de cobrar 0,20 por cada viaje corto).
- Por qué esos números: con 24 km/h cada km cuesta 0,575 al conductor (0,66 al cliente), que es lo que los
  conductores escribieron para los viajes largos (Mérida 41 $, Tovar 26 $, Palmita 8,30 $ quedan casi
  iguales con la fórmula). La base baja de 1,50 a 0,80 para que lo corto baje mucho y lo largo poco.
- El mínimo 2,17 sale de la meta: 2,17 + 15 % (0,33) = 2,50 justos.
- Noche +30 %: es el recargo que la ciudad ya usa en moto. La hora (10 pm) la escribieron los conductores
  en la hoja de la vía El Zulia. Los números de noche de las hojas iban de +7 % a +80 % para viajes
  parecidos (mediana +23 %); con +30 %, 24 de 39 reciben lo que pidieron o más.
- La regla por kilómetro (cliente, de día): hasta 2 km 2,50 · 3 km 2,91 · 4 km 3,57 · 5 km 4,23 ·
  6 km 4,89 · 8 km 6,21 · 10 km 7,53.

## 5. Qué se hizo con cada precio de las hojas

- **Se respetó el precio de día escrito por cada conductor** (40 lugares). Es lo que recibe; el cliente
  paga eso + 15 %.
- **Centro (0,7 km) y Av. 15 (1,0 km) van por la regla** (2,17 / cliente 2,50) en vez de 2,70 y 2,50: son
  los viajes más cortos, justo los que la queja pide bajar, y Centro estaba por encima de barrios más
  lejanos (23 de Enero, a 3 km, 2,50). Sin ruta fija.
- **Noche**: una sola regla (+30 %). Quedan por debajo de lo escrito: Av. 15, Centro, La Motoza, Alcabala
  Vera Agua, Los Pozones (+80 % escrito), Parque Chama, Parque Chama II, Mérida (65 escrito, queda 53,30),
  Peaje Vía Mérida, Alta Vista, Aroa I, Blanca Universidad, Guayabones, Villa los Ángeles, Carlos Andrés.
  Si Richard quiere el precio de noche de cada conductor, hace falta un precio de noche por ruta (cambio
  de código aparte, no propuesto aquí).
- **Suben a pedido de los conductores**: Guayabones (15 → 16), Los Naranjos (12 → 14), Santa Cruz Zulia
  (39 → 39,50). Se respetan porque el conductor no puede recibir menos de lo que escribió.
- **Lugares sin precio escrito (41)**: salen de la tarifa nueva con la misma distancia que usó la app para
  la hoja vieja (distancia = (precio de hoy − 1,50) ÷ 0,60), redondeados a 0,10 (menos de 10 $) o a 0,50, y
  nunca por encima del precio de hoy. Quedan entre 5 % y 29 % por debajo de hoy.

## 6. Por qué hace falta un cambio pequeño de código antes de aplicar

Hoy una ruta fija **solo puede bajar** el precio (`conPrecioZona`: el cliente paga el menor entre la ruta y
el calculado). Con la fórmula nueva, muchos destinos de la hoja calculan por debajo de lo que escribió el
conductor (Caracolí 14,70 contra 16; Los Naranjos 10,90 contra 14; Guayabones 13,70 contra 16; Moralito
19,50 contra 21…). Con la regla de hoy, el conductor recibiría menos de lo que pidió.

Existe el «tabulador exacto» (C-TABULADOR-SECTORES, `tabulador_ciudades.exacto`): cobra la ruta tal cual,
en los dos sentidos. Pero es **por ciudad**: encenderlo en El Vigía cambiaría también la moto (ahí la moto
cobra el menor entre el tabulador y el calculado). Por eso:

**Cambio propuesto (C-TABULADOR-EXACTO-SERVICIO):**

1. Tabla nueva (no toca columnas viejas): `CREATE TABLE IF NOT EXISTS tabulador_exacto_servicio (zona_id
TEXT NOT NULL, servicio_id TEXT NOT NULL, exacto INTEGER NOT NULL DEFAULT 0, actualizado_por TEXT,
actualizado_en TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (zona_id, servicio_id))`.
2. `rutaPrecioPara` (`apps/servidor/src/precioZona.ts`): `exacto` = el de la ciudad **o** el de
   `tabulador_exacto_servicio` para ese servicio.
3. Prueba en rojo: en una zona con carro exacto y moto sin exacto, la moto sigue cobrando el menor y el
   carro cobra la ruta aunque el calculado sea menor.
4. Por el tren de main como cualquier cambio.

## 7. Pasos para aplicar cuando Richard diga «sí»

1. Publicar el cambio de la sección 6.
2. Tarifa: cerrar la de hoy y abrir la nueva (copia de la fila `a9bbed13-…` con lo nuevo):

```sql
UPDATE tarifas_viaje SET activa = 0, cerrada_en = datetime('now')
 WHERE id = 'a9bbed13-3bbf-46b8-8a1d-324f57a26701';
INSERT INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo,
  espera_gratis_s, por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento,
  tope_dinamico_pb, redondeo, cargo_fijo, factor_calle_pb, velocidad_kmh, de_prueba, activa, motivo,
  xl_pb, espera_parada_gratis_s, umbral_precio_zona_pb, recargo_noche_pb, noche_desde_h, noche_hasta_h)
VALUES (lower(hex(randomblob(16))), 'carro', 'VE-MER-ELVIGIA', 'USD', 80, 45, 5, 217,
  180, 10, 120, 100, 100, 10000, 1, 0, 13000, 24, 1, 1,
  'Nueva lista de precios de carro de El Vigía (docs/PRECIOS-CARRO-EL-VIGIA-2026-12-14.md)',
  15000, 120, 0, 3000, 22, 6);
```

3. Rutas fijas de carro: `docs/tabuladores/carro-el-vigia-2026-12-14.sql` (81 lugares; Centro y Av. 15 van
   por la regla). Los puntos son los mismos de la moto, salida «El Vigía (casco urbano)» con radio 4 km.
4. Encender el exacto solo para carro:
   `INSERT INTO tabulador_exacto_servicio (zona_id, servicio_id, exacto) VALUES ('VE-MER-ELVIGIA','carro',1);`
5. Comprobar: cotizar Traki → Junior (cliente 2,50 de día, 3,24 de noche), Centro → Caracolí (18,40) y una
   moto cualquiera (sin cambio). Cada paso queda en `auditoria_admin`.

Sin el paso 1 se puede aplicar solo la tarifa (paso 2): los viajes cortos bajan igual (Traki → Junior 2,50),
pero en los destinos de la hoja el conductor recibiría lo calculado, a veces menos de lo que escribió.

## 8. Hallazgo aparte

El cupo diario de Google Routes (320 consultas) estaba agotado el 14 dic por la noche: las cotizaciones
pasan a la fórmula de línea recta × 1,3 («estimada»). No cambia esta propuesta, pero conviene revisar el
cupo si la ciudad crece.
