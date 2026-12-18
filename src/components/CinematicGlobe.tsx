"use client";
import { useEffect, useRef } from "react";
import { FileText } from "lucide-react";

const count=145;
const points=Array.from({length:count},(_,i)=>{
  const y=1-2*(i+.5)/count,rad=Math.sqrt(1-y*y),a=i*2.39996323;
  return {x:Math.cos(a)*rad,y,z:Math.sin(a)*rad};
});
const links:Array<[number,number]>=[];
for(let i=0;i<count;i++) for(let j=i+1;j<count;j++) {
  const a=points[i],b=points[j];
  if((a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2<.155) links.push([i,j]);
}
export default function CinematicGlobe() {
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const el=canvas.current;if(!el) return;
    const ctx=el.getContext("2d");if(!ctx) return;
    const motion=window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame=0,last=0,angle=.3,visible=true,w=0,h=0;
    function draw(time:number) {
      if(!ctx||!el||!w||!h) return;
      const elapsed=last?Math.min(time-last,60):0;last=time;
      if(!motion.matches) angle+=elapsed*.00013;
      ctx.clearRect(0,0,w,h);
      const cx=w*.51,cy=h*.49,r=Math.min(w*.36,h*.41);
      const ca=Math.cos(angle),sa=Math.sin(angle),tilt=.2;
      const projected=points.map(p=>{
        const x=p.x*ca-p.z*sa,z=p.x*sa+p.z*ca;
        const y=p.y*Math.cos(tilt)-z*Math.sin(tilt),depth=p.y*Math.sin(tilt)+z*Math.cos(tilt);
        const scale=1/(1-depth*.12);
        return {x:cx+x*r*scale,y:cy+y*r*scale,z:depth};
      });
      const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,r*1.5);
      glow.addColorStop(0,"rgba(108,79,255,.23)");glow.addColorStop(.65,"rgba(56,100,255,.10)");glow.addColorStop(1,"rgba(54,79,255,0)");
      ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
      ctx.save();ctx.translate(cx,cy);ctx.rotate(-.28);
      for(const k of [1.12,1.34]) {
        ctx.beginPath();ctx.ellipse(0,0,r*k,r*.42*k,0,0,Math.PI*2);
        ctx.strokeStyle="rgba(132,119,255,.3)";ctx.lineWidth=1;ctx.stroke();
      }
      ctx.restore();
      for(const [i,j] of links) {
        const a=projected[i],b=projected[j],depth=(a.z+b.z)/2;
        if(depth<-.35) continue;
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
        ctx.strokeStyle="rgba(111,155,255,"+(.12+(depth+.35)*.28)+")";ctx.lineWidth=.8;ctx.stroke();
      }
      projected.forEach((p,i)=>{
        ctx.beginPath();ctx.arc(p.x,p.y,1.1+Math.max(0,p.z)*1.4,0,Math.PI*2);
        ctx.fillStyle=i%7===0?"rgba(91,224,255,.9)":"rgba(176,157,255,"+(.35+Math.max(0,p.z)*.6)+")";ctx.fill();
      });
      if(visible&&!motion.matches) frame=requestAnimationFrame(t=>{if(t-last>=30) draw(t);else frame=requestAnimationFrame(loop);});
    }
    function loop(t:number) {if(t-last>=30) draw(t);else frame=requestAnimationFrame(loop);}
    function resize() {
      if(!el||!ctx) return;
      const rect=el.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,1.5);
      w=rect.width;h=rect.height;el.width=w*dpr;el.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
      cancelAnimationFrame(frame);last=0;draw(performance.now());
    }
    const observer=new ResizeObserver(resize);observer.observe(el);
    const intersection=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;cancelAnimationFrame(frame);last=0;if(visible) draw(performance.now());});
    intersection.observe(el);
    const change=()=>{cancelAnimationFrame(frame);last=0;draw(performance.now());};
    motion.addEventListener("change",change);resize();
    return ()=>{cancelAnimationFrame(frame);observer.disconnect();intersection.disconnect();motion.removeEventListener("change",change);};
  },[]);
  return <div className="cw-cinematic-globe" aria-hidden="true">
    <canvas ref={canvas}/>
    <span className="cw-float-doc one"><FileText size={15}/></span>
    <span className="cw-float-doc two"><FileText size={13}/></span>
    <span className="cw-globe-caption"><i/> DECORATIVE NETWORK</span>
  </div>;
}
