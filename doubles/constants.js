// 六投双打轮换赛：规则常量。
// 每队每局 6 投，两人分任一、二号位，可带替补（替补仅登记，不占投壶序）。

export const SLOT = Object.freeze({ONE: 'one', TWO: 'two'});
export const POSITION = Object.freeze({FRONT: 'front', BACK: 'back'});

// 投序：前一、后一、后二、前二、前一、后一。
// 一号投第 1、2、5、6 壶（共 4 壶），二号投第 3、4 壶（共 2 壶）。
export const THROW_ORDER = Object.freeze([
  {slot: SLOT.ONE, position: POSITION.FRONT},
  {slot: SLOT.ONE, position: POSITION.BACK},
  {slot: SLOT.TWO, position: POSITION.BACK},
  {slot: SLOT.TWO, position: POSITION.FRONT},
  {slot: SLOT.ONE, position: POSITION.FRONT},
  {slot: SLOT.ONE, position: POSITION.BACK},
]);

export const THROWS_PER_TEAM = THROW_ORDER.length;          // 6
export const TOTAL_DELIVERIES = THROWS_PER_TEAM * 2;        // 双方共 12 投
export const EARLY_FOUL_LIMIT = 2;                          // 每队前两投适用预置壶复位
export const EDGE_MOVES_PER_MATCH = 1;                      // 每队全场边区调动限一次

// 中区预置壶：前手壶（守壶）与后手壶（营壶）。
export const PRESET_FRONT = Object.freeze({x: 6, y: 18});
export const PRESET_BACK = Object.freeze({x: 10, y: 23});
export const EDGE_POSITION = Object.freeze({x: 2, y: 18});

export const EPS = 1e-8;
export const RECORDING_FORMAT = 'sixstone-doubles/1';
export const LEGACY_RECORDING_FORMAT = 'house-laststone/1';
