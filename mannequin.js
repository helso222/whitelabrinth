import * as THREE from 'three';
const TAU=Math.PI*2,S=.964;
const clamp=THREE.MathUtils.clamp,lerp=THREE.MathUtils.lerp;
const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const smooth=(a,b,x)=>ease((x-a)/(b-a));
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const UP=V(0,1,0),FORWARD=V(0,0,1);
// Periodic poses are authored from the reference contact / passing / recovery poses.
// Smooth Hermite interpolation preserves continuous velocity between those poses.
function poseCurve(points,t){
 t=clamp(t,0,1);let i=0;while(i<points.length-2&&t>points[i+1][0])i++;
 const a=points[i],b=points[i+1],span=b[0]-a[0],u=(t-a[0])/span;
 const slope=k=>k===0||k===points.length-1?0:(points[k+1][1]-points[k-1][1])/(points[k+1][0]-points[k-1][0]);
 return (2*u*u*u-3*u*u+1)*a[1]+(u*u*u-2*u*u+u)*span*slope(i)+(-2*u*u*u+3*u*u)*b[1]+(u*u*u-u*u)*span*slope(i+1);
}
const WALK_LIFT=[[0,0],[.22,.10],[.42,.13],[.7,.065],[1,0]];
const RUN_LIFT=[[0,0],[.20,.11],[.38,.18],[.60,.115],[.82,.035],[1,0]];
const RUN_ADVANCE=[[0,0],[.18,.08],[.38,.30],[.60,.66],[.82,.91],[1,1]];
const WALK_ROLL=[[0,.36],[.24,.30],[.57,-.08],[.82,-.16],[1,-.16]];
const RUN_ROLL=[[0,.48],[.24,.82],[.45,.54],[.72,.04],[1,.10]];

