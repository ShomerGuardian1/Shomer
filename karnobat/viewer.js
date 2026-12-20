import {plan,matches,review} from './data.js'
// Small pinhole projection matching the terrain camera.
const SurveyCamera=(()=>{
 class Vector3{
  constructor(x=0,y=0,z=0){this.set(x,y,z)}
  set(x,y,z){this.x=x;this.y=y;this.z=z;return this}
  project(c){
   const x=this.x-c.position.x,y=this.y-c.position.y,z=this.z-c.position.z
   const h=x*c.sy-z*c.cy,d=h*c.cp-y*c.sp
   if(d<=c.near||d>=c.far)return this.set(0,0,2)
   return this.set((x*c.cy+z*c.sy)*c.fx/d,(y*c.cp+h*c.sp)*c.fy/d,1-2*c.near/d)
  }
 }
 class PerspectiveCamera{
  constructor(fov,aspect,near,far){
   this.position=new Vector3();this.aspect=aspect;this.near=near;this.far=far
   this.fy=1/Math.tan(fov*Math.PI/360);this.updateProjectionMatrix()
  }
  updateProjectionMatrix(){this.fx=this.fy/this.aspect}
  updateMatrixWorld(){}
  lookAt(x,y,z){
   x-=this.position.x;y-=this.position.y;z-=this.position.z
   const h=Math.hypot(x,z)||1e-10,t=Math.hypot(h,y)
   this.sy=x/h;this.cy=-z/h;this.sp=-y/t;this.cp=h/t
  }
 }
 class Object3D{position=new Vector3();scale={setScalar(){}}}
 return {Vector3,PerspectiveCamera,Object3D}
})()
if(typeof module!=='undefined')module.exports=SurveyCamera

;
const byId=id=>document.getElementById(id)
function node(tag,content,cls){
 const e=document.createElement(tag)
 if(content!=null)e.textContent=content
 if(cls)e.className=cls
 return e
}
function button(label,fn,cls,id){
 const e=node('button',label,cls);e.type='button';e.addEventListener('click',fn)
 if(id)e.id=id
 return e
}
function closeCard(){
 const b=button('×',clearStone,'close');b.setAttribute('aria-label','Close stone information');return b
}
function link(label,url){
 const a=node('a',label)
 if(/^https:\/\/(commons\.wikimedia\.org|creativecommons\.org)\//.test(url))a.href=url
 a.target='_blank';a.rel='noopener';return a
}
const preferences={
 compact:matchMedia('(pointer:coarse)').matches||navigator.deviceMemory<=4||!!navigator.connection?.saveData,
 quality:'auto',
 get light(){return this.quality==='light'},
 get high(){return this.quality==='high'},
 get maxMotion(){return this.light?105000:this.high?375000:this.compact?180000:290000},
 get maxStill(){return this.light?390000:this.high?1490000:this.compact?780000:1330000},
 get ratio(){return this.light?1:this.high?2:this.compact?1.4:1.6}
}
try{let v=localStorage.getItem('shomerQuality');if(['auto','high','light'].includes(v))preferences.quality=v}catch{}
function setupControls(){
 $('labels').setAttribute('aria-pressed','false')
 $('quality').value=preferences.quality
 $('quality').onchange=e=>{
  preferences.quality=e.target.value
  try{localStorage.setItem('shomerQuality',preferences.quality)}catch{}
  renderer?.invalidate?.();mount();invalidateView()
 }
 $('settings').onclick=()=>{stop();keys={};$('info').showModal()}
 for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close()
 for(const b of document.querySelectorAll('[data-photo]'))b.onclick=()=>exhibit(+b.dataset.photo)
 $('prevPhoto').onclick=()=>exhibit(currentPhoto-1)
 $('nextPhoto').onclick=()=>exhibit(currentPhoto+1)
 $('goPhoto').onclick=()=>exhibit(+$('num').value)
 $('exportCSV').onclick=downloadReview
 $('library').addEventListener('close',()=>{$('original').removeAttribute('src');$('opts').replaceChildren()})
 const codes=new Map(stones.map(s=>[s.id,s]))
 for(const s of stones)if(s.n&&!codes.has(s.n))codes.set(s.n,s)
 for(const [id,m] of Object.entries(matches))codes.set(m.no,codes.get(id))
 $('search').onsubmit=e=>{
  e.preventDefault();if(route)endTrip()
  const q=$('query').value.trim().toUpperCase().replace(/^[#№]\s*/,'')
  const s=codes.get(q)
  if(s){$('query').blur();select(s,true);return}
  clearStone();show('detail',true)
  $('detail').replaceChildren(closeCard(),node('h2','Number not indexed'),node('p','Try 120 or K0001. Many numbers are still unread. A missing result does not rule out a grave.'),button('Open plan',()=>onMode('map',true),'primary'))
 }
 function populate(){
  const filter=$('findStone').value.trim().toLowerCase()
  const list=$('stoneList'),frag=document.createDocumentFragment()
  for(const s of stones){
   const text=s.id+' · '+(matches[s.id]?'Possible № '+matches[s.id].no:s.n?'Map № '+s.n:'Unnumbered')+' · '+cell(s)
   if(!filter||text.toLowerCase().includes(filter))frag.append(new Option(text,s.id))
  }
  list.replaceChildren(frag);list.selectedIndex=0
  $('total').textContent=list.length+' of '+stones.length+' marks'
  $('locateStone').disabled=!list.length
 }
 $('findStone').oninput=populate
 $('showIndex').onclick=()=>{$('info').close();$('indexBox').showModal();populate();$('findStone').focus()}
 $('indexForm').onsubmit=e=>{e.preventDefault();let s=codes.get($('stoneList').value);if(!s)return;$('indexBox').close();if(route)endTrip();select(s,true)}
 const motion=()=>{if(calm.matches){stop();if(route)endTrip()};$('tour').hidden=calm.matches}
 motion();calm.addEventListener?.('change',motion)
 let pause
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){pause=performance.now();keys={};held.clear();return}
  if(pause!=null){const delay=performance.now()-pause;if(route)route.start+=delay;if(flying)t0+=delay;pause=null}
  last=performance.now();invalidateView()
 })
}
function renderLeads(){
 const bar=$('signal')
 if(bar.querySelector('button'))return
 bar.replaceChildren(node('span','Photo leads'))
 for(const [id,m] of Object.entries(matches)){
  const b=button(m.no,()=>flyPhoto(id)),img=node('img')
  b.title='Fly to possible '+m.no
  img.src='small/'+m.photos[0]+'.webp';img.alt='';b.prepend(img);bar.append(b)
 }
}

;
let engine;
const T=SurveyCamera,$=id=>document.getElementById(id),view=$('view'),V=T.Vector3,
 terrain=(x,z)=>-z*.112+1.25*Math.sin(x*.052+z*.034)+.43*Math.cos(z*.135+x*.041)+.13*Math.sin(.28*x+.19*z),
 stones=plan.map(([u,v,a,n,i,j],k)=>{let x=10*u-92,z=10*v-59;return {x,z,y:terrain(x,z),u,v,i,j,n,id:'K'+String(k+1).padStart(4,'0'),a:-a*Math.PI/180}})
