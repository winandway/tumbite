# Ficha: referidos de conductor a cliente (Uber, DiDi, inDrive)

Fecha: 8 dic 2026. Orden de Richard (por la sesión de promociones): el dueño de moto o carro comparte
su enlace, el cliente que entra con él queda unido a ese conductor, y el conductor gana una parte de lo
que Divoox cobra en los viajes de ese cliente. Sin pirámide. Todos los países; Venezuela primero.

Alcance de la evidencia: solo documentación pública y prensa. No se descompiló ninguna app de
terceros ni se usaron cuentas (límite legal de la metodología). No hubo artefacto autorizado para
REA, así que no hay paquete de evidencia con hash: esta ficha queda en [DOC], [OBS], [INF] y [NV].

## Lo que hacen los grandes

- **Uber** [DOC]: el programa público de referidos de conductores premia con un monto FIJO cuando el
  invitado completa cierto número de viajes en una ventana de tiempo. El número y el monto cambian
  por ciudad, el conductor sigue el avance en la app y el premio sale en el estado de cuenta de la
  semana siguiente. Se comparte por enlace o contactos. Fuente: uber.com, «How referrals work»
  (páginas por país).
- **DiDi** [DOC]: programas de conductor que invita conductor con bono fijo y meta de viajes en un
  plazo (Argentina 2022: 240 viajes en 21 días); «DiDi Amigo» deja que pasajeros recomienden
  conductores; los repartidores ven «Ganancias por referidos» en su perfil con las condiciones de la
  campaña en curso. Fuentes: iProUP; centro de ayuda de DiDi Costa Rica.
- **inDrive** [NV]: no se encontró documentación pública de un programa de conductor que invita
  pasajeros. Se marca como no verificable.
- **Conductor que invita pasajeros con parte de cada viaje** [INF]: ninguno de los tres lo publica
  hoy como programa abierto. Lo más cercano en el mercado son los planes de afiliados (parte de la
  comisión por un tiempo limitado, un solo nivel). Es la forma que pidió Richard.

## Patrones comunes que copiamos

1. Un solo nivel: nadie gana por los invitados de sus invitados [DOC, Uber y DiDi].
2. Premio atado a viajes reales y terminados, con plazo [DOC].
3. Montos y condiciones por ciudad, editables por la empresa, visibles en la app [DOC].
4. Avance visible para quien invita: cuántos trajo y cuánto lleva [DOC].
5. Enlace propio para compartir y ficha de términos [DOC].

## Diagrama

```
Conductor ─(enlace /r/CODIGO o QR)─> Cliente nuevo se registra
       │                               │ celular confirmado por SMS
       │                               ▼
       │                 vinculo cliente↔conductor (6 meses)
       ▼
Viaje terminado del cliente con ESE conductor
  ├─ ¿viaje real medido? ¿pagado con dinero real? ¿no es la misma persona?
  ├─ comisión de Divoox del viaje (libro) × 40 %
  ├─ tope del conductor en el mes · presupuesto de la ciudad
  └─ se junta hasta 0,50 USD ──> saldo prepago del conductor (no retirable)
```

## Comparación con Divoox

- Ya teníamos `programaReferidos.ts` (conductor invita conductor y cliente invita cliente), apagado,
  con antifraude (misma persona por celular, aparato o cuenta de cobro; presupuesto en la misma
  sentencia; tope del mes). Ese programa NO cuenta los viajes entre quien invita y su invitado: en
  este programa nuevo SÍ cuentan, porque la idea es que el conductor traiga a SUS clientes.
- La diferencia de dinero con los grandes: ellos pagan un fijo; nosotros pagamos un porcentaje de la
  comisión que ya entró. Así nunca se paga más de lo que entra (con 0,12 USD de comisión media,
  unos 0,05 USD por viaje).

## Decisión

Programa «Clientes de conductores» por país o ciudad, con todos los números en el panel: 40 % de la
comisión, 6 meses por cliente, tope de 15 USD por conductor al mes, se acredita cada 0,50 USD,
presupuesto por ciudad o país que lo apaga solo al agotarse. Nace APAGADO. Saldo prepago, no
retirable (C-BONOS). Candado C-REFERIDOS-CLIENTES-CONDUCTOR.

## Pruebas de aceptación

- Un viaje pagado de un cliente referido con su conductor acredita el 40 % al juntar el mínimo.
- No paga: viaje con regalo o Saldo Divoox, viaje no real, misma persona, pasado el plazo, pasado el
  tope del mes, sin presupuesto, programa apagado, cliente sin celular confirmado.
- Un solo nivel: el referido de un referido no le da nada al primero.

Fuentes: uber.com («How referrals work», por país); iProUP («Cómo es el nuevo programa de referidos
de DiDi»); centro de ayuda de DiDi Costa Rica («Cómo referir a otro socio repartidor»).
