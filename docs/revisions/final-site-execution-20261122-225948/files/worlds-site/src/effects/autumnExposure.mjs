export function scanCoordinates(clientX,clientY,rect){
 if(rect.width<=0||rect.height<=0)return {x:0,y:0,nx:0,ny:0};
 const x=Math.min(rect.width,Math.max(0,clientX-rect.left));
 const y=Math.min(rect.height,Math.max(0,clientY-rect.top));
 return {x,y,nx:x/rect.width*2-1,ny:y/rect.height*2-1};
}
export function shouldToggleExposure({startX,startY,endX,endY,elapsed,cancelled=false,travel=0}){
 return !cancelled&&elapsed<300&&Math.max(travel,Math.hypot(endX-startX,endY-startY))<10;
}
