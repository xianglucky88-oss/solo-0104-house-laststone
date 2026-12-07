import assert from 'node:assert/strict';
import {solveLP} from './lp.js';

const cases = [
  ['max-<=', 4, {variables: ['x', 'y'], objective: {dir: 'max', coef: {x: 1, y: 1}},
    constraints: [{coef: {x: 1}, op: '<=', rhs: 3}, {coef: {y: 1}, op: '<=', rhs: 2},
      {coef: {x: 1, y: 1}, op: '<=', rhs: 4}]}],
  ['infeasible', null, {variables: ['x'], objective: {dir: 'max', coef: {x: 1}},
    constraints: [{coef: {x: 1}, op: '>=', rhs: 5}, {coef: {x: 1}, op: '<=', rhs: 2}]}],
  ['min->=', 20, {variables: ['a', 'b'], objective: {dir: 'min', coef: {a: 2, b: 3}},
    constraints: [{coef: {a: 1, b: 1}, op: '>=', rhs: 10}]}],
  ['free-var', -3, {variables: ['f'], free: ['f'], objective: {dir: 'min', coef: {f: 1}},
    constraints: [{coef: {f: 1}, op: '>=', rhs: -3}]}],
  ['maximin', 0.5, {variables: ['pA', 'pB', 't'], free: ['t'], objective: {dir: 'max', coef: {t: 1}},
    constraints: [
      {coef: {pA: 0.6, pB: 0.4, t: -1}, op: '>=', rhs: 0},
      {coef: {pA: 0.3, pB: 0.7, t: -1}, op: '>=', rhs: 0},
      {coef: {pA: 1, pB: 1}, op: '=', rhs: 1}]}],
  ['equality', 3, {variables: ['x', 'y'], objective: {dir: 'max', coef: {x: 1}},
    constraints: [{coef: {x: 1, y: 1}, op: '=', rhs: 5}, {coef: {x: 1}, op: '<=', rhs: 3}]}],
  ['mixed', 180, {variables: ['u', 'v'], objective: {dir: 'max', coef: {u: 3, v: 2}},
    constraints: [{coef: {u: 2, v: 1}, op: '<=', rhs: 100},
      {coef: {u: 1, v: 1}, op: '=', rhs: 80}, {coef: {u: 1}, op: '<=', rhs: 40}]}],
  ['free-maximin', -2, {variables: ['p', 't'], free: ['t'], objective: {dir: 'max', coef: {t: 1}},
    constraints: [{coef: {p: 5, t: -1}, op: '>=', rhs: 0},
      {coef: {p: -2, t: -1}, op: '>=', rhs: 0}, {coef: {p: 1}, op: '=', rhs: 1}]}],
  ['degenerate', 5, {variables: ['x', 'y'], objective: {dir: 'max', coef: {x: 1, y: 1}},
    constraints: [{coef: {x: 1, y: 1}, op: '=', rhs: 5},
      {coef: {x: 2, y: 2}, op: '=', rhs: 10}, {coef: {x: 1}, op: '<=', rhs: 5}]}],
  ['min-equality', 5, {variables: ['x', 'y'], objective: {dir: 'min', coef: {x: 1, y: 1}},
    constraints: [{coef: {x: 1, y: 1}, op: '=', rhs: 5}, {coef: {x: 1}, op: '>=', rhs: 0}]}],
  // 与用户变量同名的人工列前缀，验证不发生命名冲突。
  ['name-collision', 20, {variables: ['a', 'a1', 'r2'], objective: {dir: 'min', coef: {a: 2, a1: 3, r2: 0}},
    constraints: [{coef: {a: 1, a1: 1}, op: '>=', rhs: 10}]}],
];

for (const [name, want, prob] of cases) {
  const r = solveLP(prob);
  if (want === null) {
    assert.equal(r.status, 'infeasible', name);
  } else {
    assert.equal(r.status, 'optimal', `${name}: ${r.status}`);
    assert.ok(Math.abs(r.value - want) < 1e-7, `${name}: got ${r.value} want ${want}`);
  }
  // 概率型用例额外校验单纯形（凸集极值点）给出的解仍满足约束。
  if (r.assignment) {
    for (const con of prob.constraints) {
      const lhs = Object.entries(con.coef).reduce((s, [k, v]) => s + v * (r.assignment[k] ?? 0), 0);
      if (con.op === '<=') assert.ok(lhs <= con.rhs + 1e-7, name);
      if (con.op === '>=') assert.ok(lhs >= con.rhs - 1e-7, name);
      if (con.op === '=') assert.ok(Math.abs(lhs - con.rhs) < 1e-7, name);
    }
  }
  console.log(`通过 ${name}`);
}
