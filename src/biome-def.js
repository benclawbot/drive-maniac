// V66 BiomeDef: a single data contract for built-in and user-authored scenic
// route themes. Exact original palettes, terrain shape profiles and source
// prop types are retained: no geometric relocation, no new texture downloads.
export const BIOME_COLORS={
 alpine:{grass:0xdeeefa,rock:0x72879b,sand:0xc5d8e7,roadside:0xc5d8e7,trees:[0x527d76,0x41635c,0x78968d]},
 neon:{grass:0x41535d,rock:0x555d66,sand:0x637480,roadside:0x596b77,trees:[0x476969,0x3b6460]},
 vineyard:{grass:0x6cae34,rock:0x9c885a,sand:0xb18b50,roadside:0x917744,trees:[0x79a43d,0x527d2b,0xa4b94e]},
 rainforest:{grass:0x269c50,rock:0x587375,sand:0x8e8e63,roadside:0x5c8350,trees:[0x419e53,0x2c8051,0x69ba45]},
 canyon:{grass:0xe1ab65,rock:0xaf6941,sand:0xe3ab65,roadside:0xc78c49,trees:[0x78884e,0x849959]},
 docks:{grass:0xa0a6a7,rock:0x747f82,sand:0xa2a29a,roadside:0x909da0,trees:[0x426b60]},
 zen:{grass:0x79c45f,rock:0x7c9890,sand:0xc5b598,roadside:0xa5a283,trees:[0xef87b0,0xffb7ce,0xde568e]},
 autumn:{grass:0xcfa249,rock:0x776b57,sand:0xb79a63,roadside:0xa29258,trees:[0xf3a037,0xc64b28,0xe9c355,0x963b29,0xe26c2a]},
 island:{grass:0x76c43e,rock:0xaaa08c,sand:0xe5cd98,roadside:0xe3cf9e,trees:[0x54954b,0x6eae4b,0x309050]}
};
export const BIOME_HORIZON_COLORS=Object.freeze({
 alpine:[0xcad8de,0xe5edf2,0x76869a,0x99abb4],neon:[0x405354,0x536061,0x485866,0x687983],
 vineyard:[0x6b923d,0xc0b451,0x90956a,0x9fa958],rainforest:[0x315d37,0x527c44,0x527a65,0x77917a],
 canyon:[0xb87946,0xc9985d,0x985838,0xc98e56],docks:[0x637a6f,0x9da58c,0x8b9185,0xb5bdab],
 zen:[0x6d9657,0x9bb16b,0x708a69,0xc3a9a0],autumn:[0x72813e,0xc58a3d,0x766f51,0x91a15a],
 island:[0x638b50,0x9fb66b,0x597c6d,0xc4c6a2]
});
export const BIOME_HORIZON_PROFILES=Object.freeze({
 vineyard:{base:8,relief:18,peaks:10,peakLow:12,peakHigh:44},alpine:{base:25,relief:52,peaks:19,peakLow:74,peakHigh:215},
 canyon:{base:10,relief:28,peaks:12,peakLow:36,peakHigh:112},rainforest:{base:8,relief:25,peaks:14,peakLow:29,peakHigh:96},
 autumn:{base:9,relief:24,peaks:12,peakLow:28,peakHigh:69},zen:{base:5,relief:13,peaks:9,peakLow:16,peakHigh:52},
 neon:{base:1,relief:4,peaks:7,peakLow:3,peakHigh:11},docks:{base:-5,relief:3,peaks:6,peakLow:13,peakHigh:42},
 island:{base:-6,relief:2,peaks:8,peakLow:15,peakHigh:62}
});
export const BIOME_TREE_PALETTE=Object.freeze({
 vineyard:[0x618640,0x81a04a,0x496d38,0x9db264],alpine:[0x7c9c92,0x4f766c,0x8aabad,0x5d837b],
 rainforest:[0x315d3b,0x487f40,0x659c54,0x285e4b],autumn:[0x977132,0xc69636,0xb95023,0x6a823b,0xd6ad51],
 zen:[0x5c8f49,0x7ba65c,0xe6b6ce,0xc577a7],island:[0x6a9851,0x4d8555,0x82ad64]
});
export const BIOME_PROP_TYPES={vineyard:['barrel','crate','bench'],alpine:['crate','bench'],neon:['bench'],rainforest:['crate','bench'],canyon:['crate','barrel'],docks:['crate','barrel','bench'],zen:['bench'],autumn:['barrel','crate','bench'],island:['crate','bench']};
const FACADES=Object.freeze({
 alpine:{wall:[0xf0e0b9,0xbf9275,0xf7e6cb,0xd4b994,0xc1dbde,0xe8cca2],shutter:[0x416f84,0x8a493d,0x627d67],trim:[0x79513a,0x896343,0x876b55]},
 vineyard:{wall:[0xf3cc91,0xe38d67,0xfbe4b0,0xeaba7f,0xe9c8b8,0x92b3a2],shutter:[0x486b48,0x4d7e75,0x8b7349],trim:[0x816048,0x906b49,0x806752]},
 rainforest:{wall:[0xf3cf86,0xc18b62,0xf3e2a8,0x76b8a9,0xeabdaf,0xa1c0b0],shutter:[0x536c53,0x586d66,0x7f5e3e],trim:[0x674b35,0x795a42,0x88654a]},
 autumn:{wall:[0xf2d2a7,0xda8f61,0xf5e4bf,0xa2bd9b,0xeaba98,0xb4a9a1],shutter:[0x774a36,0x5a6b45,0x506d64],trim:[0x71513d,0x856044,0x8b6944]},
 island:{wall:[0xffcf7a,0xf19a71,0xf9edae,0x64c4b6,0xf2b9bb,0x83c5e5],shutter:[0x357987,0x547e68,0xa87645],trim:[0x7d5942,0x8f704c,0x997a57]},
});
const TREE_TARGETS=Object.freeze({rainforest:290,autumn:315,alpine:205,zen:185,island:168,vineyard:98,canyon:42,docks:38,neon:38});
export function getBiomeDef(name){
 const id=Object.hasOwn(BIOME_COLORS,name)?name:'island';
 return {id,land:BIOME_COLORS[id],horizon:BIOME_HORIZON_PROFILES[id],horizonColors:BIOME_HORIZON_COLORS[id],horizonTrees:BIOME_TREE_PALETTE[id]||null,propTypes:BIOME_PROP_TYPES[id]||[],facade:FACADES[id]||FACADES.island,treeTarget:TREE_TARGETS[id]};
}
// Stable district finish independent of geometry and simulation random stream.
// Chosen wall index is from the existing RNG draw (same position sequence).
export function facadeFinish(biome,wallIndex,x,z,seed=0){
 const palette=getBiomeDef(biome).facade;
 let h=Math.imul(Math.floor(x*2),374761393)^Math.imul(Math.floor(z*2),668265263)^Math.imul(seed,1442695041);
 h=Math.imul(h^(h>>>13),1274126177)>>>0;
 return {wall:palette.wall[wallIndex%palette.wall.length],shutter:palette.shutter[h%palette.shutter.length],trim:palette.trim[(h>>>8)%palette.trim.length]};
}
