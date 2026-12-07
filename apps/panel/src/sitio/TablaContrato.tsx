/**
 * C-CONTRATO-FIRMA (6 dic 2026): una tabla del contrato (los ejemplos de ganancia). La primera fila es
 * el encabezado. La comparten la página de firma y la sección de contratos del panel.
 */
export function TablaContrato({ filas }: { filas: string[][] }) {
  const [cabeza = [], ...cuerpo] = filas;
  return (
    <div className="contrato-tabla">
      <table>
        <thead>
          <tr>
            {cabeza.map((c, i) => (
              <th key={i} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cuerpo.map((fila, i) => (
            <tr key={i}>
              {fila.map((c, j) =>
                j === 0 ? (
                  <th key={j} scope="row">
                    {c}
                  </th>
                ) : (
                  <td key={j}>{c}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
