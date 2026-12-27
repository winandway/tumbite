## C-QUIEN-ABRIO-ARCHIVO · Queda anotado quién abrió un archivo de una conversación (27 dic 2026, autorizado por Richard) — todos los países · servidor y panel

- **Qué faltaba:** las fotos de los pedidos dejaban anotado quién las vio; los archivos de las conversaciones de soporte, no.
- **Qué se hizo:** las cuatro puertas por las que se abre uno (el hilo del superadmin, el del Gerente, el adjunto del chat y la captura de un reporte) anotan en `accesos_sensibles` quién, cuándo y qué mensaje, con el tipo `archivo_conversacion`. Un Gerente queda como `gerente:<id>` y uno de Operaciones como `operaciones:<id>`; el registro del equipo muestra su nombre.
- **Cuándo se anota:** justo antes de entregar el archivo, cuando ya se sabe que existe y que su formato vale. Una línea por persona y archivo cada media hora. Si no se puede anotar, no se entrega. La pieza es `aperturaArchivo.ts`, aparte de `accesoInterno.ts`, del que depende billetera (congelada).
- **Cómo comprobar (vistas en ROJO):** las pruebas con este nombre en `camila/fotoNoEsDocumento.test.ts`, `soporteGerente.test.ts` y `camila/fallos.test.ts`.
- **Límites:** en «Fallos reportados», las capturas del chat se cargan al abrir la conversación: abrirla cuenta como verlas. No dice cuánto tiempo la miró ni si la descargó.
- **Qué NO tocar:** nunca guardar el archivo, el texto ni el nombre de la persona en el registro. No anotar antes de saber que el archivo se entrega. Una puerta nueva para abrir archivos de conversaciones anota igual.
