/** Una cuenta de servicio de mentira, con una llave hecha en el momento. */
export async function cuentaGoogle() {
  const par = (await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  const der = new Uint8Array(
    (await crypto.subtle.exportKey('pkcs8', par.privateKey)) as ArrayBuffer,
  );
  return JSON.stringify({
    client_email: 'lector@ejemplo.test',
    project_id: 'proyecto-ejemplo',
    private_key: `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der))}\n-----END PRIVATE KEY-----\n`,
  });
}
