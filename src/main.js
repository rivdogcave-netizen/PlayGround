import * as THREE from 'three';
import './style.css';

const canvas = document.querySelector('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#9aa9a0');
scene.fog = new THREE.FogExp2('#aab6aa', 0.00082);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 2200);
camera.position.set(0, 6, -12);

const hemi = new THREE.HemisphereLight(0xdde9ed, 0x394233, 2.0); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffefd5, 3.0); sun.position.set(-150, 230, -90); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left = -220; sun.shadow.camera.right = 220; sun.shadow.camera.top = 220; sun.shadow.camera.bottom = -220; sun.shadow.camera.near = 10; sun.shadow.camera.far = 600; sun.shadow.bias = -0.00035; scene.add(sun);

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const V3 = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const terrainHeight = (x,z) => -2.2 + 2.7*Math.sin(x*.008 + Math.sin(z*.006)*1.7) + 1.8*Math.sin(z*.013+x*.004) + .9*Math.sin(x*.031-z*.022) + .38*Math.sin(z*.075+x*.041);
const centerAt = t => {
  const a=t*Math.PI*2;
  const r=1 + .14*Math.sin(3*a+.3) + .07*Math.sin(5*a-1.2);
  return V3(Math.cos(a)*(310*r), 1.5+6*Math.sin(2*a+.4)+3*Math.sin(5*a-1.1), Math.sin(a)*(225*(1+.10*Math.cos(2*a+.7))));
};
const TRACK_N=560, track=[];
for(let i=0;i<=TRACK_N;i++){const t=i/TRACK_N,c=centerAt(t),next=centerAt((i+1)/TRACK_N),prev=centerAt((i-1)/TRACK_N);const tangent=V3(next.x-prev.x,0,next.z-prev.z).normalize();track.push({x:c.x,y:c.y,z:c.z,tx:tangent.x,tz:tangent.z, nx:-tangent.z,nz:tangent.x,t:i/TRACK_N});}
function nearestTrack(x,z){let best=Infinity,bestS=0,bestL=0,bestI=0;for(let i=0;i<TRACK_N;i++){const a=track[i],b=track[i+1],dx=b.x-a.x,dz=b.z-a.z,q=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1),px=a.x+dx*q,pz=a.z+dz*q,ex=x-px,ez=z-pz,d=ex*ex+ez*ez;if(d<best){best=d;bestS=lerp(a.t,b.t,q);bestL=ex*(-a.tz)+ez*a.tx;bestI=i;}}return{distance:Math.sqrt(best),side:bestL,t:bestS,index:bestI};}
function surfaceAt(x,z){const near=nearestTrack(x,z),i=near.index,a=track[i],b=track[i+1],q=clamp((near.t-a.t)/(b.t-a.t||1),0,1),roadY=lerp(a.y,b.y,q);const onRoad=Math.abs(near.side)<6.4;const ground=terrainHeight(x,z);return{y:onRoad?roadY:ground,road:onRoad,side:near.side,t:near.t,rough:Math.sin(x*1.71+z*.53)*.018+Math.sin(z*2.13-x*.7)*.012};}

// Broad, sculpted landscape mesh. Its vertex heights are also used by suspension contact queries.
const terrainGeo=new THREE.PlaneGeometry(1400,1150,150,125);terrainGeo.rotateX(-Math.PI/2);
const pos=terrainGeo.attributes.position;
for(let i=0;i<pos.count;i++){const x=pos.getX(i),z=pos.getZ(i);pos.setY(i,terrainHeight(x,z));}
terrainGeo.computeVertexNormals();
const terrainMat=new THREE.MeshStandardMaterial({color:'#667458',roughness:1,vertexColors:false});
const terrain=new THREE.Mesh(terrainGeo,terrainMat);terrain.receiveShadow=true;scene.add(terrain);
// Low-poly bands of distant forest and rocky ridgelines add scale behind the course.
const ridgeMat=new THREE.MeshStandardMaterial({color:'#465344',roughness:1});
for(let i=0;i<38;i++){const angle=i/38*Math.PI*2, dist=620+(i%5)*38, h=35+(i*37%53), r=44+(i*17%36);const ridge=new THREE.Mesh(new THREE.ConeGeometry(r,h,5),ridgeMat);ridge.position.set(Math.cos(angle)*dist,h/2-5,Math.sin(angle)*dist);ridge.rotation.y=i*1.7;ridge.receiveShadow=true;scene.add(ridge);}

