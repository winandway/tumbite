/**
 * C-BORRAR-SIN-CARRERA (2 dic 2026, Gerencia: prueba inestable de Merchant en inglés) — todos los
 * países y las tres apps. Al borrar la cuenta, el servidor anula la sesión. Si en ese instante la app
 * tenía otra consulta en el aire (la campana, los pedidos), esa consulta volvía con «sesión
 * terminada» y la app cerraba todo: la persona veía «Tu sesión terminó» en vez de «Tu cuenta quedó
 * borrada». Mientras se borra la cuenta (y después, hasta tocar «Entendido»), un «sesión terminada»
 * de esa misma llave NO cierra la sesión: es la consecuencia esperada del borrado.
 */
export function cierraPorSesionTerminada(p: {
  llaveVencida: string | null;
  token: string | null;
  borrandoCuenta: boolean;
}): boolean {
  return Boolean(p.llaveVencida) && p.llaveVencida === p.token && !p.borrandoCuenta;
}
