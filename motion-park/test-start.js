'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = __dirname;
const native = fs.readFileSync(path.join(root, 'android/app/src/main/java/ir/navid/motionpark/MainActivity.java'), 'utf8');
assert.match(native, /if \(web != null && pending == null\) \{ web\.loadUrl\(HOME\); web\.onPause\(\); \}/, 'permission prompt must not reload the WebView');
const nodes = {};
function node(id) { return nodes[id] ||= { hidden:false, textContent:'', listeners:{}, addEventListener(event, fn){this.listeners[event]=fn}, getContext(){return {}}, play(){return Promise.resolve()}, dataset:{} }; }
const buttons = ['catch','goal','dodge'].map(game => ({dataset:{game}, addEventListener(_event,fn){this.click=fn}}));
let releaseCamera;
const camera = new Promise(resolve => { releaseCamera=resolve; });
const track = { stopped:false, stop(){this.stopped=true} };
const context = { console, document:{getElementById:node, querySelectorAll(){return buttons}, addEventListener(){}}, navigator:{mediaDevices:{getUserMedia(){return camera}}}, performance:{now:()=>0}, requestAnimationFrame:()=>1, cancelAnimationFrame(){}, localStorage:{getItem(){return null},setItem(){}}, Pose:class {setOptions(){} onResults(){} initialize(){return Promise.resolve()} close(){return Promise.resolve()}}, motionEngine:{}, devicePixelRatio:1 };
vm.runInNewContext(fs.readFileSync(path.join(root,'web/app.js'),'utf8'), context);
(async()=>{
  buttons[0].click(); await new Promise(setImmediate);
  assert.equal(node('play').hidden,false,'game screen opens while camera permission is pending');
  assert.match(node('tracking').textContent,/دوربین/);
  releaseCamera({getTracks:()=>[track]});
  await new Promise(setImmediate); await new Promise(setImmediate);
  assert.equal(node('play').hidden,false,'game remains open after camera permission');
  await node('back').onclick();
  assert.equal(track.stopped,true,'camera is stopped when leaving');
  assert.equal(node('menu').hidden,false);
  console.log('Camera permission startup and exit checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});
