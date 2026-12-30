// GLTFLoader in Node has no browser image decoder. Retain real embedded image
// metadata and texture bindings so native shader parameter tests do not silently
// discard albedo/normal/roughness UV flags. The geometry diagnostic does not
// rasterize these texture pixels (its shader is explicitly simplified).
function dimensions(b){
 if(b.length>=24&&b[0]===137&&b.toString('ascii',1,4)==='PNG')return [b.readUInt32BE(16),b.readUInt32BE(20)];
 if(b.length>=4&&b[0]===255&&b[1]===216){let i=2;while(i+4<b.length){while(i<b.length&&b[i]!==255)i++;while(i<b.length&&b[i]===255)i++;const marker=b[i++];if(marker===0xd8||marker===0xd9||marker>=0xd0&&marker<=0xd7)continue;if(i+2>b.length)break;const n=b.readUInt16BE(i);if(n<2||i+n>b.length)break;
   if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&n>=7)return [b.readUInt16BE(i+5),b.readUInt16BE(i+3)];
   i+=n;
 }}
 throw Error('Unknown embedded diagnostic image format');
}
export function installGltfDiagnosticImages(){
 if(!globalThis.self)globalThis.self=globalThis;
 if(!globalThis.createImageBitmap)globalThis.createImageBitmap=async blob=>{
   const bytes=Buffer.from(await blob.arrayBuffer()),[width,height]=dimensions(bytes);
   if(!(width&&height))throw Error('Invalid embedded image size');
   return {width,height,close(){}};
 };
}