// The model uses ten scene units per square. No survey datum is assumed.
let seed=3546;function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
let renderer,scene,cam,ring
// Self-contained so the same code runs from a static host or a local file.
function createRasterizer(){
 let c,profile=false
 const decode=s=>{
  if(s instanceof ArrayBuffer)return new Uint8Array(s)
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s)
  const raw=atob(s),a=new Uint8Array(raw.length)
  for(let i=0;i<a.length;i++)a[i]=raw.charCodeAt(i)
  return a
 }
 return function(m){
  if(m.init){
   c=new WebAssembly.Instance(new WebAssembly.Module(decode(m.code)),{}).exports
   new Uint8Array(c.memory.buffer).set(decode(m.model),c.model())
   c.init()
   const heights=new Float32Array(943),data=new Float32Array(c.memory.buffer,c.model()+40401*4,943*12)
   for(let i=0;i<943;i++)heights[i]=c.elevation(data[i*12],data[i*12+1])
   const grid=new Float32Array(19*13)
   for(let j=0;j<=12;j++)for(let i=0;i<=18;i++)grid[19*j+i]=c.elevation(10*i-92,10*j-59)
   return {heights,grid,profiles:data.slice()}
  }
  if(m.texture!==undefined){
   if(m.data.length!==2048*512*4)throw Error("Texture size");new Uint8Array(c.memory.buffer,c.photo(m.texture),m.data.length).set(m.data)
   return
  }
  let {x,z,d,p,a,w,h,sel,fast,season,trial}=m
  const tick=performance.now()
  c.season(+season);c.motion(+fast)
  if(profile!==trial){c.preview(+trial);profile=trial}
  const sy=Math.sin(a),cy=Math.cos(a),r=d*Math.cos(p)
  const ex=x-r*sy,ez=z+r*cy,target=c.elevation(x,z)
  const ey=d?Math.max(target+d*Math.sin(p),c.elevation(ex,ez)+1.3):target+1.65
  if(d)p=Math.atan2(ey-target,r)
  const args=[w,h,ex,ey,ez,sy,cy,Math.sin(p),Math.cos(p),sel]
  if(m.sliced){
   c.geometry(...args)
   let row=0,step=Math.max(8,Math.floor(36000/w))
   return ()=>{
    c.shadeRows(row,Math.min(row+step,h));row+=step
    if(row<h)return null
    c.finishFrame(sel);return pack()
   }
  }
  c.render(...args)
  return pack()
  function pack(){
  const n=w*h,buf=m.spare?.byteLength===6*n?m.spare:new ArrayBuffer(6*n)
  new Uint8Array(buf,0,4*n).set(new Uint8Array(c.memory.buffer,c.buffer(),4*n))
  new Int16Array(buf,4*n,n).set(new Int32Array(c.memory.buffer,c.hitBuffer(),n))
  return {w,h,a,d,ex,ey,ez,p,sel,buf,fast,epoch:m.epoch,ms:performance.now()-tick}
  }
 }
}
function workerLoop(run){
 const channel=new MessageChannel()
 let slice=null
 function reply(f){if(f)postMessage(f,f.buf?[f.buf]:[])}
 channel.port1.onmessage=()=>{
  if(!slice)return
  const result=slice()
  if(result){slice=null;reply(result)}
  else channel.port2.postMessage(0)
 }
 self.onmessage=e=>{
  if(e.data.cancel){if(slice){slice=null;reply({cancelled:true})}return}
  const result=run(e.data)
  if(typeof result==='function'){slice=result;channel.port2.postMessage(0)}
  else reply(result)
 }
}
function start3d(){
 if(!window.WebAssembly)throw Error('WebAssembly unavailable')
 const canvas=document.createElement('canvas'),g=canvas.getContext('2d',{alpha:false})
 canvas.setAttribute('aria-label','Detailed 3D terrain')
 view.append(canvas);cam=new T.PerspectiveCamera(48,1,.08,2200);scene={fog:{}};ring=new T.Object3D()
 const point=new V(),init={init:true,code:wasm64,model:survey64}
 const compact=preferences.compact
 let refining=false
 function interrupt(){if(refining&&worker){worker.postMessage({cancel:true});refining=false}}
 let worker,sync,waiting=true,pending,epoch=0,pixels=compact?95000:155000,frameIDs,w,h,timer,spare,settled=false,textureCount=0
 function send(m,transfer=[]){
  if(worker)return worker.postMessage(m,transfer)
  const result=sync(m)
  if(result)queueMicrotask(()=>receive(result))
 }
 function fallback(){
  worker?.terminate();worker=null;refining=false
  try{sync=createRasterizer();waiting=true;send(init);if(textureCount){ready=false;loadedSky=null;mount()}}
  catch(err){
   canvas.remove();engine=null
   if(!renderer)throw err
   console.warn(err);software();resize();onMode('map',true);$('summer').hidden=true
  }
 }
 function pump(){
  if(waiting||!pending||mode==='map'||document.hidden||!W||!H)return
  let job=pending;pending=null;waiting=true
  refining=job.sliced=!!worker&&!job.fast
  const budget=job.fast?Math.min(pixels,preferences.maxMotion):!worker?370000:preferences.maxStill
  const r=Math.min(job.fast?1:Math.min(preferences.ratio,devicePixelRatio||1),Math.sqrt(budget/(W*H)),2400/W,1920/H)
  job.w=Math.max(1,Math.round(W*r));job.h=Math.max(1,Math.round(H*r))
  if(spare?.byteLength===job.w*job.h*6){job.spare=spare;spare=null}
  send(job,job.spare?[job.spare]:[])
 }
 function receive(f){
  waiting=false
  if(f.cancelled){pump();return}
  if(f.buf)refining=false
  if(f.heights){planGrid=f.grid;stones.forEach((s,i)=>{s.y=f.heights[i];s.len=f.profiles[i*12+5];s.high=f.profiles[i*12+6]});pump();return}
  if(f.fast){
   if(f.ms>(compact?26:21))pixels=Math.max(61000,Math.round(pixels*.78))
   else if(f.ms<(compact?18:12))pixels=Math.min(preferences.maxMotion,Math.round(pixels*1.12))
  }
  if(mode!=='map'&&epoch===f.epoch&&(f.fast||!pending)){
   w=f.w;h=f.h
   if(canvas.width!==w)canvas.width=w
   if(canvas.height!==h)canvas.height=h
   spare=frameIDs?.buffer?.byteLength===f.buf.byteLength?frameIDs.buffer:null
   frameIDs=new Int16Array(f.buf,w*h*4,w*h)
   g.putImageData(new ImageData(new Uint8ClampedArray(f.buf,0,w*h*4),w,h),0,0)
   cam.position.set(f.ex,f.ey,f.ez)
   cam.lookAt(f.ex+Math.sin(f.a),f.ey-Math.tan(f.p),f.ez-Math.cos(f.a))
   cam.updateMatrixWorld()
   if(f.sel){
    const s=stones[f.sel-1],q=point.set(s.x,s.y+.26,s.z).project(cam),r=w/W
    if(Math.abs(q.z)<1){g.beginPath();g.arc((1+q.x)*w/2,(1-q.y)*h/2,13*r,0,7);g.strokeStyle='#533414';g.lineWidth=4*r;g.stroke();g.strokeStyle='#ffdd65';g.lineWidth=2*r;g.stroke()}
   }
   $('boot').hidden=true;shownDistance=f.d;annotate()
   if(f.fast&&!pending)timer=setTimeout(()=>{if(!document.hidden&&!flying&&!route&&mode!=='map'&&epoch===f.epoch){settled=true;renderer.render();settled=false}},compact?310:245)
  }
  pump()
 }
 try{
  const code='('+workerLoop.toString()+')(('+createRasterizer.toString()+')())'
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
  worker=new Worker(url);URL.revokeObjectURL(url)
  worker.onmessage=e=>receive(e.data)
  worker.onerror=e=>{e.preventDefault();fallback();invalidateView()}
  send(init)
 }catch{fallback()}
 engine={
  texture(i,data){textureCount++;send({texture:i,data},[data.buffer])},
  season(){epoch++;invalidateView()},preview(){epoch++;invalidateView()}
 }
 renderer={domElement:canvas,
  invalidate(){interrupt();epoch++;pending=null;frameIDs=null;clearTimeout(timer)},
  setSize(a,b){canvas.style.width=a+'px';canvas.style.height=b+'px';this.invalidate()},
  render(){
   clearTimeout(timer)
   if(!settled)interrupt()
   pending={a:yaw,p:pitch,x,z,d:mode==='walk'?0:dist,fast:!settled,sel:chosen?stones.indexOf(chosen)+1:0,epoch,season:ready&&summer,trial}
   pump()
  },pick(a,b){
   if(!frameIDs)return
   const i=Math.floor(a*w/W),j=Math.floor(b*h/H)
   const hit=(x,y)=>x>=0&&x<w&&y>=0&&y<h?frameIDs[y*w+x]:0
   let id=hit(i,j);if(id>0)return stones[id-1]
   for(let d=1;d<=6*w/W;d++)for(let t=0;t<6.28;t+=.4){
    let k=hit(i+Math.round(d*Math.cos(t)),j+Math.round(d*Math.sin(t)));if(k>0)return stones[k-1]}
  }}
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){clearTimeout(timer);interrupt()}
  else invalidateView()
 })
 window.addEventListener('pagehide',e=>{if(!e.persisted){worker?.terminate();clearTimeout(timer)}})
}

