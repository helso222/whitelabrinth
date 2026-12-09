import * as THREE from 'three';
import {CorridorGame} from './game.js';
import {createMannequin,createFootShadows} from './mannequin.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {SSAOPass} from 'three/addons/postprocessing/SSAOPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
const $=s=>document.querySelector(s),canvas=$('#scene');
let renderer;
try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});}catch(e){$('#error').hidden=false;throw e;}
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
const scene=new THREE.Scene();scene.background=new THREE.Color('#dce3e7');scene.fog=new THREE.FogExp2('#dce3e7',.009);
const camera=new THREE.PerspectiveCamera(52,innerWidth/innerHeight,.12,360);
scene.add(new THREE.HemisphereLight(0xf5f9ff,0x9ea8b1,2.35));
const sun=new THREE.DirectionalLight(0xfff9ee,3.1);sun.position.set(-35,100,28);sun.castShadow=true;sun.shadow.mapSize.set(4096,4096);Object.assign(sun.shadow.camera,{left:-88,right:88,top:88,bottom:-88,near:1,far:210});sun.shadow.bias=-.00018;sun.shadow.normalBias=.055;scene.add(sun);sun.target.position.set(0,15,0);scene.add(sun.target);
const fill=new THREE.DirectionalLight(0xd9e7ff,1.0);fill.position.set(30,35,-50);scene.add(fill);
const material=new THREE.MeshStandardMaterial({color:0xf7f7f5,roughness:.94,metalness:0});
const boxes=[],hash=new Map(),platforms=[],links=[];const CELL=6;
function box(x,y,z,w,h,d,solid=true){const b={x,y,z,w,h,d,minX:x-w/2,maxX:x+w/2,minY:y-h/2,maxY:y+h/2,minZ:z-d/2,maxZ:z+d/2};boxes.push(b);if(solid){for(let i=Math.floor(b.minX/CELL);i<=Math.floor(b.maxX/CELL);i++)for(let j=Math.floor(b.minZ/CELL);j<=Math.floor(b.maxZ/CELL);j++){const k=i+','+j;if(!hash.has(k))hash.set(k,[]);hash.get(k).push(b);}}return b;}
function near(x,z,r=.32){let set=new Set();for(let i=Math.floor((x-r)/CELL);i<=Math.floor((x+r)/CELL);i++)for(let j=Math.floor((z-r)/CELL);j<=Math.floor((z+r)/CELL);j++)for(const b of hash.get(i+','+j)||[])set.add(b);return set;}
const N=3,L=6,PITCH=18,SIZE=7;
function node(i,j,k){return {x:i*PITCH,z:j*PITCH,y:k*9+((i+j+12)%2)*4.5,i,j,k};}
function stair(a,b,offset=-1.8){const dx=b.x-a.x,dz=b.z-a.z,dist=Math.hypot(dx,dz),ux=dx/dist,uz=dz/dist;const oz=dx?offset:0;const start=SIZE/2,end=dist-SIZE/2,len=end-start,steps=24;for(let t=0;t<steps;t++){const f=(t+.5)/steps,y=a.y+(b.y-a.y)*(t+1)/steps;box(a.x+ux*(start+f*len),y-.28,a.z+uz*(start+f*len)+oz,dx?len/steps+.018:2.35,.56,dz?len/steps+.018:2.35);}links.push([{...a,z:a.z+oz},{...b,z:b.z+oz}]);}
for(let k=0;k<L;k++)for(let i=-N;i<=N;i++)for(let j=-N;j<=N;j++){
 const n=node(i,j,k);platforms.push(n);box(n.x,n.y-.35,n.z,SIZE,.7,SIZE);
 // White piers sit at corners, leaving all four entrances open.
 if((i*7+j*3+k+100)%3===0){const h=6.9;box(n.x+2.55,n.y+h/2,n.z+2.55,.64,h,.64);box(n.x-2.55,n.y+h/2,n.z+2.55,.64,h,.64);box(n.x,n.y+h-.24,n.z+2.55,5.75,.48,.64);}
 if((i*3+j*5+k+100)%5===0)box(n.x-2.8,n.y+.6,n.z-2.8,.8,1.2,.8);
 if(i<N){let b=node(i+1,j,k);stair(n.y<b.y?n:b,n.y<b.y?b:n);}
 if(j<N){let b=node(i,j+1,k);stair(n.y<b.y?n:b,n.y<b.y?b:n);}
 if(k<L-1&&(i+j+12)%2===1&&i<N&&((j+k+12)%2===0)){stair(n,node(i+1,j,k+1),1.8);}
}
// Monumental peripheral masses and long colonnades frame the inhabited lattice.
for(let i=-4;i<=4;i++){for(const side of [-1,1]){box(i*20,20,side*79,5,100,5);box(side*79,20,i*20,5,100,5);}box(0,i*13-22,-81,165,1.2,9);box(-81,i*13-22,0,9,1.2,165);}
box(0,-12,0,230,2,230);
const geo=new THREE.BoxGeometry(1,1,1),mesh=new THREE.InstancedMesh(geo,material,boxes.length),dummy=new THREE.Object3D();boxes.forEach((b,i)=>{dummy.position.set(b.x,b.y,b.z);dummy.scale.set(b.w,b.h,b.d);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});mesh.castShadow=true;mesh.receiveShadow=true;mesh.computeBoundingSphere();scene.add(mesh);
// Reference-matched white, featureless display mannequin.
const character=await createMannequin();character.mesh.material.color.setHex(0x858b8e);const player=character.group;scene.add(player);
// Separate soft contact shadows track each sole, including airborne attenuation.
const footShadows=createFootShadows(scene);
const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));const ao=new SSAOPass(scene,camera,innerWidth*.65,innerHeight*.65);ao.kernelRadius=1.25;ao.minDistance=.002;ao.maxDistance=.075;composer.addPass(ao);
// Depth-limited volume integration: soft shafts scatter only in front of solid surfaces.
const volume=new ShaderPass({uniforms:{tDiffuse:{value:null},tDepth:{value:ao.normalRenderTarget.depthTexture},invProjection:{value:camera.projectionMatrixInverse},worldMatrix:{value:camera.matrixWorld},eye:{value:camera.position}},vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform sampler2D tDiffuse,tDepth;uniform mat4 invProjection,worldMatrix;uniform vec3 eye;varying vec2 vUv;void main(){vec4 col=texture2D(tDiffuse,vUv);float depth=texture2D(tDepth,vUv).x;vec4 vp=invProjection*vec4(vUv*2.-1.,depth*2.-1.,1.);vec3 endpoint=(worldMatrix*vec4(vp.xyz/vp.w,1.)).xyz;vec3 ray=endpoint-eye;float len=min(length(ray),100.);ray=normalize(ray);float light=0.;for(int i=0;i<20;i++){vec3 p=eye+ray*(float(i)+.5)*len/20.;vec2 q=p.xz+vec2(.30,-.16)*(p.y-50.);vec2 grid=mod(q+vec2(18.),vec2(36.))-vec2(18.);float shaft=exp(-dot(grid,grid)/8.);light+=shaft*len/20.*.0018;}col.rgb+=vec3(1.,.98,.94)*min(light,.12);gl_FragColor=col;}`});composer.addPass(volume);composer.addPass(new OutputPass());
let active=false,started=false,yaw=0,pitch=.53,distance=7,vy=0,grounded=true,high=true;const pos=new THREE.Vector3(0,18,0),safe=pos.clone(),keys=new Set();let touchMove={x:0,y:0},last=performance.now(),frames=0,timeSum=0;
player.position.copy(pos);
const motion={velocity:new THREE.Vector2(),jumpStage:'ground',jumpTime:0,speed:0,running:false};
const game=new CorridorGame({scene,platforms,links,groundAt:(x,z,ceiling)=>{let h=-Infinity;for(const b of near(x,z,.03))if(x>b.minX&&x<b.maxX&&z>b.minZ&&z<b.maxZ&&b.maxY<=ceiling)h=Math.max(h,b.maxY);return h;},onEvent:event=>{
 if(event.type==='fold-start'){$('#fold').classList.add('visible');motion.velocity.set(0,0);motion.speed=0;}
 if(event.type==='teleport'){pos.set(event.target.x,event.target.y,event.target.z);safe.copy(pos);vy=0;grounded=true;motion.velocity.set(0,0);motion.jumpStage='ground';motion.jumpTime=0;motion.speed=0;character.reset();player.position.copy(pos);keys.clear();touchMove={x:0,y:0};$('#fold').classList.remove('visible');notify(event.kind==='echo'?'A familiar face brings you back.':'A finer path. The same familiar place.');}
 if(event.type==='reveal'){notify('The lights fall silent. A door appears.');$('#instructions').textContent='Turn around. Walk through the door.';}
 if(event.type==='win'){active=false;keys.clear();touchMove={x:0,y:0};motion.velocity.set(0,0);document.body.classList.remove('playing');if(document.pointerLockElement)document.exitPointerLock();$('#ending').hidden=false;$('#panel').hidden=true;}
}});
void (async()=>{for(let i=0;i<3;i++)await game.prepareGhost();})();
function restart(){game.reset();$('#ending').hidden=true;$('#fold').classList.remove('visible');$('#instructions').textContent='Choose a direction. Or simply stay.';restore(true);play();}
$('#again').onclick=restart;
function requestJump(){if(active&&!game.rules.pending&&grounded&&motion.jumpStage==='ground'){motion.jumpStage='anticipate';motion.jumpTime=0;motion.velocity.set(0,0);}}
function footGround(x,z){let h=-Infinity;for(const b of near(x,z,.03))if(x>b.minX-.015&&x<b.maxX+.015&&z>b.minZ-.015&&z<b.maxZ+.015&&b.maxY<=pos.y+.42&&b.maxY>h)h=b.maxY;return h;}

function floorAt(x,z,y,maxStep=.27){let h=-Infinity;for(const b of near(x,z))if(x>b.minX-.21&&x<b.maxX+.21&&z>b.minZ-.21&&z<b.maxZ+.21&&b.maxY<=y+maxStep&&b.maxY>h)h=b.maxY;return h;}
function blocked(x,y,z){if(game.blocks(x,y,z))return true;for(const b of near(x,z))if(x>b.minX-.24&&x<b.maxX+.24&&z>b.minZ-.24&&z<b.maxZ+.24&&y+1.63>b.minY+.025&&y+.29<b.maxY)return true;return false;}
function moveAxis(axis,delta){const x=pos.x+(axis==='x'?delta:0),z=pos.z+(axis==='z'?delta:0),h=floorAt(x,z,pos.y),y=grounded&&h>pos.y-.35?h:pos.y;if(!blocked(x,y,z)){pos.x=x;pos.z=z;if(grounded&&h>pos.y-.35)pos.y=h;}}
function notify(s){$('#toast').textContent=s;$('#toast').style.opacity=1;clearTimeout(notify.timer);notify.timer=setTimeout(()=>$('#toast').style.opacity=0,2400);}
function restore(origin=false){game.pause();pos.copy(origin?new THREE.Vector3(0,18,0):safe);vy=0;grounded=true;motion.velocity.set(0,0);motion.jumpStage='ground';motion.jumpTime=0;character.reset();player.position.copy(pos);notify('Returned to a safe platform.');}
function pause(){if(game.rules.stage==='won')return;game.pause();active=false;keys.clear();touchMove={x:0,y:0};$('#panel').hidden=false;document.body.classList.remove('playing');$('#welcome').hidden=true;if(document.pointerLockElement)document.exitPointerLock();}
async function play(){if(game.rules.stage==='won')return;started=true;active=true;$('#panel').hidden=true;$('#welcome').hidden=true;document.body.classList.add('playing');if(!matchMedia('(pointer:coarse)').matches){try{await canvas.requestPointerLock();}catch{notify('Click and drag to look around.');}}}
$('#enter').onclick=play;$('#resume').onclick=play;$('#help').onclick=()=>active?pause():($('#panel').hidden?pause():play());$('#reset').onclick=restart;$('#fullscreen').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen().catch(()=>notify('Full screen is unavailable in this browser.'));};
$('#quality').onchange=e=>{high=e.target.value==='high';ao.enabled=high;volume.enabled=high;renderer.setPixelRatio(Math.min(devicePixelRatio,high?1.6:1));resize();};
addEventListener('keydown',e=>{if(e.target.tagName==='SELECT')return;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();keys.add(e.code);if(e.code==='Escape'&&active)pause();if(e.code==='KeyR'&&active)restore();if(e.code==='KeyH')document.body.classList.toggle('clean');if(e.code==='Space'&&!e.repeat)requestJump();});addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>{if(active)pause();});document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)pause();});document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&active&&!matchMedia('(pointer:coarse)').matches)pause();});
let drag=null;canvas.addEventListener('pointerdown',e=>{if(active){drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);}});canvas.addEventListener('pointerup',()=>drag=null);canvas.addEventListener('pointercancel',()=>drag=null);addEventListener('mousemove',e=>{if(active&&document.pointerLockElement===canvas){yaw-=e.movementX*.0025;pitch=THREE.MathUtils.clamp(pitch+e.movementY*.0022,-.5,1.15);}});canvas.addEventListener('pointermove',e=>{if(active&&drag&&!document.pointerLockElement){yaw-=(e.clientX-drag.x)*.004;pitch=THREE.MathUtils.clamp(pitch+(e.clientY-drag.y)*.004,-.5,1.15);drag={x:e.clientX,y:e.clientY};}});canvas.addEventListener('wheel',e=>{e.preventDefault();distance=THREE.MathUtils.clamp(distance+e.deltaY*.008,3,15);},{passive:false});
const joy=$('#joystick');function joyMove(e){const r=joy.getBoundingClientRect(),x=(e.clientX-r.left-56)/40,y=(e.clientY-r.top-56)/40,l=Math.max(1,Math.hypot(x,y));touchMove={x:x/l,y:y/l};joy.firstElementChild.style.transform=`translate(${touchMove.x*34}px,${touchMove.y*34}px)`;}joy.onpointerdown=e=>{joy.setPointerCapture(e.pointerId);joyMove(e);};joy.onpointermove=e=>{if(joy.hasPointerCapture(e.pointerId))joyMove(e);};joy.onpointerup=joy.onpointercancel=()=>{touchMove={x:0,y:0};joy.firstElementChild.style.transform='';};$('#jump').onpointerdown=requestJump;
const target=new THREE.Vector3(),desired=new THREE.Vector3(),dir=new THREE.Vector3();
function cameraDistance(origin,direction,len){let limit=len;const visited=new Set();for(let t=.35;t<=len;t+=2){const p=origin.clone().addScaledVector(direction,t);for(const b of near(p.x,p.z,.3)){if(visited.has(b))continue;visited.add(b);let lo=0,hi=limit;for(const a of ['x','y','z']){const mn=b['min'+a.toUpperCase()]-.16,mx=b['max'+a.toUpperCase()]+.16,d=direction[a];if(Math.abs(d)<1e-6){if(origin[a]<mn||origin[a]>mx){hi=-1;break;}}else{let a0=(mn-origin[a])/d,a1=(mx-origin[a])/d;if(a0>a1)[a0,a1]=[a1,a0];lo=Math.max(lo,a0);hi=Math.min(hi,a1);}}if(hi>=lo&&hi>0&&lo>.1)limit=Math.min(limit,Math.max(.4,lo-.12));}}return limit;}
function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight);ao.setSize(Math.floor(innerWidth*.65),Math.floor(innerHeight*.65));}addEventListener('resize',resize);resize();
function simulate(dt){
 if(game.rules.stage==='won')return;
 if(game.rules.pending){game.update({dt,position:pos,speed:0,heading:player.rotation.y,grounded,intent:false});updateCharacter(dt);return;}
 motion.jumpTime+=dt;
 if(motion.jumpStage==='anticipate'&&motion.jumpTime>=.26){motion.jumpStage='air';motion.jumpTime=0;vy=4.5;grounded=false;}
 if(motion.jumpStage==='land'&&motion.jumpTime>=.44){motion.jumpStage='ground';motion.jumpTime=0;}
 let ix=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)+touchMove.x;
 let iz=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-touchMove.y;
 const inputLength=Math.max(1,Math.hypot(ix,iz));ix/=inputLength;iz/=inputLength;
 motion.running=keys.has('ShiftLeft')||keys.has('ShiftRight');
 const speed=motion.running?2.7:1.2,canMove=motion.jumpStage==='ground';
 const wanted=new THREE.Vector2((Math.cos(yaw)*ix-Math.sin(yaw)*iz)*speed,( -Math.sin(yaw)*ix-Math.cos(yaw)*iz)*speed);
 if(!canMove)wanted.set(0,0);
 const change=wanted.clone().sub(motion.velocity),maxChange=(wanted.lengthSq()>.001?5:7)*dt;
 if(change.length()>maxChange)change.setLength(maxChange);motion.velocity.add(change);
 const previous=pos.clone(),dx=motion.velocity.x*dt,dz=motion.velocity.y*dt,n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.075));
 for(let i=0;i<n;i++){moveAxis('x',dx/n);moveAxis('z',dz/n);}
 const wasGrounded=grounded,old=pos.y;vy-=12.5*dt;
 const next=pos.y+vy*dt,ground=floorAt(pos.x,pos.z,old,.05);
 if(vy<=0&&ground>=next&&ground<=old+.05){pos.y=ground;vy=0;grounded=true;if(!wasGrounded){motion.jumpStage='land';motion.jumpTime=0;}}
 else{if(vy>0&&blocked(pos.x,next,pos.z))vy=0;else pos.y=next;grounded=false;}
 if(pos.y<-6)restore();
 if(grounded){const p=platforms.find(p=>Math.abs(pos.x-p.x)<2.6&&Math.abs(pos.z-p.z)<2.6&&Math.abs(pos.y-p.y)<.05);if(p)safe.copy(pos);}
 const mx=pos.x-previous.x,mz=pos.z-previous.z;motion.speed=Math.hypot(mx,mz)/dt;
 if(motion.speed>.025){const angle=Math.atan2(mx,mz);player.rotation.y+=Math.atan2(Math.sin(angle-player.rotation.y),Math.cos(angle-player.rotation.y))*(1-Math.exp(-dt*14));}
 player.position.x=pos.x;player.position.z=pos.z;player.position.y=THREE.MathUtils.lerp(player.position.y,pos.y,1-Math.exp(-dt*(grounded?22:50)));
 updateCharacter(dt);
 game.update({dt,position:pos,speed:motion.speed,heading:player.rotation.y,grounded,jumping:motion.jumpStage!=='ground',intent:Math.hypot(ix,iz)>.02});
}
function updateCharacter(dt){
 const jumpT=motion.jumpStage==='anticipate'?motion.jumpTime/.26:motion.jumpStage==='land'?motion.jumpTime/.44:motion.jumpTime;
 character.update({dt,position:player.position,heading:player.rotation.y,speed:motion.speed,running:motion.running,grounded,vy,jumpStage:motion.jumpStage,jumpT,sampleGround:footGround});
 footShadows.update(character.feet,player.rotation.y,motion.jumpStage==='land'?Math.sin(Math.PI*Math.min(1,jumpT)):0);
}
function animate(now){requestAnimationFrame(animate);const dt=Math.min((now-last)/1000,.1);last=now;if(active){const steps=Math.max(1,Math.ceil(dt/(1/60)));for(let i=0;i<steps;i++)simulate(dt/steps);}else if(!started)updateCharacter(dt);
 if(!started){const t=now*.000025;camera.position.set(32+Math.sin(t)*7,37,44+Math.cos(t)*5);camera.lookAt(-4,23,-9);player.visible=true;}else{target.copy(pos).add(new THREE.Vector3(0,1.35,0));dir.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));const d=cameraDistance(target,dir,distance);desired.copy(target).addScaledVector(dir,d);camera.position.copy(desired);camera.lookAt(target);player.visible=d>1.1;}
 game.render(now*.001);composer.render();frames++;timeSum+=dt;if(frames%20===0){$('#location').textContent=`${Math.abs(pos.x)<12&&Math.abs(pos.z)<12?'Central Court':'Endless Corridors'} / Level ${String(Math.max(1,Math.floor(pos.y/9)+1)).padStart(2,'0')}`;$('#coordinates').textContent=`X ${pos.x.toFixed(1)} / Y ${pos.y.toFixed(1)} / Z ${pos.z.toFixed(1)}`;}
}
requestAnimationFrame(animate);
// Read-only diagnostics make traversal and rendering quality verifiable.
window.labyrinth={getState:()=>({position:pos.toArray(),safe:safe.toArray(),active,grounded,motion:{speed:motion.speed,jumpStage:motion.jumpStage,running:motion.running},animation:character.getDebug(),game:game.rules.snapshot(),boxes:boxes.length,platforms:platforms.length,connections:links.length,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles}),checkNetwork:()=>{const key=p=>`${p.i},${p.j},${p.k}`,adj=new Map(platforms.map(p=>[key(p),[]]));for(const [a,b] of links){adj.get(key(a)).push(key(b));adj.get(key(b)).push(key(a));}const seen=new Set(),queue=[key(platforms[0])];while(queue.length){const k=queue.pop();if(seen.has(k))continue;seen.add(k);queue.push(...adj.get(k).filter(x=>!seen.has(x)));}return {reachable:seen.size,total:platforms.length};}};
window.addEventListener('error',()=>{$('#error').hidden=false;});

if(navigator.modelContext?.registerTool){navigator.modelContext.registerTool({name:'inspect_labyrinth',description:'Read the current player position and connectivity of the white architectural maze.',inputSchema:{type:'object',properties:{}},execute:async()=>({content:[{type:'text',text:JSON.stringify({state:window.labyrinth.getState(),network:window.labyrinth.checkNetwork()})}]})});}
