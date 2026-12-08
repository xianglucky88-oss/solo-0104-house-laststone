import {limits} from '../domain/rink.js';
export function drawBoard(canvas, stones, counted, proposed) {
  const context = canvas.getContext('2d');
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.save();
  context.scale(canvas.width / limits.width, canvas.height / limits.length);
  const ring = (x,y,r,fill) => { context.beginPath(); context.arc(x,y,r,0,Math.PI*2); context.fillStyle=fill; context.fill(); };
  context.fillStyle = '#dae9e6'; context.fillRect(0,0,12,32);
  for (let i=3; i>=0; i--) ring(6,23,limits.rings[i],['#f6f4e8','#527f88','#fcf9f1','#9e593c'][i]);
  context.fillStyle = '#597070'; context.fillRect(0,12,12,0.08); context.fillRect(5.97,0,0.06,32);
  if (proposed) ring(proposed.x, proposed.y, 0.62, '#52686b66');
  for (const s of stones) {
    if (counted.includes(s.id)) ring(s.x,s.y,0.65,'#142b30');
    ring(s.x,s.y,0.46,s.team === 'amber' ? '#cc781d' : '#15675c');
    ring(s.x,s.y,0.16,'#f6e7c0');
    context.fillStyle = '#f6f4e8';
    context.font = '0.42px system-ui';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(s.stone ?? '', s.x, s.y);
  }
  context.restore();
}
