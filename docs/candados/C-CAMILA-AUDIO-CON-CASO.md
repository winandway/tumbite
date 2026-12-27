## C-CAMILA-AUDIO-CON-CASO · Contó un problema y su nota de voz no se entendió: queda su caso (27 dic 2026, autorizado por Richard) — todos los países · servidor

- **Qué se rompió:** quien ya había escrito su problema por WhatsApp y mandaba una nota de voz que no se podía entender recibía «escríbemelo» y nadie más se enteraba, salvo que insistiera.
- **Causa real:** la rama del audio sin entender en `camila/cerebro.ts` contestaba sin mirar de qué venía hablando.
- **Qué se hizo:** mira `deQueVenia` (las últimas dos horas, la misma regla de las fotos) y, si contó un problema, abre el caso con sus palabras. La frase que recibe no cambia.
- **Cómo comprobar (vistas en ROJO):** las pruebas con este nombre en `whatsappEntrante.test.ts` (audio nuevo e insistencia: un caso, una frase) y en `camila/percepcion/enCurso.test.ts` (cuando lo retoma el reloj).
- **Límites:** solo WhatsApp. Un problema contado hace más de dos horas, o que la regla no reconoce, sigue como antes.
- **Qué NO tocar:** sin problema contado, el primer audio no abre caso (C-CAMILA-AUDIO).