;
// CPU perspective renderer for browsers with WebGL disabled.
function software(){
 cam=new T.PerspectiveCamera(48,1,.08,1400);scene={fog:{}};ring=new T.Object3D()
 const el=document.createElement('canvas'),g=el.getContext('2d');view.append(el)
 function surface(grass){
 let el=document.createElement('canvas');el.width=el.height=256;let c=el.getContext('2d'),p=c.createImageData(256,256)
 let grid=[4,8,16,32,64,128,256].map(n=>Array.from({length:n*n},rand))
 for(let j=0;j<256;j++)for(let i=0;i<256;i++){
 let v=0
 grid.forEach((a,k)=>{let n=4<<k,u=i*n/256,w=j*n/256,x=u|0,y=w|0;u-=x;w-=y
 let get=(dx,dy)=>a[((y+dy)%n)*n+(x+dx)%n]
 v+=((1-w)*((1-u)*get(0,0)+u*get(1,0))+w*((1-u)*get(0,1)+u*get(1,1))-.5)*Math.pow(.8,k)})
 let val=v*55+rand()*44-22
 p.data.set(grass?[139+val,143+val*.83,76+val*.65,255]:[131+val,126+val,113+val,255],4*(256*j+i))}
 c.putImageData(p,0,0);return g.createPattern(el,'repeat')}
 const soil=surface(true),grain=surface(false)
 const hits=[],rock=stones.map(s=>{
 let w=.295+.148*rand(),l=.69+.26*rand(),h=.15+.27*rand(),c=Math.cos(s.a),t=Math.sin(s.a),v=rand()*65+153
 let path=[[-w,-l+.1],[-w+.1,-l],[w-.1,-l],[w,-l+.13],[w,l-.09],[w-.1,l],[-w+.08,l],[-w,l-.11]].map(([u,b])=>{let X=s.x+c*u+t*b,Z=s.z-t*u+c*b;return [X,terrain(X,Z),Z]})
 return {s,path,h,v}})
 let grass=Array.from({length:preferences.compact?3200:10500},()=>{let a=rand()*204-102,b=rand()*150-72;return [a,terrain(a,b),b,rand(),rand()]})
 renderer={domElement:el,setSize(w,h){el.width=w;el.height=h},render(){
 let f=H*1.123,co=Math.cos(yaw),si=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),o=cam.position
 function screen(a,b,c){let dx=a-o.x,dz=c-o.z,dy=b-o.y,v=dx*si-dz*co,d=v*cp-dy*sp
 return [W/2+(dx*co+dz*si)*f/d,H/2-(v*sp+dy*cp)*f/d,d]}
 let horizon=H/2-f*Math.tan(pitch),sky=g.createLinearGradient(0,0,0,Math.max(1,horizon+40))
 sky.addColorStop(0,'#88b4cd');sky.addColorStop(1,'#fff2d4');g.fillStyle=sky;g.fillRect(0,0,W,H)
 for(let j=0;j<3;j++){g.fillStyle=['#b2b8a3','#989f83','#818861'][j];g.beginPath();g.moveTo(0,H);for(let i=0;i<W+9;i+=8){let p=i/f+yaw;g.lineTo(i,horizon+f*(.021*j-.064+.018*Math.sin(9*p+j*2)+.009*Math.cos(21*p+j)+.003*Math.sin(82*p)))}g.lineTo(W,H);g.fill()}
 let ground=g.createLinearGradient(0,Math.max(0,horizon),0,H);ground.addColorStop(0,'#b8b28a');ground.addColorStop(.48,'#999954');ground.addColorStop(1,'#747b3f');g.fillStyle=ground;g.fillRect(0,Math.max(0,horizon+f*.009),W,H)
 g.save();g.globalAlpha=.56;g.fillStyle=soil;g.translate(-((o.x*7+yaw*145)%256),-((o.z*6)%256));g.fillRect(-1100,Math.max(0,horizon-f*.12)+(o.z*6)%256,W+2200,H+1000);g.restore()
 for(let [a,b,c,u,v] of grass){let [i,j,d]=screen(a,b,c);if(d<.4||i<0||i>W||j<0||j>H)continue
 let l=Math.min(95,f/d);g.fillStyle=u>.51?'#f7d87524':'#46502a22';g.fillRect(i,j,Math.min(5,l*(v+.12)),Math.min(2,l*.25))
 if(d<24){g.beginPath();g.moveTo(i,j);g.lineTo(i+l*(u-.45)*.18,j-l*.32*v);g.lineTo(i+l*.043,j);g.fillStyle=v>.5?'#ab9b53':'#606a33';g.fill()}}
 let draw=[]
 for(let r of rock){let {s,h}=r,[i,j,d]=screen(s.x,s.y+h,s.z);if(d<.42||i< -f/d||i>W+f/d||j< -f/d||j>H+f/d)continue;draw.push({r,i,j,d})}
 hits.length=0
 function poly(p,color){g.beginPath();for(let v of p)g.lineTo(v[0],v[1]);g.closePath();g.fillStyle=color;g.fill()}
 for(let {r:{s,path,h,v},i,j,d} of draw.sort((a,b)=>b.d-a.d)){
 const base=path.map(a=>screen(...a)),top=path.map(([a,b,c])=>screen(a,b+h,c))
 if(base.concat(top).some(p=>p[2]<.12))continue
 let shade=k=>'rgb('+[v*k*1.07,v*k*1.025,v*k*.91].join(',')+')'
 poly(base.map(([a,b])=>[a+(a-i)*.2+f*.18/d,b+(b-j)*.25]),'#37351988')
 poly(base,shade(.55))
 for(let k=0;k<8;k++){let q=(k+1)%8;poly([base[k],base[q],top[q],top[k]],shade(.49+.19*Math.sin(k*1.5+yaw+s.a)))}
 poly(top,shade(1));if(d<58){g.globalAlpha=.42;poly(top,grain);g.globalAlpha=1}
 if(d<58){g.strokeStyle='#f7efcf99';g.lineWidth=Math.min(3,f*.017/d);g.stroke()
 for(let k=1;k<35;k++){let u=Math.sin(k*48+s.i)*.39+.5,w=Math.cos(k*31+s.j)*.41+.5,ax=top[0][0]+u*(top[3][0]-top[0][0])+w*(top[7][0]-top[0][0]),ay=top[0][1]+u*(top[3][1]-top[0][1])+w*(top[7][1]-top[0][1]);g.fillStyle='#55482925';g.fillRect(ax,ay,1+.012*f/d,.008*f/d+1)}}
 hits.push({i,j,s,top,base})}
 if(mode==='walk'||dist<28){
 for(let i=0;i<(preferences.compact?850:4000);i++){
 let a=Math.floor(o.x)+((i*31.2341)%18)-9,b=Math.floor(o.z)+((i*13.583)%18)-9
 let [u,v,d]=screen(a,terrain(a,b),b);if(d<.5||u<0||u>W||v>H+40||v<0)continue
 let l=f/d*(.034+.115*(.5+.5*Math.sin(54*a+34*b)))
 if(hits.some(p=>Math.abs(p.i-u)<f*.85/d&&Math.abs(p.j-v)<f*.49/d))continue
 g.fillStyle=['#67693499','#b8ac58b0','#8a903baa','#d8bd6c99'][i%4];g.beginPath();g.moveTo(u,v);g.lineTo(u+l*.09,v);g.lineTo(u+l*Math.cos(i)*.43,v-l);g.fill()
 }}
 let hit=hits.find(h=>h.s===chosen);if(hit){g.strokeStyle='#ffe266';g.lineWidth=3;g.beginPath();g.ellipse(hit.i,hit.j,Math.max(12,...hit.top.map(p=>Math.abs(p[0]-hit.i)+6)),Math.max(8,...hit.base.concat(hit.top).map(p=>Math.abs(p[1]-hit.j)+4)),0,0,7);g.stroke()}
 },pick(a,b){let result,ds=13;for(let {s,i,j,top,base} of hits){let p=top.concat(base);if(a>=Math.min(...p.map(q=>q[0]))&&a<=Math.max(...p.map(q=>q[0]))&&b>=Math.min(...p.map(q=>q[1]))&&b<=Math.max(...p.map(q=>q[1])))result=s}
 if(result)return result;for(let {s,i,j} of hits){let d=Math.hypot(i-a,j-b);if(d<ds){ds=d;result=s}}return result}}
}

