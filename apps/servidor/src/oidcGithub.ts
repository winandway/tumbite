/**
 * C-PAGINA-ESTADO: la publicación de la plataforma (GitHub Actions) abre su aviso de mantenimiento
 * corto firmando con su token OIDC: no hace falta ningún secreto compartido. Se comprueba la firma
 * con las llaves públicas de GitHub y que venga del repositorio y de la rama `main`.
 * Documentación: https://docs.github.com/actions/security-for-github-actions/security-hardening-your-deployments/about-security-hardening-with-openid-connect
 */
export const EMISOR_OIDC_GITHUB = 'https://token.actions.githubusercontent.com';
export const AUDIENCIA_ESTADO = 'divoox-estado';
export const REPOSITORIO_DIVOOX = 'winandway/tumbite';

type Jwk = JsonWebKey & { kid?: string };
type TraerLlaves = () => Promise<Jwk[]>;

let llavesGuardadas: { hasta: number; llaves: Jwk[] } | null = null;
let traerLlaves: TraerLlaves = async () => {
  const r = await fetch(`${EMISOR_OIDC_GITHUB}/.well-known/jwks`);
  if (!r.ok) throw new Error(`llaves OIDC: ${r.status}`);
  return ((await r.json()) as { keys: Jwk[] }).keys;
};

/** Para las pruebas: llaves propias en vez de las de GitHub. */
export function usarLlavesOidc(f: TraerLlaves) {
  traerLlaves = f;
  llavesGuardadas = null;
}

const deBase64Url = (s: string) => {
  const b = atob(
    s
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(s.length / 4) * 4, '='),
  );
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

/** Los datos del token si es válido y viene de la rama main del repositorio; si no, null. */
export async function verificarOidcGithub(
  token: string,
  ahora = Date.now(),
): Promise<Record<string, unknown> | null> {
  const partes = token.split('.');
  if (partes.length !== 3) return null;
  const [h, p, f] = partes as [string, string, string];
  let cabecera: { alg?: string; kid?: string };
  let datos: Record<string, unknown>;
  try {
    cabecera = JSON.parse(new TextDecoder().decode(deBase64Url(h))) as typeof cabecera;
    datos = JSON.parse(new TextDecoder().decode(deBase64Url(p))) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (cabecera.alg !== 'RS256' || !cabecera.kid) return null;
  if (!llavesGuardadas || llavesGuardadas.hasta < ahora)
    llavesGuardadas = { hasta: ahora + 3_600_000, llaves: await traerLlaves() };
  const jwk = llavesGuardadas.llaves.find((k) => k.kid === cabecera.kid);
  if (!jwk) return null;
  const llave = await crypto.subtle.importKey(
    'jwk',
    { kty: jwk.kty, n: jwk.n, e: jwk.e },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const firmaOk = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    llave,
    deBase64Url(f),
    new TextEncoder().encode(`${h}.${p}`),
  );
  if (!firmaOk) return null;
  const segundos = Math.floor(ahora / 1000);
  const aud = datos.aud;
  const audOk = Array.isArray(aud) ? aud.includes(AUDIENCIA_ESTADO) : aud === AUDIENCIA_ESTADO;
  if (
    datos.iss !== EMISOR_OIDC_GITHUB ||
    !audOk ||
    typeof datos.exp !== 'number' ||
    datos.exp < segundos - 30 ||
    (typeof datos.nbf === 'number' && datos.nbf > segundos + 30) ||
    datos.repository !== REPOSITORIO_DIVOOX ||
    datos.ref !== 'refs/heads/main'
  )
    return null;
  return datos;
}
