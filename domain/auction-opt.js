export const trainingTeams = Object.freeze(['amber', 'teal']);

export function optimizeHammers(bids, caps, quotas) {
  if (!Array.isArray(bids) || bids.length !== trainingTeams.length || !Array.isArray(bids[0])) throw new Error('报价结构无效。');
  const endCount = bids[0].length;
  if (bids.some(row => !Array.isArray(row) || row.length !== endCount)) throw new Error('每队报价必须覆盖相同局数。');
  if (quotas.amber + quotas.teal !== endCount) throw new Error('两套后手总配额之和必须等于训练局数。');
  const empty = {value: 0, choice: null, previous: null};
  let layer = new Map([['0:0', empty]]);
  for (let end = 0; end < endCount; end += 1) {
    const next = new Map();
    for (const [key, current] of layer) {
      const [amberCount, tealCount] = key.split(':').map(Number);
      for (let teamIndex = 0; teamIndex < trainingTeams.length; teamIndex += 1) {
        const team = trainingTeams[teamIndex];
        const usedAmber = amberCount + Number(team === 'amber');
        const usedTeal = tealCount + Number(team === 'teal');
        if (usedAmber > quotas.amber || usedTeal > quotas.teal) continue;
        const bid = bids[teamIndex][end];
        if (bid === null) continue;
        if (bid > caps[team][end]) throw new Error('报价超过本队后手上限。');
        const nextKey = `${usedAmber}:${usedTeal}`;
        const candidate = {value: current.value + bid, choice: {team, bid, end}, previous: current};
        const existing = next.get(nextKey);
        if (!existing || candidate.value > existing.value) next.set(nextKey, candidate);
      }
    }
    layer = next;
  }
  const best = layer.get(`${quotas.amber}:${quotas.teal}`);
  if (!best || best.value < 0) throw new Error('不存在满足两套配额的整场后手安排，需要重新报价。');
  const assignment = Array(endCount).fill(null);
  const winningBids = Array(endCount).fill(null);
  let node = best;
  while (node.choice) {
    assignment[node.choice.end] = node.choice.team;
    winningBids[node.choice.end] = node.choice.bid;
    node = node.previous;
  }
  assignment.winningBids = winningBids;
  assignment.total = best.value;
  return assignment;
}

export function isOptimalAssignment(assignment, bids, caps, quotas) {
  let expected;
  try {
    expected = optimizeHammers(bids, caps, quotas);
  } catch {
    return false;
  }
  return Array.isArray(assignment) && assignment.length === expected.length
    && assignment.every((team, end) => team === expected[end])
    && assignment.total === expected.total
    && assignment.winningBids?.every((bid, end) => bid === expected.winningBids[end]);
}