;
const candidates={}
for(const [id,m] of Object.entries(matches))for(const i of m.photos)candidates[i]=[id,m.no,m.reason]
function flyPhoto(id){
 if($('library').open)$('library').close()
 selectForFlight(stones.find(s=>s.id===id))
}
function selectForFlight(s){stop();if(gpu)visitMark(s);else select(s,true)}
function angles(id,active){
 const m=matches[id],group=node('div',null,'angles')
 for(const i of m.photos){
  const b=button(i,()=>exhibit(i));b.setAttribute('aria-pressed',String(i===active));group.append(b)
 }
 if(m.photos.includes(238)||m.photos.includes(503))group.append(button('Pair · 235',()=>exhibit(235)))
 return group
}
let collection,catalogueTask
async function loadCatalogue(){
 const response=await fetch('collection.json')
 if(!response.ok)throw Error('Photos unavailable')
 const list=await response.json()
 if(!Array.isArray(list)||list.length!==530||!list.every((r,i)=>Array.isArray(r)&&r.length===9&&+r[0]===i+1&&r[1].startsWith('https://commons.wikimedia.org/wiki/')&&r[2].startsWith('https://upload.wikimedia.org/')&&(!r[3]||r[3]==='photos/'+r[0]+'.jpg')))throw Error('Invalid catalogue')
 collection=list
}
async function openPhoto(i,auto=false){
 if(typeof collection==='undefined'){
  $('library').showModal();$('phototitle').textContent='Loading photographs…'
  try{await (catalogueTask??=loadCatalogue())}
  catch{catalogueTask=null;$('phototitle').textContent='Could not load photos. Close and retry.';return}
  if(!$('library').open)return
 }
 exhibit(auto&&chosen?(nearby(chosen)[0]?.[0]||i):i)
}
const stories={235:['Two neighbouring stones','Shared context for possible 805 and 806. Inspect the slab in front and the one behind the sapling. Both readings are tentative.'],517:['Downhill to the farms','Hay bales, a fork in the track and low farm roofs appear in the August panorama. This image supplies the eastern background.'],38:['Looking uphill','Dry stalks, exposed earth and a low ridge. The reconstruction samples this panorama for the uphill horizon and pasture.'],519:['Broken slabs','Compare photo 021. The same break and foreground stone appear from two angles. This pair documents one group.'],21:['A second angle','Compare photo 519. A split slab and a darker fragment in front help identify the group.'],523:['Across the hill','Seen from the eastern side, rows of pale stones are scattered over the open slope.']}
let currentPhoto=517,summer=true,ready=false,trial=false,notes={}
try{
 const saved=JSON.parse(localStorage.getItem('shomerMatches')||'{}')
 for(const [n,id] of Object.entries(saved))if(/^[1-9]\d{0,2}$/.test(n)&&+n<=530&&stones.some(s=>s.id===id))notes[n]=id
}catch{}
let textureTask,loadedSky
function mount(){
 const asset=preferences.high?'high':'low'
 if(!engine||loadedSky===asset||textureTask||mode==='map')return
 textureTask=(async()=>{
  try{
   const images=[asset+'0.webp',asset+'1.webp']
   const a=engine.direct?null:document.createElement('canvas')
   if(a){a.width=2048;a.height=512}
   const g=a?.getContext('2d',{willReadFrequently:true})
   for(const [i,url] of images.entries()){
    const im=new Image();im.src=url;await im.decode()
    if(!g){engine.texture(i,im);continue}
    g.drawImage(im,0,0,2048,512)
    engine.texture(i,g.getImageData(0,0,2048,512).data)
    await new Promise(requestAnimationFrame)
   }
   if(a)a.width=a.height=1
   loadedSky=asset;ready=true;$('summer').hidden=false;setSeason(summer)
  }catch{if(!ready){$('summer').hidden=true;$('notice').textContent='Simplified terrain · 1994 plan'}}
  finally{textureTask=null;if(asset!==(preferences.high?'high':'low'))mount()}
 })()
}
function setSeason(v){summer=v;engine.season(+v);$('summer').textContent=v?'Spring view':'August view';$('notice').textContent=v?'Approximate · Photos 038 & 517 © Oleg Yunakov · CC BY-SA 4.0':'1994 reconstruction · Approximate';invalidateView()}
$('summer').onclick=()=>{if(ready)setSeason(!summer)}
$('gallery').onclick=()=>exhibit(currentPhoto)
$('glass').onclick=()=>{$('glass').classList.toggle('zoom');$('glass').scrollLeft=($('glass').scrollWidth-$('glass').clientWidth)/2;$('glass').scrollTop=($('glass').scrollHeight-$('glass').clientHeight)/2}
$('num').onkeydown=e=>{if(e.key==='Enter')exhibit(+$('num').value)}
function exhibit(i){
 if(typeof collection==='undefined')return openPhoto(i)
 requestScan()
 if(!Number.isInteger(i)||i<1||i>530){$('num').value=currentPhoto;return}
 stop();keys={};currentPhoto=i
 let [n,url,thumb,local,lat,lon,dr,date]=collection[i-1],p=candidates[i],s=p?stones.find(q=>q.id===p[0]):chosen
 if(!$('library').open)$('library').showModal();$('library').scrollTop=0;$('library').querySelector('aside').scrollTop=0
 $('num').value=i;$('sequence').textContent='Photo '+n+' / 530';$('source').href=url
 $('glass').classList.remove('zoom')
 let im=$('original');im.decoding='async';im.onerror=()=>{if(!im.hasAttribute('src'))return;if(im.getAttribute('src')!==thumb){im.src=thumb;return}im.alt='Preview unavailable. Open the original on Commons.';im.style.color='white'};im.alt='Karnobat · '+n;im.src=i===517?'sky0.webp':i===38?'sky1.webp':local||thumb
 $('phototitle').textContent=p?'Possible № '+p[1]:stories[i]?.[0]||'Field photograph'
 $('comment').textContent=p?p[2]:stories[i]?.[1]||'Compare the visible marks, neighbouring stones and damage against the numbered plan. No match has been established.'
 $('coords').textContent=lat?'Camera at '+lat+'° N, '+lon+'° E'+(dr?' · '+Math.round(+dr)+'°':'')+'. This locates the photographer. '+date:'Camera coordinates have not been indexed.'
 let canvas=$('evidence');canvas.hidden=!s||!photo.naturalWidth
 if(s&&photo.naturalWidth){let c=canvas.getContext('2d');c.drawImage(src,s.i-58,s.j-25,116,50,0,0,580,250);c.filter='none';c.strokeStyle='#f55328';c.lineWidth=4;c.beginPath();c.ellipse(290,125,30,43,0,0,7);c.stroke()}
 const group=node('div',null,'controls')
 if(p){
  group.append(angles(p[0],i))
  if(gpu)group.append(button('Fly to stone',()=>flyPhoto(p[0]),'primary'))
  group.append(button('Plan '+s.id,()=>locatePhoto(true)))
  if(['K0904','K0862'].includes(p[0])&&engine)group.append(button('Try rounded profile',()=>locatePhoto(false)))
 }else if(i===235)group.append(button('Possible 805',()=>exhibit(238)),button('Possible 806',()=>exhibit(503)))
 else if(stories[i]&&lat)group.append(button('View from here in 3D',visit,'primary'))
 if(s&&!p&&i!==235)group.append(button('Save lead · '+s.id,recordMatch))
 if(i===21||i===519)group.append(button('Other angle',()=>exhibit(i===21?519:21)))
 const saved=node('p');saved.id='saved';$('opts').replaceChildren(group,saved)
 if(chosen)$('opts').append(nearbyButtons(chosen))
 if(notes[i])$('saved').textContent='Saved locally as a lead for '+notes[i]
 if(!p&&!s&&!stories[i])$('saved').textContent='Select a stone on the plan first to save a comparison.'
}
function locatePhoto(planOnly){
 let p=candidates[currentPhoto];$('library').close();chosen=stones.find(s=>s.id===p[0]);onMode(planOnly?'map':'aerial');select(chosen,true)
 if(!planOnly&&engine){trial=true;engine.preview(1);pitch=.54;dist=3.8;yaw=-1.05;detail();invalidateView()}
}
function visit(){let a=collection[currentPhoto-1];$('library').close();onMode('walk',true);x=(a[4]-42.63437)*111100;z=(a[5]-26.97964)*82030;yaw=(+a[6]+90)*Math.PI/180;pitch=currentPhoto===523?-.08:.14;invalidateView()}
function recordMatch(){notes[currentPhoto]=chosen.id;try{localStorage.setItem('shomerMatches',JSON.stringify(notes));$('saved').textContent='Saved locally as a lead for '+chosen.id}catch{$('saved').textContent='Saved for this session. Export to keep it.'}}
function downloadReview(){
 if(typeof collection==="undefined")return
 const rows=['photo,study_id,possible_number,status,source']
 for(let i of Object.keys({...notes,...candidates}))rows.push([i,candidates[i]?.[0]||notes[i],candidates[i]?.[1]||'','unverified',collection[i-1][1]].join(','))
 let a=document.createElement('a');a.download='Karnobat-comparisons.csv';a.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
function addPhoto(s){
 let m=matches[s.id],i=m?.photos[0]
 if(m){
  const panel=$('detail'), box=document.createElement('section')
  box.className='arrival'
  const b=button('',()=>exhibit(i),'realPhoto'),img=node('img'),credit=node('div',null,'byline')
  b.setAttribute('aria-label','Enlarge photograph '+i)
  img.src='photos/'+i+'.jpg';img.alt='Photograph '+i+' by Oleg Yunakov';img.decoding='async'
  b.append(img,node('span','Photo '+i+'  ⤢'))
  credit.append(link('© Oleg Yunakov','https://commons.wikimedia.org/wiki/File:Jewish_Cemetery_in_Karnobat_-_'+i+'.jpg'),' · ',link('CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'))
  box.append(b,angles(s.id,i),credit)
  panel.querySelector('h2').after(box)
  $('excerpt').hidden=mode==='hill'
  panel.querySelector('p').textContent='Unverified · '+m.reason+' The painted numbering may differ from the 1994 plan.'
 }
 let b=document.createElement('button');b.id='compare';b.className='primary';b.textContent=i?'Compare photo '+i+' · possible № '+candidates[i][1]:'Compare a photograph';b.onclick=()=>openPhoto(currentPhoto,true);if(!m)$('detail').append(b)
 if(i&&trial){let q=document.createElement('button');q.textContent='Undo trial profiles';q.onclick=()=>{trial=false;engine.preview(0);invalidateView();detail()};$('detail').append(q)}
}
function nearby(s){
 return collection.filter(a=>a[4]).map(a=>[+a[0],Math.hypot((a[4]-42.63437)*111100-s.x,(a[5]-26.97964)*82030-s.z)]).filter(a=>a[1]<16).sort((a,b)=>a[1]-b[1]).slice(0,8)
}
function nearbyButtons(s){
 let list=nearby(s)
 const frag=document.createDocumentFragment(),group=node('div',null,'controls')
 frag.append(node('p',list.length?'Nearby cameras · approximate distances from '+s.id+'. These are search leads only.':'No indexed cameras within 16 model metres. Coverage is incomplete.'))
 for(const [i,d] of list)group.append(button(String(i).padStart(3,'0')+' · '+Math.round(d)+' m',()=>exhibit(i)))
 frag.append(group);return frag
}

;
// Grid units come directly from the 1994 plan transcription.
let scan=false, pointer=null, lensStone, fitScale
const gx=s=>scan?s.i:s.u*100,gy=s=>scan?s.j:s.v*100
const cell=s=>String.fromCharCode(65+Math.floor(s.v))+(1+Math.floor(s.u))
const narrow=()=>matchMedia('(max-width:850px),(max-height:525px)').matches
function fitPlan(s){
 const mobile=narrow(),left=mobile?0:280,top=mobile?62:0
 const w=W-left,h=H-top-55
 fitScale=Math.min((w-22)/(scan?2048:1930),(h-10)/(scan?1536:1330))
 scale=s?Math.max(fitScale*4,2.8):fitScale
 mx=(s?gx(s):scan?1024:900)-left/2/scale
 my=(s?gy(s):scan?768:600)-(top-55)/2/scale+(mobile&&s?H*.16/scale:0)
 pointer=hover=null;show('tag',false);invalidateView()
}
function pen(c,x,y,X,Y,color,t=1){
 c.strokeStyle=color;c.lineWidth=t;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()
}
function strokes(c,X,Y,k,w,h,active,nums){
 const paths=[new Path2D(),new Path2D()],seen=new Set()
 c.lineCap='round';c.textAlign='center';c.font='11px monospace'
 for(const s of stones){
  const x=X+s.u*k,y=Y+s.v*k
  if(x< -15||y< -15||x>w+15||y>h+15)continue
  const dx=Math.sin(s.a)*k*.072,dy=Math.cos(s.a)*k*.072
  const p=paths[+!!s.n];p.moveTo(x-dx,y-dy);p.lineTo(x+dx,y+dy)
  if(nums&&k>98){
   let i=Math.floor(x/28),j=Math.floor(y/10)
   if(seen.has(i+','+j))continue
   for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)seen.add(a+','+b)
   const str=s.n||s.id,ty=y-Math.abs(dy)-6
   c.lineWidth=3;c.strokeStyle='#042235';c.strokeText(str,x,ty);c.fillStyle=s.n?'#c5fbff':'#ffdfa7';c.fillText(str,x,ty)
  }
 }
 paths.forEach((p,i)=>{
  const col=i?'#74f6ff':'#ffcc86'
  c.lineWidth=Math.max(2,k*.028);c.strokeStyle=col;c.shadowBlur=5;c.shadowColor=col;c.stroke(p);c.shadowBlur=0
  c.lineWidth=Math.max(.75,k*.012);c.strokeStyle=i?'#e1feff':'#fff2d3';c.stroke(p)
 })
 c.lineCap='butt'
}
function target(c,x,y,r){
 c.strokeStyle='#fff';c.lineWidth=1.3;c.beginPath();c.arc(x,y,r,0,7);c.stroke()
 for(let i=0;i<4;i++){let a=i*Math.PI/2;pen(c,x+(r-3)*Math.cos(a),y+(r-3)*Math.sin(a),x+(r+7)*Math.cos(a),y+(r+7)*Math.sin(a),'#6efaff',2)}
}
function lensView(s){
 if(lensStone===s)return
 lensStone=s
 const c=$('lens').getContext('2d')
 c.setTransform(2,0,0,2,0,0);c.fillStyle='#031524';c.fillRect(0,0,210,145)
 for(let i=5;i<212;i+=20)pen(c,i,0,i,145,'#29526566')
 for(let i=12;i<145;i+=20)pen(c,0,i,210,i,'#29526566')
 strokes(c,105-s.u*240,72-s.v*240,240,210,145,s,false)
 target(c,105,72,24)
 $('inspect').textContent=title(s);$('ref').textContent=cell(s)+'   /   '+s.id+(s.n?'   ·   provisional':'   ·   unresolved')
}
function drawPlan(){
 const d=Math.min(devicePixelRatio||1,preferences.light?1:2,Math.sqrt(3500000/Math.max(1,W*H))),w=Math.round(W*d),h=Math.round(H*d)
 if(paper.width!==w||paper.height!==h){paper.width=w;paper.height=h}
 paper.style.width=W+'px';paper.style.height=H+'px'
 ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,W,H)
 const k=scale*100,X=W/2-mx*scale,Y=H/2-my*scale
 const c=ctx,active=hover||chosen
 $('readout').textContent=(scale/fitScale).toFixed(1)+'×   /   '+(scan?'BOOK SCAN':stones.length+' MARKS')

 c.save()
 if(scan){c.translate(X,Y);c.scale(scale,scale);c.drawImage(src,0,0);c.restore()
 for(let s of stones){c.fillStyle=s.n?'#007676ad':'#a94812aa';c.beginPath();c.arc(X+s.i*scale,Y+s.j*scale,Math.max(1.6,2*scale),0,7);c.fill()}
 }else{
 const R=X+18*k,B=Y+12*k
 let glass=c.createLinearGradient(X,Y,R,B);glass.addColorStop(0,'#7cdeff15');glass.addColorStop(.36,'#3398ce0a');glass.addColorStop(1,'#399ede24')
 c.fillStyle=glass;c.fillRect(X,Y,18*k,12*k);c.strokeStyle='#7febff83';c.lineWidth=1;c.strokeRect(X,Y,18*k,12*k)
 c.font='12px monospace';c.textAlign='center';c.fillStyle='#adf5ff'
 for(let i=0;i<=18;i++){
  let x=X+i*k;pen(c,x,Y,x,B,'#91e7ff24')
  if(i<18&&k>14)c.fillText(i+1,x+k/2,Math.max(15,Y-11))
  for(let j=0;j<=12;j++){
   let y=Y+j*k
   if(i===0){pen(c,X,y,R,y,'#91e7ff24');if(j<12&&k>14)c.fillText(String.fromCharCode(65+j),Math.max(11,X-17),y+k/2+4)}
   let l=i%18===0&&j%12===0?8:2.2
   pen(c,x-l,y,x+l,y,'#a5f4ff88');pen(c,x,y-l,x,y+l,'#a5f4ff88')
  }
 }
 c.save();c.translate(X,Y);c.scale(k,k);c.lineWidth=1.3/k;c.strokeStyle='#72dae8a1'
 c.stroke(new Path2D('M0 7.65 Q1 9 2 9.55 T3.6 10.9 Q4 11.3 5 11.48 L6.8 12 M13 12 Q13.5 11.1 15.3 10.4 T18 7.74 M17.85 2.25 L15.42 3.5 L17.07 8.03 L18 7.54'))
 c.restore()
 c.fillStyle='#8bdae9';c.font=Math.max(9,Math.min(14,k*.21))+'px monospace'
 if(k>28){c.save();c.translate(X+17*k,Y+5*k);c.rotate(-.46);c.fillText('ГРАДИНА',0,0);c.restore()}
 let ax=X+13.5*k,ay=Y+1.15*k
 pen(c,ax,ay,ax+1.35*k,ay,'#95faff',1.6);pen(c,ax+1.05*k,ay-5,ax+1.35*k,ay,'#95faff',1.5);pen(c,ax+1.05*k,ay+5,ax+1.35*k,ay,'#95faff',1.5);c.fillText('N',ax+1.35*k+12,ay+4)
 c.restore()

 strokes(c,X,Y,k,W,H,active,labels)
 }
}
function planOverlay(){
 oc.clearRect(0,0,W,H)
 const active=hover||chosen
 lensView(active||stones[119])
 $('inspect').textContent=active?title(active):'Preview · '+title(stones[119])
 if(pointer&&!held.size){
  const [a,b]=pointer
  pen(oc,a,0,a,H,'#8deaff47');pen(oc,0,b,W,b,'#8deaff47')
 }
 for(let s of new Set([chosen,hover]))if(s){
  const a=W/2+(gx(s)-mx)*scale,b=H/2+(gy(s)-my)*scale,r=Math.max(10,scale*9.3)
  target(oc,a,b,r)
  if(!narrow()&&s===hover&&!chosen&&a>310){
   oc.setLineDash([4,5]);pen(oc,268,b,a-r,b,'#a3faff9e');oc.setLineDash([])
  }
 }
}
$('scan').onclick=()=>{scan=!scan;if(scan)requestScan();$('scan').textContent=scan?'Glass plan':'Original scan';$('scan').classList.toggle('on',scan);$('scan').setAttribute('aria-pressed',String(scan));fitPlan(chosen);if(chosen)detail()}

