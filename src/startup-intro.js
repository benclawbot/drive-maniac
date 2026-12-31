export const INTRO_SESSION_KEY='drive-maniac-intro-seen-v57';
export function shouldPlayIntro(storage,{directLaunch=false,qa=false}={}){
 if(directLaunch||qa)return false;
 try{return storage?.getItem(INTRO_SESSION_KEY)!=='1';}catch{return true;}
}
// Both real game readiness and trailer completion are needed for automatic release.
// Skip is available exactly when the game is ready; media errors can never trap a player.
export function createIntroGate({onState=()=>{},onRelease=()=>{}}={}){
 let ready=false,ended=false,released=false,failed=false;
 const state=()=>({ready,ended,released,failed,canSkip:ready&&!ended&&!released});
 function publish(){onState(state());}
 function release(reason){if(released)return false;released=true;publish();onRelease(reason);return true;}
 function settle(){if(ready&&ended)release('ended');else publish();}
 return {get state(){return state();},gameReady(){if(released)return;ready=true;settle();},
  videoEnded(){if(released)return;ended=true;settle();},
  videoUnavailable(){if(released)return;failed=true;ended=true;settle();},
  gameFailed(){release('error');},
  skip(){return ready&&!released&&!ended?release('skip'):false;}};
}
