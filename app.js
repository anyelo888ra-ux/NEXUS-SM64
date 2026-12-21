const canvas=document.querySelector("#gl-canvas");
const glStatus=document.querySelector("#gl-status");
const rendererStatus=document.querySelector("#renderer-status");
let gl;
function initWebGL(){
  if(!canvas)return;
  gl=canvas.getContext("webgl",{alpha:true,antialias:true});
  if(!gl){glStatus.textContent="WebGL no disponible";rendererStatus.textContent="Este navegador no pudo iniciar WebGL.";return;}
  const dpr=Math.min(window.devicePixelRatio||1,2);
  const width=Math.max(1,Math.floor(canvas.clientWidth*dpr));
  const height=Math.max(1,Math.floor(canvas.clientHeight*dpr));
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  gl.viewport(0,0,width,height);
  gl.clearColor(.035,.09,.15,1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  glStatus.textContent="WebGL inicializado";
  rendererStatus.textContent="Contexto WebGL activo · prueba gráfica";
}
window.addEventListener("resize",initWebGL);
initWebGL();

const input=document.querySelector("#rom-file");
const result=document.querySelector("#rom-result");
const dropzone=document.querySelector("#dropzone");
function report(message,state=""){
  result.className="result "+state;
  result.querySelector("span:last-child").textContent=message;
}
function inspectRom(file){
  if(!file)return;
  const ext=file.name.toLowerCase().split(".").pop();
  if(!["z64","n64","v64"].includes(ext)){report("Formato no reconocido. Elige un archivo .z64, .n64 o .v64.","warn");return;}
  if(file.size<0x40){report("El archivo es demasiado pequeño para contener una cabecera N64 válida.","warn");return;}
  report("Leyendo "+file.name+" localmente…");
  const reader=new FileReader();
  reader.onerror=()=>report("No se pudo leer el archivo local.","warn");
  reader.onload=()=>{
    const bytes=new Uint8Array(reader.result);
    const magic=[...bytes.slice(0,4)].map(x=>x.toString(16).padStart(2,"0")).join(" ").toUpperCase();
    let format="Desconocido",normalized=bytes;
    if(magic==="80 37 12 40")format="Z64 (big-endian)";
    else if(magic==="37 80 40 12")format="V64 (byte-swapped)";
    else if(magic==="40 12 37 80")format="N64 (little-endian)";
    if(format==="Desconocido"){report("No se reconoce la firma N64. Firma detectada: "+magic,"warn");return;}
    if(format.startsWith("V64")){normalized=new Uint8Array(bytes.length);for(let i=0;i+1<bytes.length;i+=2){normalized[i]=bytes[i+1];normalized[i+1]=bytes[i];}}
    if(format.startsWith("N64")){normalized=new Uint8Array(bytes.length);for(let i=0;i+3<bytes.length;i+=4){normalized[i]=bytes[i+3];normalized[i+1]=bytes[i+2];normalized[i+2]=bytes[i+1];normalized[i+3]=bytes[i];}}
    const title=new TextDecoder("ascii").decode(normalized.slice(0x20,0x34)).replace(/\0/g,"").trim();
    const sm64=/SUPER\s*MARIO\s*64/i.test(title);
    const size=(file.size/1024/1024).toFixed(2);
    report("ROM reconocida: "+file.name+" · "+size+" MB · "+format+" · "+(title||"título no legible")+(sm64?" · Coincidencia de texto con Super Mario 64.":"")+". El motor todavía no puede ejecutar el juego.","good");
  };
  reader.readAsArrayBuffer(file);
}
input?.addEventListener("change",()=>inspectRom(input.files?.[0]));
["dragenter","dragover"].forEach(name=>dropzone?.addEventListener(name,e=>{e.preventDefault();dropzone.classList.add("drag");}));
["dragleave","drop"].forEach(name=>dropzone?.addEventListener(name,e=>{e.preventDefault();dropzone.classList.remove("drag");}));
dropzone?.addEventListener("drop",e=>{const file=e.dataTransfer?.files?.[0];if(file)inspectRom(file);});
