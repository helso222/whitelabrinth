// Deterministic rules, independent of rendering and wall-clock time.
export const nodeKey=p=>`${p.i},${p.j},${p.k}`;
export function stairPoint(link,t){
 const [a,b]=link,dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz),along=Math.max(0,Math.min(length,t*length));
 const fraction=Math.max(0,Math.min(1,(along-3.5)/(length-7))),step=Math.ceil(fraction*24-1e-8)/24;
 return {x:a.x+dx*t,z:a.z+dz*t,y:a.y+(b.y-a.y)*step};
}
export class CorridorRules{
 constructor(platforms,links){this.nodes=platforms;this.links=links;this.adj=new Map(platforms.map(p=>[nodeKey(p),[]]));links.forEach((l,i)=>l.forEach((p,side)=>this.adj.get(nodeKey(p)).push({index:i,side})));this.reset();}
 reset(){this.home=this.nodes.find(p=>p.i===0&&p.j===0&&p.k===2)||this.nodes[0];this.current=this.home;this.previous=this.home;this.stage='wandering';this.still=0;this.urge=0;this.loops=0;this.collisions=0;this.legs=0;this.time=0;this.pending=null;this.cooldown=0;this.mouth=null;this.events=[];this.currentEdge=null;}
 pause(){this.still=0;}
 platformAt(p){return this.nodes.find(n=>Math.abs(n.x-p.x)<2.95&&Math.abs(n.z-p.z)<2.95&&Math.abs(n.y-p.y)<.28);}
 mouthAt(p){
  for(const node of this.nodes){if(Math.abs(node.y-p.y)>.3||Math.abs(node.x-p.x)>5||Math.abs(node.z-p.z)>5)continue;
   for(const edge of this.adj.get(nodeKey(node))){const pair=this.links[edge.index],a=pair[edge.side],b=pair[1-edge.side],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz),mx=a.x+dx/len*3.45,mz=a.z+dz/len*3.45;
    if(Math.hypot(p.x-mx,p.z-mz)<.88)return {node,edge:edge.index,normal:{x:dx/len,z:dz/len}};
   }
  }return null;
 }
 edgeAt(p){let best=null,bestDistance=Infinity;
  for(const e of this.adj.get(nodeKey(this.current))||[]){const l=this.links[e.index],a=l[0],b=l[1],dx=b.x-a.x,dz=b.z-a.z,len2=dx*dx+dz*dz,t=((p.x-a.x)*dx+(p.z-a.z)*dz)/len2;
   if(t<.14||t>.86)continue;const q=stairPoint(l,t),d=Math.hypot(p.x-q.x,p.z-q.z);if(d<1.3&&Math.abs(p.y-q.y)<.35&&d<bestDistance){best={...e,t};bestDistance=d;}
  }return best;
 }
 schedule(kind,target){if(this.pending||this.stage!=='wandering')return;this.pending={kind,target,t:0};this.still=0;this.urge=0;this.events.push({type:'fold-start',kind});}
 collide(){if(this.cooldown>0||this.stage!=='wandering'||this.pending)return;this.collisions++;this.schedule('echo',this.current);}
 win(){if(this.stage==='door'){this.stage='won';this.events.push({type:'win'});}}
 drain(){return this.events.splice(0);}
 update({dt,position,speed=0,grounded=true,jumping=false,intent=false,active=true}){
  if(!active){this.pause();return;}dt=Math.min(.05,Math.max(0,dt));this.time+=dt;this.cooldown=Math.max(0,this.cooldown-dt);
  if(this.pending){const pending=this.pending;pending.t+=dt;if(pending.t>=.35){this.current=pending.target;this.previous=pending.target;this.legs=0;this.currentEdge=null;this.pending=null;this.cooldown=2;this.events.push({type:'teleport',kind:pending.kind,target:pending.target});}return;}
  if(this.stage!=='wandering')return;
  const node=grounded?this.platformAt(position):null;
  if(node&&nodeKey(node)!==nodeKey(this.current)){
   this.previous=this.current;this.current=node;this.legs++;this.still=0;
   if(this.legs>=3){this.loops++;this.schedule('route',this.home);return;}
  }
  this.currentEdge=this.edgeAt(position);
  const hurry=Math.max(0,(speed-1.35)/1.35);this.urge=Math.max(0,Math.min(1,this.urge+dt*(hurry>.05?hurry*.65:-1.35)));
  this.mouth=this.mouthAt(position);
  if(this.mouth&&grounded&&!jumping&&!intent&&speed<.035&&this.cooldown===0)this.still+=dt;else this.still=0;
  if(this.still>=5-1e-8){this.stage='door';this.urge=0;this.events.push({type:'reveal',node:this.mouth.node,normal:this.mouth.normal});}
 }
 snapshot(){return {stage:this.stage,loops:this.loops,collisions:this.collisions,junction:nodeKey(this.current),urge:this.urge,stillSeconds:this.still,atStairMouth:!!this.mouth,transition:!!this.pending};}
}
