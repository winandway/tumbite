## C-CORTE-AVISO-AMABLE · el corte de un estado se trata como aviso pasajero en las tres apps y la web (25 dic 2026, Richard: pendientes antes del primer corte) — Venezuela · compartido y servidor

- **Qué pasaba:** mientras un estado se muda, quien guarda algo recibe un 503 `estado_en_corte` con una frase amable. Las apps mostraban la frase, pero no la reconocían: salía en rojo, como una falla.
- **Qué se hizo:** `CODIGO_ESTADO_EN_CORTE` vive en la pieza compartida (el servidor lo usa de ahí), `ErrorApi.enCorte` lo reconoce y `esErrorBaseOcupada` lo cuenta como pasajero (gris). Lo que esperaba en la fila sin señal se conserva y se repite (ya era así para todo 5xx).
- **Cómo comprobar:** `packages/compartido/src/baseOcupadaAmable.test.ts`.
- **Qué NO tocar:** el corte solo frena escrituras; las lecturas siguen. El tono gris llega a cada app con su próxima compilación; con la versión de hoy la frase amable ya se ve.