let modelBytes;
export async function createMannequin(){
 modelBytes??=(async()=>{const response=await fetch(new URL('./mannequin.bin',import.meta.url));
 if(!response.ok)throw new Error('Unable to load mannequin');
 return response.arrayBuffer();})();
 const buffer=await modelBytes,header=new Uint32Array(buffer,0,2),count=header[0];
 const positions=new Float32Array(buffer,8,count*3),indices=new Uint32Array(buffer,8+count*12,header[1]);
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setIndex(new THREE.BufferAttribute(indices,1));geometry.computeVertexNormals();
 const bones=[];
 function bone(name,parent,world){const b=new THREE.Bone();b.name=name;const p=V(...world).multiplyScalar(S);b.userData.rest=p.clone();b.position.copy(p);if(parent){b.position.sub(parent.userData.rest);parent.add(b);}b.userData.bindPosition=b.position.clone();bones.push(b);return b;}
 const pelvis=bone('pelvis',null,[0,.93,0]),spine=bone('spine',pelvis,[0,1.08,0]);bone('head',spine,[0,1.45,0]);
 const arms=[],legs=[];
 for(const sign of [-1,1]){
  const shoulder=bone('shoulder'+sign,spine,[sign*.18,1.355,0]),elbow=bone('elbow'+sign,shoulder,[sign*.254,1.10,0]);
  const wrist=bone('wrist'+sign,elbow,[sign*.307,.878,.018]);arms.push({shoulder,elbow,wrist,ids:[bones.length-3,bones.length-2,bones.length-1]});
 }
 for(const sign of [-1,1]){
  const hip=bone('hip'+sign,pelvis,[sign*.086,.905,0]),knee=bone('knee'+sign,hip,[sign*.107,.50,.006]);
  const ankle=bone('ankle'+sign,knee,[sign*.116,.095,.005]),toe=bone('toe'+sign,ankle,[sign*.116,.033,.095]);
  legs.push({hip,knee,ankle,toe,ids:[bones.length-4,bones.length-3,bones.length-2,bones.length-1],upper:knee.position.length(),lower:ankle.position.length(),sign});
 }
 const si=new Uint16Array(count*4),sw=new Float32Array(count*4);
 for(let i=0;i<count;i++){
  const x=positions[i*3]/S,y=positions[i*3+1]/S,z=positions[i*3+2]/S,side=x<0?0:1,ax=Math.abs(x),w=new Map();
  const add=(id,v)=>{if(v>0)w.set(id,(w.get(id)||0)+v);};
  const arm=smooth(y>1.20?.15:.202,y>1.20?.218:.251,ax)*(1-smooth(1.365,1.43,y));
  if(arm>0){const upper=smooth(1.055,1.15,y),hand=1-smooth(.85,.91,y),ids=arms[side].ids;add(ids[0],arm*upper);add(ids[1],arm*(1-upper)*(1-hand));add(ids[2],arm*(1-upper)*hand);}
  const rest=1-arm;
  if(y<1.02){const weight=1-smooth(.825,.975,y),thigh=smooth(.445,.555,y),foot=1-smooth(.095,.16,y),toe=smooth(.075,.135,z)*(1-smooth(.045,.085,y)),ids=legs[side].ids;
   add(0,rest*(1-weight));add(ids[0],rest*weight*thigh);add(ids[1],rest*weight*(1-thigh)*(1-foot));add(ids[2],rest*weight*(1-thigh)*foot*(1-toe));add(ids[3],rest*weight*(1-thigh)*foot*toe);
  }else{const h=smooth(1.43,1.51,y);add(2,rest*h);add(1,rest*(1-h));}
  const entries=[...w].sort((a,b)=>b[1]-a[1]).slice(0,4),sum=entries.reduce((a,b)=>a+b[1],0);entries.forEach(([id,v],j)=>{si[i*4+j]=id;sw[i*4+j]=v/sum;});
 }
 geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(si,4));geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(sw,4));
 const material=new THREE.MeshStandardMaterial({color:0xf1f0ee,roughness:.82,metalness:0});
 const mesh=new THREE.SkinnedMesh(geometry,material);mesh.add(pelvis);mesh.bind(new THREE.Skeleton(bones));mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
 const group=new THREE.Group();group.name='Smooth white mannequin';group.add(mesh);group.rotation.y=Math.PI;
 // Rest-space sole samples make heel/toe roll use the actual model's contact surface.
 const soles=legs.map(leg=>{const points=[];for(let i=0;i<count;i+=3){if(positions[i*3]*leg.sign<=0||positions[i*3+1]>.006)continue;let toeWeight=0;for(let j=0;j<4;j++)if(si[i*4+j]===leg.ids[3])toeWeight+=sw[i*4+j];points.push({p:V(positions[i*3],positions[i*3+1],positions[i*3+2]).sub(leg.ankle.userData.rest),toeWeight});}return points;});
 const feet=legs.map((leg,i)=>({sign:leg.sign,anchor:V(),start:V(),goal:V(),point:V(),ankleTarget:V(),orientation:new THREE.Quaternion(),plantedHeading:Math.PI,contact:true,wasStance:true,roll:0,phase:i*.5,surface:0,initialized:false}));
 let phase=0,runMix=0,weight=0,time=0,pelvisY=0,previousJump='ground',lastPosition=V(),lastHeading=Math.PI;
 const tmp=V(),tmp2=V(),worldHip=V(),worldKnee=V(),pole=V(),q=new THREE.Quaternion(),inverse=new THREE.Quaternion(),footQ=new THREE.Quaternion();
 function surface(sample,p,fallback){const h=sample(p.x,p.z,p.y);return Number.isFinite(h)?h:fallback;}
 function resetFeet(position,heading,sample){const rot=new THREE.Quaternion().setFromAxisAngle(UP,heading);for(const f of feet){f.anchor.set(f.sign*.112,0,.015).applyQuaternion(rot).add(position);f.anchor.y=surface(sample,f.anchor,position.y);f.point.copy(f.anchor);f.start.copy(f.anchor);f.goal.copy(f.anchor);f.contact=true;f.wasStance=true;f.initialized=true;f.settling=false;f.plantedHeading=heading;}phase=.28;pelvisY=0;lastPosition.copy(position);lastHeading=heading;}
 function aim(bone,rest,worldDirection){bone.parent.getWorldQuaternion(inverse).invert();tmp.copy(worldDirection).applyQuaternion(inverse).normalize();bone.quaternion.setFromUnitVectors(rest.clone().normalize(),tmp);bone.updateWorldMatrix(false,true);}
 function solveLeg(leg,f,forward){
  leg.hip.getWorldPosition(worldHip);tmp.copy(f.ankleTarget).sub(worldHip);const dist=clamp(tmp.length(),.08,leg.upper+leg.lower-.0002),direction=tmp.normalize().clone();
  pole.copy(forward).addScaledVector(direction,-forward.dot(direction)).normalize();
  const a=(leg.upper*leg.upper-leg.lower*leg.lower+dist*dist)/(2*dist),h=Math.sqrt(Math.max(0,leg.upper*leg.upper-a*a));
  worldKnee.copy(worldHip).addScaledVector(direction,a).addScaledVector(pole,h);
  aim(leg.hip,leg.knee.userData.bindPosition,tmp2.copy(worldKnee).sub(worldHip));
  leg.knee.getWorldPosition(worldKnee);aim(leg.knee,leg.ankle.userData.bindPosition,tmp2.copy(f.ankleTarget).sub(worldKnee));
  leg.ankle.parent.getWorldQuaternion(inverse).invert();leg.ankle.quaternion.copy(inverse.multiply(f.orientation));leg.ankle.scale.y=f.contact?.985:1;
  leg.toe.rotation.x=f.contact?-Math.max(0,f.roll)*.65:0;
 }
 function update({dt,position=group.position,heading=group.rotation.y,speed=0,running=false,grounded=true,vy=0,jumpStage='ground',jumpT=0,sampleGround=()=>0,teleport=false}={}){
  dt=Math.max(0,Math.min(dt||0,.05));time+=dt;
  const blend=1-Math.exp(-dt*10);runMix=lerp(runMix,running?1:0,blend);weight=lerp(weight,grounded&&jumpStage==='ground'?clamp(speed/.6,0,1):0,blend);
  if(!feet[0].initialized||teleport||position.distanceTo(lastPosition)>2)resetFeet(position,heading,sampleGround);
  const rot=new THREE.Quaternion().setFromAxisAngle(UP,heading),forward=FORWARD.clone().applyQuaternion(rot),right=V(1,0,0).applyQuaternion(rot);
  const frequency=lerp(1.0,1.65,runMix),duty=lerp(.61,.37,runMix),nominal=lerp(1.2,2.7,runMix);
  if(grounded&&jumpStage==='ground')phase=(phase+dt*frequency*clamp(speed/nominal,0,1.25))%1;
  const moving=speed>.025&&jumpStage==='ground'&&grounded;
  const air=!grounded||jumpStage==='air';
  if(previousJump==='air'&&!air)resetFeet(position,heading,sampleGround);
  for(let i=0;i<2;i++){
   const f=feet[i],p=(phase+i*.5)%1;f.phase=p;
   if(air){
    const tuck=jumpStage==='air'?.21*Math.pow(Math.sin(Math.PI*clamp(jumpT/.72,0,1)),1.1):.05;
    f.point.copy(position).addScaledVector(right,f.sign*.112).addScaledVector(forward,.035);f.point.y+=tuck;f.contact=false;f.wasStance=false;f.roll=.17;f.plantedHeading=heading;
   }else if(moving){
    f.settling=false;
    const stance=p<duty;
    if(stance){
     if(!f.wasStance){f.anchor.copy(f.goal);f.anchor.y=surface(sampleGround,f.anchor,position.y);f.plantedHeading=heading;}
     f.point.copy(f.anchor);const t=p/duty;
     const walkRoll=lerp(-.16,0,ease(t/.22))+smooth(.64,1,t)*.36;
     const runRoll=lerp(.10,-.025,ease(t/.28))+smooth(.54,1,t)*.505;
     f.roll=lerp(walkRoll,runRoll,runMix);
     f.contact=true;
    }else{
     const u=(p-duty)/(1-duty),remaining=(1-p)/frequency;
     if(f.wasStance){f.start.copy(f.point);f.goal.copy(f.point);}
     if(u<.85){
      tmp.copy(position).addScaledVector(right,f.sign*.112).addScaledVector(forward,speed*(remaining+duty/(2*frequency)));
      tmp.y=surface(sampleGround,tmp,position.y);f.goal.lerp(tmp,u<.05?1:1-Math.exp(-dt*18));
     }
     const t=lerp(ease(u),poseCurve(RUN_ADVANCE,u),runMix);
     const rise=lerp(poseCurve(WALK_LIFT,u),poseCurve(RUN_LIFT,u),runMix);
     f.point.lerpVectors(f.start,f.goal,t);f.point.y+=rise+Math.sin(Math.PI*u)*Math.min(.14,Math.abs(f.goal.y-f.start.y)*.45);
     f.roll=lerp(poseCurve(WALK_ROLL,u),poseCurve(RUN_ROLL,u),runMix);f.contact=false;f.plantedHeading=heading;
    }
    f.wasStance=stance;
   }else if(jumpStage==='anticipate'||jumpStage==='land'){
    f.point.copy(f.anchor);f.contact=true;f.roll=0;f.wasStance=true;
   }else{
    // Finish the step, then bring the trailing foot home with an unloaded settling step.
    tmp.copy(position).addScaledVector(right,f.sign*.112);tmp.y=surface(sampleGround,tmp,position.y);
    if(!f.settling&&(!f.contact||(f.point.distanceTo(tmp)>.13&&feet[1-i].contact&&!feet[1-i].settling))){f.settling=true;f.settleTime=0;f.start.copy(f.point);f.goal.copy(tmp);}
    if(f.settling){f.settleTime+=dt;const u=clamp(f.settleTime/.24,0,1);f.point.lerpVectors(f.start,f.goal,ease(u));f.point.y+=Math.sin(Math.PI*u)*.045;f.contact=false;f.plantedHeading=heading;if(u===1){f.anchor.copy(f.goal);f.point.copy(f.anchor);f.contact=true;f.wasStance=true;f.settling=false;}}
    f.roll=lerp(f.roll,0,blend);
    if(f.contact)f.point.copy(f.anchor);
   }
   const contactHeight=surface(sampleGround,f.point,position.y);f.surface=contactHeight;
   // Roll about the heel or the forefoot rather than rotating through the floor.
   const heel=-.052,toe=.149,ankleHeight=.095*S;
   let soleHeight=ankleHeight*Math.cos(f.roll)+Math.max(heel*Math.sin(f.roll),toe*Math.sin(f.roll));
   if(f.contact){const toeAngle=-Math.max(0,f.roll)*.65,hinge=legs[i].toe.userData.bindPosition;let low=Infinity;
    for(const sample of soles[i]){const p=sample.p.clone(),bent=p.clone().sub(hinge).applyAxisAngle(V(1,0,0),toeAngle).add(hinge);p.lerp(bent,sample.toeWeight);p.y*=.985;p.applyAxisAngle(V(1,0,0),f.roll);low=Math.min(low,p.y);}if(Number.isFinite(low))soleHeight=-low;
   }
   const pivot=f.roll<0?heel:toe;
   f.ankleTarget.copy(f.point).addScaledVector(FORWARD.clone().applyAxisAngle(UP,f.plantedHeading),pivot*(1-Math.cos(f.roll))+ankleHeight*Math.sin(f.roll));f.ankleTarget.y+=soleHeight;
   f.orientation.setFromAxisAngle(UP,f.plantedHeading).multiply(footQ.setFromAxisAngle(V(1,0,0),f.roll));
  }
  const gait=phase*TAU,stepPhase=(phase*2)%1;
  // Walk rises over the supporting leg; running compresses after contact, then rises into flight.
  let bob=lerp(-.028-.025*Math.cos(gait*2-.3),-.022-.035*Math.cos(gait*2-1.07),runMix)*weight;
  if(jumpStage==='anticipate')bob=-.235*ease(jumpT);
  if(jumpStage==='air')bob=-.035;
  if(jumpStage==='land')bob=-.225*Math.sin(Math.PI*clamp(jumpT,0,1))-.045*(1-ease(jumpT));
  pelvis.position.copy(pelvis.userData.bindPosition);pelvis.position.x+=Math.sin(gait-.45)*lerp(.014,.007,runMix)*weight;pelvis.rotation.set(0,Math.cos(gait)*lerp(.065,.085,runMix)*weight,Math.sin(gait)*lerp(.025,.014,runMix)*weight);
  pelvis.position.y+=bob;group.updateMatrixWorld(true);
  // Lower the pelvis just enough to keep each planted ankle reachable on stairs.
  let correction=0;
  for(let i=0;i<2;i++){if(!feet[i].contact)continue;legs[i].hip.getWorldPosition(worldHip);const target=feet[i].ankleTarget,horizontal=Math.hypot(worldHip.x-target.x,worldHip.z-target.z),length=legs[i].upper+legs[i].lower-.003;const available=Math.sqrt(Math.max(.08,length*length-horizontal*horizontal));correction=Math.min(correction,target.y+available-worldHip.y);}
  const desiredY=bob+clamp(correction,-.26,0);pelvisY=Math.min(desiredY,lerp(pelvisY,desiredY,1-Math.exp(-dt*24)));pelvis.position.y=pelvis.userData.bindPosition.y+pelvisY;
  spine.rotation.set(lerp(.012,.125,runMix)*weight+Math.sin(time*1.7)*.003,-pelvis.rotation.y*1.45,-pelvis.rotation.z*.7);spine.scale.y=1+Math.sin(time*1.7)*.0015;
  let armSwing=Math.cos(gait-.18)*lerp(.30,.60,runMix)*weight,armBase=lerp(.06,.23,runMix)*weight,elbow=lerp(.25,1.40,runMix)*weight+.07*(1-weight);
  if(jumpStage==='anticipate'){armSwing=0;armBase=jumpT<.65?.65*ease(jumpT/.65):lerp(.65,-1.55,ease((jumpT-.65)/.35));elbow=.25;}
  if(air){armSwing=0;armBase=vy>0?lerp(-1.8,-1.2,1-clamp(vy/4.5,0,1)):-.75;elbow=.55;}
  if(jumpStage==='land'){armSwing=0;armBase=-.75*(1-ease(jumpT));elbow=.5*(1-ease(jumpT))+.07;}
  arms.forEach((a,i)=>{const side=i===0?-1:1,swing=i===0?armSwing:-armSwing;
   a.shoulder.rotation.set(lerp(a.shoulder.rotation.x,armBase+swing,1-Math.exp(-dt*20)),side*.045*weight,-side*.19);
   // Retarget the A-pose upper arm and forearm into a relaxed, narrow swing plane.
   const flex=elbow+(jumpStage==='ground'?Math.max(0,-swing)*lerp(.22,.32,runMix):0);
   a.elbow.rotation.set(lerp(a.elbow.rotation.x,-flex,1-Math.exp(-dt*20)),0,-side*.10);
   a.wrist.rotation.set(.02,-side*.95*runMix*weight,side*.025);
   if(jumpStage!=='ground'||air){a.shoulder.rotation.y=0;a.shoulder.rotation.z=-side*.10;a.elbow.rotation.z=0;a.wrist.rotation.set(.03,0,-side*runMix*.22);}
  });
  group.updateMatrixWorld(true);legs.forEach((leg,i)=>solveLeg(leg,feet[i],forward));group.updateMatrixWorld(true);mesh.skeleton.update();
  previousJump=air?'air':jumpStage;lastPosition.copy(position);lastHeading=heading;
 }
 return {group,mesh,bones,feet,legs,arms,update,reset:()=>{feet.forEach(f=>f.initialized=false);weight=0;phase=0;runMix=0;pelvisY=0;},getDebug:()=>({phase,runMix,pelvisY,feet:feet.map(f=>({contact:f.contact,point:f.point.toArray(),ankle:f.ankleTarget.toArray(),phase:f.phase,roll:f.roll}))})};
}

export function createFootShadows(scene){
 const shadows=Array.from({length:2},()=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,uniforms:{opacity:{value:.2}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 vUv;uniform float opacity;void main(){vec2 p=(vUv-.5)*2.;float a=exp(-dot(p,p)*3.7)*smoothstep(1.,.7,length(p));gl_FragColor=vec4(.22,.25,.28,a*opacity);}'}));m.rotation.x=-Math.PI/2;m.renderOrder=2;scene.add(m);return m;});
 const flat=new THREE.Quaternion().setFromAxisAngle(V(1,0,0),-Math.PI/2);
 return {update(feet,heading,landing=0){feet.forEach((f,i)=>{const s=shadows[i],height=Math.max(0,f.point.y-f.surface);s.visible=Number.isFinite(f.surface)&&height<1.4;s.position.set(f.point.x,f.surface+.009,f.point.z);s.quaternion.setFromAxisAngle(UP,f.plantedHeading).multiply(flat);const spread=1+height*.7;s.scale.set(.23*spread,.38*spread,1);s.material.uniforms.opacity.value=(f.contact?.30+landing*.055:.20)*Math.exp(-height*5);});}};
}

