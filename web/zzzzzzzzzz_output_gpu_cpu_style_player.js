// Experimental GPU player: Video.js 10 controls on a single native video.
// The gallery owns creation, identity, source changes and disposal. No DOM
// observers, global fullscreen patches or frame-by-frame rendering.
import { holdToZoom } from "./hold_zoom.js";

const RATE_KEY = "ComfyUI-LoadImageGallery.outputVideoPlaybackRate";
const VOLUME_KEY = "ComfyUI-LoadImageGallery.outputVideoVolume";
const RU = String(localStorage.getItem("ComfyUI-LoadImageGallery.language") || navigator.language).toLowerCase().startsWith("ru");
const T = RU ? {prev:"Предыдущее видео",next:"Следующее видео",rate:"Скорость",fs:"На весь экран",mute:"Звук",play:"Воспроизвести / пауза"} :
    {prev:"Previous video",next:"Next video",rate:"Speed",fs:"Fullscreen",mute:"Sound",play:"Play / pause"};
const FS = () => document.fullscreenElement || document.webkitFullscreenElement;
const clamp = (v,min,max,def) => Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Number(v))) : def;
function read(key,min,max,def) { try { const v=localStorage.getItem(key); return v===null?def:clamp(v,min,max,def); } catch { return def; } }
function save(key,v) { try { localStorage.setItem(key,String(v)); } catch {} }
let bundlePromise;
export function prepareGpuPlayer() {
    if (!bundlePromise) bundlePromise = import("./vendor/videojs10.mjs").then(() => {
        if (!["video-player","media-container","media-time-slider","media-play-button","media-fullscreen-button"].every(n=>customElements.get(n))) throw new Error("Video.js components not registered");
        return true;
    }).catch(error => { console.warn("[CIG] Local Video.js bundle unavailable; using native controls",error); return false; });
    return bundlePromise;
}

function ensureStyles() {
    if (document.getElementById("cig-vjs10-style")) return;
    const el=document.createElement("style"); el.id="cig-vjs10-style";
    el.textContent=`
.cig-vjs10{position:absolute;inset:0;z-index:9;display:block!important;background:#000;overflow:hidden}
.cig-vjs10 .cig-vjs-surface{position:absolute;inset:0;display:block;background:#000;overflow:hidden}
.cig-vjs10 .ovg-inline-video{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;object-fit:contain!important;background:#000;z-index:0}
.cig-vjs-surface:fullscreen{width:100vw;height:100vh}
.cig-vjs-controls{position:absolute;inset:auto 0 0;z-index:4;display:block;padding:8px 8px 4px;background:linear-gradient(transparent,rgba(0,0,0,.82));color:white;box-sizing:border-box;transition:opacity .15s}
.cig-vjs-controls:not([data-visible]):not(:focus-within){opacity:0;pointer-events:none}
.cig-vjs-surface:hover .cig-vjs-controls{pointer-events:auto}
.cig-vjs-row{display:flex;align-items:center;gap:4px;min-width:0;flex-wrap:nowrap}
.cig-vjs-row > *{align-self:center;margin-block:0}
.cig-vjs10:not(:fullscreen):not(:has(:fullscreen)) .cig-vjs-full-only{display:none!important}
.cig-vjs10:not(:fullscreen):not(:has(:fullscreen)) .cig-vjs-badge{display:none!important}
.cig-vjs-row button,.cig-vjs-row media-play-button,.cig-vjs-row media-mute-button,.cig-vjs-row media-fullscreen-button{display:inline-flex;align-items:center;justify-content:center;width:28px;height:30px;min-width:24px;min-height:30px;flex:0 0 28px;border:0;background:transparent;color:#fff;cursor:pointer;font:15px/1 Arial,sans-serif;padding:0;margin:0;box-sizing:border-box;vertical-align:middle}
.cig-vjs-row button svg,.cig-vjs-row media-play-button svg{display:block;width:18px;height:18px;flex:none;fill:currentColor}
.cig-vjs-row select{height:26px;line-height:normal;margin:0;align-self:center}
.cig-vjs-row button:hover,.cig-vjs-row media-play-button:hover,.cig-vjs-row media-mute-button:hover,.cig-vjs-row media-fullscreen-button:hover{background:#ffffff22}
.cig-vjs-row input[type="range"]{width:60px;min-width:28px;flex:0 1 60px;margin:0;accent-color:white;cursor:pointer}
.cig-vjs-row select{background:#252525;color:white;border:1px solid #777;border-radius:4px;font:12px Arial,sans-serif;max-width:66px}
.cig-vjs-row media-time{font:11px/1 Arial,sans-serif;white-space:nowrap;flex:0 1 auto;min-width:0;overflow:hidden}
.cig-vjs-row .cig-vjs-spacer{flex:1;min-width:0}
.cig-vjs-seek{position:relative;display:flex;align-items:center;height:22px;cursor:pointer;touch-action:none}
.cig-vjs-track{position:relative;width:100%;height:4px;border-radius:10px;background:#ffffff55}
.cig-vjs-buffer,.cig-vjs-fill{position:absolute;inset:0 auto 0 0;border-radius:inherit;background:#ffffff66;width:var(--media-slider-buffer,0%)}
.cig-vjs-fill{background:white;width:var(--media-slider-fill,0%)}
.cig-vjs-thumb{position:absolute;left:var(--media-slider-fill,0%);top:50%;translate:-50% -50%;width:11px;height:11px;background:white;border-radius:50%}
.cig-vjs-row media-play-button:not([data-paused]) .cig-play,.cig-vjs-row media-play-button[data-paused] .cig-pause{display:none}
.cig-vjs-badge{position:absolute;left:7px;top:7px;z-index:2;padding:3px 5px;color:#d6e8ff;background:#0009;border-radius:4px;font:10px Arial,sans-serif;pointer-events:none}
.cig-vjs10:not([data-engine="videojs"]) .cig-vjs-fallback{position:absolute;top:6px;right:6px;z-index:5;display:flex;background:#0009;align-items:center}
.cig-vjs10:not([data-engine="videojs"]) .cig-vjs-fallback button,.cig-vjs10:not([data-engine="videojs"]) .cig-vjs-fallback select{color:white;background:#252525;border:1px solid #666;padding:4px}
`;
    document.head.appendChild(el);
}
function button(label, text, action, signal) {
    const el=document.createElement("button"); el.type="button";el.textContent=text;el.title=label;el.setAttribute("aria-label",label);
    el.addEventListener("click", action,{signal}); return el;
}

