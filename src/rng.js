// xoshiro128**, seeded through splitmix32 so any integer seed gives a valid state.
export function makeRng(seed) {
  let s = seed >>> 0;
  const splitmix = () => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
    return (z ^ (z >>> 15)) >>> 0;
  };
  let a = splitmix(), b = splitmix(), c = splitmix(), d = splitmix();
  const rotl = (x, k) => (x << k) | (x >>> (32 - k));

  function nextU32() {
    const result = Math.imul(rotl(Math.imul(b, 5), 7), 9) >>> 0;
    const t = b << 9;
    c ^= a; d ^= b; b ^= c; a ^= d;
    c ^= t;
    d = rotl(d, 11);
    return result;
  }

  // Uniform integer in [0, n), rejection sampling so there is no modulo bias.
  function int(n) {
    const limit = 4294967296 - (4294967296 % n);
    let x;
    do { x = nextU32(); } while (x >= limit);
    return x % n;
  }

  function float() { return nextU32() / 4294967296; }

  return { nextU32, int, float };
}
