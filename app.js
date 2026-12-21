const input=document.querySelector("#rom-file");
const result=document.querySelector("#rom-result");
const dropzone=document.querySelector("#dropzone");
const launcher=document.querySelector("#launcher");
const player=document.querySelector("#player-shell");
const footer=document.querySelector("#site-footer");
const siteHeader=document.querySelector("#site-header");
const modal=document.querySelector("#modal-backdrop");
const modalTitle=document.querySelector("#modal-title");
const modalContent=document.querySelector("#modal-content");
let selectedRom=null,gl=null;
function report(message,state=""){if(!result)return;result.className="result "+state;result.querySelector("span:last-child").textContent=message;}
function setPlayerVisible(visible){launcher.hidden=visible;player.hidden=!visible;footer.hidden=visible;siteHeader.hidden=visible;document.body.classList.toggle("player-active",visible);if(visible){history.replaceState(null,"",location.pathname+"#player");initWebGL();}else{history.replaceState(null,"",location.pathname+"#start");closeModal();}}
function openPlayer(file,title,format){selectedRom=file;document.querySelector("#loaded-rom-name").textContent=file.name;document.querySelector("#session-rom-name").textContent=file.name+" · "+format+" · "+(file.size/1048576).toFixed(2)+" MB";setPlayerVisible(true);}
function inspectRom(file){
 if(!file)return;
 const ext=file.name.toLowerCase().split(".").pop();
 if(!["z64","n64","v64"].includes(ext)){report("Formato no reconocido. Elige .z64, .n64 o .v64.","warn");return;}
 if(file.size<0x40){report("El archivo es demasiado pequeño para una cabecera N64 válida.","warn");return;}
 report("Analizando "+file.name+" localmente…");
 const reader=new FileReader();
 reader.onerror=()=>report("No se pudo leer el archivo local.","warn");
 reader.onload=()=>{
  const bytes=new Uint8Array(reader.result);
  const magic=[...bytes.slice(0,4)].map(x=>x.toString(16).padStart(2,"0")).join(" ").toUpperCase();
  let format="Desconocido",normalized=bytes;
  if(magic==="80 37 12 40")format="Z64 (big-endian)";
  else if(magic==="37 80 40 12")format="V64 (byte-swapped)";
  else if(magic==="40 12 37 80")format="N64 (little-endian)";
  if(format==="Desconocido"){report("No se reconoce la firma N64. Firma: "+magic,"warn");return;}
  if(format.startsWith("V64")){normalized=new Uint8Array(bytes.length);for(let i=0;i+1<bytes.length;i+=2){normalized[i]=bytes[i+1];normalized[i+1]=bytes[i];}}
  if(format.startsWith("N64")){normalized=new Uint8Array(bytes.length);for(let i=0;i+3<bytes.length;i+=4){normalized[i]=bytes[i+3];normalized[i+1]=bytes[i+2];normalized[i+2]=bytes[i+1];normalized[i+3]=bytes[i];}}
  const title=new TextDecoder("ascii").decode(normalized.slice(0x20,0x34)).replace(/\0/g,"").trim();
  const size=(file.size/1048576).toFixed(2);
  report("ROM reconocida: "+file.name+" · "+size+" MB · "+format+" · "+(title||"título no legible")+". Abriendo interfaz de juego; la emulación aún no está disponible.","good");
  openPlayer(file,title,format);
 };
 reader.readAsArrayBuffer(file);
}
input?.addEventListener("change",()=>inspectRom(input.files?.[0]));
["dragenter","dragover"].forEach(n=>dropzone?.addEventListener(n,e=>{e.preventDefault();dropzone.classList.add("drag");}));
["dragleave","drop"].forEach(n=>dropzone?.addEventListener(n,e=>{e.preventDefault();dropzone.classList.remove("drag");}));
dropzone?.addEventListener("drop",e=>{const file=e.dataTransfer?.files?.[0];if(file)inspectRom(file);});
function initWebGL(){
 const canvas=document.querySelector("#gl-canvas");if(!canvas||player.hidden)return;
 gl=canvas.getContext("webgl",{alpha:false,antialias:true});
 const status=document.querySelector("#graphics-status");
 if(!gl){status.textContent="WEBGL: NO DISPONIBLE";return;}
 const dpr=Math.min(devicePixelRatio||1,2),w=Math.max(1,Math.floor(canvas.clientWidth*dpr)),h=Math.max(1,Math.floor(canvas.clientHeight*dpr));
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 gl.viewport(0,0,w,h);gl.clearColor(.025,.055,.095,1);gl.clear(gl.COLOR_BUFFER_BIT);status.textContent="WEBGL: CONTEXTO INICIALIZADO";
}
window.addEventListener("resize",initWebGL);
function openModal(kind){
 modal.hidden=false;
 if(kind==="controls"){
  modalTitle.textContent="Controles";
  modalContent.innerHTML='<p class="modal-intro">Distribución prevista para el emulador. Todavía no controla el juego porque el núcleo N64 no está integrado.</p><div class="key-grid"><div><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd><span>Stick / dirección</span></div><div><kbd>Z</kbd><span>Botón Z</span></div><div><kbd>X</kbd><span>Botón A</span></div><div><kbd>C</kbd><span>Botón B</span></div><div><kbd>Enter</kbd><span>Start</span></div><div><kbd>Shift</kbd><span>Botón L</span></div></div><p class="modal-footnote">El mapeo será configurable cuando se implemente la entrada del emulador.</p>';
 }else{
  modalTitle.textContent="Ajustes";
  modalContent.innerHTML='<p class="modal-intro">Opciones del reproductor NEXUS-SM64.</p><div class="setting-row"><span>Renderizador gráfico</span><strong id="setting-renderer">WebGL · '+(gl?"activo":"no disponible")+'</strong></div><div class="setting-row"><span>Archivo cargado</span><strong class="setting-file"></strong></div><div class="setting-row"><span>Escalado y calidad</span><strong>Pendiente del motor</strong></div><div class="setting-row"><span>Audio y guardados</span><strong>Pendiente del motor</strong></div><p class="modal-footnote">No mostramos ajustes ficticios: estas opciones se activarán al integrar el núcleo de emulación.</p>';
  modalContent.querySelector(".setting-file").textContent=selectedRom?.name||"Ninguno";
 }
}
function closeModal(){modal.hidden=true;}
document.querySelector("#controls-button").addEventListener("click",()=>openModal("controls"));
document.querySelector("#settings-button").addEventListener("click",()=>openModal("settings"));
document.querySelector("#modal-close").addEventListener("click",closeModal);
modal.addEventListener("click",e=>{if(e.target===modal)closeModal();});
document.querySelector("#exit-button").addEventListener("click",()=>setPlayerVisible(false));
document.querySelector("#fullscreen-button").addEventListener("click",async()=>{
 const target=document.querySelector("#player-shell");
 try{if(!document.fullscreenElement)await target.requestFullscreen();else await document.exitFullscreen();}
 catch{openModal("settings");modalTitle.textContent="Pantalla completa no disponible";modalContent.innerHTML="<p class='modal-intro'>El navegador no permitió activar pantalla completa. Prueba desde un clic directo o revisa los permisos del navegador.</p>";}
});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!modal.hidden)closeModal();});