function makeRoad(){
 const vertices=[],colors=[],indices=[];const roadCol=new THREE.Color('#80694b'),shoulderCol=new THREE.Color('#988064');
 for(let i=0;i<=TRACK_N;i++){const p=track[i],width=5.2, shoulder=8.8;for(const d of [-shoulder,-width,width,shoulder]){const isShoulder=Math.abs(d)>width, wobble=Math.sin(i*7.31)*.025;vertices.push(p.x+p.nx*d,p.y+(isShoulder?-.12:0)+wobble,p.z+p.nz*d);const patch=Math.sin(i*.36)*.035+Math.sin(i*1.73)*.025;const c=(isShoulder?shoulderCol:roadCol).clone().multiplyScalar(1+patch);colors.push(c.r,c.g,c.b);}}
 for(let i=0;i<TRACK_N;i++){for(let lane=0;lane<3;lane++){const a=i*4+lane,b=a+1,c=a+4,d=c+1;indices.push(a,c,b,b,c,d);}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.97,side:THREE.DoubleSide}));m.receiveShadow=true;scene.add(m);
 // Crushed gravel road edge and intermittent painted direction boards.
 const edgeMat=new THREE.MeshStandardMaterial({color:'#d5c4a0',roughness:.8});
 for(let i=18;i<TRACK_N;i+=7){const p=track[i];for(const side of [-1,1]){const board=new THREE.Mesh(new THREE.BoxGeometry(.08,.45,.95),edgeMat);board.position.set(p.x+p.nx*side*7.7,p.y+.28,p.z+p.nz*side*7.7);board.rotation.y=Math.atan2(p.tx,p.tz);scene.add(board);}}
 // Start/finish gantry crosses the road at the starting line.
 const gate=new THREE.Group();const gateMat=new THREE.MeshStandardMaterial({color:'#d5ff5c',roughness:.5,emissive:'#26330a'});const beam=new THREE.Mesh(new THREE.BoxGeometry(13,.25,.35),gateMat);beam.position.y=5.1;gate.add(beam);for(const s of [-1,1]){const leg=new THREE.Mesh(new THREE.BoxGeometry(.26,5.1,.26),gateMat);leg.position.set(s*6.1,2.55,0);gate.add(leg);}const label=document.createElement('canvas');label.width=512;label.height=128;const ctx=label.getContext('2d');ctx.fillStyle='#d5ff5c';ctx.fillRect(0,0,512,128);ctx.fillStyle='#182015';ctx.font='bold 66px Arial';ctx.textAlign='center';ctx.fillText('GRAVELHEART  /  START',256,86);const tex=new THREE.CanvasTexture(label);const sign=new THREE.Mesh(new THREE.PlaneGeometry(9,2.25),new THREE.MeshBasicMaterial({map:tex}));sign.position.set(0,4.35,.24);gate.add(sign);gate.position.set(track[0].x,track[0].y,track[0].z);gate.rotation.y=Math.atan2(track[0].tx,track[0].tz);scene.add(gate);
}
makeRoad();

// Trees and rocks are genuine scene geometry placed away from the road corridor.
const trees=[];const trunkMat=new THREE.MeshStandardMaterial({color:'#4b3d2b',roughness:1}),leafMats=['#293d2c','#334a31','#40543a','#26392b'].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:1}));
let seed=18473;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
for(let i=0;i<520;i++){const x=(rand()-.5)*1250,z=(rand()-.5)*1000;if(Math.abs(x)>680||Math.abs(z)>540)continue;const n=nearestTrack(x,z);if(n.distance<14)continue;const h=terrainHeight(x,z);const group=new THREE.Group();const scale=.75+rand()*1.15;const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.17*scale,.34*scale,3.4*scale,6),trunkMat);trunk.position.y=1.7*scale;trunk.castShadow=true;group.add(trunk);for(let j=0;j<3;j++){const cone=new THREE.Mesh(new THREE.ConeGeometry((2.15-j*.35)*scale,(3.3-j*.25)*scale,7),leafMats[(i+j)%leafMats.length]);cone.position.y=(3.25+j*1.28)*scale;cone.rotation.y=rand()*6;cone.castShadow=true;group.add(cone);}group.position.set(x,h,z);group.rotation.y=rand()*6;scene.add(group);trees.push({x,z,r:1.1*scale});}
const rockMat=new THREE.MeshStandardMaterial({color:'#696d5f',roughness:1});for(let i=0;i<110;i++){let x=(rand()-.5)*1120,z=(rand()-.5)*900;if(nearestTrack(x,z).distance<12)continue;let s=.6+rand()*2;const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(s,0),rockMat);rock.position.set(x,terrainHeight(x,z)+s*.5,z);rock.scale.y=.55;rock.rotation.set(rand(),rand()*6,rand());rock.castShadow=true;rock.receiveShadow=true;scene.add(rock);}

