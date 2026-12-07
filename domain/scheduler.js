import {readEntries, qualify} from './qualification.js';
import {arrange} from './bracket.js';

// 顶层入口：读报名表、裁决资格赛录像，再排出淘汰赛首轮整轮安排。
// teamRows：报名记录（id/number、color、name）。
// replayRows：资格赛录像（pair/matchup 两个报名号、openingHammer、house-laststone/1 录像）。
// replayOf(highId, lowId)：淘汰赛某场用以重开的普通录像；缺省回退到任意资格赛录像。
// 任一队色或实投冲突、或整轮无解时抛错停排（不开赛）。
export function schedule(teamRows, replayRows, replayOf) {
  const entries = readEntries(teamRows);
  const {standings, meetings, matchups} = qualify(entries, replayRows);
  const fallback = replayRows[0]?.replay ?? replayRows[0];
  const resolveReplay = replayOf ?? ((highId, lowId) => {
    const hit = replayRows.find(item => {
      const pair = item.pair ?? item.matchup;
      return Array.isArray(pair) && ((pair[0] === highId && pair[1] === lowId)
        || (pair[0] === lowId && pair[1] === highId));
    });
    return hit?.replay ?? hit ?? fallback;
  });
  const bracket = arrange(standings, meetings, resolveReplay);
  return {entries, standings, meetings, matchups, ...bracket};
}
