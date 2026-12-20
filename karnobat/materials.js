// Panorama coordinates and the colour palette follow the v9 field renderer.
// All photo sampling and palette operations use display-space RGB.
const common=`
uniform sampler2D valley,ridge,fieldMap,grain;
uniform float august,alt,hasPhotos;
varying vec3 world;
float n(vec2 p){return texture2D(grain,p/256.).r-.5;}
float fb(vec2 p){return n(p)+n(p*2.3)*.54+n(p*5.)*.3+n(p*11.)*.16;}
float sat(float v){return clamp(v,0.,1.);}
vec3 horizon(vec3 col,vec3 v,float d){
 if(alt>24.||hasPhotos<.5||august<.5||d<33.)return col;
 vec3 ray=normalize(v);
 float slope=ray.y/max(length(ray.xz),.001);
 if(slope>.42)return col;
 float a=atan(-ray.x,ray.z)-.096;
 if(a< -3.141593)a+=6.283185;
 float u=.5+a/5.12,t,edge;
 vec3 photo;
 if(u>.045&&u<.76){
  edge=sat(min(u-.045,.76-u)*14.);
  t=.448-.40*u+(.035-slope)*1.22;
  photo=texture2D(valley,vec2(u,t)).rgb;
 }else{
  float b=atan(ray.x,-ray.z)-.56;
  if(b< -3.141593)b+=6.283185;
  u=.5+b*.27;
  if(u<=.04||u>=.565)return col;
  edge=sat(min(u-.04,.565-u)*16.);
  t=.323+(.105-slope)*.95;
  photo=texture2D(ridge,vec2(u,t)).rgb;
 }
 float fade=sat((t-.035)*7.)*(d>3000.?1.:sat((.76-t)*7.));
 return mix(col,photo,edge*fade*sat((24.-alt)*.07)*smoothstep(33.,73.,d));
}
`
export const plain=`varying vec3 world;
void main(){world=position;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`
export const sky=common+`
void main(){
 vec3 v=normalize(world-cameraPosition);
 vec3 base=mix(vec3(.85,.90,.92),vec3(.22,.53,.83),smoothstep(-.05,.52,v.y));
 float clouds=fb(v.xz/vec2(.13,.055)/max(v.y+.12,.08));
 base=mix(base,vec3(.98,.97,.95),smoothstep(.04,.68,clouds)*.64);
 gl_FragColor=vec4(horizon(base,v,4000.),1.);
}`
export const soil=common+`
void main(){
 vec3 v=world-cameraPosition;
 float d=length(v);
 vec2 p=world.xz;
 vec2 map=texture2D(fieldMap,.5+p*(4.5/1024.)).rg;
 float size=max(abs(p.x),abs(p.y));
 if(size>110.)map=vec2(1.,0.);
 float shade=.7*fb(p*.074)+.4*n(p*.82)+.31*n(p*4.);
 vec3 base=mix(vec3(54,74,34),vec3(148,149,76),sat(.51+shade));
 if(august>.5){
  base=mix(vec3(89,69,49),vec3(204,176,126),sat(.45+shade+.36*n(p*vec2(.41,.45))));
  vec2 uv=abs(fract(p*vec2(.19,.22)+abs(n(p*.052))*.22)-.5);
  base=mix(base,texture2D(ridge,vec2(.183,.676)+uv*vec2(.273,.615)).rgb*255.,hasPhotos*.57*sat((40.-d)/35.));
 }
 base=mix(base,vec3(144,120,94),sat(map.g+n(p*2.)*.23));
 base=mix(base,mix(vec3(74,88,47),vec3(188,165,105),sat(.42+n(p*vec2(.008,.012))*2.)),.76*sat((size-110.)*.014));
 vec3 normal=normalize(cross(dFdx(world),dFdy(world)));
 float diffuse=.78+.32*abs(dot(normal,normalize(vec3(-.657,.645,.39))));
 base*=map.r*diffuse*(1.+(.66*n(p*54.)+.23*n(p*11.)+.14*n(p*.82))*(1.-.72*sat(d/130.)))/255.;
 base=mix(base,vec3(.80,.84,.85),smoothstep(70.,690.,d)*.81);
 gl_FragColor=vec4(horizon(base,v,d),1.);
}`
export const stoneVertex=`
varying vec3 world;
varying vec4 wear;
attribute vec3 params;
void main(){
 vec3 pos=position;
 pos+=.009*sin(pos.yzx*33.+params.z)*max(0.,pos.y);
 world=(instanceMatrix*vec4(pos,1.)).xyz;
 wear=vec4(params,pos.y);
 gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`
export const stone=common+`
varying vec4 wear;
uniform float selected;
void main(){
 vec3 normal=normalize(cross(dFdx(world),dFdy(world)));
 vec2 p=world.xz+vec2(.42*world.z+.45*world.y,-.35*world.x-.83*world.y);
 float fine=n(p*145.),wave=n(p*31.),blotch=fb(p*3.),m=fb(p*9.);
 float lichen=sat((m*.72+wave*.26+fine*.26+blotch*.46+wear.y*.44-.49)*7.);
 vec3 base=mix(vec3(149,150,140),vec3(227,224,214),wear.x*1.72-.84);
 base=mix(base,blotch+wave>.26?vec3(161,125,63):vec3(80,78,66),lichen*.81);
 float light=.63+.55*max(0.,dot(normal,normalize(vec3(-.657,.645,.39))));
 base*=light*(.67+.33*sat(wear.w*3.+.16))*(1.+.24*m+.37*fine+.19*wave+.12*blotch);
 if(abs(wear.z-selected)<.1)base=mix(base,vec3(255,202,79),.17);
 gl_FragColor=vec4(base/255.,1.);
}`
