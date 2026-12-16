## C-BURBUJA-NO-TAPA · La burbuja de ayuda no deja texto tapado (1 dic 2026, Gerencia) — todos los países

- **Qué pasó.** A 375, la burbuja flotante del chat de ayuda pasaba por encima de la última letra de «¿Quieres ser el próximo Gerente de Zona de tu ciudad?» al bajar por la portada.
- **Qué se hizo.** Medido en 12 páginas públicas en vivo: al FINAL de cada una no tapa ningún texto; el cruce pasa a mitad de página al bajar, como en toda web con chat flotante. En celular (≤ 600 px) la burbuja quedó más chica (48 px) y pegada a la esquina (10 px), para tapar lo menos posible al bajar (`estilos.css`, `.chat-soporte-burbuja`).
- **Candado.** `e2e/visual/candadoVisual.spec.ts`, «C-BURBUJA-NO-TAPA»: en 375 y 430, siete páginas públicas se bajan hasta el final y ningún texto puede cruzarse con la burbuja (rojo comprobado moviendo la burbuja encima del pie). Las referencias de las pantallas públicas en celular se rehacen con su motivo.
- **Qué NO tocar.** No agrandar la burbuja en celular ni subirla del borde sin volver a correr este candado.
