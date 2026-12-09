import * as THREE from 'three';
import {createMannequin} from './mannequin.js';
import {CorridorRules,nodeKey,stairPoint} from './game-rules.js';
const UP=new THREE.Vector3(0,1,0),V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export class CorridorGame{
 constructor({scene,platforms,links,groundAt,onEvent}){
  this.scene=scene;this.links=links;this.rules=new CorridorRules(platforms,links);this.groundAt=groundAt;this.onEvent=onEvent;this.ghosts=[];this.loading=false;this.spawnClock=0;this.spawnSerial=0;this.door=null;this.lastSignKey='';
  this.buildSignals();this.buildSigns();
 }
 buildSignals(){
  const transforms=[],modes=[],phases=[],owners=[],obj=new THREE.Object3D();
  this.links.forEach((link,index)=>{for(let side=0;side<2;side++){
   const node=link[side],adj=this.rules.adj.get(nodeKey(node)),branch=adj.findIndex(e=>e.index===index),mode=branch%4;
   for(let j=0;j<7;j++){const step=side===0?j:23-j,[a,b]=link,dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz),distance=3.5+(step+.5)/24*(len-7),y=a.y+(b.y-a.y)*(step+1)/24;
    obj.position.set(a.x+dx/len*distance,y-.04,a.z+dz/len*distance);obj.scale.set(dx?(len-7)/24+.025:2.39,.13,dz?(len-7)/24+.025:2.39);obj.updateMatrix();transforms.push(obj.matrix.clone());modes.push(mode);owners.push(this.rules.nodes.findIndex(n=>nodeKey(n)===nodeKey(node)));phases.push((node.i*13+node.j*7+node.k*3)%9*.12);
   }
  }});
  const geometry=new THREE.BoxGeometry(1,1,1);geometry.setAttribute('signalOwner',new THREE.InstancedBufferAttribute(new Float32Array(owners),1));geometry.setAttribute('pulseMode',new THREE.InstancedBufferAttribute(new Float32Array(modes),1));geometry.setAttribute('pulseOffset',new THREE.InstancedBufferAttribute(new Float32Array(phases),1));
  const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{activeOwner:{value:this.rules.nodes.findIndex(n=>nodeKey(n)===nodeKey(this.rules.current))},time:{value:0},polish:{value:0}},vertexShader:`attribute float pulseMode,pulseOffset,signalOwner;varying float owner;varying float mode,offset,depth;varying vec2 vUv;void main(){owner=signalOwner;mode=pulseMode;offset=pulseOffset;vUv=uv;vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);depth=-p.z;gl_Position=projectionMatrix*p;}`,fragmentShader:`uniform float time,polish,activeOwner;varying float owner;varying float mode,offset,depth;varying vec2 vUv;void main(){if(abs(owner-activeOwner)>.5)discard;float t=time+offset,p=1.;if(mode<.5)p=smoothstep(.25,.7,sin(t*12.566));else if(mode<1.5)p=pow(.5+.5*sin(t*1.35),1.5);else if(mode<2.5)p=.88;else p=smoothstep(.10,.65,sin(t*7.7)*sin(t*3.3+.4));float fine=1.-smoothstep(.02,.055,min(vUv.x,1.-vUv.x));float a=(.003+.26*p+polish*.04*fine*p)*exp(-depth*.009);gl_FragColor=vec4(vec3(1.15),a);}`});
  this.signals=new THREE.InstancedMesh(geometry,material,transforms.length);transforms.forEach((m,i)=>this.signals.setMatrixAt(i,m));this.signals.computeBoundingSphere();this.signals.renderOrder=1;this.scene.add(this.signals);
  // Local light spill makes the pulses readable against an already white world.
  this.spillLights=Array.from({length:6},()=>{const l=new THREE.PointLight(0xffffff,0,6,2);l.userData.mode=-1;this.scene.add(l);return l;});
 }
 buildSigns(){
  this.signs=new THREE.Group();this.scene.add(this.signs);const words=['TRENDING ROUTE','PICKED FOR YOU','YOUR BEST PATH','KEEP GOING'];
  this.signMaterials=words.map(text=>{const canvas=document.createElement('canvas');canvas.width=512;canvas.height=80;const c=canvas.getContext('2d');c.font='26px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#727a80';c.fillText(text,256,40);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return new THREE.MeshBasicMaterial({map:texture,transparent:true,opacity:.58,depthWrite:false});});
 }
 refreshSigns(){const key=nodeKey(this.rules.current);if(this.lastSignKey===key)return;this.lastSignKey=key;this.signals.material.uniforms.activeOwner.value=this.rules.nodes.findIndex(n=>nodeKey(n)===nodeKey(this.rules.current));this.spillLights.forEach(l=>{l.userData.mode=-1;l.intensity=0;});while(this.signs.children.length){const m=this.signs.children[0];this.signs.remove(m);m.geometry.dispose();}
  (this.rules.adj.get(key)||[]).forEach((e,i)=>{const pair=this.links[e.index],a=pair[e.side],b=pair[1-e.side],dir=V(b.x-a.x,0,b.z-a.z).normalize(),m=new THREE.Mesh(new THREE.PlaneGeometry(1.65,.258),this.signMaterials[i%4]);m.position.set(a.x+dir.x*2.85,a.y+.021,a.z+dir.z*2.85);m.quaternion.setFromAxisAngle(UP,Math.atan2(dir.x,dir.z)).multiply(new THREE.Quaternion().setFromAxisAngle(V(1,0,0),-Math.PI/2));this.signs.add(m);});
  (this.rules.adj.get(key)||[]).slice(0,6).forEach((e,i)=>{const pair=this.links[e.index],p=stairPoint(pair,e.side===0?.27:.73),l=this.spillLights[i],n=pair[e.side];l.position.set(p.x,p.y+.65,p.z);l.userData.mode=i%4;l.userData.offset=(n.i*13+n.j*7+n.k*3)%9*.12;});
 }
 async prepareGhost(){if(this.loading||this.ghosts.length>=6)return;this.loading=true;try{const model=await createMannequin();model.mesh.material.color.setHex(0x858b8e);model.mesh.material.transparent=true;model.mesh.material.opacity=0;model.mesh.castShadow=false;model.group.visible=false;this.scene.add(model.group);this.ghosts.push({model,live:false,alpha:0,t:0,index:0,direction:1});}catch(error){console.error('Echo model could not load',error);}finally{this.loading=false;}}
 spawnCandidates(position,heading){
  const edge=this.rules.currentEdge,indices=new Set((this.rules.adj.get(nodeKey(this.rules.current))||[]).map(e=>e.index));
  // Include the approaching fork as well as the fork behind the player.
  if(edge)for(const end of this.links[edge.index])for(const e of this.rules.adj.get(nodeKey(end))||[])indices.add(e.index);
  const candidates=[];
  for(const index of indices){const pair=this.links[index],dx=pair[1].x-pair[0].x,dz=pair[1].z-pair[0].z,len=Math.hypot(dx,dz);
   const d0=Math.hypot(position.x-pair[0].x,position.z-pair[0].z),d1=Math.hypot(position.x-pair[1].x,position.z-pair[1].z),side=d0<d1?0:1;
   let direction=side===0?1:-1,t=side===0?.34:.66;
   if(index===edge?.index){direction=dx*Math.sin(heading)+dz*Math.cos(heading)>=0?1:-1;t=THREE.MathUtils.clamp(edge.t+direction*(.39+(this.spawnSerial%3)*.055),.08,.92);}
   else t+=(this.spawnSerial%3-1)*.045;
   const lane=[-.56,.48,-.18,.61,.12,-.42][this.spawnSerial%6],p=stairPoint(pair,t);p.x+=-dz/len*lane;p.z+=dx/len*lane;
   const distance=Math.hypot(position.x-p.x,position.z-p.z),occupied=this.ghosts.filter(g=>g.live&&g.index===index).length;
   if(distance<3.2||distance>23||Math.abs(position.y-p.y)>7)continue;
   if(this.ghosts.some(g=>g.live&&g.index===index&&Math.abs(g.t-t)<.17))continue;
   candidates.push({index,t,direction,lane,score:occupied*100+distance*.20+(index===edge?.index?-3:0)+((index+this.spawnSerial*7)%11)*.08});
  }
  return candidates.sort((a,b)=>a.score-b.score);
 }
 spawn(position,heading){const free=this.ghosts.find(g=>!g.live&&g.alpha<.015);if(!free){void this.prepareGhost();return;}
  const choice=this.spawnCandidates(position,heading)[0];if(!choice)return;
  Object.assign(free,choice,{live:true,alpha:0,pace:.88+(this.spawnSerial%4)*.11});this.spawnSerial++;free.model.reset();free.model.group.visible=true;
 }
 showDoor(node,normal){
  const group=new THREE.Group();group.position.set(node.x-normal.x*.55,node.y,node.z-normal.z*.55);group.rotation.y=Math.atan2(normal.x,normal.z);this.scene.add(group);
  const mat=new THREE.MeshStandardMaterial({color:0xf6f6f3,roughness:.86});const add=(x,y,z,w,h,d,material=mat,parent=group)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;};
  add(-1.2,1.33,0,1.05,2.66,.30);add(1.2,1.33,0,1.05,2.66,.30);add(0,2.53,0,1.36,.26,.30);
  const inset=new THREE.MeshStandardMaterial({color:0xe1e3e3,roughness:.94});add(-.685,1.2,.02,.07,2.4,.36,inset);add(.685,1.2,.02,.07,2.4,.36,inset);
  const hinge=new THREE.Group();hinge.position.set(-.65,0,.04);group.add(hinge);add(.65,1.18,0,1.30,2.36,.105,mat,hinge);add(1.12,1.03,.075,.035,.19,.035,inset,hinge);
  const beyond=new THREE.Mesh(new THREE.PlaneGeometry(1.30,2.4),new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide}));beyond.position.set(0,1.2,-.20);group.add(beyond);
  this.door={group,hinge,open:0,previousZ:Infinity};
 }
 localDoor(p){if(!this.door)return null;this.door.group.updateMatrixWorld(true);return this.door.group.worldToLocal(V(p.x,p.y,p.z));}
 blocks(x,y,z){const p=this.localDoor({x,y,z});if(!p||p.y>2.65||p.y+1.63<0)return false;
  if(Math.abs(p.z)<.39&&Math.abs(p.x)<1.96&&Math.abs(p.x)>.43)return true;
  if(Math.abs(p.z)<.35&&Math.abs(p.x)<.68&&this.door.open<.78)return true;
  if(Math.abs(p.z)<.35&&Math.abs(p.x)<.72&&p.y+1.63>2.40)return true;return false;
 }
 drain(){for(const event of this.rules.drain()){
   if(event.type==='reveal'){this.signals.visible=false;this.signs.visible=false;this.ghosts.forEach(g=>g.live=false);this.showDoor(event.node,event.normal);}
   if(event.type==='teleport')this.ghosts.forEach(g=>g.live=false);
   this.onEvent(event);
  }}
 update(state){const {dt,position,speed,heading}=state;this.rules.update(state);this.drain();this.refreshSigns();
  const targetCount=this.rules.stage==='wandering'&&!this.rules.pending&&speed>1.4?Math.ceil(this.rules.urge*6):0;
  this.spawnClock-=dt;if(targetCount>0&&this.rules.cooldown===0&&this.spawnClock<=0&&this.ghosts.filter(g=>g.live).length<targetCount){this.spawn(position,heading);this.spawnClock=.85+(this.spawnSerial%3)*.22;}
  if(targetCount===0)this.ghosts.forEach(g=>g.live=false);
  for(const ghost of this.ghosts){
   const model=ghost.model;ghost.alpha=THREE.MathUtils.lerp(ghost.alpha,ghost.live?1:0,1-Math.exp(-dt*(ghost.live?3.5:4.5)));
   if(ghost.alpha<.01&&!ghost.live){model.group.visible=false;continue;}model.group.visible=true;model.mesh.material.opacity=ghost.alpha;model.mesh.material.depthWrite=ghost.alpha>.995;
   const pace=(ghost.pace||1)*(1+this.rules.urge*.15);
   if(ghost.live)ghost.t-=ghost.direction*pace*dt/18;
   if(ghost.t<.07||ghost.t>.93)ghost.live=false;
   const pair=this.links[ghost.index],p=stairPoint(pair,Math.max(0,Math.min(1,ghost.t))),dx=pair[1].x-pair[0].x,dz=pair[1].z-pair[0].z,len=Math.hypot(dx,dz);p.x+=-dz/len*(ghost.lane||0);p.z+=dx/len*(ghost.lane||0);model.group.position.set(p.x,p.y,p.z);model.group.rotation.y=Math.atan2(-dx*ghost.direction,-dz*ghost.direction);
   model.update({dt,position:model.group.position,heading:model.group.rotation.y,speed:ghost.live?pace:0,grounded:true,sampleGround:(x,z)=>this.groundAt(x,z,p.y+.42)});
   if(ghost.live&&ghost.alpha>.55&&speed>1.4&&Math.abs(position.y-p.y)<1.1&&Math.hypot(position.x-p.x,position.z-p.z)<.51){this.rules.collide();this.drain();}
  }
  if(this.door){const p=this.localDoor(position),near=Math.hypot(p.x,p.z)<2.5;this.door.open=Math.min(1,this.door.open+(near?dt*1.45:0));this.door.hinge.rotation.y=-this.door.open*Math.PI*.52;
   if(this.rules.stage==='door'&&this.door.open>.8&&Math.abs(p.x)<.44&&Math.abs(p.y)<.25&&p.z<-.36&&this.door.previousZ>=-.36){this.rules.win();this.drain();}this.door.previousZ=p.z;
  }
 }
 render(time){this.signals.material.uniforms.time.value=time;this.signals.material.uniforms.polish.value=Math.min(1,this.rules.loops/4);
  for(const l of this.spillLights){const mode=l.userData.mode,t=time+(l.userData.offset||0);let p=0;if(this.signals.visible&&mode>=0){if(mode===0)p=THREE.MathUtils.smoothstep(Math.sin(t*12.566),.25,.7);else if(mode===1)p=Math.pow(.5+.5*Math.sin(t*1.35),1.5);else if(mode===2)p=.88;else p=THREE.MathUtils.smoothstep(Math.sin(t*7.7)*Math.sin(t*3.3+.4),.10,.65);}l.intensity=p*1.4;}
 }
 pause(){this.rules.pause();}
 reset(){this.rules.reset();this.signals.visible=true;this.signs.visible=true;this.lastSignKey='';this.spawnClock=0;this.spawnSerial=0;this.ghosts.forEach(g=>{g.live=false;g.alpha=0;g.model.group.visible=false;});if(this.door){const materials=new Set();this.door.group.traverse(o=>{o.geometry?.dispose();if(o.material)materials.add(o.material);});materials.forEach(m=>m.dispose());this.scene.remove(this.door.group);this.door=null;}}
}
