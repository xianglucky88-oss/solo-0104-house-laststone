// 两壶连打训练求解器：纯几何与判定原语。
// 坐标沿用领域模型：x 横向 0..12（中线 x=6），y 纵向，入场线 y=12，营垒 tee=(6,23)。

export const FIRST_CONTACT_RADIUS = 0.9;   // 首碰半径（出手壶→第一壶）
export const LATER_CONTACT_RADIUS = 1.4;   // 后续连碰半径
export const STONE_RADIUS = 0.45;          // 壶体外圆（边界 0.45 余量来自 rink.onSheet）

export function sub(a, b) { return {x: a.x - b.x, y: a.y - b.y}; }
export function add(a, b) { return {x: a.x + b.x, y: a.y + b.y}; }
export function scale(a, k) { return {x: a.x * k, y: a.y * k}; }
export function dot(a, b) { return a.x * b.x + a.y * b.y; }
export function cross(a, b) { return a.x * b.y - a.y * b.x; }
export function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
export function norm(a) { return Math.hypot(a.x, a.y); }

// 点 p 到线段 ab 的距离
export function pointSegmentDistance(p, a, b) {
  const ab = sub(b, a);
  const len2 = dot(ab, ab);
  if (len2 === 0) return dist(p, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / len2));
  return dist(p, add(a, scale(ab, t)));
}

// 线段 ab 与线段 cd 是否相交（含端点）。门端点有效，因此用闭合判定。
export function segmentsIntersect(a, b, c, d) {
  const r = sub(b, a), s = sub(d, c);
  const rxs = cross(r, s);
  const qp = sub(c, a);
  if (Math.abs(rxs) < 1e-12) {
    // 共线时检查投影重叠
    if (Math.abs(cross(qp, r)) > 1e-9) return false;
    const t0 = dot(qp, r) / dot(r, r);
    const t1 = t0 + dot(s, r) / dot(r, r);
    const lo = Math.min(t0, t1), hi = Math.max(t0, t1);
    return hi >= -1e-9 && lo <= 1 + 1e-9;
  }
  const t = cross(qp, s) / rxs;
  const u = cross(qp, r) / rxs;
  return t >= -1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9;
}

// 有向线段路径 from→to 是否沿规定方向穿过门段 gate.a→gate.b。
// 规定方向由 gate.dir（单位向量）给出：路径切向与 dir 的点积须为正。
// 门端点有效（闭合相交）；同刻过门（交点恰在接触点）由调用方按时间参数另行排除。
export function crossesGate(from, to, gate) {
  if (!segmentsIntersect(from, to, gate.a, gate.b)) return null;
  const travel = sub(to, from);
  const directed = dot(travel, gate.dir) > 1e-9;
  if (!directed) return null;
  // 求交点对应的路径参数 t（0..1），用于「同刻过门无效」判定。
  const r = travel;
  const s = sub(gate.b, gate.a);
  const rxs = cross(r, s);
  let t;
  if (Math.abs(rxs) < 1e-12) {
    // 共线：取路径上落在门段内的最早参数
    const len2 = dot(r, r);
    const t0 = dot(sub(gate.a, from), r) / len2;
    const t1 = dot(sub(gate.b, from), r) / len2;
    t = Math.max(0, Math.min(t0, t1));
  } else {
    t = cross(sub(gate.a, from), s) / rxs;
  }
  return Math.max(0, Math.min(1, t));
}

// 圆心轨迹线段是否与半径 r 的静态壶接触，返回最早接触的路径参数 t（0<t<=1），否则 null。
export function firstCircleHit(from, to, center, radius) {
  const d = sub(to, from);
  const f = sub(from, center);
  const aa = dot(d, d);
  if (aa === 0) return null;
  const bb = 2 * dot(f, d);
  const cc = dot(f, f) - radius * radius;
  const disc = bb * bb - 4 * aa * cc;
  if (disc < -1e-9) return null;
  const sq = Math.sqrt(Math.max(0, disc));
  const t1 = (-bb - sq) / (2 * aa);
  const t2 = (-bb + sq) / (2 * aa);
  const cand = [t1, t2].filter(t => t > 1e-9 && t <= 1 + 1e-9);
  if (!cand.length) return null;
  return Math.min(...cand);
}
