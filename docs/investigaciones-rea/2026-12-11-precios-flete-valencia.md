# Precio de flete y mudanza en Valencia, Venezuela (11 dic 2026)

País: Venezuela. Servicio: Carga. Continúa `2026-12-08-carga-y-mudanzas.md`.

## Lo que se pudo comprobar y lo que no

No se encontró **ninguna lista publicada de precios urbanos de flete en Valencia** [NV]. Mercado Libre
rechaza los lectores automáticos (HTTP 403) y sus anuncios dicen «consultar precio». Esto es
investigación documental (no se corrió REA: no hay app ni web de un grande con precios de flete en
Valencia que observar). La lista de abajo es una **decisión de partida** anclada en las referencias, no
un precio medido en la calle de Valencia.

## Referencias (consultadas el 11 dic 2026)

| Fuente                                                                                                                                                       | Fecha de la fuente | Dato                                                                                                                                                               | Etiqueta                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------ |
| [Mundo Everest, costo de flete por km](https://www.mundoeverest.com/guias/costo-flete-por-km-venezuela/) (empresa, nacional, sin IVA)                        | 10 oct 2026        | Panel 1 t: 1,50 US$/km, mínimo 50. Camión 5 t: 2,50/km, mínimo 100. 12 t: 3,50/km, mínimo 200                                                                      | [DOC]                    |
| [2001online, mudanzas en Caracas](https://2001online.com/servicios/mudanzas-en-caracas-cuestan-desde-200-empresas-ofrecen-servicio-de-embalaje--20251113950) | 13 nov 2025        | Mudanza en camión 350 de 14 m³, flete y chofer: ~200 US$. NPR de 18 m³: 250 a 280. Ayudante: 80 a 100 (no dice si por mudanza o por día). Escaleras: +30 % a +50 % | [DOC]                    |
| [uShip Venezuela](https://www.uship.com/ve/mudanzas/)                                                                                                        | sin fecha          | 1,45 US$/km en mudanzas de más de 800 km                                                                                                                           | [DOC], no es urbano      |
| [El Estímulo, Cámara de Carga](https://elestimulo.com/elinteres/catracentro-hay-que-ajustar-precios-de-fletes-para-evitar-paralizacion/)                     | 1 jul 2021         | Puerto Cabello a Valencia, carga pesada: 180 a 210 US$                                                                                                             | [DOC], viejo y no urbano |

## Lectura

- Lo que había (mínimo 8 US$ en pick-up, 24,80 en mudanza, ayudante 5) quedaba **muy por debajo** de
  toda referencia: una mudanza de 8 km salía en 35 US$ contra ~200 en Caracas.
- Las referencias son de empresas con IVA, seguro y jornada completa. En Divoox es un camionero
  independiente: la lista queda **por debajo de las empresas** y muy por encima de la anterior [INF].
- El ayudante de 80 a 100 US$ es de una mudanza de un día completo. Para un flete corto se pone 20 [INF].

## Lista para Valencia (zona VE-CAR-VALENCIA)

Base 15 US$, 1,00 por km, 0,10 por minuto, mínimo 20. Espera gratis 30 min y luego 0,15 por minuto.
Ayudante 20. Van × 1,25, camión 350 × 2, cava × 2,5, mudanza × 4. Cancelación y «no se presentó» no
cambian (2 y 3 US$): el estudio no dice nada de ellas.

| Vehículo    | Mínimo antes → ahora | 8 km antes → ahora | 15 km antes → ahora |
| ----------- | -------------------- | ------------------ | ------------------- |
| Pick-up     | 8 → 20               | 11,50 → 25         | 18 → 34             |
| Van         | 10 → 25              | 14 → 31,50         | 22,50 → 43          |
| Camión 350  | 15,20 → 40           | 21,50 → 50,50      | 33,50 → 68          |
| Camión cava | 18,40 → 50           | 26 → 63            | 40,50 → 85          |
| Mudanza     | 24,80 → 80           | 35 → 100,50        | 55 → 136,50         |
| Ayudante    | 5 → 20               |                    |                     |

(US$, calculada a 22 km/h, sin espera ni ayudantes.) La tarifa se marca `de_prueba`: se ajusta con lo que
acepten y rechacen los primeros camioneros y clientes.

**Maracay, El Vigía y Guayana no se tocan**: siguen con la lista anterior hasta ver cómo responde
Valencia.

## Puesta en producción

11 dic 2026, desde «Viajes · Emergencias y tarifas» del superadmin (queda como versión nueva; la
anterior no se borra). Comprobada con una lectura de la base. Única diferencia con lo anterior fuera
de los precios: el formulario no tiene la casilla de velocidad media y dejó 24 km/h en vez de 22
(cambia centavos en el tiempo estimado).