;
// Project against the camera of the displayed frame, even while a newer frame renders.
let route=null, hillHome=null,landed=false, planGrid=null,shownDistance=0, pins=[],hotPin=null
const hillVec=new V(), calm=matchMedia('(prefers-reduced-motion: reduce)')
function hillPose(){
 const ratio=W/H
 return {x:1,z:6,yaw:.075,pitch:ratio<1?1.16:.87,dist:Math.max(146,202/ratio+20)}
}
function cameraState(){return {x,z,yaw,pitch,dist}}
function setPose(p){({x,z,yaw,pitch,dist}=p)}
function hillUI(){
 document.body.classList.toggle('landed',landed)
 $('returnHill').hidden=!(landed||route)
 $('returnHill').textContent=route?'Skip flight':'↑   Return to hillside'
 if(route||landed)$('signal').textContent=route?(route.up?'Returning to survey':'Approaching  ·  '+title(route.s)):landed?'Stone view':'Select a mark to fly down'
 if(!route&&!landed){
  if(typeof renderLeads==='function')renderLeads()
 }
}
function resetHill(){
 route=null;landed=false;hillHome=null;pins=[];hotPin=null;shownDistance=0
 if(mode==='hill')setPose(hillPose())
 hillUI()
}
function visitMark(s){
 if(!s||route)return
 if(mode!=='hill')onMode('hill',true)
 if(!landed)hillHome=cameraState()
 chosen=s;history.replaceState(null,'','#'+s.id)
 const from=cameraState()
 // Align obliquely across the long axis, taking the shorter turn.
 let turn=-s.a+.53-from.yaw
 turn-=Math.round(turn/Math.PI)*Math.PI
 const dest={x:s.x,z:s.z,yaw:from.yaw+turn,pitch:.59,dist:W/H<.8?4.7:3.65}
 startTrip(from,dest,s,false)
}
function returnHill(){
 if(route)return endTrip()
 startTrip(cameraState(),hillHome||hillPose(),chosen,true)
}
function startTrip(a,b,s,up){
 hotPin=null;show('tag',false);show('detail',false);keys={}
 route={a,b,s,up,start:performance.now(),duration:up?1800:Math.max(1300,Math.min(2900,1450+8*a.dist))}
 hillUI();invalidateView()
 if(calm.matches)endTrip()
}
function endTrip(){
 if(!route)return
 let {b,up,s}=route;route=null;setPose(b);landed=!up
 if(up){clearStone();hillHome=null}else{chosen=s;detail()}
 hillUI();invalidateView()
}
$('returnHill').onclick=returnHill
function animateTrip(t){
 const {a,b,start,duration,up}=route
 const f=limit((t-start)/duration,0,1)
 if(f>=1)return endTrip()
 const u=f*f*(3-2*f),v=up?u**2:1-(1-u)**2
 x=a.x+(b.x-a.x)*v;z=a.z+(b.z-a.z)*v
 const span=Math.hypot(a.x-b.x,a.z-b.z)
 dist=Math.exp(Math.log(a.dist)*(1-u)+Math.log(b.dist)*u)+Math.sin(Math.PI*u)**2*span*.18
 yaw=a.yaw+(b.yaw-a.yaw)*u;pitch=a.pitch+(b.pitch-a.pitch)*u+.11*Math.sin(u*Math.PI)
 invalidateView()
}
function hillPick(a,b){
 if(route)return
 if(landed)return renderer.pick?.(a,b)
 let best=Infinity,mark
 for(const p of pins){
  let dx=a-p.x,dy=b-p.y,r=limit((dx*p.i+dy*p.j)/(p.i*p.i+p.j*p.j+.001),-1,1)
  let d=(dx-r*p.i)**2+(dy-r*p.j)**2+.055*(dx*dx+dy*dy)
  if(d<best&&d<(preferences.compact?225:100)){best=d;mark=p.s}
 }
 return mark||renderer.pick?.(a,b)
}
function projectHill(x,y,z){
 const p=hillVec.set(x,y,z).project(cam)
 if(p.z>1||p.z< -1)return null
 return [(p.x+1)*W/2,(1-p.y)*H/2]
}
function paintHill(){
 pins=[];if(!shownDistance||mode!=='hill')return
 let k=limit((shownDistance-8)/26,0,1)
 const c=oc
 c.save()
 if(k>0){
  const strength=+$('opacity').value/100
  c.globalAlpha=k
  const grid=[]
  for(let j=0;j<=12;j++)for(let i=0;i<=18;i++){
   const a=i*10-92,b=j*10-59,l=j*19+i
   grid.push(projectHill(a,(planGrid?.[l]??terrain(a,b))+.38,b))
  }
  const fill=new Path2D(),lines=new Path2D(),border=new Path2D(),cross=new Path2D()
  for(let j=0;j<=12;j++)for(let i=0;i<=18;i++){
   let l=j*19+i,q=grid[l];if(!q)continue
   let [a,b]=q
   if(i&&j&&grid[l-1]&&grid[l-20]&&grid[l-19]){
    fill.moveTo(a,b);for(let n of [1,20,19])fill.lineTo(...grid[l-n]);fill.closePath()
   }
   for(let n of [1,19]){
    if((n===1?!i:!j)||!grid[l-n])continue
    const path=(n===1?j%12:i%18)?lines:border
    path.moveTo(a,b);path.lineTo(...grid[l-n])
   }
   cross.moveTo(a-2,b);cross.lineTo(a+2,b);cross.moveTo(a,b-2);cross.lineTo(a,b+2)
  }
  c.globalAlpha=k*strength
  let shade=c.createLinearGradient(0,0,W,H);shade.addColorStop(0,'#082a42');shade.addColorStop(.48,'#053d50');shade.addColorStop(1,'#011d36')
  c.fillStyle=shade;c.fill(fill)
  c.lineWidth=.8;c.strokeStyle='#95edff80';c.stroke(lines)
  c.lineWidth=1.3;c.strokeStyle='#acf9ff';c.stroke(border);c.stroke(cross)
  c.fillStyle='#dcffff';c.font='12px monospace';c.textAlign='center'
  for(let i=0;i<18;i++){let a=grid[i],b=grid[i+1];if(a&&b&&b[0]-a[0]>16)c.fillText(i+1,(a[0]+b[0])/2,(a[1]+b[1])/2-9)}
  for(let i=0;i<12;i++){let a=grid[19*i],b=grid[19*(i+1)];if(a&&b)c.fillText(String.fromCharCode(65+i),(a[0]+b[0])/2-12,(a[1]+b[1])/2+4)}
  // The plan's north arrow runs toward increasing survey columns.
  const tail=grid[31],tip=grid[33]
  if(tail&&tip&&Math.hypot(tip[0]-tail[0],tip[1]-tail[1])>45){
   c.save();c.translate(...tail);c.rotate(Math.atan2(tip[1]-tail[1],tip[0]-tail[0]))
   c.strokeStyle='#adfaff';c.beginPath();c.moveTo(0,0);c.lineTo(40,0);c.lineTo(30,-4);c.moveTo(40,0);c.lineTo(30,4);c.stroke();c.fillText('N',51,4);c.restore()
  }
  c.globalAlpha=k
  const paths=[new Path2D(),new Path2D()],occupied=new Set()
  c.lineCap='round'
  for(let s of stones){
   const h=s.y+(s.high||.34),q=projectHill(s.x,h,s.z)
   if(!q||q[0]<-16||q[0]>W+16||q[1]<-16||q[1]>H+16)continue
   const len=(s.len||1.6)*.43,e=projectHill(s.x+len*Math.sin(s.a),h,s.z+len*Math.cos(s.a))
   if(!e)continue
   let [a,b]=q,i=e[0]-a,j=e[1]-b,n=Math.hypot(i,j)||1,r=limit(n,2.1,23)/n
   i*=r;j*=r
   pins.push({s,x:a,y:b,i,j})
   const path=paths[+!!s.n];path.moveTo(a-i,b-j);path.lineTo(a+i,b+j)
   if(labels){
    let u=Math.floor(a/34),v=Math.floor(b/18)
    if(occupied.has(u+','+v))continue
    for(let m=u-1;m<=u+1;m++)for(let t=v-1;t<=v+1;t++)occupied.add(m+','+t)
    let y=b-Math.abs(j)-7
    c.fillStyle='#031624e8';c.fillRect(a-21,y-11,42,15);c.fillStyle='#ebffff';c.fillText(s.n||s.id,a,y)
   }
  }
  paths.forEach((p,i)=>{
   c.strokeStyle='#022030bf';c.lineWidth=4;c.stroke(p)
   c.shadowBlur=route||W<850?0:5;c.shadowColor=c.strokeStyle=i?'#50f3ff':'#ffad44';c.lineWidth=2.6;c.stroke(p)
   c.shadowBlur=0;c.lineWidth=1.3;c.strokeStyle=i?'#cdffff':'#ffdf9e';c.stroke(p)
  })
 }
 if(!route&&!landed)for(const p of pins)if(matches[p.s.id]){
  c.beginPath();c.arc(p.x,p.y,7,0,Math.PI*2);c.strokeStyle='#031722';c.lineWidth=3;c.stroke();c.strokeStyle='#adffbf';c.lineWidth=1.7;c.stroke()
 }
 c.restore()
 if(!landed&&chosen){
  let q=projectHill(chosen.x,chosen.y+(chosen.high||.34),chosen.z)
  if(q&&k>.1)target(c,...q,15)
 }
 if(hotPin&&!route){
  let p=pins.find(v=>v.s===hotPin)
  if(p){target(c,p.x,p.y,14);pen(c,p.x-32,p.y,p.x-16,p.y,'#aeffff');pen(c,p.x+16,p.y,p.x+32,p.y,'#aeffff')}
 }
}
$('opacity').oninput=()=>annotate()