// Procedural rally car, built as a hierarchy so the suspension and steering are visible.
const carRoot=new THREE.Group();scene.add(carRoot);const chassis=new THREE.Group();carRoot.add(chassis);
const limeMat=new THREE.MeshStandardMaterial({color:'#bce74b',metalness:.27,roughness:.3});const darkMat=new THREE.MeshStandardMaterial({color:'#171b1a',metalness:.35,roughness:.38});const glassMat=new THREE.MeshPhysicalMaterial({color:'#243237',metalness:.55,roughness:.18,clearcoat:.9,transparent:true,opacity:.9});const rubberMat=new THREE.MeshStandardMaterial({color:'#141615',roughness:.95});const alloyMat=new THREE.MeshStandardMaterial({color:'#aeb5aa',metalness:.72,roughness:.25});const lampMat=new THREE.MeshStandardMaterial({color:'#fff2c7',emissive:'#fff0b9',emissiveIntensity:2.2});
const body=new THREE.Mesh(new THREE.BoxGeometry(1.82,.58,3.85),limeMat);body.position.y=.05;body.castShadow=true;body.receiveShadow=true;chassis.add(body);
const hood=new THREE.Mesh(new THREE.BoxGeometry(1.72,.25,1.05),limeMat);hood.position.set(0,.34,1.26);chassis.add(hood);
const nose=new THREE.Mesh(new THREE.BoxGeometry(1.54,.18,.28),darkMat);nose.position.set(0,-.12,1.91);chassis.add(nose);
const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.36,.66,1.55),limeMat);cabin.position.set(0,.61,-.1);cabin.castShadow=true;chassis.add(cabin);
const windshield=new THREE.Mesh(new THREE.BoxGeometry(1.27,.47,.07),glassMat);windshield.position.set(0,.75,.68);windshield.rotation.x=-.42;chassis.add(windshield);
const rearGlass=new THREE.Mesh(new THREE.BoxGeometry(1.22,.42,.07),glassMat);rearGlass.position.set(0,.76,-.86);rearGlass.rotation.x=.42;chassis.add(rearGlass);
for(const side of [-1,1]){const windowMesh=new THREE.Mesh(new THREE.BoxGeometry(.055,.39,.94),glassMat);windowMesh.position.set(side*.697,.73,-.12);chassis.add(windowMesh);const head=new THREE.Mesh(new THREE.BoxGeometry(.35,.13,.08),lampMat);head.position.set(side*.57,.18,1.98);chassis.add(head);const tail=new THREE.Mesh(new THREE.BoxGeometry(.34,.13,.08),new THREE.MeshStandardMaterial({color:'#ff3b28',emissive:'#a51a10',emissiveIntensity:1.5}));tail.position.set(side*.59,.16,-1.98);chassis.add(tail);const flare=new THREE.Mesh(new THREE.BoxGeometry(.17,.42,1.53),darkMat);flare.position.set(side*.88,-.02,0);chassis.add(flare);}
const spoiler=new THREE.Mesh(new THREE.BoxGeometry(1.8,.09,.35),darkMat);spoiler.position.set(0,.82,-1.78);chassis.add(spoiler);for(const x of [-.65,.65]){const bar=new THREE.Mesh(new THREE.BoxGeometry(.06,.38,.06),darkMat);bar.position.set(x,.65,-1.77);chassis.add(bar);}
// Livery stripe and rally number panels
const stripe=new THREE.Mesh(new THREE.BoxGeometry(.16,.02,3.35),darkMat);stripe.position.set(0,.35,.03);chassis.add(stripe);
const wheels=[];
for(const z of [-1.27,1.28])for(const x of [-.94,.94]){const pivot=new THREE.Group();pivot.position.set(x,-.29,z);chassis.add(pivot);const tire=new THREE.Mesh(new THREE.CylinderGeometry(.37,.37,.24,20),rubberMat);tire.rotation.z=Math.PI/2;tire.castShadow=true;pivot.add(tire);const rim=new THREE.Mesh(new THREE.CylinderGeometry(.22,.22,.255,12),alloyMat);rim.rotation.z=Math.PI/2;pivot.add(rim);for(let k=0;k<5;k++){const spoke=new THREE.Mesh(new THREE.BoxGeometry(.035,.22,.045),darkMat);spoke.position.set(0,Math.sin(k*Math.PI*2/5)*.11,Math.cos(k*Math.PI*2/5)*.11);rim.add(spoke);}wheels.push({pivot,tire,x,z,front:z>0,spin:0,compression:0});}
// Rally lamps on the nose and a small driver helmet.
for(const x of [-.35,0,.35]){const lamp=new THREE.Mesh(new THREE.CylinderGeometry(.105,.105,.11,12),lampMat);lamp.rotation.x=Math.PI/2;lamp.position.set(x,.28,1.83);chassis.add(lamp);}
const helmet=new THREE.Mesh(new THREE.SphereGeometry(.18,12,8),new THREE.MeshStandardMaterial({color:'#f1e8d3',roughness:.45}));helmet.position.set(0,.84,-.12);chassis.add(helmet);

