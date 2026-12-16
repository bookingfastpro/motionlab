import { lutCube } from './luts.js';

// Une surface partagée entre les clips. La table reste en mémoire graphique
// jusqu'au changement de LUT. Même interpolation tétraédrique que sampleLut.
const vertex = `#version 300 es
out vec2 uv;
uniform int stage;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = stage==0 ? vec2(p.x, 1.0-p.y) : p;
  gl_Position = vec4(p*2.0-1.0,0,1);
}`;
const fragment = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D frame;
uniform highp sampler3D cube;
uniform bool useCube;
uniform vec3 detail;
uniform vec3 balance;
uniform vec3 exposure;
uniform int stage;
uniform highp sampler2D history;
uniform bool temporal;
in vec2 uv;
out vec4 result;
vec3 soft(float sigma) {
  // Quatre lectures trilinéaires sur la pyramide de l'image, rayon en pixels.
  float lod=max(0.,log2(sigma));
  vec2 d=.82*sigma/vec2(textureSize(frame,0));
  vec2 e=vec2(d.x,-d.y);
  return .25*(textureLod(frame,uv+d,lod).rgb+textureLod(frame,uv-d,lod).rgb+
              textureLod(frame,uv+e,lod).rgb+textureLod(frame,uv-e,lod).rgb);
}
float difference(vec3 a,vec3 b) {
  return dot(abs(a-b),vec3(85.));
}
void main() {
  vec4 c = textureLod(frame,uv,0.);
  if(stage==1){
    vec3 rgb=(c.rgb*exposure.x-.5)*exposure.y+.5;
    result=vec4(mix(vec3(dot(rgb,vec3(.213,.715,.072))),rgb,exposure.z),c.a);
    return;
  }
  if(stage==2){
    float width=float(textureSize(frame,0).x);
    vec3 rgb=c.rgb;
    if(detail.x>0.){
      vec3 b=soft(max(1.,width*.0025*(1.+detail.x*1.5)));
      rgb=mix(rgb,b,detail.x*max(0.,1.-difference(rgb,b)/(10.+26.*detail.x)));
      if(temporal){
        vec3 old=texture(history,uv).rgb;
        float weight=max(0.,1.-difference(rgb,old)/(8.+20.*detail.x));
        rgb=mix(rgb,old,weight*(.25+.45*detail.x));
      }
    }
    if(detail.z>0.)rgb+=(rgb-soft(max(2.,width*.014)))*detail.z*1.1;
    result=vec4(rgb,c.a);
    return;
  }
  if(detail.y>0.){
    vec2 d=1./vec2(textureSize(frame,0));
    vec3 mean=.25*(texture(frame,uv+vec2(d.x,0)).rgb+texture(frame,uv-vec2(d.x,0)).rgb+
                    texture(frame,uv+vec2(0,d.y)).rgb+texture(frame,uv-vec2(0,d.y)).rgb);
    c.rgb+=(c.rgb-mean)*detail.y*1.2;
  }
  c.rgb=clamp(c.rgb*balance,0.0,1.0);
  if(!useCube){result=c;return;}
  vec3 p = c.rgb * 31.0;
  ivec3 i = min(ivec3(p),ivec3(30));
  vec3 f = p-vec3(i);
  ivec3 u=ivec3(1,0,0), v=ivec3(0,1,0), w=ivec3(0,0,1), tmp;
  if(f.x<f.y){f.xy=f.yx;tmp=u;u=v;v=tmp;}
  if(f.x<f.z){f.xz=f.zx;tmp=u;u=w;w=tmp;}
  if(f.y<f.z){f.yz=f.zy;v=w;}
  vec4 color = (1.0-f.x)*texelFetch(cube,i,0)
    +(f.x-f.y)*texelFetch(cube,i+u,0)
    +(f.y-f.z)*texelFetch(cube,i+u+v,0)
    +f.z*texelFetch(cube,i+ivec3(1),0);
  result = vec4(color.rgb,c.a);
}`;

function createRenderer() {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias:false, depth:false, premultipliedAlpha:false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,src);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.uniform1i(gl.getUniformLocation(program,'cube'),1);
  for (const [unit,target,filter] of [[gl.TEXTURE0,gl.TEXTURE_2D,gl.LINEAR],[gl.TEXTURE1,gl.TEXTURE_3D,gl.NEAREST]]) {
    gl.activeTexture(unit);
    gl.bindTexture(target,gl.createTexture());
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,filter);
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,filter);
    gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  }
  let last;
  canvas.addEventListener('webglcontextlost', e=>e.preventDefault());
  canvas.addEventListener('webglcontextrestored', ()=>{ render=undefined; });
  const detail=gl.getUniformLocation(program,'detail'),balance=gl.getUniformLocation(program,'balance');
  const useCube=gl.getUniformLocation(program,'useCube');
  const stage=gl.getUniformLocation(program,'stage'),temporal=gl.getUniformLocation(program,'temporal');
  const exposure=gl.getUniformLocation(program,'exposure');
  gl.uniform1i(gl.getUniformLocation(program,'history'),2);
  const fb=gl.createFramebuffer(),tex=gl.TEXTURE_2D;
  const original=gl.createTexture(),pyramid=gl.createTexture();
  let prev=gl.createTexture(),next=gl.createTexture(),size='',previousKey,previousTime;
  function bind(unit,t){
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(tex,t);
  }
  function allocate(t,w,h,mips=false){
    bind(0,t);
    gl.texParameteri(tex,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(tex,gl.TEXTURE_MIN_FILTER,mips?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
    gl.texParameteri(tex,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(tex,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(tex,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  }
  allocate(original,1,1);
  allocate(prev,1,1);
  function pass(id,target){
    gl.uniform1i(stage,id);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,tex,target,0);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  return (source,settings,width,height,look,key,time)=>{
    if (gl.isContextLost()) return null;
    const table = settings && lutCube(settings);
    if (!table && !look) return null;
    gl.uniform1i(useCube,table?1:0);
    gl.uniform3f(detail,(look?.denoise||0)/100,(look?.sharpen||0)/100,(look?.clarity||0)/100);
    gl.uniform3fv(balance,look?.wb||[1,1,1]);
    if (canvas.width!==width || canvas.height!==height) {
      canvas.width=width;
      canvas.height=height;
      gl.viewport(0,0,width,height);
    }
    if (!table && !last) {
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA,1,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      last=true;
    } else if (table && last!==table) {
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA32F,32,32,32,0,gl.RGBA,gl.FLOAT,table);
      last=table;
    }
    bind(0,original);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    if(look){
      if(size!==width+'x'+height){
        allocate(pyramid,width,height,true);
        allocate(prev,width,height);
        allocate(next,width,height);
        size=width+'x'+height;
        previousKey=null;
      }
      const usePrevious=!!key&&previousKey===key&&time>previousTime&&time-previousTime<.1;
      gl.uniform1i(temporal,usePrevious?1:0);
      gl.uniform3f(exposure,...['brightness','contrast','saturation'].map(k=>Math.max(0,1+(look[k]||0)/100)));
      bind(2,prev);
      bind(0,original);
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
      pass(1,pyramid);
      bind(0,pyramid);
      gl.generateMipmap(tex);
      pass(2,next);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      bind(0,next);
      [prev,next]=[next,prev];
      previousKey=key;previousTime=time;
    }else bind(2,prev);
    gl.uniform1i(stage,0);
    gl.drawArrays(gl.TRIANGLES,0,3);
    return canvas;
  };
}

let render;
export function lutPreview(source,settings,width,height,look,key,time) {
  try {
    if (render===undefined) render=createRenderer();
    return render?.(source,settings,width,height,look,key,time) ?? null;
  } catch {
    render=null;
    return null;
  }
}
