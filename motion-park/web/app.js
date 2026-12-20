'use strict';
const $=id=>document.getElementById(id), video=$('camera'), canvas=$('game'), ctx=canvas.getContext('2d');
const games={catch:{name:'ستاره‌چین 🌟',hint:'دستت را به ستاره برسان.',icon:'🌟'},goal:{name:'دروازه‌بان ⚽',hint:'با دست توپ‌ها را بگیر.',icon:'⚽'},dodge:{name:'فرار فضایی 🚀',hint:'با حرکت بدن از شهاب دور شو.',icon:'☄️'}};
let stream=null,pose=null,active=false,starting=false,raf=0,started=0,score=0,current='',target=null,lastMove=0,inference=false,markers={hands:[],body:null},generation=0;
function show(id){for(const x of ['menu','play','result'])$(x).hidden=x!==id}
function spawn(){return {x:.12+Math.random()*.76,y:.13+Math.random()*.65,at:performance.now()}}
async function stop(){active=false;starting=false;generation++;cancelAnimationFrame(raf);if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}video.srcObject=null;const old=pose;pose=null;if(old)try{await old.close()}catch(_){} }
async function begin(game){
  if(starting||active)return;
  await stop();starting=true;current=game;score=0;target=spawn();markers={hands:[],body:null};$('error').textContent='';$('name').textContent=games[game].name;$('instruction').textContent=games[game].hint;$('tracking').textContent='در حال آماده‌سازی دوربین…';show('play');const id=++generation;
  try{
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw Error('camera');
    const camera=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false});
    if(id!==generation){camera.getTracks().forEach(t=>t.stop());return}stream=camera;video.srcObject=stream;await video.play();$('tracking').textContent='در حال آماده‌سازی تشخیص حرکت…';
    const detector=new Pose({locateFile:file=>'pose/'+file});pose=detector;detector.setOptions({modelComplexity:0,smoothLandmarks:true,minDetectionConfidence:.55,minTrackingConfidence:.55});
    detector.onResults(result=>{if(id===generation)markers=motionEngine.markers(result.poseLandmarks||[])});
    await detector.initialize();if(id!==generation)return;starting=false;active=true;started=performance.now();lastMove=started;raf=requestAnimationFrame(frame);
  }catch(e){if(id!==generation)return;await stop();show('menu');
    $('error').textContent=e.name==='NotAllowedError'?'اجازهٔ دوربین داده نشد. در تنظیمات گوشی، دسترسی دوربین این برنامه را فعال کنید.':e.name==='NotFoundError'?'دوربین جلو پیدا نشد.':'دوربین یا تشخیص حرکت آماده نشد. برنامه را ببندید و دوباره امتحان کنید.';console.error(e)}
}
async function detect(id){if(inference||!pose||video.readyState<2)return;inference=true;try{await pose.send({image:video})}catch(e){if(id===generation){await stop();show('menu');$('error').textContent='تشخیص حرکت متوقف شد؛ دوباره تلاش کنید.'}}finally{inference=false}}
function frame(now){if(!active)return;const id=generation;const left=Math.max(0,30-Math.floor((now-started)/1000));$('time').textContent=left+' ثانیه';$('score').textContent=score+' امتیاز';
 const w=canvas.width=canvas.clientWidth*devicePixelRatio,h=canvas.height=canvas.clientHeight*devicePixelRatio;
 // Video uses object-fit:cover; map normalized pose points through the same crop.
 const scale=Math.max(w/video.videoWidth,h/video.videoHeight),dw=video.videoWidth*scale,dh=video.videoHeight*scale,ox=(w-dw)/2,oy=(h-dh)/2;
 const map=p=>({x:(ox+p.x*dw)/w,y:(oy+p.y*dh)/h});const hands=markers.hands.map(map),body=markers.body&&map(markers.body);
 $('tracking').textContent=body?'':'نیم‌تنه و دست‌ها را در تصویر نگه دار';
 ctx.font=Math.round(w*.10)+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(games[current].icon,target.x*w,target.y*h);
 for(const p of hands){ctx.beginPath();ctx.arc(p.x*w,p.y*h,w*.035,0,Math.PI*2);ctx.fillStyle='#60ffdf';ctx.fill()}
 if(body){const hit=motionEngine.hit(target,current==='dodge'?[body]:hands,.13);if(current==='dodge'){if(hit){score=Math.max(0,score-1);target=spawn();lastMove=now}else if(now-lastMove>1600){score++;target=spawn();lastMove=now}}else if(hit){score++;target=spawn();lastMove=now}else if(now-lastMove>4000){target=spawn();lastMove=now}}
 if(left<=0){finish();return}if(!inference)detect(id);raf=requestAnimationFrame(frame)
}
async function finish(){const finished=current,finalScore=score;await stop();$('resultText').textContent='امتیاز تو: '+finalScore;let best=finalScore;try{const key='motion-best-'+finished;best=Math.max(Number(localStorage.getItem(key))||0,finalScore);localStorage.setItem(key,best)}catch(_){}$('best').textContent='بهترین امتیاز روی این گوشی: '+best;show('result')}
document.querySelectorAll('[data-game]').forEach(button=>button.addEventListener('click',()=>begin(button.dataset.game)));$('back').onclick=async()=>{await stop();show('menu')};$('again').onclick=()=>begin(current);$('menuButton').onclick=()=>show('menu');document.addEventListener('visibilitychange',()=>{if(document.hidden&&active){stop();show('menu');$('error').textContent='بازی متوقف شد؛ برای ادامه دوباره شروع کن.'}});
