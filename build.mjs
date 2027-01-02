import {cpSync,mkdirSync,existsSync} from 'node:fs';
mkdirSync('dist/vendor/three',{recursive:true});cpSync('node_modules/three/build','dist/vendor/three/build',{recursive:true});cpSync('node_modules/three/examples/jsm','dist/vendor/three/examples/jsm',{recursive:true});
for(const f of ['main','photo-mode','fullscreen-shell','startup-intro','menu-navigation','battle','finish-show','race-spectacle','power-hud','race-results','color-grade-v37','circuit-baked-light','scenery-relief-v37','circuit-launch','circuit-map','circuit-nature','botanical-microkits','roadside-corridor','circuit-landmarks-v31','circuit-landmark-details-v32','scanned-props-v32','circuit-activity-v31','circuit-horizon','scenery-occlusion','circuit-surfaces','circuit-life','circuit-hazards','rival-personality','championship','replay','time-trial','ghost-view','circuit-catalog','biome-def','circuit-edge','circuit-world','architecture-material-v62','architecture-material-v63','urban-building-v63','static-scenery-culling','frame-stability-v64','circuit-terrain-erosion-v60','local-reflections','local-reflection-fields','circuit-editor','music-volume','cinematic-lighting','photographic-v66','rounded-kerbs','atmosphere','render-resolution','shadow-rig-v66','gpu-timer-v66','adaptive-resolution-v66','physics','road-wear','barriers','hero-route','nature-motion','race-engine','opponent-racecraft','race-audio','race-feedback','race-haptics','race-surface-pbr','soundtrack','gt3-samples','engine-model','music','post-fx','contact-ao-v66','ocean-material','scenery-life','night-lights','action-fx','race-hud','race-effects','land-material','road-surface','foliage','track-dressing','mobile-controls','handling-calibration','vehicle-presentation','vehicle-collision','bridge-visibility','camera-clearance','camera-follow','camera-preference','car-finish','garage-livery','garage-ui','garage-vehicle','weather-detail','orientation-policy','headlights','tilt-shift'])cpSync('src/'+f+'.js','dist/'+f+'.js');
mkdirSync('dist/assets/hero',{recursive:true});cpSync('assets/hero/hero-route.json','dist/assets/hero/hero-route.json');
cpSync('assets/runtime','dist/assets/runtime',{recursive:true});mkdirSync('dist/assets/pbr',{recursive:true});for(const name of ['asphalt_track_diff_2k.jpg','asphalt_track_nor_gl_2k.jpg','asphalt_track_rough_2k.jpg','cliff-stone-original.jpg','meadow-original.jpg','shore-sand-original.jpg','leaf-cluster-original.png','waterfall-v10.png','bloodshot-waterfall-v1.png','bloodshot-waterfall-normal-v1.png','bloodshot-asphalt-v1.png','asphalt-weathering-v34.jpg','bloodshot-stone-v1.png','erosion-detail-v22.png','bloodshot-paint-v1.png','road-field-v10.png','road-lightfield-v24.png'])cpSync('assets/pbr/'+name,'dist/assets/pbr/'+name);

cpSync('assets/pbr/ground-v31','dist/assets/pbr/ground-v31',{recursive:true});
cpSync('assets/pbr/detail-v32','dist/assets/pbr/detail-v32',{recursive:true});
cpSync('assets/pbr/race-finish-v63','dist/assets/pbr/race-finish-v63',{recursive:true});
cpSync('assets/pbr/grade-v37','dist/assets/pbr/grade-v37',{recursive:true});
cpSync('assets/pbr/circuit-light-v37','dist/assets/pbr/circuit-light-v37',{recursive:true});
cpSync('assets/branding','dist/assets/branding',{recursive:true});

if(existsSync('assets/pbr/corner-probe'))cpSync('assets/pbr/corner-probe','dist/assets/pbr/corner-probe',{recursive:true});

cpSync('assets/icon.svg','dist/assets/icon.svg');
cpSync('assets/intro','dist/assets/intro',{recursive:true});
if(existsSync('assets/audio/roll-with-the-tide-a-c56d31885f84.mp3')){mkdirSync('dist/assets/audio',{recursive:true});cpSync('assets/audio/roll-with-the-tide-a-c56d31885f84.mp3','dist/assets/audio/roll-with-the-tide-a-c56d31885f84.mp3');}

import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
cpSync('src/gpu-assets-v65.js','dist/gpu-assets-v65.js');
cpSync('src/tree-static-v65.js','dist/tree-static-v65.js');
await import('./tools/generate-asset-revisions.mjs');
for(const f of ['startup-assets','asset-cache','render-warmup'])cpSync('src/'+f+'.js','dist/'+f+'.js');
const bundle=await build({entryPoints:['src/main.js'],bundle:true,minify:true,format:'esm',platform:'browser',target:'es2022',write:false,legalComments:'inline',metafile:true});
const output=bundle.outputFiles[0].contents;
const hash=createHash('sha256').update(output).digest('hex').slice(0,16),filename='game-'+hash+'.js';
writeFileSync('dist/'+filename,output);
const html=readFileSync('dist/game.html','utf8').replace(/<script type="module" src="\.\/(?:main|game-[a-f0-9]{16})\.js"><\/script>/,'<script type="module" src="./'+filename+'"></script>');
writeFileSync('dist/game.html',html);
console.log('Bundled runtime:',filename,output.byteLength,'bytes,',Object.keys(bundle.metafile.inputs).length,'modules');

if(existsSync('assets/audio/gt3')){mkdirSync('dist/assets/audio/gt3',{recursive:true});for(const file of ['gt3-low.wav','gt3-mid.wav','gt3-high.wav','source-porsche-997-gt3-rs.ogg','loops.json'])cpSync('assets/audio/gt3/'+file,'dist/assets/audio/gt3/'+file);}
