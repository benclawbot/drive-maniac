// One world-space road plane, shared by the terrain, vehicle wheel frame,
// sprung body, headlights and contact shadow. A drifting car can face any
// direction without turning the underlying gradient along with its nose.
import * as T from 'three';
export const VEHICLE_GROUND_CLEARANCE=.035;
const euler=new T.Euler(0,0,0,'YXZ'),roadQ=new T.Quaternion(),bodyQ=new T.Quaternion(),localQ=new T.Quaternion();
const origin=new T.Vector3(),rollCenter=new T.Vector3(),bodyPos=new T.Vector3(),correction=new T.Vector3(),upMotion=new T.Vector3();
const slopeForward=new T.Vector3(),slopeRight=new T.Vector3(),up=new T.Vector3(),forward=new T.Vector3(),right=new T.Vector3(),basis=new T.Matrix4();
export function roadQuaternion(c,out=new T.Quaternion()){
 const yaw=c.yaw||0,grade=Number.isFinite(c.surfaceGrade)?c.surfaceGrade:(Number.isFinite(c.grade)?c.grade:0),bank=c.bank||0;
 if(c.air)return out.setFromEuler(euler.set(-(c.grade||0),yaw,0,'YXZ'));
 // Grade and banking are defined in the TRACK coordinate system, not the
 // chassis coordinate system. Build the true surface normal in world space.
 const heading=Number.isFinite(c.roadYaw)?c.roadYaw:yaw;
 slopeForward.set(Math.sin(heading),Math.tan(grade),Math.cos(heading));
 slopeRight.set(Math.cos(heading),bank,-Math.sin(heading));
 up.crossVectors(slopeForward,slopeRight).normalize();
 if(up.y<0)up.negate();
 // Preserve the player's exact plan-view yaw and solve the vertical component
 // from the road plane; the wheels therefore sit on that plane at all headings.
 forward.set(Math.sin(yaw),0,Math.cos(yaw));
 forward.y=-(up.x*forward.x+up.z*forward.z)/Math.max(.12,up.y);forward.normalize();
 right.crossVectors(up,forward).normalize();up.crossVectors(forward,right).normalize();
 basis.makeBasis(right,up,forward);return out.setFromRotationMatrix(basis);
}
export function sprungQuaternion(c,road,out=new T.Quaternion()){
 return out.copy(road).multiply(localQ.setFromEuler(euler.set(-(c.pitch||0),0,c.roll||0,'YXZ')));
}
export function sprungOrigin(c,road,body,out=new T.Vector3(),scaleY=.84){
 origin.set(c.x,c.y+VEHICLE_GROUND_CLEARANCE,c.z);
 rollCenter.set(0,.29*scaleY,0);
 out.copy(origin).add(correction.copy(rollCenter).applyQuaternion(road)).sub(correction.copy(rollCenter).applyQuaternion(body));
 out.add(upMotion.set(0,c.heave||0,0).applyQuaternion(road));return out;
}
export function composeVehicleFrames(c,road,body,scale){
 roadQuaternion(c,roadQ);sprungQuaternion(c,roadQ,bodyQ);
 origin.set(c.x,c.y+VEHICLE_GROUND_CLEARANCE,c.z);road.compose(origin,roadQ,scale);
 sprungOrigin(c,roadQ,bodyQ,bodyPos,scale.y);body.compose(bodyPos,bodyQ,scale);
}
