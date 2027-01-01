export function normalizeLoginEmail(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 320) return null;

  const address = value.trim();
  if (address.length > 254 || !/^[\x21-\x7e]+$/u.test(address)) return null;

  const parts = address.split('@');
  const [local, domain] = parts;
  if (parts.length !== 2 || local.length > 64 ||
      !/^[a-z0-9!#$%&'*+\-/=?^_`{|}~]+(?:\.[a-z0-9!#$%&'*+\-/=?^_`{|}~]+)*$/iu.test(local)) return null;

  const labels = domain.split('.');
  if (labels.length < 2 || labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/iu.test(label))) return null;
  return address.toLowerCase();
}
