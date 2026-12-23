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
.cig-vjs10[data-engine="videojs"] .ovg-inline-video{touch-action:none}
.cig-vjs-swipe-hud{position:absolute;left:50%;top:50%;translate:-50% -50%;z-index:8;pointer-events:none;padding:8px 12px;border-radius:8px;background:#000b;color:white;font:600 14px/1.2 Arial,sans-serif;white-space:nowrap}
.cig-vjs-swipe-hud[hidden]{display:none!important}
.cig-vjs-controls{position:absolute;inset:auto 0 0;z-index:4;display:block;padding:8px 8px 4px;background:linear-gradient(transparent,rgba(0,0,0,.82));color:white;box-sizing:border-box;transition:opacity .15s}
.cig-vjs-controls:not([data-visible]):not(:focus-within){opacity:0;pointer-events:none}
.cig-vjs-surface:hover .cig-vjs-controls{pointer-events:auto}
.cig-vjs-row{display:flex;align-items:center;gap:4px;min-width:0;flex-wrap:nowrap}
.cig-vjs-row > *{align-self:center;margin-block:0}
.cig-vjs10 .cig-vjs-row{width:100%;box-sizing:border-box;direction:ltr}
.cig-vjs10 .cig-vjs-row > select{order:50!important}
.cig-vjs10 .cig-vjs-row > media-mute-button{order:60!important}
.cig-vjs10 .cig-vjs-row > input[type="range"]{order:70!important}
.cig-vjs10 .cig-vjs-row > media-fullscreen-button{order:90!important}
.cig-vjs10 .cig-vjs-row > .cig-vjs-next{order:100!important;margin-inline-end:0!important}
.cig-vjs10:not(:fullscreen):not(:has(:fullscreen)) .cig-vjs-full-only{display:none!important}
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
    video.defaultPlaybackRate=video.playbackRate=read(RATE_KEY,.05,3,1);video.volume=read(VOLUME_KEY,0,1,1);
    let row;
    if(videojs){
        const controls=document.createElement("media-controls");
        controls.innerHTML='<media-controls-content class="cig-vjs-controls"><media-time-slider class="cig-vjs-seek"><media-slider-track class="cig-vjs-track"><media-slider-buffer class="cig-vjs-buffer"></media-slider-buffer><media-slider-fill class="cig-vjs-fill"></media-slider-fill></media-slider-track><media-slider-thumb class="cig-vjs-thumb"></media-slider-thumb></media-time-slider><media-controls-group class="cig-vjs-row"><media-play-button><svg class="cig-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg><svg class="cig-pause" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg></media-play-button><media-time type="current"></media-time><span class="cig-vjs-spacer"></span><media-mute-button class="cig-vjs-full-only">🔊</media-mute-button><media-fullscreen-button>⛶</media-fullscreen-button></media-controls-group></media-controls-content>';
        surface.append(controls); row=controls.querySelector(".cig-vjs-row");
    }else{row=document.createElement("div");row.className="cig-vjs-fallback";surface.append(row);}
    const prev=button(T.prev,"⏮",()=>navigate(-1),signal),next=button(T.next,"⏭",()=>navigate(1),signal);
    prev.classList.add("cig-vjs-full-only");
    next.classList.add("cig-vjs-full-only","cig-vjs-next");
    prev.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h3v14H5zM19 5 9 12l10 7z"/></svg>';
    next.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 5h3v14h-3zM5 5l10 7-10 7z"/></svg>';
    const rate=document.createElement("select");rate.classList.add("cig-vjs-full-only");rate.title=T.rate;rate.setAttribute("aria-label",T.rate);
    for(let n=1;n<=60;n++){const v=n/20;const option=document.createElement("option");option.value=String(v);option.textContent=v+"×";rate.append(option);}
    const syncRate=()=>{const v=video.playbackRate;rate.value=String(Math.round(v*20)/20);save(RATE_KEY,v);};
    rate.addEventListener("change",()=>{video.defaultPlaybackRate=video.playbackRate=Number(rate.value);},{signal});syncRate();
    row.insertBefore(prev,row.firstChild);
    const fsButton=row.querySelector("media-fullscreen-button");
    row.insertBefore(rate,fsButton);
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
    row.append(next);
    const frame=button(RU?"Кадр: ЛКМ вперёд, ПКМ назад; удержание назад":"Frame: left next, right previous; hold previous","▸▏",()=>{},signal);
    row.insertBefore(frame,row.querySelector("media-time")||row.firstChild);
    let frameInterval=1/30, lastFrame=null, frameCallback=0;
    const observeFrame=(_,m)=>{
        if(lastFrame&&!video.seeking){
            const d=(m.mediaTime-lastFrame.mediaTime)/(m.presentedFrames-lastFrame.presentedFrames);
            if(Number.isFinite(d)&&d>=1/240&&d<=1/5)frameInterval=d;
        }
        lastFrame=m;frameCallback=video.requestVideoFrameCallback(observeFrame);
    };
    if(video.requestVideoFrameCallback)frameCallback=video.requestVideoFrameCallback(observeFrame);
    const stepFrame=direction=>{
        video.pause();if(!Number.isFinite(video.duration)||!video.videoWidth)return;
        video.currentTime=clamp(video.currentTime+direction*frameInterval,0,Math.max(0,video.duration-.0001),0);
    };
    let frameHold=0,frameHeld=false,frameTouch=false;
    frame.addEventListener("pointerdown",e=>{
        frameHeld=false;frameTouch=e.pointerType==="touch";
        if(frameTouch){frame.setPointerCapture(e.pointerId);frameHold=setTimeout(()=>{frameHeld=true;stepFrame(-1);},500);}
    },{signal});
    for(const name of ["pointerup","pointercancel","lostpointercapture"])frame.addEventListener(name,()=>clearTimeout(frameHold),{signal});
    frame.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();if(!frameHeld)stepFrame(1);frameHeld=false;},{signal});
    frame.addEventListener("contextmenu",e=>{e.preventDefault();e.stopPropagation();if(!frameTouch)stepFrame(-1);},{signal});
    let zoom=1,panX=0,panY=0,pinch=null,drag=null,gestureUsed=false;
    const pointers=new Map();
    const applyZoom=()=>{
        const w=surface.clientWidth,h=surface.clientHeight;
        panX=clamp(panX,-w*(zoom-1)/2,w*(zoom-1)/2,0);
        panY=clamp(panY,-h*(zoom-1)/2,h*(zoom-1)/2,0);
        video.style.transform=zoom===1?"":`translate(${panX}px,${panY}px) scale(${zoom})`;
    };
    const resetZoom=()=>{zoom=1;panX=panY=0;applyZoom();};
    const zoomAt=(next,x,y)=>{
        const r=surface.getBoundingClientRect(),cx=x-r.left-r.width/2,cy=y-r.top-r.height/2;
        const ratio=next/zoom;panX=cx-(cx-panX)*ratio;panY=cy-(cy-panY)*ratio;zoom=next;applyZoom();
    };
    const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    surface.addEventListener("wheel",e=>{
        if(e.target!==video)return;e.preventDefault();e.stopImmediatePropagation();
        zoomAt(clamp(zoom*Math.exp(-e.deltaY*.002),1,6,1),e.clientX,e.clientY);
    },{capture:true,passive:false,signal});
    video.addEventListener("loadstart",()=>{resetZoom();lastFrame=null;frameInterval=1/30;},{signal});
    video.addEventListener("seeking",()=>{lastFrame=null;},{signal});
    window.addEventListener("resize",applyZoom,{signal});
    video.addEventListener("ratechange",syncRate,{signal});
    video.addEventListener("volumechange",()=>save(VOLUME_KEY,video.volume),{signal});
    let wasFullscreen=false, clickTimer=0, hold=null, suppressClick=false;
    let swipe=null;
    const hud=document.createElement("div");hud.className="cig-vjs-swipe-hud";hud.hidden=true;surface.append(hud);
    const resetSwipe=()=>{swipe=null;hud.hidden=true;};
    const fmt=t=>{const n=Math.max(0,Math.floor(t));return Math.floor(n/60)+":"+String(n%60).padStart(2,"0");};
    const swipeTime=(g,x)=>{
        const dx=x-g.x, ratio=dx/Math.max(120,g.width);
        const span=clamp(g.duration*.35,12,90,12);
        const momentum=clamp(1+Math.abs(dx)/Math.max(70,performance.now()-g.started)*.9,1,2.5,1);
        return clamp(g.time+Math.sign(ratio)*Math.pow(Math.abs(ratio),.92)*span*momentum,0,g.duration,g.time);
    };
    const onFs=()=>{const active=FS()===surface||surface.contains(FS());if(wasFullscreen&&!active){video.pause();onFullscreenExit();}wasFullscreen=active;};
    document.addEventListener("fullscreenchange",onFs,{signal});
    // One gesture owner. No canvas compositing except during the intentional zoom.
    surface.addEventListener("pointerdown",e=>{
        if(e.target===video&&videojs&&e.button===0){
            if(!pointers.size)gestureUsed=false;
            pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
            if(pointers.size===2){
                const [a,b]=pointers.values();pinch={distance:Math.max(1,distance(a,b)),zoom,x:(a.x+b.x)/2,y:(a.y+b.y)/2};
                gestureUsed=true;hold?.cancel();resetSwipe();clearTimeout(clickTimer);return;
            }
            if(zoom>1){drag={id:e.pointerId,x:e.clientX,y:e.clientY};return;}
        }
        if(e.target!==video||e.button!==0||e.isPrimary===false||(!videojs&&e.clientY>video.getBoundingClientRect().bottom-75))return;
        suppressClick=false; hold=holdToZoom(e,()=>video.isConnected&&video.videoWidth?{element:video}:null);
        if(videojs&&e.pointerType==="touch"&&Number.isFinite(video.duration)&&video.duration>0){
            swipe={id:e.pointerId,x:e.clientX,y:e.clientY,time:video.currentTime,duration:video.duration,width:video.getBoundingClientRect().width,started:performance.now(),locked:false};
        }
    },{capture:true,signal});
    window.addEventListener("pointermove",e=>{
        if(pointers.has(e.pointerId)){
            pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
            if(pinch&&pointers.size>=2){
                const [a,b]=pointers.values(),x=(a.x+b.x)/2,y=(a.y+b.y)/2;
                zoomAt(clamp(pinch.zoom*distance(a,b)/pinch.distance,1,6,1),pinch.x,pinch.y);
                panX+=x-pinch.x;panY+=y-pinch.y;pinch.x=x;pinch.y=y;applyZoom();e.preventDefault();return;
            }
            if(drag?.id===e.pointerId){
                const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
                if(gestureUsed||Math.hypot(dx,dy)>4){gestureUsed=true;panX+=dx;panY+=dy;drag.x=e.clientX;drag.y=e.clientY;applyZoom();e.preventDefault();}
                return;
            }
        }
        const g=swipe;
        if(!g||g.id!==e.pointerId)return;
        if(hold?.used||document.documentElement.dataset.cigHoldZoom){resetSwipe();return;}
        const dx=e.clientX-g.x,dy=e.clientY-g.y;
        if(!g.locked){
            if(Math.max(Math.abs(dx),Math.abs(dy))<12)return;
            if(Math.abs(dy)>Math.abs(dx)*1.15){resetSwipe();hold?.cancel();return;}
            if(Math.abs(dx)<=Math.abs(dy)*1.15)return;
            g.locked=true;hold?.cancel();clearTimeout(clickTimer);
        }
        e.preventDefault();
        const t=swipeTime(g,e.clientX),delta=t-g.time;
        hud.textContent=(delta>=0?"+":"−")+Math.abs(delta).toFixed(1)+(RU?" с":" s")+"   "+fmt(t)+" / "+fmt(g.duration);hud.hidden=false;
    },{capture:true,passive:false,signal});
    window.addEventListener("pointerup",e=>{
        pointers.delete(e.pointerId);
        if(gestureUsed){suppressClick=true;clearTimeout(clickTimer);resetSwipe();hold?.cancel();hold=null;pinch=null;drag=null;return;}
        drag=null;pinch=null;
        if(swipe&&swipe.id===e.pointerId){
            const g=swipe;
            if(g.locked&&!hold?.used&&!document.documentElement.dataset.cigHoldZoom){
                try{video.currentTime=swipeTime(g,e.clientX);}catch{}
                suppressClick=true;clearTimeout(clickTimer);e.preventDefault();
            }
            resetSwipe();
        }
        if(hold?.used){suppressClick=true;clearTimeout(clickTimer);}hold=null;
    },{capture:true,passive:false,signal});
    window.addEventListener("pointercancel",e=>{pointers.delete(e.pointerId);pinch=null;drag=null;if(swipe?.id===e.pointerId)resetSwipe();hold?.cancel();hold=null;},{signal});
    window.addEventListener("pointerdown",e=>{if(swipe&&e.pointerId!==swipe.id){resetSwipe();hold?.cancel();}},{capture:true,signal});
    surface.addEventListener("click",e=>{
        if(e.target!==video)return;
        if(suppressClick){suppressClick=false;e.preventDefault();e.stopImmediatePropagation();return;}
        if(!videojs)return;
        e.preventDefault();e.stopImmediatePropagation();clearTimeout(clickTimer);
        if(e.detail>=2){if(zoom>1)resetZoom();else toggleFs();return;}
        clickTimer=setTimeout(()=>video.paused?video.play().catch(()=>{}):video.pause(),250);
    },{capture:true,signal});
    surface.addEventListener("dblclick",e=>{if(e.target!==video||!videojs)return;e.preventDefault();e.stopImmediatePropagation();},{capture:true,signal});
    root.addEventListener("click",e=>e.stopPropagation(),{signal});
    root.addEventListener("dblclick",e=>e.stopPropagation(),{signal});
    return { root,surface,videojs,requestFullscreen:toggleFs,dispose(){clearTimeout(frameHold);if(frameCallback)video.cancelVideoFrameCallback?.(frameCallback);resetZoom();ctl.abort();hold?.cancel();resetSwipe();clearTimeout(clickTimer);if(FS()===surface)document.exitFullscreen?.().catch(()=>{});root.remove();} };
}
