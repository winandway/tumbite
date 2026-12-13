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

## Publicar: qué tarda y qué se cambió (12 dic 2026)

Medido en tres publicaciones buenas del 12 dic: de 14 a 22 minutos. Lo nuestro son unos cuatro minutos
y medio: bajar el código 22 s, instalar 67 s, compilar 41 s y dos paquetes de 68 s cada uno. El resto es
esperar a que la plataforma sirva la versión: de 3 a 6 minutos en pruebas y de 3 a 11 en producción.
Esa espera es de la plataforma y no se acorta desde el flujo.

Lo que cambió, escrito y con prueba, sin poder ensayarlo (ensayarlo es publicar de verdad):

- Los dos paquetes se arman y se revisan antes de publicar nada (C-PUBLICAR-REVISA-ANTES).
- Las dependencias salen ya instaladas del verify de esa misma versión (C-DEPENDENCIAS-GUARDADAS). Si
  no están, se instala como siempre.

Lo que se dejó igual a propósito: una publicación a la vez sin cancelar, la versión exacta, el semáforo
que insiste y la recuperación a mano (`gh workflow run publicar.yml`).

En la primera publicación después de integrar esta rama, mirar que el paso «Paquete de PRODUCCIÓN»
termine antes de «Publicar en pruebas» y que los dos semáforos salgan en verde.

## El peso del paquete: la salida de raíz

Medido en la rama publicada el 12 dic (commit b5f760d): el paquete pesa 111,6 MB de 112 y las páginas
29,2 MB de 30. Cada guía nueva suma dos páginas (inglés y español, unos 39 KB cada una) y sus capturas
en los dos idiomas (unos 30 KB cada una). Con ese ritmo el tope se vuelve a tocar en la próxima tanda.

De qué está hecho el paquete:

- Capturas de Docs: 1.398 archivos, 42,0 MB (38 % del paquete).
- Páginas prearmadas: 759 archivos, 29,2 MB. De eso, la barra lateral son 10,4 MB, la cabecera del
  documento 4,1 MB, el pie 3,0 MB (solo dos textos distintos, uno por idioma) y la franja de arriba 1,1 MB.
- Código de las apps web y del panel: 23,5 MB. Tipos de letra: 6,3 MB. El servidor: 6,7 MB.

El tope de 112 no se sube: a 133 MB la plataforma dejó de publicar sin avisar (C-PAQUETE-TOPE). El de
30 es un aviso propio. La dieta ya se hizo tres veces (barra ligera, pie ligero, íconos sin medidas) y
cada una compró pocos megas. La causa es que el paquete crece con el contenido. La salida de raíz es que
el contenido deje de viajar en el paquete:

1. **Las capturas de Docs salen del paquete y van al almacén del sitio.** El servidor las entrega en la
   misma dirección de siempre (`/docs/…webp`), con caché larga. La publicación sube solo las capturas
   nuevas o cambiadas (por su huella), antes de publicar el paquete. Baja el paquete de 111,6 a unos
   70 MB y una guía nueva deja de pesar en él. Es el cambio que resuelve el problema por años.
   Necesita el sí de Gerencia: escribe en el almacén del sitio en cada publicación (solo lo que cambió),
   y son dos almacenes, el de pruebas y el de producción.
2. **Lo repetido de las páginas viaja una sola vez.** Todas las páginas ya pasan por el servidor antes
   de salir (`CARPETA_PAGINAS`). El pie va una vez por idioma y la barra una vez por sección; en cada
   página queda una marca y el servidor arma la página al entregarla. Lo que recibe Google y la persona
   es idéntico a hoy. Baja las páginas de 29,2 a unos 17 MB (pie 3,0 y barra hasta 9 MB). No escribe
   nada en la nube. Pide que la barra no marque la guía actual dentro del texto guardado (hoy hay 566
   barras distintas por esa marca): la marca la pone la app al cargar, como ya dibuja la barra completa.

Orden propuesto: primero el punto 2 (no toca la nube y devuelve 12 MB de margen), después el punto 1.
Los dos cambian lo que sirve producción, así que van como trabajo de producto con su prueba en rojo, su
recorrido y su paso por pruebas; no entran en esta rama.

**Hecho el 12 dic 2026 (dieta del paquete, orden de Gerencia), sin tocar la nube:**

- **El punto 2 está construido** (C-TROZOS-UNA-VEZ, `scripts/trozos-una-vez.mjs` y
  `apps/servidor/src/trozosPagina.ts`). No hizo falta quitar la marca de la guía actual: la barra viaja
  una vez por sección e idioma (18 bloques en total) y la marca de cada página, con su guía activa y sus
  secciones abiertas, va dentro de la marca como posiciones. Antes de tocar una página el guion la arma
  de nuevo y la compara con la original; si no sale idéntica no la toca. Comprobado con las 759 páginas
  del paquete del 12 dic: las 759 salen idénticas byte por byte.
- **Las fuentes viajan una sola vez** (C-FUENTES-UNA-VEZ, `scripts/una-sola-vez.mjs`): Driver y
  Merchant piden a /app las fuentes e íconos que son idénticos (64 archivos, 4,3 MB).
- **Peso:** el paquete pasa de 111,8 a 94,6 MB (17,4 MB de margen frente al tope de 112). Las páginas,
  de 29,3 a 16,4 MB. Ningún tope se subió.
- **El punto 1 sigue sin hacer:** necesita el sí de Richard porque escribe en el almacén del sitio.

Mientras tanto, el aviso amarillo de margen corto (C-PAQUETE-MARGEN) sale en cada verificación.

## Candados

C-PREPUSH-LIGERO, C-VERIFY-EN-LA-NUBE, C-VERIFY-CADA-SUBIDA, C-VERIFY-UNA-SOLA-VEZ, C-VERIFY-SELECTIVO,
C-PAQUETE-EN-VERIFY, C-MAIN-SOLO-VERDE, C-COLA-DE-INTEGRACION, C-SECRETOS-EN-LO-QUE-SUBE,
C-COMMIT-CARRIL-LIGERO, C-DEPENDENCIAS-GUARDADAS, C-PUBLICAR-REVISA-ANTES, C-PAQUETE-MARGEN,
C-FUENTES-UNA-VEZ y C-TROZOS-UNA-VEZ, todos en
`CANDADOS.md` y vigilados por `scripts/verify/cicd.test.mjs` (el último, por
`apps/servidor/src/publicacion.test.ts`).
