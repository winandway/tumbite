## C-NOTAS-CULPA: las malas notas por culpa del restaurante no cuentan al repartidor (F18, 18 oct 2026)

- **Qué se rompía:** Docs, la web y los términos prometen que esa nota no cuenta; el promedio del repartidor (su app y el superadmin) la contaba. Los términos además decían que el nivel dependía de estrellas y puntualidad y daba prioridad «en pedidos grandes»; el sistema sube el nivel por entregas y lo usa para desempatar ofertas a igual distancia.
- **Qué se hizo:** `GET /datos/repartidor/calificaciones` y la ficha del superadmin excluyen `culpa_restaurante = 1` (la app recibe `excluidas`); los términos del repartidor (es/en, actualizados el 18 oct) dicen exactamente lo que calcula el sistema.
- **Prueba (en rojo comprobado, las dos partes):** `repartidorGrandes.test.ts`, «F18».
