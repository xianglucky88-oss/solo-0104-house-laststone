import {saveJson} from './save.js';
import {encode,replay} from '../domain/replay.js';
export function downloadMatch(state) { saveJson(encode(state), state.training ? '暗标训练赛-录像.json' : '后手壶线-录像.json'); }
export async function openMatch(file) {
  if (!file || file.size > 256000) throw new Error('录像文件过大或未选择文件。');
  return replay(JSON.parse(await file.text()));
}
