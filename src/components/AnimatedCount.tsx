"use client";
import { useEffect, useState } from "react";

export default function AnimatedCount({value}:{value:number}) {
  const [shown,setShown]=useState(value);
  useEffect(()=>{
    if(window.matchMedia("(prefers-reduced-motion: reduce)").matches) {setShown(value);return;}
    let frame=0,start=0;
    const tick=(time:number)=>{
      if(!start) start=time;
      const t=Math.min((time-start)/320,1);
      setShown(Math.round(value*(1-(1-t)**3)));
      if(t<1) frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[value]);
  return <span aria-label={String(value)}><span aria-hidden="true">{shown}</span></span>;
}
