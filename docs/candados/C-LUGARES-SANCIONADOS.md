## C-LUGARES-SANCIONADOS · en Divoox no se busca, elige ni guarda un lugar de una jurisdicción sancionada (26 dic 2026, tercer correo de Stripe, por orden de Richard) — todos los países · servidor, web y las tres apps

- **Qué se rompió:** Stripe encontró que en «Deliver to» de `https://divoox.com/app/` todavía se podían elegir «Cuba», «Havana, Cuba» y otros lugares de allá.
- **Causa real:** `GET /datos/lugares/sugerencias` y `/datos/lugares/punto/:id` entregaban lo que decía Google sin pasarlo por el bloqueo. El 16 dic solo se cerró pedir, cambiar la dirección de un pedido y cotizar un viaje; buscar, elegir y guardar quedaron abiertos.
- **Qué se hizo:** una sola regla (`lugarBloqueado`, `busquedaBloqueada`, `lugarBloqueadoEnDatos`, `puntoBloqueado` en `packages/compartido/src/geobloqueo.ts`: texto, punto en el mapa y país) y tres puertas en el servidor, que valen también para las apps ya instaladas:
  - Lo que entra por la consulta: `consultaSinLugarBloqueado`, antes de cualquier ruta (`app.ts`).
  - Lo que entra en el cuerpo: `leerCuerpo` (`validar.ts`), en cualquier nivel. Responde 451 `direccion_no_permitida`.
  - Lo que sale: sugerencias, punto por id, recientes, populares, direcciones guardadas, Divoox One y Flex se filtran.
  - Pantallas: `/app/?direccion=cuba` se descarta, se quita de la barra y sale «No hay servicio en ese lugar. Escribe otra dirección.», sin nombrar el país. Lo mismo en toda casilla de dirección y en los mapas para marcar el punto.
- **Inventario de caminos (antes → ahora):**

| Camino                                                                            | Antes          | Ahora                                                           |
| --------------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------- |
| Sugerencias de direcciones (web y apps, con o sin cuenta)                         | abierto        | filtradas; el nombre a secas da lista vacía sin llamar a Google |
| Punto por su id                                                                   | abierto        | 451, por país, región, texto o punto                            |
| `?direccion=` y `?lat=&lng=` de la app web; carrito                               | abierto        | se descarta y se avisa                                          |
| Buscador de la portada                                                            | abierto        | no pasa a la app y se avisa                                     |
| Ubicación o dirección guardada en el teléfono                                     | abierto        | no se usa (web ya; apps en su próxima versión)                  |
| Punto movido o tocado en el mapa                                                  | abierto        | la pantalla no lo confirma y el servidor no lo recibe           |
| Mis direcciones: guardar, editar, listar                                          | abierto        | 451 al guardar; no se listan las viejas                         |
| Recientes y populares                                                             | abierto        | filtrados                                                       |
| Restaurantes, tiendas, zonas y cobertura con un punto                             | abierto        | 451                                                             |
| Comida: pedir y cambiar la dirección                                              | cerrado        | cerrado                                                         |
| Moto, Carro, envíos y Carga: cotizar                                              | cerrado        | cerrado, y también por el cuerpo                                |
| Flex: empresas, centros, envíos, ubicación                                        | abierto        | 451                                                             |
| Flex: hoja de envíos                                                              | abierto        | cada fila se rechaza, al revisar y al confirmar                 |
| Comercios, conductores, lista de espera, lugares propios, zonas y áreas del panel | abierto        | 451 por el cuerpo                                               |
| Divoox One                                                                        | abierto        | lugares guardados filtrados                                     |
| Selectores de país, estado y ciudad                                               | no lo ofrecían | igual                                                           |

- **Lo que se queda a propósito:** la cocina cubana, «Cuba, MO», «Little Havana, Miami», «Calle Cuba, Caracas», el nombre del país en `paisesNombres.ts` (solo muestra nombres) y las listas del bloqueo. El botón de emergencia y el punto que el teléfono manda solo durante un viaje o una ruta nunca se rechazan por el lugar (una lectura mala del GPS no traba nada). Bloqueamos lugares, no personas: la nacionalidad, el documento y lo que alguien escribe en un chat no se miran.
- **Límites:** una ciudad que existe también en otros países (Matanzas, Trinidad, Santiago, Santa Clara, Damasco) escrita sola pasa: hace falta su país; los contornos van por dentro de la frontera; un punto pegado a ella, sin texto ni país de Google, puede pasar. El mapa se puede mover y mirar en cualquier parte, pero ese punto no se confirma.
- **Cómo comprobar (vista en ROJO antes del arreglo: 5 de 6 fallaban):** `apps/servidor/src/rutas/lugaresSancionados.test.ts`, `apps/servidor/src/lugaresSancionadosCandado.test.ts` (recorre todas las rutas), `packages/compartido/src/geobloqueo.test.ts`, `llegadaPortada.test.ts`, `lugares.test.tsx` y `apps/panel/src/sitio/Buscador.test.tsx`. En vivo: `https://divoox.com/datos/lugares/sugerencias?q=cuba` da `sinServicio: true`.
- **Segunda vuelta (27 dic 2026, menores del revisor de calidad):** el código postal como última parte ya no esconde el país («Calle 23, La Habana, Cuba, 10400», sin punto, se guardaba); tampoco el código delante, en medio o pegado («CUBA 10400»), la provincia, el punto y coma, el renglón nuevo, la barra, el guion o el paréntesis, ni el nombre en ruso, ucraniano o chino (veintidós formas pasaban, vistas en ROJO); «Bayamo» y otras ciudades a secas; el botón de alerta del viaje queda exento; el aviso sale también en chino y en el carrito; el mapa web vuelve al último punto bueno.
- **Tercera vuelta (27 dic 2026):** en vivo, «Куба» salía como primera opción. Los cuatro países van ahora en los demás idiomas y alfabetos (`paisesEnOtrosIdiomas.ts`, de los nombres oficiales de Unicode), y Crimea, Donetsk, Luhansk y las capitales en los principales. Se corta antes de llamar a Google y también en su respuesta. Quedan fuera los nombres que son un apellido o una palabra común (Ira, Siri, Kubo, «شام»).
- **Qué NO tocar:** no leer un cuerpo sin `leerCuerpo` (el candado lo exige con su motivo); no quitar el filtro de la consulta ni ponerlo detrás de una ruta; no entregar lugares de Google sin `lugarBloqueado`; no nombrar el país en el aviso.