// Dust particles follow the car; they are intentionally lightweight points, not car animation.
const dustCount=180,dustGeo=new THREE.BufferGeometry(),dustPos=new Float32Array(dustCount*3),dustAlpha=new Float32Array(dustCount);for(let i=0;i<dustCount;i++){dustPos[i*3+1]=-1000;dustAlpha[i]=0;}dustGeo.setAttribute('position',new THREE.BufferAttribute(dustPos,3));const dustMat=new THREE.PointsMaterial({color:'#b9a17b',size:1.3,transparent:true,opacity:.24,depthWrite:false,sizeAttenuation:true});const dust=new THREE.Points(dustGeo,dustMat);scene.add(dust);const dustLife=new Float32Array(dustCount);let dustIndex=0;

const state={x:track[0].x-track[0].tx*4,z:track[0].z-track[0].tz*4,y:track[0].y+1.0,yaw:Math.atan2(track[0].tx,track[0].tz),vx:0,vz:0,vy:0,yawRate:0,steer:0,throttle:0,brake:0,handbrake:0,gear:1,rpm:1200,wheelSpin:0,travel:0,elapsed:0,bestSpeed:0,started:false,finished:false,damage:0,previousT:0,lapStarted:false};
carRoot.position.set(state.x,state.y,state.z);carRoot.rotation.y=state.yaw;
const keys=new Set();let muted=false,audioCtx=null,engineOsc=null,engineGain=null;
function startAudio(){if(muted)return;try{audioCtx??=new AudioContext();if(audioCtx.state==='suspended')audioCtx.resume();if(!engineOsc){engineOsc=audioCtx.createOscillator();engineGain=audioCtx.createGain();engineOsc.type='sawtooth';engineOsc.frequency.value=55;engineGain.gain.value=.012;engineOsc.connect(engineGain).connect(audioCtx.destination);engineOsc.start();}}catch{}}
function setKey(k,on){if(on)keys.add(k);else keys.delete(k);}
addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();setKey(k,true);if(k==='r')resetCar();if(k==='escape'&&state.started)pauseGame();});addEventListener('keyup',e=>setKey(e.key.toLowerCase(),false));
document.querySelectorAll('.mobile-controls button').forEach(btn=>{const k=btn.dataset.key;const down=e=>{e.preventDefault();setKey(k,true);};const up=e=>{e.preventDefault();setKey(k,false);};btn.addEventListener('pointerdown',down);btn.addEventListener('pointerup',up);btn.addEventListener('pointerleave',up);btn.addEventListener('pointercancel',up);});
document.querySelector('#sound-toggle').addEventListener('click',()=>{muted=!muted;document.querySelector('#sound-toggle span').textContent=muted?'OFF':'ON';if(engineGain&&audioCtx)engineGain.gain.setTargetAtTime(muted?0:.012,audioCtx.currentTime,.1);});
document.querySelector('#start-button').addEventListener('click',()=>{startAudio();beginStage();});document.querySelector('#restart-button').addEventListener('click',()=>{document.querySelector('#finish-screen').classList.add('hidden');resetCar();beginStage();});
function beginStage(){if(state.started)return;document.querySelector('#start-screen').classList.add('hidden');const msg=document.querySelector('#message');msg.classList.add('visible');let count=3;msg.querySelector('.countdown').textContent='3';const timer=setInterval(()=>{count--;msg.querySelector('.countdown').textContent=count>0?String(count):'GO!';if(count===0){state.started=true;state.lapStarted=true;state.elapsed=0;setTimeout(()=>msg.classList.remove('visible'),650);clearInterval(timer);} },700);}
function pauseGame(){state.started=false;document.querySelector('#start-screen').classList.remove('hidden');}
function resetCar(){const near=nearestTrack(state.x,state.z),p=track[near.index];state.x=p.x-p.tx*5;state.z=p.z-p.tz*5;state.y=p.y+1;state.yaw=Math.atan2(p.tx,p.tz);state.vx=state.vz=state.vy=state.yawRate=0;state.travel=0;state.elapsed=0;state.started=false;state.finished=false;state.lapStarted=false;state.previousT=p.t;carRoot.position.set(state.x,state.y,state.z);carRoot.rotation.set(0,state.yaw,0);document.querySelector('#finish-screen').classList.add('hidden');document.querySelector('#start-screen').classList.remove('hidden');}

