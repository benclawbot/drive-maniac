// Separate road-following wheel frame and sprung body frame. The original
// model's wheel pivots, wheel spin and steering are kept unchanged.
import * as T from 'three';
const euler=new T.Euler(0,0,0,'YXZ'),roadQ=new T.Quaternion(),bodyQ=new T.Quaternion();
const origin=new T.Vector3(),rollCenter=new T.Vector3(),bodyPos=new T.Vector3(),correction=new T.Vector3(),upMotion=new T.Vector3();
export function composeVehicleFrames(c,road,body,scale){
 const grade=Number.isFinite(c.grade)?c.grade:0,bank=Math.atan(c.bank||0);
 origin.set(c.x,c.y+.06,c.z);
 roadQ.setFromEuler(euler.set(-grade,c.yaw,bank,'YXZ'));
 road.compose(origin,roadQ,scale);
 bodyQ.setFromEuler(euler.set(-grade-(c.pitch||0),c.yaw,bank+(c.roll||0),'YXZ'));
 // Roll center ~0.29m above the model's ground plane. Wheels are unsprung;
 // only the body moves relative to their road-aligned pivots.
 rollCenter.set(0,.29*scale.y,0);
 bodyPos.copy(origin).add(correction.copy(rollCenter).applyQuaternion(roadQ)).sub(correction.copy(rollCenter).applyQuaternion(bodyQ));
 bodyPos.add(upMotion.set(0,c.heave||0,0).applyQuaternion(roadQ));
 body.compose(bodyPos,bodyQ,scale);
}
