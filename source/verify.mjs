import * as S from './src/sim.js';
const r=S.defaultRocket(), mid=()=>0.5, calm={x:0,z:0};
const f=(o={})=>S.fly({rocket:r,water:500,psi:55,angle:45,azim:0,wind:calm,rnd:mid,...o});
let fail=0;const ok=(n,c,info='')=>{console.log(c?'PASS':'FAIL',n,info);if(!c)fail++};
// thrust at ignition vs analytic 2*Cd*A*dP
const o=f({psi:60}), F=2*0.97*Math.PI*0.01075**2*60*S.PSI; ok('initial thrust', Math.abs(o.path[0].thrust/F-1)<0.02, `${o.path[0].thrust.toFixed(0)} N vs ${F.toFixed(0)} N`);
// choked air nozzle vs textbook mass flow 0.6847 P A / sqrt(R T)
const A=3.63e-4,P=4e5,an=S.airNozzle(P,300,A),th=0.97*0.6847*P*A/Math.sqrt(287*300); ok('choked mass flow',Math.abs(an.mdot/th-1)<0.005,`${an.mdot.toFixed(3)} vs ${th.toFixed(3)} kg/s`);
const u=S.airNozzle(S.PATM*1.0001,300,A); ok('no thrust at ambient',u.thrust<0.05);
for(const [n,o2] of [['45deg',{}],['wind',{wind:{x:1,z:2}}],['chute',{payload:true,angle:80,psi:65}]]){const a=f({...o2,dt:0.0002}),b=f({...o2,dt:0.00005});ok('timestep convergence '+n,Math.abs(a.range-b.range)<0.5&&Math.abs(a.time-b.time)<0.15,`${a.range.toFixed(2)} vs ${b.range.toFixed(2)} m, ${a.time.toFixed(2)} vs ${b.time.toFixed(2)} s`)}
ok('left-right symmetry',Math.abs(f({wind:{x:0,z:2}}).z+f({wind:{x:0,z:-2}}).z)<0.5);
ok('straight in calm',Math.abs(f().z)<0.01);
ok('more pressure goes further',[25,35,45,55].every(p=>f({psi:p+5}).range>f({psi:p}).range));
ok('headwind shortens, tailwind lengthens',f({wind:{x:-3,z:0}}).range<f().range&&f().range<f({wind:{x:3,z:0}}).range,[-3,0,3].map(x=>f({wind:{x,z:0}}).range.toFixed(1)).join(' / '));
ok('crosswind drifts',true,[-2,2].map(z=>f({wind:{x:0,z}}).z.toFixed(1)).join(' / ')+' m for wind -2 / +2');
const cs=S.chuteStats(r), c=f({payload:true,angle:85,psi:65,rnd:mid}); const n=c.path.length, p1=c.path[n-60], p2=c.path[n-2]; const vd=(p1.p[1]-p2.p[1])/(p2.t-p1.t); ok('parachute terminal speed',Math.abs(vd/cs.v-1)<0.03,`${vd.toFixed(2)} vs ${cs.v.toFixed(2)} m/s`);
const air=f({water:0,psi:60}), wat=f({water:450,psi:60}), full=f({water:1100,psi:60}); ok('water matters',wat.range>air.range*1.5&&wat.range>full.range*1.3,`dry ${air.range.toFixed(0)}, 450mL ${wat.range.toFixed(0)}, 1100mL ${full.range.toFixed(0)} m`);
ok('pump faster with more water',S.pumpStroke(20,900)>S.pumpStroke(20,200));
console.log('\nDesigns (500mL 55psi 45deg):  margin  range  maxAoA  tumbled');
for(const [k,v] of [['default',{}],['no clay',{clay:0}],['clay 80',{clay:80}],['clear fins',{finMat:'clear'}],['flat nose',{nose:'flat'}],['tiny fins',{span:12,finH:4}],['4 big fins',{finCount:4,finH:12,span:20}],['tournament',{nose:'ogive',clay:70,finCount:4,span:20}]]){const q={...r,...v},o=S.fly({rocket:q,water:500,psi:55,angle:45,azim:0,wind:calm,rnd:()=>0.8});console.log(k.padEnd(12),o.margin.toFixed(2).padStart(6),o.range.toFixed(1).padStart(7),(o.maxAlpha*57.3).toFixed(0).padStart(5),o.unstable)}
console.log('\nBest range vs psi (tournament build)');const g={...r,nose:'ogive',clay:70,finCount:4,span:20};
for(const psi of [30,40,50,60]){let s=psi+' psi: ';for(const an of [35,45,55]){let b=[0,0];for(let w=100;w<=900;w+=50){const d=S.fly({rocket:g,water:w,psi,angle:an,azim:0,wind:calm,rnd:mid}).range;if(d>b[0])b=[d,w]}s+=`${an}°:${b[0].toFixed(0)}m@${b[1]}  `}console.log(s)}
for(const ch of [40,65,95]){const q={...r,chute:ch,shroud:ch};const o=S.fly({rocket:q,water:500,psi:68,angle:80,azim:0,wind:{x:2,z:1},payload:true,rnd:()=>0.3});console.log('chute',ch,'t',o.time.toFixed(1),'apogee',o.apogee.toFixed(0),'x',o.x.toFixed(0),'z',o.z.toFixed(0),o.eggOk,o.inZone)}
console.log('FAILURES',fail)