const clock=new THREE.Clock();let frame=0,shake=0;const up=V3(0,1,0);
function spawnDust(){const i=dustIndex++%dustCount;dustPos[i*3]=state.x-state.vx*.04+(rand()-.5)*.8;dustPos[i*3+1]=state.y-.35;dustPos[i*3+2]=state.z-state.vz*.04+(rand()-.5)*.8;dustLife[i]=1;}
function updatePhysics(dt){if(!state.started||state.finished)return;const steerInput=(keys.has('a')||keys.has('arrowleft')?1:0)-(keys.has('d')||keys.has('arrowright')?1:0);const throttle=(keys.has('w')||keys.has('arrowup')?1:0),brake=(keys.has('s')||keys.has('arrowdown')?1:0),hb=keys.has(' ')||keys.has('space')?1:0;state.throttle=throttle;state.brake=brake;state.handbrake=hb;
 const speed=Math.hypot(state.vx,state.vz),forwardX=Math.sin(state.yaw),forwardZ=Math.cos(state.yaw),rightX=Math.cos(state.yaw),rightZ=-Math.sin(state.yaw);let longitudinal=state.vx*forwardX+state.vz*forwardZ,lateral=state.vx*rightX+state.vz*rightZ;
 const steerTarget=steerInput*(.64/(1+speed*.055));state.steer=lerp(state.steer,steerTarget,1-Math.exp(-dt*5.5));
 const center=nearestTrack(state.x,state.z),surface=surfaceAt(state.x,state.z),trackDistance=center.distance,offRoad=trackDistance>5.6;let grip=offRoad?.52:1.0;if(!offRoad){const a=center.t;if((a>.19&&a<.235)||(a>.56&&a<.585))grip=.77;}if(Math.abs(state.x)>500&&Math.abs(state.z)>400)grip*=.65;
 const gearRatios=[0,3.25,2.18,1.57,1.22,.97,.78];const enginePower=10.7;const reverse=longitudinal<-.7&&brake>.25;let drive=0;if(reverse)drive=-5.2*brake;else drive=throttle*enginePower*gearRatios[state.gear]/gearRatios[1];
 if(brake>0&&!reverse){const brakeForce=Math.min(Math.abs(longitudinal)/Math.max(dt,.001),22*brake);drive-=Math.sign(longitudinal)*brakeForce;}if(hb){drive-=Math.sign(longitudinal)*Math.min(Math.abs(longitudinal)/Math.max(dt,.001),5);}
 const rolling=.23+speed*.016;drive-=Math.sign(longitudinal)*Math.min(rolling,Math.abs(longitudinal)/Math.max(dt,.001));
 const wheelBase=2.55,steerAngle=state.steer*(.82/(1+speed*.03));const desiredYaw=longitudinal/wheelBase*Math.tan(steerAngle);const rearSlide=hb?1.65:1;const targetYaw=desiredYaw*grip*rearSlide + clamp(lateral/Math.max(Math.abs(longitudinal),4),-1.2,1.2)*(.18+speed*.008)*(1-grip*.55);state.yawRate=lerp(state.yawRate,targetYaw,1-Math.exp(-dt*(1.3+grip*2.5)));state.yaw+=state.yawRate*dt;
 longitudinal+=drive*dt;const lateralGrip=(hb?.65:1)*grip;const lateralForce=-lateral*(2.2+Math.min(speed,30)*.7)*lateralGrip; lateral+=lateralForce*dt;const maxGrip=4.2*grip;const slipAccel=Math.abs(lateralForce);if(slipAccel>maxGrip*4)lateral*=Math.exp(-dt*.55);
 // Wheel contacts independently sample the actual road/terrain surface; springs contribute to body heave.
 let suspensionForce=0,groundAverage=0,contactCount=0;for(const w of wheels){const wx=state.x+Math.cos(state.yaw)*w.x+Math.sin(state.yaw)*w.z,wz=state.z-Math.sin(state.yaw)*w.x+Math.cos(state.yaw)*w.z;const ground=surfaceAt(wx,wz);const compression=clamp(.52+ground.y+.35-state.y,-.07,.48);const wheelVelocity=(compression-w.compression)/Math.max(dt,.001);w.compression=lerp(w.compression,compression,Math.min(1,dt*18));suspensionForce+=clamp(compression*105+wheelVelocity*4,-12,78);groundAverage+=ground.y;contactCount++;if(w.front)w.pivot.rotation.y=state.steer*.72;w.spin+=longitudinal*dt/.37;w.tire.rotation.x=w.spin;w.pivot.position.y=-.49 + w.compression*.72;}
 suspensionForce/=contactCount;state.vy+=(suspensionForce-21)*dt;state.vy*=Math.exp(-dt*1.65);state.y+=state.vy*dt;
 const accLong=drive,accLat=lateralForce;state.x+=(forwardX*longitudinal+rightX*lateral)*dt;state.z+=(forwardZ*longitudinal+rightZ*lateral)*dt;
 // Deflect off trees and rocks rather than allowing the car to pass through scenery.
 let impact=false;for(const tree of trees){const dx=state.x-tree.x,dz=state.z-tree.z,d=Math.hypot(dx,dz),limit=tree.r+1.15;if(d<limit&&d>.001){const nx=dx/d,nz=dz/d;state.x=tree.x+nx*limit;state.z=tree.z+nz*limit;state.vx=state.vx*.42+nx*2.5;state.vz=state.vz*.42+nz*2.5;state.damage=clamp(state.damage+1,0,100);impact=true;}}
 if(impact){document.querySelector('#damage-flash').classList.add('hit');setTimeout(()=>document.querySelector('#damage-flash').classList.remove('hit'),180);}
 const targetY=groundAverage/contactCount+.78;if(state.y<targetY-.15){state.y=targetY-.15;state.vy=Math.max(state.vy,0);}if(state.y>surface.y+3.5){state.vy-=9.8*dt;}
 // Chassis pitch/roll show weight transfer and suspension response, distinct from rigid-body position.
 const pitchTarget=clamp(-accLong*.018,-.2,.2)+clamp(state.vy*.025,-.1,.1);const rollTarget=clamp(accLat*.013,-.22,.22);chassis.rotation.x=lerp(chassis.rotation.x,pitchTarget,1-Math.exp(-dt*5));chassis.rotation.z=lerp(chassis.rotation.z,rollTarget,1-Math.exp(-dt*5));
 const rpmBase=900+Math.abs(longitudinal)*400*gearRatios[state.gear];state.rpm=lerp(state.rpm,clamp(rpmBase,900,7800),1-Math.exp(-dt*4));if(state.rpm>7200&&state.gear<6){state.gear++;}else if(state.rpm<2800&&state.gear>1)state.gear--;if(longitudinal< -1)state.gear=-1;else if(state.gear<1)state.gear=1;
 const distanceMoved=speed*dt;state.travel+=distanceMoved;state.elapsed+=dt;state.bestSpeed=Math.max(state.bestSpeed,speed*3.6);if(speed>2&&offRoad)for(let n=0;n<3;n++)spawnDust();if(speed>3&&grip<.8)for(let n=0;n<2;n++)spawnDust();
 let progress=nearestTrack(state.x,state.z).t;let delta=progress-state.previousT;if(delta<-.5)delta+=1;if(delta>.5)delta-=1;if(state.started&&progress<.015&&state.previousT>.985&&state.elapsed>25){state.finished=true;document.querySelector('#finish-time').textContent=formatTime(state.elapsed);document.querySelector('#finish-speed').textContent=String(Math.round(state.bestSpeed)).padStart(3,'0')+' KM/H';document.querySelector('#finish-screen').classList.remove('hidden');}state.previousT=progress;
}
function formatTime(seconds){const m=Math.floor(seconds/60),s=seconds%60;return`${String(m).padStart(2,'0')}:${s.toFixed(3).padStart(6,'0')}`;}

