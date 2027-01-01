# La noche de Carabobo: plan de la mudanza a su propia base (Venezuela)

Escrito el 1 de enero de 2027. **No autoriza nada:** copiar datos o encender Carabobo en producción necesita
el sí de Richard, aparte y con este plan leído. Las cifras exactas de producción están en la carpeta privada
del equipo (`mediciones/carga-central-2027-01-01.txt`), porque este repositorio es público.

## 1. Qué se gana, con números de hoy

- La base central no está saturada. Los rechazos por base ocupada pasaron el 17 y 18 de diciembre; desde
  entonces solo se registró uno suelto, el 28.
- En su hora más cargada de las últimas dos semanas trabajó a cerca de un tercio de lo que una base sostuvo en
  la prueba de carga (unos 300 conductores a la vez).
- Carabobo tiene unas cuatro de cada diez cuentas, un tercio de los viajes de la semana, cuatro de cada diez
  movimientos de dinero y algo más de la mitad de los conductores en línea al medir.
- **Conclusión:** la mudanza le quita a la central cerca de la mitad de los conductores conectados. No arregla
  un problema de hoy: da margen para crecer. En los últimos siete días nació casi una de cada cuatro cuentas
  que existen: el margen que queda se va a usar. No sabemos en qué fecha, porque no se midió cuánto sube la carga con
  cada cuenta nueva.

## 2. Antes de la noche

1. Main lleva la rama `fase-bases-por-estado-2027`, con `verify` en verde, y producción ya sirve esa versión.
2. La sesión de Cloudflare de la cuenta del proyecto está renovada (hoy está vencida).
3. Richard decidió qué se hace con las cuentas de la sección 7.
4. `node scripts/celdas/conciliar-carabobo.mjs` repetido ese día.
5. El correo de soporte ya reconoce a quien vive en la base de su estado, con la firma del dueño de Camila. Lo que
   falta de Camila son las soluciones que el equipo ya aprobó: con Carabobo encendido no las encontraría al atender
   a alguien de allá (punto 26 de `docs/DESPUES-DE-LA-1.0.md`). Contesta igual, sin esa ayuda.
6. Sin publicaciones entre las 9:30 pm y las 12:30 am de Venezuela: nadie sube a main en ese rato.

## 3. No se empieza si

- hubo un solo rechazo por base ocupada en la hora anterior (`medidor_bases`, `errores_servidor`);
- la página de salud no responde bien, o responde lento dos veces seguidas;
- hay un viaje de Carabobo con conductor asignado o en curso: se espera a que termine;
- la central ya tiene copias mínimas («reflejos») de una mudanza anterior;
- falta alguna condición de la sección 2.

## 4. Los pasos, a las 11 pm de Venezuela (03:00 UTC)

| Paso      | Qué hace | Qué nota la gente | Duración en el ensayo |
| --------- | -------- | ----------------- | --------------------- |
| @@TABLA@@ |

Órdenes, desde la raíz del repositorio:

```bash
node scripts/celdas/mudar-estado.mjs produccion VE-CAR ensayo
```

```bash
node scripts/celdas/mudar-estado.mjs produccion VE-CAR encender
```

El ensayo fue en la vista previa de la rama, con datos inventados y un tamaño parecido al de Carabobo.
En producción, publicar tarda distinto: ese tramo se mide la misma noche y manda el límite de la sección 5.

## 5. Cuándo se aborta

- **Antes de encender** (copia y verificación): cualquier fila distinta, saldo distinto o dinero partido. El
  guion se para solo. No se encendió nada: la gente no nota nada.
- **Durante el corte:** si las cuentas de Carabobo llevan quince minutos sin poder escribir, no se sigue
  probando: `liberar` si todavía no se publicó, o `vuelta` si ya se publicó.
- **Después de encender**, en la primera hora: dos recargas o viajes que fallen por la misma causa, un saldo que
  no cuadre, un minuto sin que el reloj pase por Carabobo, o rechazos por base ocupada. Se hace `vuelta`.

## 6. La vuelta atrás

```bash
node scripts/celdas/mudar-estado.mjs produccion VE-CAR vuelta
```

Trae a la central todo lo de Carabobo, **también lo que pasó después de encender**, lo verifica fila por fila y
apaga el estado. Nadie pierde su sesión ni tiene que entrar de nuevo. Duración medida: @@VUELTA@@.
Si el guion se corta a la mitad se repite: retoma donde iba. El respaldo de las dos bases queda guardado antes
del primer paso y antes de la vuelta; restaurarlo es el último recurso, porque pierde lo escrito después.

**Qué notarían los usuarios si falla:** durante el corte, la gente de Carabobo puede mirar la app pero no pedir
viajes, recargar ni registrarse; ve un aviso de que lo intente en unos minutos. El resto del país sigue igual.

## 7. Lo que decide Richard

1. Copiar los datos de Carabobo a su base y encenderla en producción.
2. Si Carabobo se enciende sin las soluciones aprobadas de Camila, o si se terminan antes.
3. Unas dos docenas de cuentas que viven en un lugar y tienen otra ciudad anotada. Recomendación: las que dicen
   vivir en Carabobo y no tienen ciudad se quedan en la central hasta que elijan una; las que tienen ciudad de
   Carabobo sin residencia viajan con su ciudad. No se cambia ningún dato.

## 8. El orden de los demás estados

@@ORDEN@@

Cada uno con su conciliación, su copia de ensayo, su verificación y treinta minutos de vigilancia antes del
siguiente. Un solo estado por noche hasta que dos hayan pasado 48 horas sin errores.

## 9. Límites conocidos

- Un Gerente con ciudades en dos estados ve en su panel solo las del estado donde vive su cuenta.
- Un aviso de Stripe que llegue justo durante el corte se responde con error y Stripe lo repite.
- Más bases no hacen más rápida una consulta lenta: separan la carga y el daño si una falla.

## 10. El ensayo

@@ENSAYO@@
