#!/usr/bin/env node
// 两壶连打安全瞄点签发 CLI：
//   node solver/cli.mjs orders/example-order.json
// 可在带内/带外实投复验；无解时以非零状态退出且不推荐瞄点。
import {readFileSync} from 'node:fs';
import {solve} from './solve.js';
import {evaluatePlan} from './validate.js';

const file = process.argv[2];
if (!file) {
  console.error('用法: node solver/cli.mjs <工单.json> [--verify <aimX> <weight>]');
  process.exit(2);
}
const order = JSON.parse(readFileSync(file, 'utf8'));

// 实投复验模式：对指定瞄点从初盘重放，输出过门、首碰、犯规与留营裁决，拒绝篡改判分。
const verifyIdx = process.argv.indexOf('--verify');
if (verifyIdx !== -1) {
  const aimX = Number(process.argv[verifyIdx + 1]);
  const weight = Number(process.argv[verifyIdx + 2]);
  const plan = {deliveries: order.deliveryTemplate.map(d => ({...d, aimX, weight}))};
  const result = evaluatePlan(order, plan);
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.ok ? 0 : 1);
}

const result = solve(order);
if (!result.solvable) {
  console.log(JSON.stringify({solvable: false, reason: result.reason}, null, 2));
  process.exit(1);
}
console.log(JSON.stringify(result, null, 2));
