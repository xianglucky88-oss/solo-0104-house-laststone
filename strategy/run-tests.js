// 策略引擎测试入口：依次运行全部 *​.test.js。
import {readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';
import {spawnSync} from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const files = readdirSync(here).filter(f => f.endsWith('.test.js')).sort();
let failed = 0;
for (const f of files) {
  console.log(`\n=== ${f} ===`);
  const r = spawnSync(process.execPath, [join(here, f)], {stdio: 'inherit'});
  if (r.status !== 0) failed++;
}
if (failed) {
  console.error(`\n${failed} 个测试文件失败。`);
  process.exit(1);
}
console.log('\n全部策略测试通过。');
