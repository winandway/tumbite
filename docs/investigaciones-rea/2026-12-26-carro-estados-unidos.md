# Ficha: tarifa de mercado del servicio Carro en Estados Unidos (Novi / área de Detroit)

Fecha de consulta: 26 de diciembre de 2026. País al que aplica: Estados Unidos (Michigan).

## Referencias

- UberX y Lyft estándar (lo que se quiere igualar un poco por debajo).
- Taxi de Detroit como techo de comparación.
- Ley de Michigan: Act 345 of 2016.

## Evidencia y límites

- Etiquetas: [OBS] observado en web pública; [DOC] documento publicado; [INF] inferencia propia.
- **No se usó REA.** Es evidencia de lectura web (búsqueda, lectura de páginas y descarga de la ley). No hay hash de REA. Huella de la ley descargada (SHA-256, PDF oficial): 62049114c91af3799e4462a4c5b8a7250fe00458e6fe2e6b21ab488e8caeaf4c.
- Las páginas se leyeron con un lector que resume con un modelo. Antes de publicar una cifra al usuario conviene abrir la página.
- **Ni Uber ni Lyft publican una tabla de tarifas vigente para Detroit.** Cobran precio cerrado por viaje. Las tablas por milla de terceros se contradicen y varias son viejas.
- Los precios de ruta de Uber son promedios del último mes (o históricos), no cotizaciones. Las rutas desde el aeropuerto incluyen cargos propios del aeropuerto [INF].
- No se usaron cuentas ni se saltaron bloqueos. Respondieron 403 taxifarefinder.com y michigan.gov/lara; se usaron otras fuentes.

## Tarifas observadas

### Componentes

