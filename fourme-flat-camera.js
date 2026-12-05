"use strict";

(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.VierBoardCamera=api;
})(globalThis,()=>{
  const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
  const minZoom=1,maxZoom=2.2,zoomStep=.15;
  function fitPan(zoom,width,height,x,y){
    const limitX=Math.max(0,width*(zoom-1)/2),limitY=Math.max(0,height*(zoom-1)/2);
    return {x:limitX?clamp(x,-limitX,limitX):0,y:limitY?clamp(y,-limitY,limitY):0,limitX,limitY};
  }
  // Coordinates use the clipping frame's center. Keep the point between the
  // fingers (or under the wheel) stationary until a board edge is reached.
  function zoomToward(camera,value,previous={x:0,y:0},at=previous){
    const zoom=clamp(value,minZoom,maxZoom),ratio=zoom/camera.zoom;
    return {zoom,x:at.x-(previous.x-camera.x)*ratio,y:at.y-(previous.y-camera.y)*ratio};
  }
  function repeatButton(button,step,repeat=step,interval=110){
    let startTimer=0,repeatTimer=0,repeated=false;
    const stop=()=>{clearTimeout(startTimer);clearInterval(repeatTimer);startTimer=repeatTimer=0;};
    button.addEventListener("click",event=>{if(!repeated||event.detail===0)step();repeated=false;});
    button.addEventListener("pointerdown",event=>{
      if(!event.isPrimary||event.button!==0||button.disabled)return;
      stop();repeated=false;
      button.setPointerCapture?.(event.pointerId);
      startTimer=setTimeout(()=>{
        repeated=true;
        const tick=()=>{if(button.disabled||button.getClientRects().length===0){stop();return;}repeat();if(button.disabled)stop();};
        repeatTimer=setInterval(tick,interval);
        tick();
      },310);
    });
    for(const event of ["pointercancel","pointerup","lostpointercapture"])button.addEventListener(event,stop);
    button.addEventListener("contextmenu",event=>{if(startTimer||repeatTimer||repeated)event.preventDefault();});
    window.addEventListener("blur",stop);
    document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();});
  }

  function createFlat(viewport,board,controls){
    const zoomIn=controls.querySelector("[data-flat-zoom=in]");
    const zoomOut=controls.querySelector("[data-flat-zoom=out]");
    const zoomHome=controls.querySelector("[data-flat-zoom=reset]");
    const arrows=[...controls.querySelectorAll("[data-flat-pan]")];
    let camera={zoom:1,x:0,y:0},mouse=null,touch=null,blockClick=false;
    const activeTouches=new Set();
    function paint(){
      const box=viewport.getBoundingClientRect();
      camera={...fitPan(camera.zoom,box.width,box.height,camera.x,camera.y),zoom:camera.zoom};
      board.style.transform=camera.zoom===1?"":"translate("+camera.x+"px,"+camera.y+"px) scale("+camera.zoom+")";
      viewport.classList.toggle("fourme-flat-zoomed",camera.zoom>1);
      zoomHome.textContent=Math.round(camera.zoom*100)+" %";
      zoomIn.disabled=camera.zoom>=maxZoom;zoomOut.disabled=camera.zoom<=minZoom;
      for(const b of arrows){
        const [dx,dy]=b.dataset.flatPan.split(",").map(Number),epsilon=.05;
        b.disabled=dx?(dx<0?camera.x<=-camera.limitX+epsilon:camera.x>=camera.limitX-epsilon):
          (dy<0?camera.y<=-camera.limitY+epsilon:camera.y>=camera.limitY-epsilon);
      }
    }
    const reset=()=>{
      mouse=touch=null;activeTouches.clear();blockClick=false;
      camera={zoom:1,x:0,y:0};paint();
    };
    const relative=(x,y)=>{
      const box=viewport.getBoundingClientRect();
      return {x:x-box.left-box.width/2,y:y-box.top-box.height/2};
    };
    const shift=(dx,dy)=>{camera.x+=dx;camera.y+=dy;paint();};
    const setZoom=(value,previous,at)=>{camera=zoomToward(camera,value,previous,at);paint();};
    const stepZoom=sign=>setZoom(Math.round((camera.zoom+sign*zoomStep)*100)/100);
    zoomHome.addEventListener("click",reset);
    controls.querySelector("#fourme-flat-home").addEventListener("click",reset);
    repeatButton(zoomIn,()=>stepZoom(1));repeatButton(zoomOut,()=>stepZoom(-1));
    for(const b of arrows){
      const [x,y]=b.dataset.flatPan.split(",").map(Number);
      repeatButton(b,()=>shift(x*24,y*24));
    }
    if(typeof ResizeObserver==="function")new ResizeObserver(paint).observe(viewport);
    else window.addEventListener("resize",paint);
    viewport.addEventListener("wheel",e=>{
      if(!e.ctrlKey&&!e.metaKey)return;
      e.preventDefault();
      if(e.deltaY)setZoom(camera.zoom*(e.deltaY<0?1.12:1/1.12),relative(e.clientX,e.clientY));
    },{passive:false});

    // Touch Events allow the first vertical gesture at fit to remain a page
    // scroll, while a two-finger gesture can be claimed before it starts to move.
    function sampleTouches(e){
      const [a,b]=Array.from(e.touches).filter(p=>activeTouches.has(p.identifier));
      if(!a)return null;
      if(!b)return {x:a.clientX,y:a.clientY,dragged:false};
      return {center:relative((a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2),
        distance:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)};
    }
    viewport.addEventListener("touchstart",e=>{
      if(!activeTouches.size)blockClick=false;
      for(const p of e.changedTouches)activeTouches.add(p.identifier);
      touch=sampleTouches(e);
      if(touch?.center){blockClick=true;if(e.cancelable)e.preventDefault();}
    },{passive:false});
    viewport.addEventListener("touchmove",e=>{
      const next=sampleTouches(e);
      if(!next||!touch)return;
      if(next.center){
        if(touch.center&&touch.distance>2&&next.distance>2){
          setZoom(camera.zoom*next.distance/touch.distance,touch.center,next.center);
        }
        touch=next;blockClick=true;
        if(e.cancelable)e.preventDefault();
        return;
      }
      if(touch.center){touch=next;return;}
      const dx=next.x-touch.x,dy=next.y-touch.y;
      if(!touch.dragged&&Math.hypot(dx,dy)<6)return;
      blockClick=true;next.dragged=true;touch=next;
      if(camera.zoom>1){
        if(e.cancelable)e.preventDefault();
        shift(dx,dy);
      }
    },{passive:false});
    for(const type of ["touchend","touchcancel"])viewport.addEventListener(type,e=>{
      for(const p of e.changedTouches)activeTouches.delete(p.identifier);
      touch=sampleTouches(e);
    });
    viewport.addEventListener("pointerdown",e=>{
      if(e.pointerType==="touch"||!e.isPrimary||e.button!==0)return;
      blockClick=false;
      mouse={id:e.pointerId,x:e.clientX,y:e.clientY,dragged:false};
    });
    window.addEventListener("pointermove",e=>{
      if(mouse?.id!==e.pointerId)return;
      const dx=e.clientX-mouse.x,dy=e.clientY-mouse.y;
      if(!mouse.dragged&&Math.hypot(dx,dy)<6)return;
      if(!mouse.dragged&&camera.zoom>1){try{viewport.setPointerCapture(e.pointerId);}catch{}}
      blockClick=true;mouse={...mouse,x:e.clientX,y:e.clientY,dragged:true};
      if(camera.zoom>1)shift(dx,dy);
    });
    for(const type of ["pointerup","pointercancel","lostpointercapture"])window.addEventListener(type,e=>{
      if(mouse?.id===e.pointerId)mouse=null;
    });
    window.addEventListener("blur",()=>{mouse=touch=null;activeTouches.clear();});
    viewport.addEventListener("click",e=>{
      if(!blockClick||e.detail===0)return;
      e.preventDefault();e.stopImmediatePropagation();
    },true);
    viewport.addEventListener("focusin",e=>{
      if(camera.zoom===1||!e.target.matches(":focus-visible"))return;
      const a=viewport.getBoundingClientRect(),b=e.target.getBoundingClientRect();
      const dx=b.left<a.left?a.left-b.left:b.right>a.right?a.right-b.right:0;
      const dy=b.top<a.top?a.top-b.top:b.bottom>a.bottom?a.bottom-b.bottom:0;
      if(dx||dy)shift(dx,dy);
    });
    return {reset,paint};
  }
  return {createFlat,fitPan,zoomToward,repeatButton};
});