const cameraTarget=V3(),cameraPos=V3(),cameraLook=V3();function updateCamera(dt){const forward=V3(Math.sin(state.yaw),0,Math.cos(state.yaw)),speed=Math.hypot(state.vx,state.vz);cameraTarget.set(state.x,state.y+1.1,state.z);const behind=10.5+speed*.13;cameraPos.set(state.x-forward.x*behind,state.y+4.1+speed*.018,state.z-forward.z*behind);camera.position.lerp(cameraPos,1-Math.exp(-dt*3.2));cameraLook.copy(cameraTarget).addScaledVector(forward,3+speed*.08);if(speed>12){const shakeAmt=Math.min(.09,(speed-12)*.0015);camera.position.x+=(rand()-.5)*shakeAmt;camera.position.y+=(rand()-.5)*shakeAmt;}camera.lookAt(cameraLook);const targetFov=62+Math.min(speed*.22,11);camera.fov=lerp(camera.fov,targetFov,1-Math.exp(-dt*2));camera.updateProjectionMatrix();}
function updateDust(dt){for(let i=0;i<dustCount;i++){if(dustLife[i]>0){dustLife[i]-=dt*.48;dustPos[i*3]-=state.vx*dt*.3;dustPos[i*3+1]+=dt*(.4+dustLife[i]);dustPos[i*3+2]-=state.vz*dt*.3;}else dustPos[i*3+1]=-1000;}dustGeo.attributes.position.needsUpdate=true;}
const ui={speed:document.querySelector('#speed'),gear:document.querySelector('#gear'),rpm:document.querySelector('#rpm-label'),rpmbar:document.querySelector('#rpm-bar'),distance:document.querySelector('#distance'),fill:document.querySelector('#progress-fill'),marker:document.querySelector('#progress-marker'),mapcar:document.querySelector('#map-car'),note:document.querySelector('#pace-note')};let uiTick=0;
function updateUI(dt){uiTick+=dt;if(uiTick<.08)return;uiTick=0;const speed=Math.hypot(state.vx,state.vz),kmh=Math.round(speed*3.6);ui.speed.textContent=String(kmh).padStart(3,'0');ui.gear.textContent=state.gear===-1?'R':String(state.gear);ui.rpm.textContent=Math.round(state.rpm).toLocaleString();ui.rpmbar.style.width=`${clamp((state.rpm-900)/6900*100,3,100)}%`;const p=nearestTrack(state.x,state.z).t;ui.distance.innerHTML=`${(p*8.4).toFixed(2)} <small>/ 8.40 KM</small>`;ui.fill.style.width=`${p*100}%`;ui.marker.style.left=`${p*100}%`;const mx=14+p*127,my=71-Math.sin(p*Math.PI*2)*22;ui.mapcar.setAttribute('transform',`translate(${mx} ${my}) rotate(${state.yaw*180/Math.PI})`);if(state.started){const notes=['LEFT 4','RIGHT 3','LEFT 5','RIGHT 2','CREST','LEFT 3','RIGHT 4','HAIRPIN'];const ni=Math.floor((p*8)%notes.length);ui.note.querySelector('strong').innerHTML=`${notes[ni]} <i>·</i> ${ni%3===0?'TIGHTENS':'LONG'}`;ui.note.querySelector('small').textContent=kmh>90?'OVER CREST, 80':'CAUTION, KEEP MOMENTUM';ui.note.querySelector('.note-distance').innerHTML=`${Math.max(20,Math.round(130-(p*997%110)))}<span>M</span>`;}}

function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);updatePhysics(dt);carRoot.position.set(state.x,state.y,state.z);carRoot.rotation.y=state.yaw;updateCamera(dt);updateDust(dt);updateUI(dt);if(engineOsc&&audioCtx){engineOsc.frequency.setTargetAtTime(42+state.rpm*.027,audioCtx.currentTime,.04);engineGain.gain.setTargetAtTime(muted?0:.007+state.throttle*.009,audioCtx.currentTime,.1);}renderer.render(scene,camera);frame++;}
updateCamera(1);animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(innerWidth,innerHeight);});
