'use strict';
(function(root){
  function distance(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}
  function hit(target,points,radius){return points.some(p=>p&&distance(target,p)<radius)}
  function position(points,index){const p=points[index];return p&&p.visibility>=0.55?{x:1-p.x,y:p.y}:null}
  function markers(points){return {hands:[position(points,15),position(points,16)].filter(Boolean),body:position(points,0)}}
  if(typeof module!=='undefined'&&module.exports)module.exports={distance,hit,markers};else root.motionEngine={distance,hit,markers};
})(typeof window==='undefined'?globalThis:window);
