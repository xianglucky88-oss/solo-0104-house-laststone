// 确定性伪随机：同一公开记录 + 同一抽样序号，给出完全相同的随机数。
// 不使用 Math.random，保证“同一公开记录须给相同动作分布、随机独立于实际盘”。
export function makeRng(seedText) {
  // FNV-1a 128 位 -> 两个 32 位状态，用 splitmix32 风格混洗。
  let h = 0x811c9dc5;
  for (let i = 0; i < seedText.length; i++) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  let a = h >>> 0;
  let b = (h ^ 0x9e3779b9) >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(b ^ (b >>> 15), 1 | b);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    b = (b + 0x9E3779B9) | 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 在权重分布上抽样，返回索引；权重自动归一化，全零退化为等权。
export function sampleWeighted(rng, weights) {
  let sum = 0;
  for (const w of weights) sum += Math.max(0, w);
  if (!(sum > 0)) {
    return Math.floor(rng() * weights.length) % weights.length;
  }
  let r = rng() * sum;
  for (let i = 0; i < weights.length; i++) {
    r -= Math.max(0, weights[i]);
    if (r <= 0) return i;
  }
  return weights.length - 1;
}