;
async function binary(path,length){
 const response=await fetch(path,{signal:globalThis.AbortSignal?.timeout?.(18000)})
 if(!response.ok)throw Error(path+' unavailable')
 const data=await response.arrayBuffer()
 if(length&&data.byteLength!==length)throw Error('Unexpected size for '+path)
 return data
}
let wasm64,survey64
async function launch(){
 const canvas=node('canvas'),query=new URLSearchParams(location.search)
 if(query.get('renderer')!=='cpu'){
  const context=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'default'})
  if(context){
   try{
    const [lib,model,glb]=await Promise.all([import('./gpu.js'),binary('model.bin',206868),binary('families.glb')])
    let failed=false
    function fail(){
     if(failed)return
     failed=true
     const url=new URL(location.href);url.searchParams.set('renderer','cpu')
     location.replace(url)
    }
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail()})
    const core=lib.createGPU({canvas,context,model:new Float32Array(model),glb,stones,prefs:preferences,refresh:invalidateView,fail})
    planGrid=core.grid
    cam=new T.PerspectiveCamera(48,1,.06,2800)
    canvas.setAttribute('aria-label','Three.js hillside · WebGL2');view.append(canvas)
    engine={direct:true,texture:core.texture,season:invalidateView,preview(state){core.place(state);invalidateView()}}
    let timer,adaptive=1,lastTime=0,average=19,adjusted=0
    function paint(still){
     if(!W||!H||mode==='map'||document.hidden)return
     const now=performance.now(),gap=now-lastTime
     if(!still&&gap<120&&gap>5){
      average=average*.85+gap*.15
      if(now-adjusted>650){
       adjusted=now
       adaptive=Math.max(.54,Math.min(1,adaptive*(average>35?.85:average<23?1.12:1)))
      }
     }
     lastTime=now
     const max=prefsBudget(still),ratio=Math.min(devicePixelRatio||1,preferences.ratio,Math.sqrt(max/(W*H)),2800/W,2300/H)*(still?1:adaptive)
     const d=mode==='walk'?0:dist
     try{
      core.render({x,z,d,p:pitch,a:yaw,selected:chosen?stones.indexOf(chosen)+1:-1,summer,ratio,W,H})
     }catch(err){console.warn(err);fail();return}
     const eye=core.camera.position
     cam.position.set(eye.x,eye.y,eye.z)
     if(d)cam.lookAt(x,core.height(x,z),z)
     else cam.lookAt(x+Math.sin(yaw),eye.y-Math.tan(pitch),z-Math.cos(yaw))
     cam.updateMatrixWorld()
     shownDistance=d;$('boot').hidden=true;annotate()
    }
    function prefsBudget(still){
     if(preferences.light)return still?580000:260000
     if(preferences.high)return still?3500000:1550000
     return preferences.compact?(still?1050000:460000):(still?2300000:1100000)
    }
    renderer={domElement:canvas,invalidate(){clearTimeout(timer)},setSize(w,h){
     canvas.style.width=w+'px';canvas.style.height=h+'px';this.invalidate()
    },pick(a,b){return core.pick(a,b,W,H)},render(){
     clearTimeout(timer);paint(false)
     if(!route&&!flying)timer=setTimeout(()=>paint(true),185)
    }}
    window.addEventListener('pagehide',e=>{clearTimeout(timer);if(!e.persisted)core.dispose()})
    document.documentElement.dataset.renderer='webgl2';$('backend').textContent='Three.js · WebGL2'
    return
   }catch(e){console.warn('Opening compatibility renderer',e);canvas.remove()}
  }
 }
 const [code,model]=await Promise.all([binary('field.wasm'),binary('model.bin',206868)])
 if(!WebAssembly.validate(code))throw Error('Invalid engine')
 wasm64=code;survey64=model
 document.documentElement.dataset.renderer='cpu';$('backend').textContent='Compatibility mode · WebAssembly'
 start3d()
}