| Componente                    | UberX                                                                   | Lyft estándar                              | Fuente y año                                                                                                                                                                                                  | Firmeza                                                                 |
| ----------------------------- | ----------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Base                          | US$1.50                                                                 | sin dato propio                            | RideWise, sept. 2026 [OBS]                                                                                                                                                                                    | Baja: tabla regional igual a Miami, Pittsburgh, St. Louis y Kansas City |
| Por milla                     | US$1.20                                                                 | US$1.08 (o 0.80 en otro sitio)             | RideWise; UpHail y TaxiFareFinder, sin fecha [OBS]                                                                                                                                                            | Baja                                                                    |
| Por minuto                    | US$0.22                                                                 | US$0.17 (o 0.15)                           | Igual                                                                                                                                                                                                         | Baja                                                                    |
| Mínimo                        | US$6.00 (UpHail: 7.45)                                                  | US$4.45 (otro: 4.00)                       | RideWise 2026; UpHail s/f [OBS]                                                                                                                                                                               | Baja                                                                    |
| Reserva / servicio            | US$2.20 (UpHail: 2.90)                                                  | monto fijo que varía por región, sin cifra | RideWise; [Lyft Help](https://help.lyft.com/hc/en-us/all/articles/115012925707-Ride-pricing-and-charges) [DOC]                                                                                                | Baja en la cifra                                                        |
| Cancelación                   | US$5.75 (s/f)                                                           | US$5.00 (s/f)                              | UpHail [OBS]                                                                                                                                                                                                  | Baja                                                                    |
| Ventana gratis de cancelación | 2 min desde que se pide (según resumen de búsqueda de la ayuda de Uber) | 30 s desde que aceptan                     | Uber Help [DOC, parcial]; Lyft Help [DOC]                                                                                                                                                                     | Alta en Lyft, media en Uber                                             |
| Espera gratis                 | 2 min desde que llega el conductor                                      | 2 min (nota de prensa vieja)               | [Uber Help](https://help.uber.com/en/riders/article/wait-time-fees-and-refunds?nodeId=469f1786-1543-4c83-abbf-ddccb7826fc2) [DOC]; [The Points Guy](https://thepointsguy.com/news/lyft-wait-time-fees/) [OBS] | Alta en Uber                                                            |
| Cargo por minuto de espera    | existe, sin cifra publicada                                             | sin cifra                                  | Uber Help [DOC]                                                                                                                                                                                               | Cifra no verificada                                                     |
| No se presentó                | tras 7 min de espera del conductor; monto varía                         | monto varía (XL: US$6)                     | [Uber Help conductores](https://help.uber.com/driving-and-delivering/article/cancellation-fee?nodeId=67ced539-6a40-45bc-a1ff-10f72fbcd098), Lyft Help [DOC]                                                   | Media (otra página de Uber dice 5 min)                                  |

Fuentes de tabla: [RideWise](https://getridewise.com/blog/uber-fare-calculator-2026), [UpHail Detroit](https://uphail.com/us/mi/detroit/), [TaxiFareFinder Lyft Detroit](https://www.taxifarefinder.com/main.php?city=Lyft-Detroit-MI) (visto solo en resultado de búsqueda).

### Precios de ejemplo (UberX) [OBS]

| Ruta                    | Millas | Min | Precio                                                         | Fuente                                                                                    |
| ----------------------- | ------ | --- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Novi → Detroit          | 28     | 34  | US$55                                                          | [Uber](https://www.uber.com/global/en/r/routes/novi-mi-to-detroit-mi/)                    |
| Novi → Ann Arbor        | 29     | 41  | US$55 (otra lectura de la misma página: 47)                    | [Uber](https://www.uber.com/global/en/r/routes/novi-mi-to-ann-arbor-mi/), act. abril 2025 |
| Aeropuerto DTW → Novi   | 24     | 28  | US$62 (titular de la página: 55)                               | [Uber](https://www.uber.com/global/en/r/routes/dtw-to-novi-mi/)                           |
| DTW → Romulus           | 4      | 8   | US$21                                                          | [Uber Novi](https://www.uber.com/global/en/r/cities/novi-mi-us/)                          |
| DTW → centro de Detroit | 22     | 28  | US$57                                                          | [Uber Detroit](https://www.uber.com/global/en/r/cities/detroit-mi-us/)                    |
| Novi → Northville       | 2      | 7   | US$11 (solo en resumen de búsqueda; la página salió en blanco) | [Uber](https://www.uber.com/global/en/r/routes/novi-mi-to-northville-mi/), firmeza baja   |

Estimador de terceros para Detroit, mediodía entre semana [OBS]: 5 millas y 15 min, US$16 a 22; 20 millas y 48 min, US$45 a 65 ([FareEstimate](https://fareestimate.com/calculator/cost-per-mile/), sin fecha).

Contexto nacional [OBS]: el viaje promedio de Uber y Lyft subió 9.6 % en 2025, a US$23.66; Lyft cobró 14 % menos que Uber ([Entrepreneur, informe de Gridwise](https://www.entrepreneur.com/business-news/uber-lyft-rides-got-more-expensive-2025)).

### Taxi

- Detroit: US$3.00 de arranque, US$2.00 por milla, US$0.40 por minuto detenido; fijo DTW → centro US$60. [OBS] ([CalculateTaxiFare](https://calculatetaxifare.com/taxi/detroit/), revisado abril 2026; atribuye a la oficina de licencias de Detroit, no confirmado en el sitio de la ciudad).
- Empresa local (Checker): US$3.00 de arranque, US$0.25 por décima de milla, mínimo US$10. [OBS], página de hace unos cinco años ([Checker](https://www.checkerdetroit.com/fares), visto en resultado de búsqueda).
- La ley estatal (sección 15) prohíbe a gobiernos locales regular taxis [DOC]. Por eso, probablemente no hay tarifa de taxi regulada vigente en Detroit ni en el condado de Oakland [INF].

## Requisitos públicos de Michigan

Fuente de todo este apartado [DOC]: [Act 345 of 2016, texto compilado](https://www.legislature.mi.gov/documents/mcl/pdf/MCL-ACT-345-OF-2016.pdf), completo hasta PA 114 de 2026. Sin opinión ni consejo legal.

### La empresa, antes de operar

- Registrarse ante LARA antes de operar (sec. 4).
- Solicitud con: prueba de seguro; tipo de entidad (entidad de Michigan en regla o extranjera autorizada a operar en el estado), acta o certificado de autoridad, EIN; persona de contacto; rango de número de vehículos (sec. 4).
- Cuota de solicitud: US$25 (hasta 10 vehículos), 50 (11 a 25), 100 (más de 25).
- Registro anual: US$100 el primer vehículo y 50 del segundo al noveno; 10 vehículos 550; 11 a 25, 1,000; 26 a 100, 2,500; 101 a 500, 5,000; 501 a 1,000, 10,000; más, 30,000.
- Vence el 31 de agosto de cada año. El texto dice que desde el 30 de septiembre de 2027 se dejan de cobrar estas cuotas.
- Agente para recibir notificaciones legales en el estado (sec. 29).
- Informar cada año a LARA su cobertura de seguro (sec. 5).

### Seguro (sec. 23)

| Etapa                                                  | Mínimo                                                                                                                                                    |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Conectado, sin viaje                                   | US$50,000 por persona y US$100,000 por incidente en lesiones o muerte; US$25,000 en daños; más protección personal y de propiedad (sin culpa) de Michigan |
| En viaje (desde que acepta hasta que baja el pasajero) | US$1,000,000 combinado; más protección personal y de propiedad                                                                                            |

- Lo puede poner la empresa, el conductor o ambos. Si el del conductor falla, cubre el de la empresa desde el primer dólar.
- El conductor lleva prueba del seguro. La empresa le informa por escrito la cobertura antes de su primer viaje.
- El contrato del conductor lleva los avisos textuales de la sec. 25, con aceptación aparte.

### Conductor (sec. 7)

- Edad mínima: 19 años. Licencia válida (Michigan u otro estado). Registro y seguro del vehículo.
- Antecedentes penales locales y nacionales cada año, con base nacional y registro de ofensores sexuales.
- Historial de manejo cada año.
- No puede: más de 4 infracciones en movimiento o 1 grave en 3 años; delito grave en 5 años (manejo bajo efectos, fraude, sexual, vehículo usado en delito grave, daño a la propiedad, robo, violencia, terrorismo); estar en el registro de ofensores sexuales.

### Vehículo

- Máximo 8 pasajeros contando al conductor.
- Inspección anual por mecánico licenciado del estado, con 20 puntos; aplica a vehículos de 5 años o más (sec. 9).
- Distintivo visible siempre que esté conectado o en viaje, legible de día a 15 metros (50 pies); número de registro opcional, obligatorio si usa el distintivo de un proveedor de despacho (sec. 11).

### Operación

- Política de cero tolerancia a drogas y alcohol, publicada en la web con forma de reportar; suspensión inmediata ante queja; guardar quejas 2 años (sec. 39).
- Mostrar al pasajero foto del conductor y placa antes de subir (sec. 33).
- Publicar cómo se calcula el cobro y dar tarifa o estimado antes de subir (sec. 31).
- Recibo electrónico con origen, destino, tiempo, distancia y desglose (sec. 35).
- Solo viajes pedidos por la app y **sin efectivo** (secs. 41 y 43).
- No discriminación, animales de servicio, sin cargo extra por discapacidad (sec. 45).
- Guardar registros de viajes y de conductores al menos 1 año (sec. 13).
- Los aeropuertos pueden poner sus propias reglas y cuotas (sec. 16). Los municipios no (sec. 15).
- Incumplir: hasta US$1,000 por violación o 90 días, o ambos (sec. 49).

## Propuesta de tarifa

| Campo              | Valor                             |
| ------------------ | --------------------------------- |
| base               | 300                               |
| porKm              | 84 (equivale a US$1.35 por milla) |
| porMinuto          | 28                                |
| minimo             | 900                               |
| esperaGratisS      | 120                               |
| porMinutoEspera    | 35                                |
| cancelacionGratisS | 120                               |
| cargoCancelacion   | 400                               |
| cargoNoSePresento  | 500                               |

**Razonamiento [INF]:** se calibra contra los precios que Uber muestra para rutas reales, no contra las tablas de terceros, que quedan muy por debajo (RideWise daría US$40 en Novi → Detroit, frente a 55). La base de 3 dólares absorbe el cargo de servicio, y el resultado queda cerca de 8 % por debajo en Novi → Detroit. Espera y cancelación copian los 2 minutos de Uber, con cargos algo menores.

El recargo de aeropuerto no está en estos nueve números: va aparte.

## Comprobación con ejemplos

Cálculo: base + km × 84 + minutos × 28, con mínimo 900. Minutos de la propia fuente; sin propina, peajes ni alta demanda.

| Ruta                               | Propuesta        | UberX visto | Diferencia                                 |
| ---------------------------------- | ---------------- | ----------- | ------------------------------------------ |
| Novi → Detroit (45.1 km, 34 min)   | US$50.37         | 55          | −8 %                                       |
| Novi → Ann Arbor (46.7 km, 41 min) | US$53.68         | 55 (o 47)   | −2 % (o +14 %)                             |
| DTW → Novi (38.6 km, 28 min)       | US$43.28         | 62 (o 55)   | −30 % (o −21 %), sin recargo de aeropuerto |
| DTW → centro (35.4 km, 28 min)     | US$40.58         | 57          | −29 %, sin recargo (taxi fijo: 60)         |
| DTW → Romulus (6.4 km, 8 min)      | US$10.65         | 21          | −49 %, sin recargo ni mínimo de aeropuerto |
| Novi → Northville (3.2 km, 7 min)  | US$9.00 (mínimo) | 11          | −18 %                                      |
| 5 millas, 15 min                   | US$13.96         | 16 a 22     | −13 a −37 %                                |
| 20 millas, 48 min                  | US$43.48         | 45 a 65     | −3 a −33 %                                 |

Lectura [INF]: fuera del aeropuerto, los viajes largos quedan apenas por debajo y los medianos pueden quedar bastante más baratos. En el aeropuerto queda muy por debajo y conviene una regla propia antes de ofrecer DTW. Ajustar con cotizaciones hechas a mano en la app de Uber.

## Pruebas de aceptación

1. Novi → Detroit (45,060 m, 34 min) cobra 5,037 centavos.
2. Un viaje de 3,218 m y 7 min cobra el mínimo, 900.
3. Cancelar a los 119 s no cobra; a los 121 s cobra 400.
4. Esperar 120 s no cobra; cada minuto extra suma 35.
5. Estados Unidos no ofrece efectivo en Carro.
6. La tarifa de Venezuela y de Colombia no cambia.

## Comparación con lo nuestro

No se revisó el código de Divoox: el encargo pidió no tocar ni abrir el repositorio para cambios. Queda para el desarrollador comprobar que los nueve campos existen tal cual y dónde va el recargo de aeropuerto.

## Qué no se pudo verificar

- Tabla oficial vigente de UberX o Lyft en Detroit (no se publica).
- Cargo exacto de reserva o servicio en Michigan.
- Precio por minuto de espera (US$0.35 es decisión propia).
- Monto oficial de cancelación y de no presentación en Detroit.
- Recargo y requisitos propios del aeropuerto DTW.
- Ejemplos cortos y medianos firmes fuera del aeropuerto.
- Tarifa de taxi en el sitio oficial de Detroit; nada para Novi u Oakland.
- Guía y preguntas frecuentes de LARA (403): no se sabe qué formatos de certificado de seguro pide. Un resumen de búsqueda dice que la póliza común sin culpa de Michigan no sirve como certificado; falta confirmarlo.
