## C-TOPES-DE-TODOS-LOS-ESTADOS · cada tope de gasto del día es uno solo para toda la plataforma, y «Gastos» suma todos los estados o dice cuál falta (18 dic 2026, Gerencia antes de mudar Carabobo) — todos los países · servidor y panel

- **Qué se rompió (antes de encender Carabobo, visto en pruebas):**
  - Los topes diarios de IA (Camila, Divoox One, la verificación de documentos y el catálogo) se contaban en la base de cada estado. Con un estado encendido, el tope de un dólar de Camila valía un dólar por base.
  - El presupuesto diario de SMS y de WhatsApp de los códigos, el cupo de códigos, el cupo de SMS Masivo, los topes del SMS de pánico y de líneas, el tope de recordatorios de verificación, el de avisos por WhatsApp y el de enlaces para confirmar el celular contaban solo los envíos de la base donde caía la petición. Cada estado tenía su propio presupuesto.
  - «Gastos» se calculaba solo con la central. Juntado por la entrada, habría sumado dos veces lo fijo y repetido las líneas.
- **Causa real:** lo que se envía a una cuenta queda en la base donde vive esa cuenta, y cada tope contaba con una sola base.
- **Qué se hizo:**
  - Topes de IA: en la entrada de cada estado, toda sentencia que lee o escribe filas de las cuatro tablas de tope va a la base central (conTopesEnLaCentral, en el archivo de celdas). La forma de esas tablas (cambios de esquema y consultas de estructura) sigue en la base del estado. Un lote no puede mezclar el tope con otras tablas: falla en voz alta.
  - Topes de envío: una pieza única (topesGlobales) cuenta la central y cada estado encendido. La usan el presupuesto de SMS y WhatsApp, el cupo de códigos y su crecimiento por cuentas nuevas, SMS Masivo, el pánico, las líneas, los recordatorios de verificación, los avisos por WhatsApp y los enlaces del celular. Con los estados apagados, una sola lectura como siempre.
  - «Gastos» lee la central y cada estado encendido. La entrada lo atiende una sola vez, en la central. El estado cuya base no contesta queda nombrado: la pantalla dice arriba «Sin Carabobo todavía…» y cada total dice «Sin Carabobo». Nunca un total incompleto como si fuera el real.
- **Cómo comprobar (vista en ROJO antes del arreglo):**
  - La prueba celdasTopesIa: el tope del día se cuenta una vez entre la central y Carabobo, nada del tope queda en la base de Carabobo, lo demás sigue en el estado, el lote mezclado falla, la estructura queda en el estado, y el presupuesto de SMS, los códigos y SMS Masivo suman las dos bases.
  - La prueba colasDeTodosLosEstados ya no exime a «Gastos»: lo enviado a una cuenta de Valencia y a una de la central suma igual antes y después de mudar. Sin el arreglo fallan «Gastos» y el contador de SMS de hoy.
  - La prueba de la pantalla de Gastos: con un estado faltante lo dice arriba y en los cuatro totales; con todo sumado no avisa nada.
- **Qué NO tocar:**
  - No mover un tope de IA a la base del estado ni contar un tope de envíos con una sola base.
  - No juntar «Gastos» en la entrada (sumaría dos veces lo fijo).
  - No sacar de la base del estado los cambios de forma de las tablas del tope: la puesta al día del esquema de cada base los necesita.
