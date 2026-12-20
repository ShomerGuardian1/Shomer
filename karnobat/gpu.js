import G from './three.js'
import * as shader from './materials.js'

// This loader accepts only the indexed, untransformed Blender families export.
function families(buffer){
 const header=new DataView(buffer),word=i=>header.getUint32(i,true)
 if(word(0)!==0x46546c67||word(4)!==2||word(8)!==buffer.byteLength)throw Error('Invalid GLB')
 const end=20+word(12),doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,end-20)))
 function attribute(i,size,type,code){
  const a=doc.accessors[i],b=doc.bufferViews[a.bufferView]
  if(a.componentType!==code||b.byteStride||a.sparse||a.type!==(size===3?'VEC3':'SCALAR'))throw Error('Unsupported mesh')
  return new G.BufferAttribute(new type(buffer,end+8+(b.byteOffset||0)+(a.byteOffset||0),a.count*size),size)
 }
 return Array.from({length:6},(_,i)=>{
  const node=doc.nodes.find(v=>v.name==='Family'+i),part=doc.meshes[node.mesh].primitives[0]
  return new G.BufferGeometry().setAttribute('position',attribute(part.attributes.POSITION,3,Float32Array,5126)).setIndex(attribute(part.indices,1,Uint16Array,5123))
 })
}
function landscape(model){
 const noise=new Float32Array(512*512)
 for(let i=0;i<noise.length;i++){
  let a=i;a=Math.imul(a^(a>>>16),0x7feb352d);a=Math.imul(a^(a>>>15),0x846ca68b)
  noise[i]=((a^(a>>>16))&65535)/65535-.5
 }
 function n(x,z){
  const a=Math.floor(x),b=Math.floor(z),i=a&511,j=(a+1)&511,k=(b&511)<<9,l=((b+1)&511)<<9
  x-=a;z-=b
  return (noise[k+i]*(1-x)+noise[k+j]*x)*(1-z)+(noise[l+i]*(1-x)+noise[l+j]*x)*z
 }
 return (x,z)=>{
  const u=Math.max(0,Math.min(199.99,x*.1+100)),v=Math.max(0,Math.min(199.99,z*.1+100))
  const k=(u|0)+201*(v|0),a=u%1,b=v%1
  return ((1-a)*model[k]+a*model[k+1])*(1-b)+((1-a)*model[k+201]+a*model[k+202])*b+.18*n(x*.29,z*.29)+.047*n(x*1.3,z*1.3)
 }
}
function terrainMesh(height){
 const geo=new G.PlaneGeometry(1,1,260,260).rotateX(-Math.PI/2),p=geo.attributes.position
 const axis=a=>a*(.79+.000052*a*a)+Math.sign(a)*Math.max(0,Math.abs(a)-104)**2*1.18
 for(let i=0;i<p.count;i++){
  let x=axis(i%261-130),z=axis(Math.floor(i/261)-130)
  p.setXYZ(i,x,height(x,z),z)
 }
 geo.userData.surface=(x,z)=>{
  function cell(v){
   let lo=0,hi=260
   while(hi-lo>1){let m=(lo+hi)>>1;if(p.getX(m)<v)lo=m;else hi=m}
   return lo
  }
  const a=cell(x),b=cell(z),i=a+b*261
  const u=(x-p.getX(a))/(p.getX(a+1)-p.getX(a)),v=(z-p.getX(b))/(p.getX(b+1)-p.getX(b))
  return u+v<=1?p.getY(i)*(1-u-v)+p.getY(i+1)*u+p.getY(i+261)*v:
   p.getY(i+262)*(u+v-1)+p.getY(i+1)*(1-v)+p.getY(i+261)*(1-u)
 }
 return geo
}
// The terrain dissolves into the panorama from 33 m. Keep foliage inside
// that surface in ground views. At survey heights the full mesh is visible.
function garden(scene,surface,random,uniforms){
 const mat=new G.ShaderMaterial({uniforms,
 vertexShader:`varying vec3 leaf; uniform float alt;
 void main(){
  vec3 root=instanceMatrix[3].xyz;
  float range=1.-smoothstep(21.,30.,length(root-cameraPosition));
  float scale=mix(range,1.,smoothstep(24.,50.,alt));
  vec3 p=root+mat3(instanceMatrix)*position*scale;
  leaf=instanceColor*(.76+.42*max(0.,dot(normal,normalize(vec3(-6.,6.,4.)))));
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,
 fragmentShader:`varying vec3 leaf;void main(){gl_FragColor=vec4(leaf,1.);}`})
 const shrubs=new G.InstancedMesh(new G.IcosahedronGeometry(1,0),mat,150*10)
 const m=new G.Matrix4(),color=new G.Color()
 for(let i=0;i<150;i++){
  const x=i<48?79+30*random():random()*252-114,z=i<48?-42+24*random():i>117?144+random()*67:78+random()*23
  const h=.55+random()*2.2
  for(let j=0;j<10;j++){
   const r=h*(.24+.31*random()),v=random(),u=x+h*(random()-.5),w=z+h*(random()-.5)
   shrubs.setMatrixAt(i*10+j,m.makeScale(r,r*1.24,r).setPosition(u,surface(u,w)-.015,w))
   shrubs.setColorAt(i*10+j,color.setRGB(.21+.11*v,.27+.12*v,.10+.06*v))
  }
 }
 scene.add(shrubs)
}
// World-anchored clumps. Replace the small local patch only on a cell crossing.
function meadow(scene,height,uniforms){
 const geo=new G.InstancedBufferGeometry(),verts=[]
 for(let j=0;j<5;j++){
  const a=j*2.4,s=Math.sin(a),c=Math.cos(a)
  verts.push(-c*.102,0,-s*.102,c*.102,0,s*.102,-s*.49,1-j*.087,c*.49)
 }
 geo.setAttribute('position',new G.Float32BufferAttribute(verts,3))
 const data=new G.InstancedBufferAttribute(new Float32Array(28800*4),4).setUsage(G.DynamicDrawUsage)
 geo.setAttribute('root',data)
 const patch=new G.Mesh(geo,new G.ShaderMaterial({uniforms,side:G.DoubleSide,
 vertexShader:`attribute vec4 root;varying float shade;uniform sampler2D fieldMap;
 void main(){
 vec2 map=texture2D(fieldMap,.5+root.xz*(4.5/1024.)).rg;
 float scale=(.068+.119*root.w*root.w)*(1.-smoothstep(6.,10.,distance(root.xyz,cameraPosition)))*(1.-map.g);
 shade=map.r*(.29+.29*root.w+.69*position.y);
 float angle=fract(root.w*83.)*6.283185;
 vec3 blade=position;
 blade.xz=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*blade.xz;
 blade.x+=.16*position.y;
 gl_Position=projectionMatrix*viewMatrix*vec4(root.xyz+blade*scale,1.);}`,
 fragmentShader:`varying float shade;uniform float august;void main(){gl_FragColor=vec4(mix(vec3(.44,.53,.20),vec3(.82,.68,.44),august)*shade,1.);}`}))
 patch.frustumCulled=false;scene.add(patch)
 let last=''
 return (eye,light)=>{
  patch.visible=uniforms.alt.value<12
  if(!patch.visible)return
  const x=Math.round(eye.x/2)*2,z=Math.round(eye.z/2)*2
  const density=light===2?64:light===1?106:200,key=[x,z,density].join()
  if(key===last)return
  last=key;let i=0
  for(let a=x-12;a<x+12;a+=2)for(let b=z-12;b<z+12;b+=2){
   let seed=Math.imul(a,19349663)^Math.imul(b,73856093)
   const rand=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296
   for(let j=0;j<density;j++){
    const u=a+2*rand(),v=b+2*rand()
    data.setXYZW(i++,u,height(u,v)-.003,v,rand())
   }
  }
  geo.instanceCount=i;data.needsUpdate=true
 }
}
export function createGPU({canvas,context,model,glb,stones,prefs,refresh,fail}){
 const scene=new G.Scene(),camera=new G.PerspectiveCamera(48,1,.06,2800)
 const gl=new G.WebGLRenderer({canvas,context,alpha:false,antialias:false})
 gl.debug.onShaderError=(ctx,program,vs,fs)=>{console.error(ctx.getShaderInfoLog(vs),ctx.getShaderInfoLog(fs));fail()}
 const height=landscape(model),shapes=families(glb),batches=[]
 let seed=827
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
 const grain=new G.DataTexture(Uint8Array.from({length:65536},()=>rand()*256),256,256,G.RedFormat)
 grain.anisotropy=2;grain.wrapS=grain.wrapT=G.RepeatWrapping;grain.minFilter=G.LinearMipmapLinearFilter;grain.magFilter=G.LinearFilter;grain.generateMipmaps=true;grain.needsUpdate=true
 const uniforms={valley:{value:null},ridge:{value:null},fieldMap:{value:null},grain:{value:grain},august:{value:1},alt:{value:100},hasPhotos:{value:0},selected:{value:-1}}
 const loader=new G.TextureLoader(),map=loader.load('field.webp',refresh,undefined,fail)
 map.flipY=false;uniforms.fieldMap.value=map
 const material=(fragmentShader,vertexShader=shader.plain)=>new G.ShaderMaterial({uniforms,fragmentShader,vertexShader,side:G.DoubleSide})
 const ground=new G.Mesh(terrainMesh(height),material(shader.soil))
 const dome=new G.Mesh(new G.BoxGeometry(2900,2900,2900),material(shader.sky))
 dome.material.depthWrite=false;dome.renderOrder=5;dome.frustumCulled=false
 scene.add(ground,dome)
 garden(scene,ground.geometry.userData.surface,rand,uniforms)
 const grass=meadow(scene,ground.geometry.userData.surface,uniforms)
 const mat=material(shader.stone,shader.stoneVertex),matrix=new G.Matrix4()
 for(let i=0;i<6;i++){
  const geom=shapes[i],capacity=2+stones.filter((s,j)=>model[40401+j*12+7]===i).length
  geom.setAttribute('params',new G.InstancedBufferAttribute(new Float32Array(capacity*3),3))
  const batch=new G.InstancedMesh(geom,mat,capacity)
  batch.userData.ids=[];scene.add(batch);batches.push(batch)
 }
 function place(trial){
  batches.forEach(b=>{b.count=0;b.userData.ids.length=0})
  stones.forEach((s,j)=>{
   const k=40401+j*12,id=j+1,x=s.x,z=s.z,sn=model[k+2],cs=model[k+3],test=trial&&(id===904||id===862)
   const w=test?(id===904?.72:.66):model[k+4],l=model[k+5],h=test?(id===904?.63:.57):model[k+6]
   const batch=batches[test?5:model[k+7]],i=batch.count++
   const slope=(dx,dz)=>(height(x+dx*.6,z+dz*.6)-height(x-dx*.6,z-dz*.6))/1.2
   s.y=height(x,z);s.high=h;s.len=l
   const foot=ground.geometry.userData.surface(x,z)
   matrix.set(cs*w,0,sn*l,x,(slope(cs,-sn)+model[k+8])*w,h,(slope(sn,cs)+model[k+9])*l,foot,-sn*w,0,cs*l,z,0,0,0,1)
   batch.setMatrixAt(i,matrix);batch.userData.ids.push(s)
   batch.geometry.attributes.params.setXYZ(i,test?1.03:model[k+10],model[k+11],id)
  })
  for(const b of batches){b.instanceMatrix.needsUpdate=true;b.geometry.attributes.params.needsUpdate=true;b.computeBoundingSphere()}
 }
 place(false)
 const single=new G.Mesh(undefined,mat),matrixAt=new G.Matrix4(),broad=new G.Sphere(),hits=[]
 const ray=new G.Raycaster(),ndc=new G.Vector2(),probe=new G.Vector3()
 const grid=Float32Array.from({length:247},(_,i)=>height(10*(i%19)-92,10*Math.floor(i/19)-59))
 let width=0,rows=0
 function render({x,z,d,p,a,selected,summer,ratio,W,H}){
  const r=d*Math.cos(p),ex=x-r*Math.sin(a),ez=z+r*Math.cos(a),h=height(x,z)
  const ey=d?Math.max(h+d*Math.sin(p),height(ex,ez)+1.3):h+1.65
  camera.position.set(ex,ey,ez)
  if(d)camera.lookAt(x,h,z)
  else camera.lookAt(x+Math.sin(a),ey-Math.tan(p),z-Math.cos(a))
  camera.aspect=W/H;camera.updateProjectionMatrix()
  uniforms.alt.value=ey-height(ex,ez);uniforms.august.value=+summer;uniforms.selected.value=selected
  grass(camera.position,prefs.light?2:prefs.compact&&!prefs.high?1:0)
  const w=Math.max(1,Math.round(W*ratio)),t=Math.max(1,Math.round(H*ratio))
  if(w!==width||t!==rows){gl.setSize(w,t,false);width=w;rows=t}
  gl.render(scene,camera)
 }
 function pick(x,y,W,H){
  ndc.set(x/W*2-1,1-y/H*2);ray.setFromCamera(ndc,camera)
  let nearest=Infinity,picked
  for(const batch of batches){
   single.geometry=batch.geometry
   for(let i=0;i<batch.count;i++){
    const s=batch.userData.ids[i]
    broad.center.set(s.x,s.y,s.z);broad.radius=s.len+1.2
    if(!ray.ray.intersectsSphere(broad))continue
    batch.getMatrixAt(i,matrixAt);single.matrixWorld.copy(matrixAt)
    hits.length=0;single.raycast(ray,hits)
    for(const hit of hits)if(hit.distance<nearest){picked=s;nearest=hit.distance}
   }
  }
  if(picked)return picked
  let best=8,result
  for(const s of stones){
   probe.set(s.x,s.y+s.high*.5,s.z).project(camera)
   if(Math.abs(probe.z)>1)continue
   const dist=Math.hypot((probe.x-ndc.x)*W/2,(probe.y-ndc.y)*H/2)
   if(dist<best){best=dist;result=s}
  }
  return result
 }
 function texture(i,data){
  const slot=i?uniforms.ridge:uniforms.valley
  slot.value?.dispose()
  const tex=new G.Texture(data);tex.flipY=false
  tex.anisotropy=2;tex.minFilter=G.LinearMipmapLinearFilter;tex.magFilter=G.LinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true
  slot.value=tex;uniforms.hasPhotos.value=+(!!uniforms.ridge.value&&!!uniforms.valley.value)
 }
 function dispose(){
  scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();if(o.isInstancedMesh)o.dispose()})
  for(const u of Object.values(uniforms))if(u.value?.isTexture)u.value.dispose()
  gl.dispose()
 }
 return {height,render,grid,camera,pick,texture,place,dispose}
}