export function mountGpuPlayer(video,{navigate,onFullscreenExit,videojs}) {
    ensureStyles();
    const ctl=new AbortController(), signal=ctl.signal;
    const root=document.createElement(videojs?"video-player":"div"); root.className="cig-vjs10"; root.dataset.engine=videojs?"videojs":"native";
    const surface=document.createElement(videojs?"media-container":"div"); surface.className="cig-vjs-surface";
    const holder=video.parentElement; holder.insertBefore(root,video); root.append(surface); surface.append(video);
    video.controls=!videojs;video.loop=true;video.playsInline=true;video.preload="metadata";
    video.defaultPlaybackRate=video.playbackRate=read(RATE_KEY,.25,3,1);video.volume=read(VOLUME_KEY,0,1,1);
    const badge=document.createElement("span");badge.className="cig-vjs-badge";badge.textContent=videojs?"GPU · Video.js":"GPU · Native";surface.append(badge);
    let row;
    if(videojs){
        const controls=document.createElement("media-controls");
        controls.innerHTML='<media-controls-content class="cig-vjs-controls"><media-time-slider class="cig-vjs-seek"><media-slider-track class="cig-vjs-track"><media-slider-buffer class="cig-vjs-buffer"></media-slider-buffer><media-slider-fill class="cig-vjs-fill"></media-slider-fill></media-slider-track><media-slider-thumb class="cig-vjs-thumb"></media-slider-thumb></media-time-slider><media-controls-group class="cig-vjs-row"><media-play-button><svg class="cig-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg><svg class="cig-pause" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg></media-play-button><media-time type="current"></media-time><span class="cig-vjs-spacer"></span><media-mute-button class="cig-vjs-full-only">🔊</media-mute-button><media-fullscreen-button>⛶</media-fullscreen-button></media-controls-group></media-controls-content>';
        surface.append(controls); row=controls.querySelector(".cig-vjs-row");
    }else{row=document.createElement("div");row.className="cig-vjs-fallback";surface.append(row);}
    const prev=button(T.prev,"⏮",()=>navigate(-1),signal),next=button(T.next,"⏭",()=>navigate(1),signal);
    prev.classList.add("cig-vjs-full-only");
    next.classList.add("cig-vjs-full-only");
    prev.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h3v14H5zM19 5 9 12l10 7z"/></svg>';
    next.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 5h3v14h-3zM5 5l10 7-10 7z"/></svg>';
    const rate=document.createElement("select");rate.classList.add("cig-vjs-full-only");rate.title=T.rate;rate.setAttribute("aria-label",T.rate);
    for(let n=5;n<=60;n++){const v=n/20;const option=document.createElement("option");option.value=String(v);option.textContent=v+"×";rate.append(option);}
    const syncRate=()=>{const v=video.playbackRate;rate.value=String(Math.round(v*20)/20);save(RATE_KEY,v);};
    rate.addEventListener("change",()=>{video.defaultPlaybackRate=video.playbackRate=Number(rate.value);},{signal});syncRate();
    row.insertBefore(prev,row.firstChild);
    const fsButton=row.querySelector("media-fullscreen-button");
    row.insertBefore(rate,fsButton);row.insertBefore(next,fsButton);
    if(videojs){
        const volume=document.createElement("input");volume.type="range";volume.min="0";volume.max="1";volume.step=".05";
        volume.classList.add("cig-vjs-full-only");volume.title=T.mute;volume.setAttribute("aria-label",T.mute);
        const syncVolume=()=>{volume.value=String(video.muted?0:video.volume);};
        volume.addEventListener("input",()=>{video.volume=Number(volume.value);video.muted=video.volume===0;},{signal});
        video.addEventListener("volumechange",syncVolume,{signal});syncVolume();
        row.insertBefore(volume,row.querySelector("media-fullscreen-button"));
    }
    const toggleFs=()=>{if(FS()===surface)document.exitFullscreen?.().catch(()=>{});else surface.requestFullscreen?.().catch(()=>{});};
    if(!videojs)row.append(button(T.fs,"⛶",toggleFs,signal));
    video.addEventListener("ratechange",syncRate,{signal});
    video.addEventListener("volumechange",()=>save(VOLUME_KEY,video.volume),{signal});
    let wasFullscreen=false, clickTimer=0, hold=null, suppressClick=false;
    const onFs=()=>{const active=FS()===surface||surface.contains(FS());if(wasFullscreen&&!active)onFullscreenExit();wasFullscreen=active;};
    document.addEventListener("fullscreenchange",onFs,{signal});
    // One gesture owner. No canvas compositing except during the intentional zoom.
    surface.addEventListener("pointerdown",e=>{
        if(e.target!==video||e.button!==0||e.isPrimary===false||(!videojs&&e.clientY>video.getBoundingClientRect().bottom-75))return;
        suppressClick=false; hold=holdToZoom(e,()=>video.isConnected&&video.videoWidth?{element:video}:null);
    },{capture:true,signal});
    window.addEventListener("pointerup",()=>{if(hold?.used){suppressClick=true;clearTimeout(clickTimer);}hold=null;},{capture:true,signal});
    window.addEventListener("pointercancel",()=>{hold=null;},{signal});
    surface.addEventListener("click",e=>{
        if(e.target!==video)return;
        if(suppressClick){suppressClick=false;e.preventDefault();e.stopImmediatePropagation();return;}
        if(!videojs)return;
        e.preventDefault();e.stopImmediatePropagation();clearTimeout(clickTimer);
        if(e.detail>=2){toggleFs();return;}
        clickTimer=setTimeout(()=>video.paused?video.play().catch(()=>{}):video.pause(),250);
    },{capture:true,signal});
    surface.addEventListener("dblclick",e=>{if(e.target!==video||!videojs)return;e.preventDefault();e.stopImmediatePropagation();},{capture:true,signal});
    root.addEventListener("click",e=>e.stopPropagation(),{signal});
    root.addEventListener("dblclick",e=>e.stopPropagation(),{signal});
    return { root,surface,videojs,requestFullscreen:toggleFs,dispose(){ctl.abort();hold?.cancel();clearTimeout(clickTimer);if(FS()===surface)document.exitFullscreen?.().catch(()=>{});root.remove();} };
}
