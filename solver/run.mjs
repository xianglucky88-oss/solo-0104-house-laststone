import {readFileSync} from 'node:fs';
import {solve} from './solve.js';

const order = JSON.parse(readFileSync(new URL('../orders/example-order.json', import.meta.url)));
const result = solve(order);
console.log(JSON.stringify(result, null, 2));