;
const paper=document.createElement('canvas'),ctx=paper.getContext('2d'),photo=new Image(),src=document.createElement('canvas'),sc=src.getContext('2d')
function requestScan(){
 if(photo.getAttribute('src'))return
 src.width=2048;src.height=1536;sc.translate(0,1536);sc.rotate(-Math.PI/2)
 photo.src='plan.webp'
}
paper.setAttribute('aria-label','1994 interactive survey plan');view.append(paper)
let gpu=true;try{await launch()}catch(e){console.warn(e);renderer?.domElement?.remove();view.querySelectorAll('canvas:not([aria-label="1994 interactive survey plan"])').forEach(n=>n.remove());engine=null;$("backend").textContent="Simplified 3D · terrain unavailable";software();$('summer').hidden=true}
let framePending=false
function wake(){if(!document.hidden&&!framePending){framePending=true;requestAnimationFrame(frame)}}
function invalidateView(){needsDraw=true;wake()}
let W,H,mode=!gpu||location.search.includes('view=plan')?'map':location.search.includes('view=3d')?'aerial':'hill',x=0,z=0,yaw=0,pitch=.78,dist=160,mx=1024,my=760,scale=1,chosen=null,hover=null,flying=false,t0=0,keys={},needsDraw=true,held=new Map,dragged=false
const limit=(a,b,c)=>Math.min(c,Math.max(b,a)),show=(el,ok)=>$(el).hidden=!ok
$('stats').textContent=stones.length+' candidate marks, including '+stones.filter(s=>s.n).length+' provisional number readings. K codes are project IDs. The other marks await transcription. No personal names have been assigned.'
photo.decoding='async'
photo.onerror=()=>{photo.removeAttribute('src');if(scan){scan=false;fitPlan(chosen);$('scan').textContent='Retry scan';$('scan').classList.remove('on');$('scan').setAttribute('aria-pressed','false');invalidateView()}}
photo.onload=()=>{sc.filter="brightness(1.55) contrast(1.25)";sc.drawImage(photo,0,0);sc.filter="none";if(mode==="map")invalidateView();if(chosen&&!route)detail();if($("library").open)exhibit(currentPhoto)}
function resize(){measure();W=view.clientWidth;H=view.clientHeight;paper.width=W;paper.height=H;if(gpu){cam.aspect=W/H;cam.updateProjectionMatrix();renderer.setSize(W,H)}invalidateView()}
function stop(){if(!flying)return;invalidateView();flying=false;$('tour').textContent='▷  Guided flight'}
function onMode(m,reset=false){
 stop();if(m==='map'&&mode!=='map')scan=false;renderer?.invalidate?.();mode=m;mount();resetHill();document.body.classList.toggle('hill',m==='hill');document.body.classList.toggle('glass',m==='map'||m==='hill');if(typeof overlayReady!=='undefined'&&overlayReady)oc.clearRect(0,0,W,H);for(let id of ['walk','aerial','map','hill']){$(id).classList.toggle('on',m===id);$(id).setAttribute('aria-pressed',String(m===id))}
 paper.hidden=m!=='map';if(renderer)renderer.domElement.hidden=m==='map'
 show('pad',m==='walk');show('tag',false)
 $('hint').textContent=m==='map'?'Drag to pan  ·  Scroll to enlarge  ·  Select a mark':m==='walk'?'Drag to look  ·  Arrow keys to walk  ·  Select a stone':'Drag to orbit  ·  Shift + drag to pan  ·  Scroll to zoom  ·  Select a stone'
 if(reset){chosen=null;show('detail',false);history.replaceState(null,'',location.pathname+location.search)}
 if(m==='map'){$('scan').textContent=scan?'Glass plan':'Original scan';$('scan').classList.toggle('on',scan);$('scan').setAttribute('aria-pressed',String(scan));fitPlan(chosen)}
 else if(m!=='hill'){x=chosen?.x??8;z=chosen?.z??5;yaw=m==='walk'?-.18:.16;pitch=m==='walk'?.16:.79;dist=chosen?5:Math.min(322,Math.max(153,176*H/W+49));if(m==='walk'&&chosen){pitch=.32;x-=4*Math.sin(yaw);z+=4*Math.cos(yaw)}}
 if(chosen&&m!=='hill')detail();else show('detail',false);invalidateView()
}
function draw(){
 needsDraw=false;$('arrow').style.transform='rotate('+(mode==='map'?90:90-yaw*180/Math.PI)+'deg)'
 if(mode==='map'){
 $('boot').hidden=true;drawPlan();return
 }
 if(engine){renderer.render();return}
 scene.fog.density=mode==='walk'?.007:.55/Math.max(130,dist)
 if(mode==='walk'){cam.position.set(x,terrain(x,z)+1.65,z);cam.lookAt(x+Math.sin(yaw),cam.position.y-Math.tan(pitch),z-Math.cos(yaw))}
 else{cam.position.set(x-dist*Math.cos(pitch)*Math.sin(yaw),terrain(x,z)+dist*Math.sin(pitch),z+dist*Math.cos(pitch)*Math.cos(yaw));cam.position.y=Math.max(cam.position.y,terrain(cam.position.x,cam.position.z)+1.3);cam.lookAt(x,terrain(x,z),z)}
 ring.visible=!!chosen;if(chosen){ring.position.set(chosen.x,chosen.y+.26,chosen.z);ring.scale.setScalar(mode==='walk'?1:Math.max(1,dist/65))}
 renderer.render(scene,cam);$('boot').hidden=true
}
function closest(a,b){
 if(mode==='hill')return hillPick(a,b)
 if(mode==='map'){let d=Math.min(24,Math.max(10,scale*8)),item;for(let s of stones){let f=Math.hypot(W/2+(gx(s)-mx)*scale-a,H/2+(gy(s)-my)*scale-b);if(f<d){d=f;item=s}}return item}
 return renderer?.pick?.(a,b)
}
const title=s=>matches[s.id]?'Possible № '+matches[s.id].no:s.n?'Map № '+s.n:'Study '+s.id
function detail(){
 const s=chosen;show('detail',true);$('detail').setAttribute('aria-live','polite');$('detail').scrollTop=0
 const excerpt=node('canvas');excerpt.width=440;excerpt.height=216;excerpt.id='excerpt'
 const row=node('div',null,'row')
 row.append(button(mode==='map'&&gpu?'Fly to stone':mode==='hill'?'Walk here':'Look closer',()=>{},'primary','focus'),button(mode==='map'?'Full plan':'1994 plan',()=>{},null,'other'))
 const note=(s.n?'Provisional number. Check the marked stroke against the plan.':'Number unresolved. The K code is a temporary reference.')+(review.includes(s.id)?' Relative size from a possible aerial match.':' Shape is illustrative.')
 $('detail').replaceChildren(closeCard(),node('small','Study ID · '+s.id),node('h2',title(s)),excerpt,node('small','Appendix 1  /  grid ≈ '+cell(s)),node('p',note),row)
 if(!['hill','map'].includes(mode)||scan)requestScan()
 let c=$('excerpt').getContext('2d');if(photo.naturalWidth)c.drawImage(src,s.i-55,s.j-27,110,54,0,0,440,216);c.filter='none';c.strokeStyle='#cf531d';c.lineWidth=4;c.beginPath();c.ellipse(220,108,28,38,0,0,7);c.stroke()
 if(!photo.complete||!photo.naturalWidth||(mode==='map'&&!scan)||mode==='hill'){c.fillStyle='#021522';c.fillRect(0,0,440,216);strokes(c,220-s.u*510,108-s.v*510,510,440,216,s,false);target(c,220,108,47)}
 addPhoto(s);$('focus').onclick=()=>{if(mode==='map'&&gpu)visitMark(s);else if(mode==='hill')onMode('walk');else if(gpu)onMode('aerial');else zoom(1.5)};$('other').onclick=()=>onMode('map',mode==='map')
}
function clearStone(){if($('detail').contains(document.activeElement))$('query').focus({preventScroll:true});chosen=null;show('detail',false);history.replaceState(null,'',location.pathname+location.search);invalidateView()}
function select(s,focus=false){
 stop();if(mode==='hill'&&s){visitMark(s);return}if(!s){clearStone();return}
 chosen=s;if(mode==='map'&&!focus){let a=W/2+(gx(s)-mx)*scale,b=H/2+(gy(s)-my)*scale;if(narrow()&&b>H*.58)my+=(b-H*.39)/scale;else if(!narrow()&&a<304)mx+=(a-360)/scale}history.replaceState(null,'','#'+s.id);if(focus)onMode(mode);else detail();invalidateView()
}

