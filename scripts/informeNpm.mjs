/** Un error de transporte de npm también puede devolver JSON válido. */
export function informeNpm(salida, codigo) {
  const r = JSON.parse(salida);
  if (
    ![0, 1].includes(codigo) ||
    !r ||
    r.error ||
    r.auditReportVersion !== 2 ||
    typeof r.vulnerabilities !== 'object' ||
    !r.vulnerabilities ||
    Array.isArray(r.vulnerabilities) ||
    !Number.isSafeInteger(r.metadata?.vulnerabilities?.total) ||
    r.metadata.vulnerabilities.total !== Object.keys(r.vulnerabilities).length ||
    (codigo === 1 && r.metadata.vulnerabilities.total === 0)
  ) {
    throw new Error('Auditoría incompleta. Comprueba el registro npm y vuelve a verificar.');
  }
  return r;
}
