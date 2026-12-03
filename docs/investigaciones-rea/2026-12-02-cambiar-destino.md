# Cambiar el destino con el viaje en curso

**Fecha:** 2 dic 2026 · **Rama:** fase-cambiar-destino · **Quién pidió:** Richard, por Gerencia (antes del 12 dic) · **Países:** todos (EE. UU., Venezuela, Perú, Colombia).
**Sigue a:** `2026-11-14-carro-paradas-categorias-dinamica.md` (C-VIAJE-PARADAS). No repite lo que ya está ahí.

## 1. Referencias

- Uber (pasajero y conductor): ayuda pública y página de «Extra stops».
- DiDi: centro de ayuda público («Editar ruta»).
- Nuestro propio código: `apps/servidor/src/rutas/paradasViaje.ts` (C-VIAJE-PARADAS), que ya hace propuesta → confirmación con la tarifa de la cotización.

Sin REA nuevo: la evidencia de Uber y DiDi de la ficha del 14 nov (paquete `evidencia-rea-2026-11-14-carro-2.json`) ya cubre la página de paradas y el «Editar ruta» de DiDi. Esta ficha agrega lo propio del destino.

## 2. Lo que hacen los grandes

- [DOC] Uber, ayuda del pasajero («Changing your destination»): con el viaje pedido o en marcha, el pasajero toca la barra del destino, escribe el nuevo y lo confirma. Con precio por adelantado, la tarifa se recalcula con el destino nuevo y la app la muestra antes de confirmar.
- [DOC] Uber, ayuda del conductor («Making multiple stops on a trip»): al cambiar el destino, la ruta y la tarifa del conductor se actualizan y la app le avisa.
- [REA] Uber, «Extra stops» (ficha del 14 nov, evidencia A): desde el feed del viaje se agregan, cambian o quitan paradas; las paradas se suman solas a la ruta del conductor.
- [DOC] DiDi, centro de ayuda: con conductor asignado, «Editar ruta» permite cambiar el destino o agregar paradas; el cobro se ajusta al recorrido.
- [INF] Ninguno publica un tope de cambios. Que exista uno es razonable (cada cambio pide una ruta y molesta al conductor).
- [NV] Si Uber reautoriza la tarjeta por el precio nuevo, y por cuánto.

## 3. Comparación con Divoox

| Pieza                            | Uber / DiDi  | Divoox antes              | Divoox ahora                                       |
| -------------------------------- | ------------ | ------------------------- | -------------------------------------------------- |
| Cambiar destino a mitad de viaje | Sí           | No                        | Sí (`POST /datos/viajes/:id/destino`)              |
| Precio nuevo antes de confirmar  | Sí           | Solo paradas              | Sí, misma tarifa y multiplicador de la cotización  |
| Aviso al conductor               | Sí           | Solo paradas              | Aviso al celular y franja en la pantalla del viaje |
| Paradas pendientes               | Se conservan | —                         | Se conservan                                       |
| Tarjeta: subida de precio        | [NV]         | No sube (C-VIAJE-PARADAS) | Igual: no pasa de lo autorizado                    |

## 4. Decisión

- Mismo patrón que C-VIAJE-PARADAS: `confirmar: false` muestra el precio sin guardar nada; `confirmar: true` con `totalVisto` igual al que calcula el servidor lo aplica en un lote que solo corre si nada se movió. La app nunca manda un precio.
- Estados: buscando, asignado, conductor llegó y en curso. Terminado, cancelado o cualquier otro: 409.
- El destino nuevo vale si está en el mismo país del viaje (C-DESTINO-EN-EL-PAIS, la misma regla de cotizar) y dentro de la distancia máxima del servicio.
- Las paradas que faltan se conservan y entran en el precio.
- Tope: 5 cambios de destino por viaje [INF].
- Tarjeta (EE. UU.): igual que las paradas: el precio nuevo no puede pasar de lo autorizado. Bajar sí; se captura el total nuevo. En Venezuela y Perú (efectivo, pago móvil, Yape, Plin) el conductor cobra el total nuevo.
- Moto y Carro. Envíos no: el destinatario y su código de entrega están atados a esa dirección.
- Viajes con precio de la zona: no se cambia el destino (C-PRECIO-ZONA ya lo decidió el 24 nov: «si necesitas otro destino, pide otro viaje»).
- Bitácora: cada cambio queda en `cambios_viaje` (tipo `destino`, de dónde a dónde, precio antes y después, quién y cuándo) y aparece en la línea de tiempo de la ficha del equipo.

## 5. Pruebas de aceptación

`apps/servidor/src/rutas/cambiarDestino.test.ts`: propuesta sin aplicar; confirmar aplica destino y precio; precio manipulado ignorado; terminado y cancelado 409; fuera del país error claro; el conductor ve el destino nuevo y recibe el aviso; total final en efectivo y con tarjeta simulada; idempotencia al confirmar dos veces; tope; paradas que se conservan.
