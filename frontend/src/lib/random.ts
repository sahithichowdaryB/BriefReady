/**
 * A random hex string. Uses getRandomValues, which every browser offers on any page,
 * unlike crypto.randomUUID(), which only exists on secure (https or localhost) pages.
 */
export function randomHex(bytes = 16): string {
  const values = new Uint8Array(bytes)
  crypto.getRandomValues(values)
  return Array.from(values, (b) => b.toString(16).padStart(2, '0')).join('')
}
