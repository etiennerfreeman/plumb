import * as G from '../src/drawings/geom.js';
const rect = [G.P(6,6),G.P(474,6),G.P(474,354),G.P(6,354)];
const circ = G.tess({k:'a',c:G.P(240,180),r:48,a0:0,sw:G.TAU}, 4*Math.PI/180).slice(0,-1);
const g = G.hatchGeom({ loops:[rect, circ], pat:'lines', sc:1, ang:0 }, 48);
const keys = new Map(); let dup=0; let lens=[];
for (const [a,b] of g.segs) { const k=[a.x,a.y,b.x,b.y].map(v=>v.toFixed(2)).join(); if (keys.has(k)) dup++; keys.set(k,1); lens.push(G.dist(a,b)); }
console.log(g.segs.length, 'dup', dup);
// segments outside the rect?
console.log('outside', g.segs.filter(([a,b]) => [a,b].some(p=>p.x<5.9||p.x>474.1||p.y<5.9||p.y>354.1)).length);
// check parity of lines: midpoint of each segment should be inside region
const ins = (q) => { let i=false; for (const l of [rect,circ]) if (G.polyContains(l,q)) i=!i; return i; };
console.log('bad mids', g.segs.filter(([a,b]) => !ins(G.lerp(a,b,.5))).length);
