import { lutCube } from './luts.js';

// Une surface partagée entre les clips. La table reste en mémoire graphique
// jusqu'au changement de LUT. Même interpolation tétraédrique que sampleLut.
const vertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(p.x, 1.0-p.y);
  gl_Position = vec4(p*2.0-1.0,0,1);
}`;
const fragment = `#version 300 es
precision highp float;
uniform highp sampler2D frame;
uniform highp sampler3D cube;
in vec2 uv;
out vec4 result;
void main() {
  vec4 c = texture(frame,uv);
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
  return (source,settings,width,height)=>{
    if (gl.isContextLost()) return null;
    const table = lutCube(settings);
    if (!table) return null;
    if (canvas.width!==width || canvas.height!==height) {
      canvas.width=width;
      canvas.height=height;
      gl.viewport(0,0,width,height);
    }
    if (last!==table) {
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA32F,32,32,32,0,gl.RGBA,gl.FLOAT,table);
      last=table;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    gl.drawArrays(gl.TRIANGLES,0,3);
    return canvas;
  };
}

let render;
export function lutPreview(source,settings,width,height) {
  try {
    if (render===undefined) render=createRenderer();
    return render?.(source,settings,width,height) ?? null;
  } catch {
    render=null;
    return null;
  }
}
