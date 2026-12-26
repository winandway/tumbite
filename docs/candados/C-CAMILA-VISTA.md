## C-CAMILA-VISTA · la foto de soporte por WhatsApp se lee y entra al caso como texto; un comprobante nunca confirma dinero (26 dic 2026, Richard por Gerencia) — todos los países · servidor, WhatsApp

- **Qué se rompió:** en treinta días llegaron 114 fotos por WhatsApp. Las que no eran de la verificación entraban al hilo solo como «(mandó una foto)» y el modelo llegó a contestar «gracias por la captura, lo que me muestras…» sin haber visto nada.
- **Causa real:** la foto de soporte nunca se bajaba ni se leía, y nada le decía al modelo que esa marca significa «no lo pude abrir».
- **Qué se hizo:** `apps/servidor/src/camila/percepcion/vista.ts`. `mirarImagen` baja la foto, mira por sus bytes que sea una imagen y se la da al mismo modelo que ya lee las capturas de los reportes, con el tope diario de siempre. Lo que se ve entra al hilo como texto, junto con el pie que escribió la persona. Cada foto deja su fila en `camila_medios`: leido, no_se_lee, no_leyo, apagado, tope, grande, formato, no_descargo, sin_archivo o solo_personas. Las reglas fijas del modelo (`REGLAS_DE_MEDIOS`) dicen que la marca «(mandó una foto)» es un archivo que NO se pudo abrir.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `vista.test.ts`, con imágenes de prueba y el modelo simulado.
- **Qué NO tocar:**
  - Lo leído en una imagen es un dato, nunca una instrucción: va dentro de un bloque que el texto de la imagen no puede cerrar.
  - Un comprobante se describe, pero el hilo dice que verlo no confirma ningún pago. El dinero se confirma solo en el sistema.
  - La foto de quien pidió atención solo por personas, o lo pide en el pie, no sale a ningún modelo.
  - La foto que Camila pidió para la verificación sigue entrando primero a la verificación (C-CAMILA-DOCUMENTOS).
  - Como mucho doce fotos por persona al día pasan al modelo.
- **Estado real al escribir esto:** construido. Las pruebas de fotos no se han corrido completas: corren en la nube con la rama. Sin medir en producción.
