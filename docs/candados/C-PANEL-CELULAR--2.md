## C-PANEL-CELULAR · la frase del dueño en regalos por zona (10 dic 2026) — todos los países

- **Qué se rompió:** en main 535516a1dd, Configuración se salía 159 px a lo ancho a 375 px: la insignia «Puedes apagar o bajar un regalo. Para encenderlo o subirlo, pídeselo al dueño.» medía 534 px en un solo renglón.
- **Qué se hizo:** la insignia lleva `clase="frase-larga"` (baja de línea), como la de comercios. Prueba en `RegalosPorZona.test.tsx`.
- **Regla:** toda insignia que diga una frase lleva `frase-larga`.
