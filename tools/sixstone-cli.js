#!/usr/bin/env node
// 六投双打轮换赛命令行：
//   node tools/sixstone-cli.js plan   赛单.json
//   node tools/sixstone-cli.js verify 录像.json
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {planSchedule} from '../doubles/schedule.js';
import {matchSpec, teamSpec, player, NoFeasibleLineupError} from '../doubles/model.js';
import {verifyRecording, ReplayError} from '../doubles/replay.js';

function load(path) {
  return JSON.parse(readFileSync(resolve(path), 'utf8'));
}

function buildTeam(data) {
  return teamSpec({
    id: data.id,
    name: data.name ?? data.id,
    players: data.players.map(p => player({
      id: p.id,
      name: p.name ?? p.id,
      eligible: p.eligible,
      range: p.range ?? null,
    })),
    availability: data.availability ?? null,
    forbiddenPairs: data.forbiddenPairs ?? [],
  });
}

function planCommand(file) {
  const data = load(file);
  const teams = data.teams.map(buildTeam);
  const spec = matchSpec({
    teams,
    ends: data.ends,
    initialHammer: data.initialHammer,
    availability: data.availability ?? null,
  });
  const schedules = {};
  for (const team of teams) {
    try {
      schedules[team.id] = planSchedule(team, spec.ends, {
        availability: spec.availability?.[team.id] ?? null,
      }).lineups;
    } catch (error) {
      if (error instanceof NoFeasibleLineupError) {
        console.error(`无解不开投：${error.message}`);
        process.exit(2);
      }
      throw error;
    }
  }
  console.log(JSON.stringify({ends: spec.ends, initialHammer: spec.initialHammer, schedules}, null, 2));
}

function verifyCommand(file) {
  const data = load(file);
  try {
    const report = verifyRecording(data);
    console.log(JSON.stringify(report, null, 2));
    console.log('复验通过。');
  } catch (error) {
    if (error instanceof ReplayError) {
      console.error(`录像拒绝：${error.message}`);
      if (error.details) console.error(JSON.stringify(error.details, null, 2));
      process.exit(3);
    }
    throw error;
  }
}

const [command, file] = process.argv.slice(2);
if (command === 'plan' && file) planCommand(file);
else if (command === 'verify' && file) verifyCommand(file);
else {
  console.error('用法：node tools/sixstone-cli.js plan 赛单.json | verify 录像.json');
  process.exit(1);
}
