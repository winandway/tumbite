# Subir sin fila: cómo trabaja ahora cada sesión (plan CI/CD, 12 dic 2026)

Orden de Richard por Gerencia. Meta: que las sesiones no dependan de la fila de la Mac ni de una sola
sesión que integra a mano. **Ninguna exigencia bajó**: cambió dónde corre cada cosa.

## Qué corre dónde

| Momento             | Dónde   | Qué corre                                                                                                                                                               | Cuánto tarda                |
| ------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `git commit`        | Mac     | Lo de siempre: lint-staged, secretos de lo que entra y las pruebas de lo que cambió, en la fila de la máquina.                                                          | segundos a pocos minutos    |
| `git push`          | Mac     | **Solo lo rápido** sobre lo que sube: formato, reglas, tipos de todo el monorepo y secretos de los commits que suben (`scripts/verify/prepush-ligero.mjs`).             | menos de un minuto          |
| Empuje de la rama   | La nube | **La verificación completa** (flujo `verify`): tipos, reglas, todas las pruebas con cobertura, compilar, auditoría, humo, los dos paquetes, recorrido y candado visual. | ver «Medido» en CANDADOS.md |
| Entrada a `main`    | La nube | Solo un commit con `verify-listo` en verde (regla `main-solo-verde`). Entra por la cola de integración o con `tren.mjs subir`.                                          | segundos si ya está verde   |
| `main` → producción | La nube | `publicar`, igual que siempre. `main` ya no vuelve a verificar un commit que llegó verificado.                                                                          | unos 15 minutos             |

## El día a día de una sesión

1. Trabaja en su rama (`fase-…` o `claude/…`) y hace `git push`. La Mac queda libre en menos de un minuto.
2. Mira cómo va su verificación en la nube:

```bash
cd /Users/windocellc/Divoox && node scripts/verify/nube.mjs estado
```

3. Cuando quiere entrar a main, pide turno en la cola (abre el PR y le pone la etiqueta `cola`):

```bash
cd /Users/windocellc/Divoox && node scripts/verify/cola.mjs pedir
```

4. La cola hace el resto sola: junta las ramas que esperan y ya están verdes, verifica la versión
   combinada y avanza main. Para ver quién espera y quién salió:

```bash
cd /Users/windocellc/Divoox && node scripts/verify/cola.mjs estado
```

## Qué pasa si algo sale mal en la cola

- **Cambia los flujos de GitHub** (`.github/workflows`) → sale con la etiqueta `cola-a-mano`: la cola no
  puede empujar esos archivos con su permiso; la integra trenes a mano, con su verify en verde igual.
- **Choca con main o con otra rama del tren** → sale con la etiqueta `cola-conflicto` y un aviso en su
  PR. Se pone al día con main en su rama y vuelve a pedir.
- **El tren combinado sale en rojo** → se deshace y cada rama vuelve a pasar sola (`cola-solo`), para
  encontrar a la que lo rompe. Las buenas entran; la mala sale con `cola-rojo` y el enlace a su corrida.
- **main se movió mientras se verificaba** → el tren se rehace sobre el main nuevo. Nadie pierde turno.
- Nunca entra a main nada sin verify verde, y la cola nunca fuerza un empuje.

## Interruptores (los enciende Gerencia)

| Qué                        | Cómo                                                                     | Estado al entregar |
| -------------------------- | ------------------------------------------------------------------------ | ------------------ |
| La cola empuja a main      | Variable del repositorio `COLA_A_MAIN=si`                                | apagado            |
| Protección de main         | `node scripts/verify/proteger-main.mjs encender --lo-confirmo-trenes`    | apagada            |
| Ver las reglas encendidas  | `node scripts/verify/proteger-main.mjs ver`                              |                    |
| Apagarla en una emergencia | `node scripts/verify/proteger-main.mjs apagar` (y se le dice a Gerencia) |                    |

Con la protección encendida un arreglo de emergencia también pasa por la nube: rama → `verify` →
`node scripts/verify/tren.mjs subir <rama>` o la cola. No hay excepción «para el dueño»: todas las
sesiones usan la misma cuenta, así que una excepción sería no tener protección.

## Por qué no la cola de fusión de GitHub

La documentación oficial de GitHub dice que la cola de fusión («merge queue») existe en repositorios
públicos **de una organización** (o privados con Enterprise Cloud). Este repositorio es público pero
de una **cuenta personal**, así que no aplica. Las reglas de rama («rulesets») sí existen en
repositorios públicos del plan gratis. Si algún día el repositorio pasa a una organización gratuita,
la cola nativa queda disponible y esta se puede retirar; es una decisión de cuentas, de Gerencia.

## Candados

C-PREPUSH-LIGERO, C-VERIFY-EN-LA-NUBE, C-VERIFY-CADA-SUBIDA, C-VERIFY-UNA-SOLA-VEZ, C-VERIFY-SELECTIVO,
C-PAQUETE-EN-VERIFY, C-MAIN-SOLO-VERDE y C-COLA-DE-INTEGRACION, todos en `CANDADOS.md` y vigilados por
`scripts/verify/cicd.test.mjs`.
