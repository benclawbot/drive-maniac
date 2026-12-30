// Store the driver's deliberately chosen orbit, never the automatic lead or
// replay/track-overview camera. Zoom is relative to the responsive baseline.
import {clamp,wrap} from './physics.js';
import {startingCameraPose,CHASE_DISTANCE,startDistance} from './mobile-controls.js';
export const CAMERA_PREF_KEY='drive-maniac-camera-orbit-v36';
export function normalizeCameraPreference(value){
 if(!value||value.version!==1||typeof value.trackId!=='string'||!value.trackId||
    ![value.yaw,value.relativeYaw,value.elevation,value.zoom].every(Number.isFinite))return null;
 return {version:1,trackId:value.trackId,yaw:wrap(value.yaw),relativeYaw:wrap(value.relativeYaw),
  elevation:clamp(value.elevation,.38,1.53),zoom:clamp(value.zoom,.22,2.2)};
}
export function cameraPreference({trackId,yaw,elevation,distance,heading,aspect}){
 if(![yaw,elevation,distance,heading,aspect].every(Number.isFinite)||aspect<=0||distance<=0)return null;
 return normalizeCameraPreference({version:1,trackId,yaw,relativeYaw:wrap(yaw-heading-Math.PI),
  elevation,zoom:distance*CHASE_DISTANCE/startDistance(aspect)});
}
export function preferredCameraPose(car,aspect,trackId,saved){
 const base=startingCameraPose(car,aspect),pref=normalizeCameraPreference(saved);
 if(!pref)return base;
 const yaw=pref.trackId===trackId?pref.yaw:wrap(base.yaw+pref.relativeYaw),
 elevation=pref.elevation,distance=clamp(pref.zoom*startDistance(aspect)/CHASE_DISTANCE,.40,2.2),d=distance*CHASE_DISTANCE;
 return {...base,yaw,elevation,distance,position:{x:base.center.x+Math.cos(elevation)*Math.sin(yaw)*d,y:base.center.y+Math.sin(elevation)*d,z:base.center.z+Math.cos(elevation)*Math.cos(yaw)*d}};
}
export function readCameraPreference(storage){
 try{return normalizeCameraPreference(JSON.parse(storage?.getItem(CAMERA_PREF_KEY)||'null'));}catch{return null;}
}
export function writeCameraPreference(storage,pref){
 try{if(pref===null){storage?.removeItem(CAMERA_PREF_KEY);return true;}const valid=normalizeCameraPreference(pref);if(!valid)return false;storage?.setItem(CAMERA_PREF_KEY,JSON.stringify(valid));return true;}catch{return false;}
}
