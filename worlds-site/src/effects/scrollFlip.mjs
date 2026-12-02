export function flipProgress(trackTop,trackHeight,faceHeight,stickyTop){
 const travel=trackHeight-faceHeight;
 if(travel<=0)return 0;
 return Math.max(0,Math.min(1,(stickyTop-trackTop)/travel));
}
