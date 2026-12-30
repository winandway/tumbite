## C-RECARGA-VARIAS-CIUDADES · la caja del Gerente sirve en todas las ciudades que dirige (30 dic 2026, emergencia de Richard, caso de Guacara) — Venezuela (todo país con pago móvil)

- **Qué se rompía:** el responsable de recargas se buscaba con su panel EN esa ciudad. Un Gerente con varias ciudades tiene un solo panel y una sola caja (C-GERENTE-DOS-ZONAS): en las demás ciudades nadie podía recargar, ni encendiendo el servicio.
- **Qué se hizo (`apps/servidor/src/recargasPagoMovil.ts`):** `responsableDe` parte del cargo activo en la ciudad y usa el panel de esa persona, mirando a la ciudad del conductor. `aprobarRecarga` vende con la ciudad de la recarga, no con la que mira el panel. La bandeja dice la ciudad del conductor. El pago móvil es el mismo de siempre: el de quien atiende y, si no tiene, el del Gerente.
- **Encender sigue siendo por ciudad** (`agentes_ciudad.activo`): el arreglo solo no abre ninguna. La cantidad que puede vender sale de su única caja.
- **Cómo comprobar (vistas en ROJO con el código anterior):** `npx vitest run --coverage=false apps/servidor/src/recargasPagoMovil.test.ts`.
- **Qué NO tocar:** no crear un segundo panel ni una segunda caja para la otra ciudad; no volver a exigir que el panel esté en la ciudad; no vender con la ciudad del panel (la venta y la comisión son de la ciudad del conductor); un cargo terminado no recibe recargas.
