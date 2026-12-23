import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_ROOT = process.env.TB_DATA_DIR || __dirname;
export const CERTS_DIR = path.join(DATA_ROOT, 'certs');
export const CA_KEY_PATH = path.join(CERTS_DIR, 'tacticalboard-ca.key');
export const CA_CERT_PATH = path.join(CERTS_DIR, 'tacticalboard-ca.crt');
export const SERVER_KEY_PATH = path.join(CERTS_DIR, 'server.key');
export const SERVER_CSR_PATH = path.join(CERTS_DIR, 'server.csr');
export const SERVER_CERT_PATH = path.join(CERTS_DIR, 'server.crt');
export const OPENSSL_CONF_PATH = path.join(CERTS_DIR, 'server-san.cnf');
export const IPS_META_PATH = path.join(CERTS_DIR, 'ips.json');

function findOpenSSL() {
  const candidates = [
    'C:\\Program Files\\Git\\usr\\bin\\openssl.exe',
    'C:\\Program Files\\Git\\mingw64\\bin\\openssl.exe',
    'C:\\Program Files (x86)\\Git\\usr\\bin\\openssl.exe',
    'openssl',
  ];
  for (const bin of candidates) {
    if (bin === 'openssl' || fs.existsSync(bin)) {
      try {
        execFileSync(bin, ['version'], { stdio: 'ignore' });
        return bin;
      } catch {
        // try next
      }
    }
  }
  return null;
}

export function ensureHttpsCredentials(ipAddresses = [], dnsNames = []) {
  if (!fs.existsSync(CERTS_DIR)) {
    fs.mkdirSync(CERTS_DIR, { recursive: true });
  }

  const normalizedIps = [...new Set(['127.0.0.1', ...ipAddresses.filter(Boolean)])].sort();
  const normalizedDns = [...new Set(['localhost', 'tacticalboard.local', ...dnsNames.filter(Boolean)])].sort();
  const metaKey = { ips: normalizedIps, dns: normalizedDns };
  const prevMeta = fs.existsSync(IPS_META_PATH)
    ? JSON.parse(fs.readFileSync(IPS_META_PATH, 'utf-8'))
    : null;

  const needsServerRegen =
    !fs.existsSync(SERVER_KEY_PATH) ||
    !fs.existsSync(SERVER_CERT_PATH) ||
    JSON.stringify(prevMeta) !== JSON.stringify(metaKey);

  const needsCa = !fs.existsSync(CA_KEY_PATH) || !fs.existsSync(CA_CERT_PATH);

  if (needsCa || needsServerRegen) {
    const openssl = findOpenSSL();
    if (!openssl) {
      console.warn('[HTTPS] OpenSSL não encontrado — servidor HTTPS desabilitado.');
      return null;
    }

    // 1. Create Local Root CA once (10 years) with proper CA:TRUE extension for iOS/Android
    if (needsCa) {
      console.log('[HTTPS] Gerando Autoridade Certificadora local (TacticalBoard CA)...');
      const caConfPath = path.join(CERTS_DIR, 'ca.cnf');
      fs.writeFileSync(
        caConfPath,
        `[req]
distinguished_name = dn
prompt = no
x509_extensions = v3_ca

[dn]
CN = TacticalBoard Broadcast Local CA
O = TacticalBoard
C = BR

[v3_ca]
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid:always,issuer
basicConstraints = critical, CA:true
keyUsage = critical, digitalSignature, cRLSign, keyCertSign
`,
        'utf-8'
      );
      execFileSync(
        openssl,
        [
          'req', '-x509', '-new', '-nodes',
          '-newkey', 'rsa:2048',
          '-keyout', CA_KEY_PATH,
          '-sha256', '-days', '3650',
          '-out', CA_CERT_PATH,
          '-config', caConfPath,
        ],
        { stdio: 'pipe' }
      );
    }

    // 2. Write OpenSSL config with ALL local IPs + hostnames (incl. Tailscale MagicDNS) in SAN
    const altNames = [
      ...normalizedDns.map((d, idx) => `DNS.${idx + 1} = ${d}`),
      ...normalizedIps.map((ip, idx) => `IP.${idx + 1} = ${ip}`),
    ].join('\n');

    const confContent = `[req]
default_bits = 2048
prompt = no
default_md = sha256
req_extensions = req_ext
distinguished_name = dn

[dn]
CN = TacticalBoard Broadcast

[req_ext]
subjectAltName = @alt_names

[v3_ext]
authorityKeyIdentifier=keyid,issuer
basicConstraints=CA:FALSE
keyUsage = digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
subjectAltName = @alt_names

[alt_names]
${altNames}
`;
    fs.writeFileSync(OPENSSL_CONF_PATH, confContent, 'utf-8');

    console.log(`[HTTPS] Gerando certificado SSL para IPs: ${normalizedIps.join(', ')}`);
    execFileSync(
      openssl,
      [
        'req', '-new', '-nodes',
        '-newkey', 'rsa:2048',
        '-keyout', SERVER_KEY_PATH,
        '-out', SERVER_CSR_PATH,
        '-config', OPENSSL_CONF_PATH,
      ],
      { stdio: 'pipe' }
    );

    execFileSync(
      openssl,
      [
        'x509', '-req',
        '-in', SERVER_CSR_PATH,
        '-CA', CA_CERT_PATH,
        '-CAkey', CA_KEY_PATH,
        '-CAcreateserial',
        '-out', SERVER_CERT_PATH,
        '-days', '825',
        '-sha256',
        '-extfile', OPENSSL_CONF_PATH,
        '-extensions', 'v3_ext',
      ],
      { stdio: 'pipe' }
    );

    fs.writeFileSync(IPS_META_PATH, JSON.stringify(metaKey, null, 2), 'utf-8');
  }

  return {
    key: fs.readFileSync(SERVER_KEY_PATH),
    cert: fs.readFileSync(SERVER_CERT_PATH),
    caPath: CA_CERT_PATH,
    ips: normalizedIps,
    dns: normalizedDns,
  };
}
