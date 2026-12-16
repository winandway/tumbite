## C-CANARIO-AVISA: el canario se pone en rojo si el reloj lleva un día sin vuelta buena y avisa al equipo (F11, 18 oct 2026)

- **Qué faltaba:** solo con el reloj de GitHub, «atrasado» nunca pasaba a error, y nadie recibía nada cuando una pieza de `/datos/salud` se ponía en rojo.
- **Qué se hizo:** `reloj.ts` → `HORAS_ERROR_GITHUB = 24` (de 6 a 24 h «atrasado», pasado un día «error»); `canario.ts` → `alertarCanario` manda UN correo a `ADMIN_CORREOS` cuando una pieza pasa a error y otro al recuperarse (estado anterior en `alertas_canario`); `/datos/salud` lo llama al final; `.github/workflows/canario.yml` consulta la salud cada 30 min y falla (GitHub avisa) si producción no responde 200.
- **Pruebas:** `reloj.test.ts` (GitHub: 25 h → error), `canario.test.ts` (2).
- **Qué NO tocar:** el aviso es por cambio de color, nunca por consulta; el vigía de GitHub no reemplaza al correo del servidor (los dos juntos).
