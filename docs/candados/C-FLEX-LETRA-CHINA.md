## C-FLEX-LETRA-CHINA · El chino de la etiqueta 4 × 6 y del manifiesto sale escrito, no como «???» (22 dic 2026, importadora de China) — todos los países · panel de empresas (Flex)

- **Qué se rompió:** una descripción como «手机壳 Phone cases» salía «??? Phone cases» en la etiqueta térmica, y lo mismo con el nombre de la empresa, el destinatario o el centro en chino. Lo vio la sesión del manual de arranque de la importadora.
- **Causa real:** los PDF de Flex (`pdfEtiquetas.ts` y `pdfManifiesto.ts`) solo usaban Helvetica, que no tiene letras chinas; `textoPdf` las cambiaba por «?» para no romper el PDF.
- **Qué se hizo:**
  - `letrasPdf.ts`: cada letra del PDF escribe lo latino con Helvetica y lo que Helvetica no tiene con Noto Sans SC (licencia OFL), tramo por tramo en la misma línea. Mide el ancho de los dos.
  - La letra vive en `docs/letras-flex/` y en el ALMACÉN del sitio, nunca en el paquete (C-PAQUETE-DIETA: son 5 MB). La sube `node scripts/flex/subir-letra-china.mjs` y el servidor la entrega en `/datos/letras/<archivo>.ttf` (bajo /datos para que el sitio aparte de Flex también la pida).
  - La letra china se baja SOLO si algún texto la necesita y se mete recortada a las letras usadas: una etiqueta con chino pesa unos 10 KB. Si no se puede bajar, el PDF sale igual con «?».
  - Un texto chino largo, sin espacios, se parte por letras para que quepa en el renglón.
  - Las letras se generan desde el paquete `@fontsource/noto-sans-sc` (5.3.2, subconjunto chino simplificado) con `scripts/flex/fuente-china.py`. Ese guion pasa el WOFF a TTF y deja cada glifo con largo par. Sin eso, el recorte de fontkit sale en blanco.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/panel/src/panel/flex/letrasPdf.test.ts` y la prueba de `/datos/letras` en `apps/servidor/src/rutas/fotos.test.ts`. Si `letrasDelPdf` ignora la letra china, tres de sus cinco pruebas fallan.
- **Qué NO tocar:** no usar las letras WOFF directo ni cambiar `subset: true`: sin recorte, cada PDF pesa megas y tarda minutos. No reemplazar las TTF por otras sin pasar por el guion, y al cambiarlas correr el guion de subida (si no, el sitio sirve la vieja).
