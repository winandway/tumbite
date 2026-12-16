// C-VERIFY-PANTALLAS-EN-TRENES (16 dic 2026, sesión DevEx por orden de Gerencia: «el cuello ahora son las
// máquinas»). GitHub da 40 trabajos a la vez a esta cuenta. El 16 dic el verify de un tren esperó en la
// fila hasta 19 minutos detrás de ramas sueltas: las ramas sueltas gastaron 11.036 minutos de máquina,
// el 70 % del día, y 4.300 de ellos en las pruebas de pantalla (recorrido y candado visual), que el tren
// vuelve a correr igual antes de main.
// La regla: el verify COMPLETO (compuerta + candado visual + recorrido) corre en main, en los trenes
// («fase-tren-*») y en las candidatas de la cola («cola/*»). Una rama suelta corre la compuerta entera
// (tipos, reglas, TODAS las pruebas, compilar, auditoría, secretos) y su veredicto se llama «verify-rama»,
// no «verify-listo»: la protección de main nunca acepta una versión verificada a medias.
// La misma regla está escrita en verify.yml (sus «if» y el nombre del veredicto); la prueba lo compara.

/** ¿Esta rama corre el verify completo? Pura. */
export function esRamaCompleta(rama) {
  const r = String(rama ?? '').replace(/^refs\/heads\//, '');
  return r === 'main' || r.startsWith('fase-tren-') || r.startsWith('cola/');
}