function zoom(k,a=W/2,b=H/2){if(route)return;hotPin=null;show('tag',false);stop();if(mode==='map'){hover=pointer=null;show('tag',false);let old=scale;scale=limit(scale*k,fitScale*.75,12);mx+=(a-W/2)*(1/old-1/scale);my+=(b-H/2)*(1/old-1/scale)}else if(mode==='walk')move(Math.sign(k-1)*1.4,0);else dist=limit(dist/k,mode==='hill'&&!landed?18:3,Math.max(380,220*H/W+30));invalidateView()}
function move(f,r){x=limit(x+f*Math.sin(yaw)+r*Math.cos(yaw),-145,145);z=limit(z-f*Math.cos(yaw)+r*Math.sin(yaw),-90,175);invalidateView()}
$('plus').onclick=()=>zoom(1.4);$('minus').onclick=()=>zoom(.714);$('home').onclick=()=>onMode(mode,true)
for(let m of ['aerial','walk','map','hill'])$(m).onclick=()=>onMode(m)
let viewTop=0;function measure(){viewTop=view.getBoundingClientRect().top}
window.addEventListener("scroll",measure,{passive:true});measure();view.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015),e.clientX,e.clientY-viewTop)}
view.oncontextmenu=e=>e.preventDefault()
view.onpointerdown=e=>{if(route)return;hotPin=null;hover=pointer=null;stop();if(held.size>=2)return;try{view.setPointerCapture(e.pointerId)}catch{return}held.set(e.pointerId,[e.clientX,e.clientY]);dragged=held.size>1;show('tag',false)}
view.onpointermove=e=>{
 let a=e.clientX,b=e.clientY,p=held.get(e.pointerId)
 if(!p){if(held.size||route||flying||e.pointerType!='mouse')return;let s=closest(a,b-viewTop);if(mode==='map'){pointer=[a,b-viewTop];hover=s;planOverlay()}if(mode==='hill'&&!landed&&hotPin!==s){hotPin=s;annotate()}show('tag',!!s);view.style.cursor=s?'pointer':'grab';if(s){$('tag').textContent=title(s)+(mode==='hill'?' · '+cell(s):'');$('tag').style.left=limit(a,65,W-65)+'px';$('tag').style.top=b-viewTop+'px'}return}
 let dx=a-p[0],dy=b-p[1];if(!dragged&&Math.hypot(dx,dy)<(e.pointerType==="touch"?7:3))return;dragged=true
 if(held.size>1){let u=[...held.values()].find(q=>q!==p);const top=viewTop
 const factor=limit(Math.hypot(a-u[0],b-u[1])/Math.max(1,Math.hypot(p[0]-u[0],p[1]-u[1])),.6,1.65)
 if(mode==='walk')move(Math.log(factor)*3,0)
 else zoom(factor,(p[0]+u[0])/2,(p[1]+u[1])/2-top)
 if(mode==='map'){mx-=dx/(2*scale);my-=dy/(2*scale)}
 else if(mode!=='walk')move(dy*dist/(2*H),-dx*dist/(2*H))}
 else if(mode==='map'){mx-=dx/scale;my-=dy/scale}
 else if(e.shiftKey||e.buttons===2)move(dy*dist/H,-dx*dist/H)
 else{yaw-=dx*.006;pitch=limit(pitch-dy*.005,mode==='walk'?-.65:.28,1.53)}
 held.set(e.pointerId,[a,b]);invalidateView()}
view.onpointerup=e=>{if(!held.delete(e.pointerId)||route)return;invalidateView();if(!dragged)select(closest(e.clientX,e.clientY-viewTop))}
view.onlostpointercapture=view.onpointercancel=e=>held.delete(e.pointerId);view.onpointerleave=()=>{if(mode==='hill'){hotPin=null;annotate()}show('tag',false);pointer=hover=null;if(mode==='map')planOverlay()}
window.onkeydown=e=>{if(document.querySelector('dialog[open]')||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)||e.altKey||e.metaKey||e.ctrlKey)return
 if(e.key.toLowerCase()==='r'||e.code==='Numpad0'){onMode(mode,true);return}
 if(e.key.startsWith('Arrow'))e.preventDefault()
 if(e.target.type==='range'&&e.key.startsWith('Arrow'))return;if(e.key==='Escape'){if(route)return endTrip();if(mode==='hill'&&landed)return returnHill();stop();clearStone()}keys[e.key.toLowerCase()]=true;wake()}
window.onkeyup=e=>keys[e.key.toLowerCase()]=false;window.onblur=()=>{keys={};held.clear()}
for(let b of document.querySelectorAll('[data-k]')){b.onpointerdown=e=>{try{b.setPointerCapture(e.pointerId)}catch{return}keys[b.dataset.k]=true;wake()};b.onlostpointercapture=()=>keys[b.dataset.k]=false}
$('tour').onclick=()=>{if(calm.matches)return;if(flying)return stop();onMode('aerial',true);flying=true;t0=performance.now();wake();$('tour').textContent='Ⅱ  Stop flight'}
let last=0
function frame(t){framePending=false;if(document.hidden)return;let dt=Math.min(.05,(t-last)/1000);last=t
 if(route)animateTrip(t)
 if(flying){let u=Math.min(1,(t-t0)/44000),v=Math.sin(Math.PI*u)**2;x=8-42*Math.sin(2*Math.PI*u)*v;z=5+14*v;yaw=.16+6.283185*u;pitch=.79-.54*v;dist=155-141*v;invalidateView();if(u===1)stop()}
 let f=+(keys.w||keys.arrowup||0)-(keys.s||keys.arrowdown||0),r=+(keys.d||keys.arrowright||0)-(keys.a||keys.arrowleft||0)
 if(!route&&(f||r)){stop();if(mode==='map'){mx+=r*dt*300/scale;my-=f*dt*300/scale;invalidateView()}else{let speed=dt*(mode==='walk'?3:dist*.46);move(f*speed,r*speed)}}
 if(needsDraw){draw();if(!engine||mode==="map")annotate()}if(route||flying||f||r)wake()}
let overlayReady=false;
if(window.ResizeObserver)new ResizeObserver(()=>{if(view.clientWidth!==W||view.clientHeight!==H)window.onresize()}).observe(view)
window.onresize=()=>{resize();if(mode==='map')fitPlan(chosen)};resize();onMode(mode);if(gpu&&mode==="aerial"){x=12;z=4;yaw=3.25;pitch=.33;dist=16}let initial=stones.find(s=>s.id===location.hash.slice(1));if(initial)select(initial,true);wake()
const overlay=document.createElement('canvas'),oc=overlay.getContext('2d')
overlay.id='labelLayer';view.append(overlay);overlayReady=true;let labels=false
$('labels').onclick=()=>{labels=!labels;if(labels&&mode==='map'&&scale<1.25){scale=1.6;mx=(chosen?gx(chosen):scan?1024:900)-(narrow()?0:140)/scale;my=chosen?gy(chosen):scan?768:570}$('labels').classList.toggle('on',labels);$('labels').setAttribute('aria-pressed',String(labels));invalidateView()}
const labelOrder=[...stones].sort((a,b)=>Number(!!b.n)-Number(!!a.n)),labelPoint=new V()
function annotate(){
 const ratio=Math.max(.5,Math.min(devicePixelRatio||1,preferences.light?1:2,Math.sqrt(3050000/Math.max(1,W*H))))
 const width=Math.round(W*ratio),height=Math.round(H*ratio)
 if(overlay.width!==width||overlay.height!==height||overlay.style.width!==W+'px'){
  overlay.width=width;overlay.height=height;overlay.style.width=W+'px';overlay.style.height=H+'px'
 }
 oc.setTransform(ratio,0,0,ratio,0,0);oc.clearRect(0,0,W,H);if(engine?.direct&&chosen&&(mode!=='hill'||landed)&&mode!=='map'){
  const q=projectHill(chosen.x,chosen.y+chosen.high*.65,chosen.z)
  if(q){oc.save();oc.beginPath();oc.arc(...q,13,0,7);oc.strokeStyle='#533414';oc.lineWidth=4;oc.stroke();oc.strokeStyle='#ffdd65';oc.lineWidth=2;oc.stroke();oc.restore()}
 }
 if(mode==='hill'){if(!engine)shownDistance=dist;paintHill();return}if(mode==='map'){planOverlay();return}if(!labels)return
 const cells=new Set()
 cam.updateMatrixWorld()
 oc.font='bold 12px Arial';oc.textAlign='center'
 for(let s of labelOrder){
 let i,j
 if(mode==='map'){i=W/2+(gx(s)-mx)*scale;j=H/2+(gy(s)-my)*scale}
 else{let p=labelPoint.set(s.x,s.y+.25,s.z).project(cam);if(Math.abs(p.z)>1)continue;i=W*(1+p.x)/2;j=H*(1-p.y)/2}
 if(i<23||i>W-23||j<38||j>H-8)continue
 let l=Math.floor(i/29),t=Math.floor(j/17);if(cells.has(l+','+t))continue
 for(let a=l-1;a<=l+1;a++)for(let b=t-1;b<=t+1;b++)cells.add(a+','+b)
 oc.fillStyle=s.n?'#153a30ee':'#543915e6';oc.fillRect(i-23,j-33,46,18);oc.fillRect(i-1,j-15,2,15);oc.fillStyle='white';oc.fillText(s.n?'№ '+s.n:s.id,i,j-20)
 }}



setupControls()
