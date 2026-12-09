/**
 * The Nirmaan One ID (N1 ID): N1-XXXX-XXXC
 *  - 7 random Crockford base-32 characters + 1 check character (Luhn mod 32).
 *  - Crockford alphabet has no I, L, O, U, so 0/O and 1/I/L can't be confused when read out on a phone call.
 *  - Contains no personal information. Never reused or renumbered.
 */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const N = ALPHABET.length;

function checkChar(payload: string): string {
  // Luhn mod N: catches every single-character typo and most adjacent swaps.
  let factor = 2;
  let sum = 0;
  for (let i = payload.length - 1; i >= 0; i--) {
    const code = ALPHABET.indexOf(payload[i]);
    let addend = factor * code;
    factor = factor === 2 ? 1 : 2;
    addend = Math.floor(addend / N) + (addend % N);
    sum += addend;
  }
  return ALPHABET[(N - (sum % N)) % N];
}

export function newN1Id(rand: () => number = Math.random): string {
  let payload = "";
  for (let i = 0; i < 7; i++) payload += ALPHABET[Math.floor(rand() * N)];
  const full = payload + checkChar(payload);
  return `N1-${full.slice(0, 4)}-${full.slice(4)}`;
}

/** Accepts sloppy input ("n1 7k3f 9q2m", "N17K3F9Q2M", "N1-7K3F-9Q2O") and returns the canonical form or null. */
export function parseN1Id(input: string): string | null {
  let s = input.toUpperCase().replace(/[\s\-_.]/g, "");
  if (s.startsWith("N1")) s = s.slice(2);
  s = s.replace(/O/g, "0").replace(/[IL]/g, "1");
  if (!/^[0-9A-HJKMNP-TV-Z]{8}$/.test(s)) return null;
  const payload = s.slice(0, 7);
  if (checkChar(payload) !== s[7]) return null;
  return `N1-${s.slice(0, 4)}-${s.slice(4)}`;
}

export function looksLikeN1Id(input: string): boolean {
  return /^\s*n1[\s\-]?[0-9a-z]{4}[\s\-]?[0-9a-z]{4}\s*$/i.test(input);
}
