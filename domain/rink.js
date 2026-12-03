export const limits = Object.freeze({width: 12, length: 32, teeX: 6, teeY: 23, rings: [1.2, 2.4, 3.6, 4.8]});
export function onSheet({x, y}) { return x >= 0.45 && x <= 11.55 && y >= 12 && y <= 31.55; }
