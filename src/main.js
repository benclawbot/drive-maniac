import {firstGamepad,createMenuNavigation} from './menu-navigation.js';
import {loadHandlingCalibration,calibratedStick,mountHandlingCalibration} from './handling-calibration.js';
import * as T from 'three';
import {assetURL} from './asset-revisions.js';
import {createStaticTreeMatrixCache} from './tree-static-v65.js';
import {loadPilotMesh,mountCodecSettings} from './gpu-assets-v65.js';
import {preloadCircuitLighting,circuitLightFieldPath} from './circuit-baked-light.js';
import {createShadowBands,preventProxySelfShadow} from './shadow-rig-v66.js';
import {CIRCUITS,getCircuit,makeCircuitRoute} from './circuit-catalog.js';
import {createCircuitWorld} from './circuit-world.js';
import {loadScannedPropKit,scannedPropFiles} from './scanned-props-v32.js';
import {createCircuitHorizon,createProceduralCircuitSky} from './circuit-horizon.js';
import {createSceneryOcclusion} from './scenery-occlusion.js';
import {createCameraClearance} from './camera-clearance.js';
import {createCircuitLife} from './circuit-life.js';
import {planCircuitHazards,createCircuitHazards,hazardGrip,hazardCue} from './circuit-hazards.js';
import {raceResultModel,renderRaceResults,formatResultTime,createResultActionNavigation} from './race-results.js';
import {GpuFrameGate,consumeFixedSteps,FramePresentationClock} from './frame-stability-v64.js';
import {GpuTimerQueries} from './gpu-timer-v66.js';
import {AdaptiveResolution} from './adaptive-resolution-v66.js';
import {mountChampionship,readChampionshipStage,submitChampionshipResult,mountChampionshipResult,championshipStageURL,createChampionshipAdvance,championshipWinner} from './championship.js';
import {ReplayRecorder,ReplayPlayer,mountReplayControls} from './replay.js';
import {mountCircuitEditor,mountCustomTrackLibrary,readCustomCircuit,listPlayableCustomCircuits,isCustomCircuitId} from './circuit-editor.js';
import {installMusicVolumeControl} from './music-volume.js';
import {createLoadProgress,startAssetJobs,assetDeadline} from './startup-assets.js';
import {circuitLaunchURL,readCircuitLaunch,clearCircuitLaunch} from './circuit-launch.js';
T.DefaultLoadingManager.setURLModifier(assetURL);
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {BokehPass} from 'three/addons/postprocessing/BokehPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {TILT_DEFAULTS,normalizeTilt,loadTilt,saveTilt,tiltShader} from './tilt-shift.js';
import {RaceHaptics,readVibration,VIBRATION_KEY} from './race-haptics.js';
import {TimeTrialSession,createGhostStore,updateSectorHud,renderSectorResults,formatSplitTime} from './time-trial.js';
import {createGhostView,drawGhost2D} from './ghost-view.js';
import {prepareHeroRoute,projectHeroRoute} from './hero-route.js';
import {createRace,stepRace,routePose,RAMP,JUMP_LANDING,START_LINE,inJumpGap,respawnVisible,rampElevation,mobileCornerLimit,AI_DIFFICULTIES,DEFAULT_OPPONENT_DIFFICULTY,setRaceDifficulty} from './race-engine.js';
import {makeNatureMotion,windShadow,waterfallTexture,waterfallNormalTexture,waterNormalSample} from './nature-motion.js';
import {loadLandMaterials,naturalMaterial,replaceRockGeometry} from './land-material.js';
import {tuneRoadSurface,surfaceWeather,loadRoadProbe,updateRoadWater} from './road-surface.js';
import {loadFoliage,leafCards,leafMaterial} from './foliage.js';
import {createTrackDressing} from './track-dressing.js';
import {loadRaceSurfaceFinishes,applyRaceSceneFinishes} from './race-surface-pbr.js';
import {roadScan} from './road-wear.js';
import {DT,clamp,lerp,STEERING_MIN,STEERING_MAX,STEERING_DEFAULT,normalizeSteeringSensitivity,HANDLING_MIN,HANDLING_MAX,HANDLING_DEFAULT,normalizeHandlingBalance} from './physics.js';
import {composeVehicleFrames,roadQuaternion} from './vehicle-presentation.js';
import {tuneCarFinish,setVehicleWeather,preloadCarFinish,createVehicleWeatherPool,createCarWeatherBinding} from './car-finish.js';
import {bindLocalReflection,syncLocalReflection} from './local-reflections.js';
import {loadGarageConfig,saveGarageConfig,normalizeGarageConfig,createGarageLiveryController,paintArtworkCanvas,loadGarageArtwork,loadGaragePaintMask} from './garage-livery.js';
import {FACTORY_GT3,garageParts,releaseGarageParts,drawGaragePreview,drawGarageFallback,disposeGarageRoot} from './garage-vehicle.js';
import {mountGarage} from './garage-ui.js';
import {createHeadlights} from './headlights.js';
import {createBridgeVisibility} from './bridge-visibility.js';
import {addAtmosphere,setAtmosphere} from './atmosphere.js';
import {readVisualStyle,saveVisualStyle,normalizeVisualStyle} from './photographic-v66.js';
import {applyWorldLighting,loadWeatherEnvironments,applyWeatherEnvironment} from './cinematic-lighting.js';
import {GRADES} from './color-grade-v37.js';
import {createRoundedKerbs,hideAuthoredKerbs} from './rounded-kerbs.js';
import {FloatingJoystick,directionalInput,conventionalSteer,startingCameraPose,CHASE_DISTANCE,startDistance,primaryDriveControls,selectDrivingGamepad,prelaunchDriveKey,useDirectionalTouch} from './mobile-controls.js';
import {PresentationPoses,SmoothOrbit,CAMERA_TARGET_HEIGHT,CAMERA_FOV,previewFov,RoadPreviewLens,RoadLookAhead} from './camera-follow.js';
import {makeAudio} from './race-audio.js';
import {createPostFX,preloadColorGrades,projectVehicleFocus,supportedSceneSamples} from './post-fx.js';
import {createOceanMaterial,preloadOceanData,circuitWaterBakePath,preloadCircuitWater} from './ocean-material.js';
import {createSceneryLife} from './scenery-life.js';
import {createNightLights} from './night-lights.js';
import {createActionFX} from './action-fx.js';
import {resolutionLimits,resolutionStep,vehicleLod,FrameResizeQueue,presentationRatio,projectedVehiclePixels,readRenderCapabilities,effectiveTier,sceneSampleBudget} from './render-resolution.js';
import {createPowerHud,handbrakeInput} from './power-hud.js';
import {makeSpectacle3D,paintSpectacle2D} from './race-spectacle.js';
import {createFinishShow,finishTitle,hitShake} from './finish-show.js';
import {createRaceHud,mapTransform} from './race-hud.js';
import {drawLayeredRoute,recordLayoutKey} from './circuit-map.js';
import {planCircuitSurfaces,mixedDirtGrip,isDirtContact,surfaceLabel,contactDirtBlend} from './circuit-surfaces.js';
import {isHandheld,enforceFullscreenPolicy,createFullscreenController,viewportSize,changedOrientation,observeViewport} from './orientation-policy.js';
import {createRaceEffects,createWeatherParticles} from './race-effects.js';
import {warmRenderer,warmupKey,bounded} from './render-warmup.js';
import {cameraPreference,preferredCameraPose,readCameraPreference,writeCameraPreference} from './camera-preference.js';
import {captureScene,photoFileName} from './photo-mode.js';
function readGraphicsOption66(key,param){const q=new URLSearchParams(location.search);if(q.has(param))return q.get(param)==='1';try{return localStorage.getItem(key)==='on';}catch{return false;}}
function saveGraphicsOption66(key,on){try{localStorage.setItem(key,on?'on':'off');}catch{}}
let contactAOOptIn66=readGraphicsOption66('drive-maniac-contact-ao-v66','ao66');
function setContactAOOptIn66(on){contactAOOptIn66=!!on;saveGraphicsOption66('drive-maniac-contact-ao-v66',contactAOOptIn66);lastWarmKey=null;configureGraphics(profile);return !!postFx?.state.contactAO?.active;}
const $=id=>document.getElementById(id),canvas=$('game'),loadPanel=$('loading'),bar=$('loadbar'),msg=$('loadmsg');
const qa=new URLSearchParams(location.search).get('qa'),qaDisplay=qa&&new URLSearchParams(location.search).get('display')==='1',qaSamples=[];
const circuitQuery=new URLSearchParams(location.search);
const requestedCircuit=circuitQuery.get('track');
let chosenCircuit=(isCustomCircuitId(requestedCircuit)?readCustomCircuit(requestedCircuit):getCircuit(requestedCircuit))||getCircuit('cascade');
const cupStage=readChampionshipStage({sessionId:circuitQuery.get('cup'),round:circuitQuery.get('round'),trackId:chosenCircuit.id});
const launchIntent=readCircuitLaunch(location.href,chosenCircuit.id,{qa:!!qa,validCup:!circuitQuery.has('cup')||!!cupStage});
let customWorld=null,circuitLife=null,circuitHorizon=null,cascadeWeatherSky=null,sceneryOcclusion=null;document.body.dataset.circuit=chosenCircuit.id;document.title='Drive Maniac • '+chosenCircuit.name;
const mobile=isHandheld(navigator,matchMedia('(pointer:coarse)').matches);document.body.dataset.handheld=String(mobile);let fullscreenHost=null;try{fullscreenHost=window.parent!==window?window.parent.driveManiacHost:null;}catch{}const fullscreenController=qa?null:(fullscreenHost?.connect(window)||createFullscreenController(document,window,mobile));
const steeringKey='drive-maniac-steering-sensitivity-v35';
let steeringSensitivity=STEERING_DEFAULT;try{const saved=localStorage.getItem(steeringKey);if(saved!==null)steeringSensitivity=normalizeSteeringSensitivity(Number(saved));}catch{}
let handlingCalibration=loadHandlingCalibration(),handlingCalibrationUI=null;
const handlingKey='drive-maniac-handling-balance-v39';
let handlingBalance=HANDLING_DEFAULT;try{const saved=localStorage.getItem(handlingKey);if(saved!==null)handlingBalance=normalizeHandlingBalance(saved);}catch{}
let renderer,scene,camera,composer,bokeh,tiltPasses,render3d=true;
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),mat=(c,r=.75)=>new T.MeshStandardMaterial({color:c,roughness:r});
let track,race,playing=false,countdown=0,finishShown=false,profile='auto',weather=cupStage?.weather||launchIntent?.weather||chosenCircuit.weather||'sun',yaw=.52,elev=1.03,distance=1,overview=true,last=performance.now(),acc=0,frameMs=16.7,hudClock=0,detailClock=1,shadowClock=0,lastR3=false,camMode=0;
let tiltStorage=null;try{tiltStorage=window.localStorage;}catch{}
let tiltSettings=loadTilt(tiltStorage),tiltCompare=false,tiltPreviewClock=0;
const haptics=new RaceHaptics({nav:navigator,phone:mobile});let vibrationPref=readVibration(tiltStorage);haptics.configure(vibrationPref);
let ghostDatabase=null;try{ghostDatabase=window.indexedDB;}catch{}
const timeTrial=new TimeTrialSession(createGhostStore({indexedDB:ghostDatabase,storage:tiltStorage}));
let ghostView=null,ghostPose=null;const ghostScratch={};
const tiltBufferSize=new T.Vector2();
function tiltPreviewOpen(){return !$('menu').hidden&&!$('tiltPanel').hidden;}
const tiltViewSize=new T.Vector2(),frameResize=new FrameResizeQueue();
let renderCaps={gpu:'unknown'},maxSceneSamples=4,lastRenderDpr=window.devicePixelRatio||1;
const renderProfile=(p=profile)=>qa&&!qaDisplay?'benchmark':p==='benchmark'&&qaDisplay?'auto':p;
const renderLimits=(p=profile)=>resolutionLimits(viewBox.width,viewBox.height,window.devicePixelRatio,mobile,renderProfile(p),renderCaps);
const gpuPassDiagnostics=new URLSearchParams(location.search).get('gpuPasses')==='1';
let gpuTimedFrames=0;
let sceneRenderRatio=null,pendingSceneRatio=null;
const vehicleFocusRects=[];
function resizeComposer(){if(composer){renderer.getSize(tiltViewSize);composer.setPixelRatio(sceneRenderRatio??renderer.getPixelRatio());composer.setSize(tiltViewSize.x,tiltViewSize.y);}}
function sizeGameRenderer(ratio){if(!renderer||!camera)return;if(Number.isFinite(ratio)&&ratio>0)pendingSceneRatio=ratio;frameResize.request();}
function flushGameRendererSize(){
 if(!renderer||!camera||!frameResize.pending)return;
 const preview=tiltPreviewOpen(),w=preview?960:viewBox.width,h=preview?540:viewBox.height;
 const old=sceneRenderRatio;sceneRenderRatio=pendingSceneRatio??sceneRenderRatio??renderer.getPixelRatio();pendingSceneRatio=null;
 const policy=resolutionLimits(w,h,window.devicePixelRatio,mobile,renderProfile(),renderCaps);
 sceneRenderRatio=resolutionStep(sceneRenderRatio,policy,0);
 const present=profile==='low'&&!preview?sceneRenderRatio:presentationRatio(w,h,window.devicePixelRatio,mobile,sceneRenderRatio,renderProfile(),renderCaps);
 frameResize.request(present);
 const resized=frameResize.flush(renderer,camera,w,h);
 if(resized||old!==sceneRenderRatio){resizeComposer();postFx?.setSceneRatio(sceneRenderRatio);gpuTimers.invalidate();}
}
function refreshTiltControls(){
 const s=tiltSettings;
 $('tiltShift').checked=s.enabled;$('tiltType').value=s.type;$('tiltStatus').textContent=s.enabled?'On':'Off';
 for(const key of ['blur','radius','feather','angle','offset']){const id='tilt'+key[0].toUpperCase()+key.slice(1);$(id).value=s[key];$(id+'Value').textContent=s[key]+(key==='angle'?'°':key==='blur'?'': '%');}
 $('tiltAngleRow').hidden=s.type!=='linear';$('tiltOffsetRow').hidden=s.type==='optical';$('tiltRadiusLabel').textContent=s.type==='optical'?'Focus depth':s.type==='radial'?'Focus radius':'Sharp band';
 $('tiltCompare').setAttribute('aria-pressed',String(tiltCompare));$('tiltCompare').textContent=tiltCompare?'Show effect':'Compare original';
 $('tiltPreviewTag').textContent=!render3d?'2D · 3D EFFECT UNAVAILABLE':tiltCompare?'ORIGINAL · LIVE':s.enabled?'EFFECT · LIVE':'LIVE GAME';
}
function updateTilt(value){tiltSettings=normalizeTilt({...tiltSettings,...value});saveTilt(tiltStorage,tiltSettings);refreshTiltControls();}
function openTilt(value){const panel=$('tiltPanel');if(!value)saveTilt(tiltStorage,tiltSettings);panel.hidden=!value;const adv=$('advancedSettings');if(adv?.dataset.open==='true')adv.inert=value;$('tiltSettings').setAttribute('aria-expanded',String(value));tiltCompare=false;refreshTiltControls();sizeGameRenderer();if(value){tiltPreviewClock=0;panel.scrollTop=0;$('tiltClose').focus({preventScroll:true});}else if(adv?.dataset.open==='true')$('tiltSettings').focus({preventScroll:true});}
addEventListener('pagehide',()=>{saveTilt(tiltStorage,tiltSettings);haptics.stop();});
function configureTiltControls(){
 refreshTiltControls();
 $('tiltSettings').onclick=()=>openTilt($('tiltPanel').hidden);$('tiltClose').onclick=()=>openTilt(false);
 $('tiltShift').onchange=e=>updateTilt({enabled:e.target.checked});
 $('tiltType').onchange=e=>updateTilt({type:e.target.value,enabled:true});
 for(const key of ['blur','radius','feather','angle','offset']){const control=$('tilt'+key[0].toUpperCase()+key.slice(1));control.oninput=control.onchange=e=>updateTilt({[key]:Number(e.target.value),enabled:true});}
 $('tiltCompare').onclick=()=>{tiltCompare=!tiltCompare;refreshTiltControls();};
 $('tiltReset').onclick=()=>{updateTilt({...TILT_DEFAULTS,enabled:tiltSettings.enabled});tiltCompare=false;refreshTiltControls();};
}
function readPref(key){try{return localStorage.getItem('drive-maniac-audio-'+key)!=='off';}catch{return true;}}
function storePref(key,on){try{localStorage.setItem('drive-maniac-audio-'+key,on?'on':'off');}catch{}}
function savedOpponentDifficulty(){try{const d=localStorage.getItem('drive-maniac-opponent-difficulty-v13');if(Object.prototype.hasOwnProperty.call(AI_DIFFICULTIES,d))return d;}catch{}return DEFAULT_OPPONENT_DIFFICULTY;}
let visualStyle=readVisualStyle((()=>{try{return localStorage;}catch{return null;}})(),location.search);
let lastBeep=0,postFx=null,postOn=true,sceneLife=null,nightLights=null,actionFx=null,raceHud=null,startLamps=null,lampState='';
let racerCount=cupStage?.racerCount??(()=>{try{return clamp(Number(localStorage.getItem('drive-maniac-racer-count'))||5,1,10)}catch{return 5}})(),opponentDifficulty=cupStage?.difficulty||savedOpponentDifficulty();const colors=[0xe91d20,0x185fdd,0xf8c416,0x77e61a,0xff9e15,0x9436d8,0x19c6d4,0xf4f5e9,0x222831,0x18ac66];
let savedMode=null;try{savedMode=localStorage.getItem('drive-maniac-mode-v54');}catch{}
let battleMode=!cupStage&&(launchIntent?!!launchIntent.battle:savedMode==='battle'),timeTrialMode=!cupStage&&!battleMode&&(launchIntent?!!launchIntent.timeTrial:savedMode==='trial'||(!savedMode&&racerCount===1)),spectacle=null,finishShow=null,skipArmed=false;
let normalRacerCount=Math.max(2,racerCount===1?5:racerCount);
if(timeTrialMode)racerCount=1;else if(!cupStage)racerCount=normalRacerCount;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const powers=createPowerHud(document,mobile,()=>playing&&countdown<=0&&!replay.active);
const audio=makeAudio(),nature=makeNatureMotion(),keys={};let joystick=null;
const replayRecording=new ReplayRecorder({maxSeconds:mobile?480:900}),replay=new ReplayPlayer(replayRecording);let replayUI=null,replayReturn=null,replayWeather=null,liveFxRoot=null,replayFxRoot=null,replayRaceFx=null,replayActionFx=null;
const presentation=new PresentationPoses(),orbit=new SmoothOrbit(),previewLens=new RoadPreviewLens(),lookAhead=new RoadLookAhead(),cameraCenter=v(),cameraFocus=v(),focusProjection=v(),cameraOffset={};let renderCars=null;
let cameraStorage=null;try{cameraStorage=window.localStorage;}catch{}
let savedCamera=readCameraPreference(cameraStorage),cameraPreferenceDirty=false,cameraSaveTimer=0;
let photoSession=null,photoPending=false,photoGeneration=0,photoResult=null,photoDownloadURL=null;
function flushCameraPreference(){clearTimeout(cameraSaveTimer);cameraSaveTimer=0;if(cameraPreferenceDirty){writeCameraPreference(cameraStorage,savedCamera);cameraPreferenceDirty=false;}}
function rememberCamera(){
 if(qa||replay.active||photoSession||overview||!race)return;
 const c=race.cars[race.playerIndex],value=cameraPreference({trackId:chosenCircuit.id,yaw,elevation:elev,distance,heading:c.yaw,aspect:viewAspect});
 if(!value)return;savedCamera=value;cameraPreferenceDirty=true;clearTimeout(cameraSaveTimer);cameraSaveTimer=setTimeout(flushCameraPreference,300);
}
function preferredStartPose(car){return preferredCameraPose(car,viewAspect,chosenCircuit.id,savedCamera);}
addEventListener('pagehide',flushCameraPreference);

let drag=null,pinch=0,viewBox=viewportSize(window,document),viewAspect=viewBox.aspect;const fingers=new Map();
const assets='./assets/runtime/';
function loading(p,t){bar.style.width=Math.min(100,Math.round(p*100))+'%';msg.textContent=t;}
const loader=new GLTFLoader();
let garageConfig=loadGarageConfig(),garageModels=[FACTORY_GT3],garageUI=null,garageGT3Root=null,alternateParts=null,alternateController=null,activeGarageModel=FACTORY_GT3;
const garageGT3Controller=createGarageLiveryController(garageConfig);
let activeGarageArtwork=null,garageFallbackPaint=null,garageActiveRoot=null,garagePreviewRoot=null,garagePreviewId=null,garagePreviewSerial=0,garageRootPromise=null;
const garageModel=id=>garageModels.find(m=>m.id===id)||FACTORY_GT3;
async function prepareGarageCatalog(){
 try{const data=await jsonAsset(assets+'garage/manifest.json');garageModels=[FACTORY_GT3,...data.vehicles.filter(m=>m&&m.id&&m.file&&m.name)];}catch(error){console.warn('Garage catalogue unavailable',error);}
 if(!garageModels.some(m=>m.id===garageConfig.model))garageConfig=normalizeGarageConfig({...garageConfig,model:'gt3'});
}
async function getGarageRoot(model){
 if(model.id==='gt3')return garageGT3Root;
 if(activeGarageModel.id===model.id&&garageActiveRoot)return garageActiveRoot;
 if(garagePreviewId===model.id&&garagePreviewRoot)return garagePreviewRoot;
 if(garageRootPromise?.id===model.id)return garageRootPromise.promise;
 const promise=Promise.all([glb('garage/'+model.file),model.paintMask?assetDeadline(()=>loadGaragePaintMask(assetURL(assets+'garage/'+model.paintMask)),{name:'selected paint mask',timeoutMs:15000}):Promise.resolve(null)]).then(([root,mask])=>{root.userData.garagePaintMask=mask;return root;});garageRootPromise={id:model.id,promise};
 try{return await promise;}finally{if(garageRootPromise?.promise===promise)garageRootPromise=null;}
}
function describePlayerColor(){
 const color=activeGarageModel.lockedLivery?0x55524d:garageConfig.preset==='original'?0xe91d20:parseInt(garageConfig.base.slice(1),16);
 colors[0]=Number.isFinite(color)?color:0xe91d20;
 palette[0].setHex(colors[0]);
 if(garageConfig.preset==='original'){garageFallbackPaint=null;return;}
 const surface=document.createElement('canvas');surface.width=64;surface.height=128;const g=surface.getContext('2d');if(!g)return;
 if(activeGarageArtwork){paintArtworkCanvas(g,garageConfig,activeGarageArtwork.image,true);garageFallbackPaint=surface;}
 else garageFallbackPaint=null;
}
async function applyGarageSelection(config,{persist=true}={}){
 const next=normalizeGarageConfig(config),model=garageModel(next.model);
 const nextArtwork=activeGarageArtwork&&garageConfig.preset===next.preset?activeGarageArtwork:await assetDeadline(()=>loadGarageArtwork(next),{name:'selected livery',timeoutMs:15000});
 if(nextArtwork&&renderer)nextArtwork.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 try{
 if(render3d&&scene&&model.id!==activeGarageModel.id){
  const root=model.id==='gt3'?null:await getGarageRoot(model);
  let nextParts=null,nextController=null;
  if(root){nextController=createGarageLiveryController(next);nextParts=garageParts(root,nextController,{imported:true,paintMaterials:model.paintMaterials,atlasPaintMaterials:model.atlasPaintMaterials,paintUVBounds:model.paintUVBounds,paintMask:root.userData.garagePaintMask}).parts;}
  if(alternateParts)releaseGarageParts(alternateParts);
  const oldRoot=garageActiveRoot;alternateParts=nextParts;alternateController=nextController;garageActiveRoot=root;if(oldRoot&&oldRoot!==garagePreviewRoot&&oldRoot!==root)disposeGarageRoot(oldRoot);
  if(alternateParts)preventProxySelfShadow(alternateParts);
  if(alternateParts)for(const p of alternateParts){if(p.name==='body')for(const m of p.materials)if(m.roughness<.48||m.clearcoat>.2)bindLocalReflection(m);scene.add(p.batch);for(const m of p.materials)for(const tex of ['map','normalMap','roughnessMap','metalnessMap','emissiveMap','aoMap'])mipmapped(m[tex]);}
  setVehicleWeather(weather);lastWarmKey=null;
 }
 activeGarageModel=model;garageConfig=next;garageGT3Controller.setConfig(next);alternateController?.setConfig(next);garageGT3Controller.setArtwork(nextArtwork);alternateController?.setArtwork(nextArtwork);
 const oldArtwork=activeGarageArtwork;activeGarageArtwork=nextArtwork;if(oldArtwork&&oldArtwork!==nextArtwork)oldArtwork.dispose();describePlayerColor();
 if(persist)garageConfig=saveGarageConfig(tiltStorage,next);
 garageUI?.refreshLabel();
 }catch(e){if(nextArtwork&&nextArtwork!==activeGarageArtwork)nextArtwork.dispose();throw e;}
}
async function previewGarage(config,angle,serial,isCurrent=()=>true){
 garagePreviewSerial=serial;const model=garageModel(config.model),canvas=$('garagePreview');
 const artwork=await loadGarageArtwork(config);
 if(artwork&&renderer)artwork.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 try{if(serial!==garagePreviewSerial||$('garagePanel').hidden||!isCurrent())return {label:'Superseded'};
 const editable=model.id==='gt3'||model.paintMaterials?.length||model.paintUVBounds||model.paintMask;const label=model.lockedLivery?' · original TRINIKZ livery':model.paintMask?' · protected base coat':editable?'':' · original atlas protected';if(!render3d||!renderer||!garageGT3Root){await drawGarageFallback(canvas,editable?config:{...config,preset:'original'},model,()=>serial===garagePreviewSerial&&!$('garagePanel').hidden,artwork);return {label:'Livery sample · 3D unavailable on this device'+label};}
 const root=await getGarageRoot(model);
 if(serial!==garagePreviewSerial||$('garagePanel').hidden||!isCurrent()){return {label:'Superseded'};}
 if(!root)throw Error('No car model');
 if(model.id!=='gt3'){const oldRoot=garagePreviewRoot;garagePreviewRoot=root;garagePreviewId=model.id;if(oldRoot&&oldRoot!==garageActiveRoot&&oldRoot!==root)disposeGarageRoot(oldRoot);}
 try{await drawGaragePreview(renderer,environment,root,model,config,angle,canvas,artwork,()=>serial===garagePreviewSerial&&!$('garagePanel').hidden&&isCurrent());return {label:'Live 3D · '+model.name+label};}
 catch(e){console.warn('Garage model preview fallback',e);await drawGarageFallback(canvas,config,model,()=>serial===garagePreviewSerial&&!$('garagePanel').hidden,artwork);return {label:'Livery sample · 3D preview unavailable'};}
 }finally{artwork?.dispose();}
}
function canEditGarage(){return !!race&&!playing&&!replay.active&&(race.time===0||race.done)&&!cupStage;}

const totalWeights={'gt3-high.glb':5.2,'gt3-far.glb':1.7,'gt3-medium.glb':.80,'gt3-distant.glb':.34,'hero-botanical-distant.glb':.17,'hero-course-ao.glb':5.3,'hero-props-grounded.glb':5.3,'crag-variants.glb':.34,'hero-water.glb':.8,'hero-botanical.glb':2.1,'hero-botanical-far.glb':.65,'hero-ocean-depth.glb':1.1,'meadow_2_2k.hdr':6.90,route:.16,meta:.06,land:chosenCircuit.id==='cascade'?.52:2.6,scan:9.4,roadProbe:1.2,foliage:.10,ocean:2.25,waterfall:.52,fallNormal:.20,finish:.2,colorGrade:1.7,racePbr:chosenCircuit.id==='cascade'?1.13:.77};
let startupAssetPhase=true;
const progress=createLoadProgress(p=>{if(startupAssetPhase)loading(.04+.81*p,'Loading models, lighting and surface detail');});
const cascadeOnly=new Set(['hero-course-ao.glb','hero-props-grounded.glb','hero-water.glb','hero-ocean-depth.glb','meta','ocean','waterfall','fallNormal']);
if(['island','docks','rainforest','zen','autumn'].includes(chosenCircuit.biome))cascadeOnly.delete('ocean');
for(const [name,weight] of Object.entries(totalWeights))if(chosenCircuit.id==='cascade'||!cascadeOnly.has(name))progress.add(name,weight);
if(chosenCircuit.id!=='cascade'){for(const name of scannedPropFiles(chosenCircuit.biome))progress.add(name,name.includes('bench')?.24:name.includes('barrel')?.65:.44);progress.add('scannedProps',.08);if(circuitLightFieldPath(chosenCircuit,mobile))progress.add('bakedCircuitLighting',.08);}
if(circuitWaterBakePath(chosenCircuit))progress.add('bakedCircuitWater',.18);
function prog(name,p){progress.set(name,p);}
async function glb(name){return assetDeadline(()=>loadPilotMesh(name,()=>loader.loadAsync(assets+name,e=>{if(e.total)prog(name,Math.min(.95,e.loaded/e.total))}),{mobile}),{name}).then(g=>{prog(name,1);return g.scene;});}
const jsonAsset=path=>{const controller=new AbortController();return assetDeadline(async()=>{const r=await fetch(assetURL(path),{signal:controller.signal});if(!r.ok)throw Error('Asset '+r.status+': '+path);return r.json();},{name:path,timeoutMs:15000,onTimeout:()=>controller.abort()});};
const paintLoading=()=>new Promise(resolve=>{const timer=setTimeout(resolve,50);requestAnimationFrame(()=>requestAnimationFrame(()=>{clearTimeout(timer);resolve();}));});
const frustum=new T.Frustum(),viewProjection=new T.Matrix4(),testSphere=new T.Sphere(),stats={triangles:0,calls:0,ms:0,fps:0,visibleCars:0,visibleTrees:0};
const shadowCenter=new T.Vector3(999,999,999);let shadowRadius=0;const sunVector=new T.Vector3(-80,46,39);let shadowBands66=null;
let shadowOptIn66=readGraphicsOption66('drive-maniac-shadow-bands-v66','shadow66');
function setShadowBandsOptIn66(on){shadowOptIn66=!!on;saveGraphicsOption66('drive-maniac-shadow-bands-v66',shadowOptIn66);lastWarmKey=null;configureGraphics(profile);return !!shadowBands66?.active;}
function fitShadow(center,d){if(!renderer.shadowMap.enabled)return;if(shadowBands66?.fit(center,d))return;const radius=clamp(d*.75,30,82);if(shadowCenter.distanceTo(center)<5&&Math.abs(shadowRadius-radius)<5)return;shadowCenter.copy(center).multiplyScalar(4).round().multiplyScalar(.25);shadowRadius=radius;const sun=scene.getObjectByName('Sun');sun.target.position.copy(shadowCenter);sun.position.copy(shadowCenter).add(sunVector);Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius});sun.shadow.camera.updateProjectionMatrix();renderer.shadowMap.needsUpdate=true;}
function updateFrustum(){camera.updateMatrixWorld();viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(viewProjection);}
function visibleSphere(x,y,z,r){testSphere.center.set(x,y,z);testSphere.radius=r;return frustum.intersectsSphere(testSphere);}
function sceneRenderHeight(){return Math.max(1,Math.round((tiltPreviewOpen()?540:viewBox.height)*(sceneRenderRatio??renderer.getPixelRatio())));}
function screenPixels(d,size,conserve=false){const h=sceneRenderHeight();return (conserve&&mobile?Math.min(h,viewBox.height):h)*size/(2*Math.tan(T.MathUtils.degToRad(camera.fov*.5))*Math.max(.01,d));}
function mipmapped(t){if(!t||!t.isTexture)return;t.generateMipmaps=!t.userData?.dmCoverageMips;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());t.needsUpdate=true;}
let raceFx=null,weatherFx=null,bridgeVisibility=null,cameraClearance=null,headlights=null,kerbVisual=null;let carBatches,treeBatches=[],waterObjects=[],particles=null,fallPaths=[],waterNormal,foamTex,fxMarks,shadows,tireShadows,environment,weatherEnvironments;
const shadowRoadQ=new T.Quaternion(),shadowPlaneQ=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2),shadowPose={},shadowOffset=new T.Vector3();
const dummy=new T.Object3D(),matrix=new T.Matrix4(),mrot=new T.Matrix4(),mt=new T.Matrix4(),mq=new T.Quaternion(),euler=new T.Euler(),scale=new T.Vector3(.84,.84,.84);
function materialArray(m){return Array.isArray(m)?m:[m];}
function batchRepeated(root){root.updateMatrixWorld(true);const map=new Map();
 root.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||!o.visible)return;const key=o.geometry.uuid+':'+materialArray(o.material).map(m=>m.uuid).join(',');if(!map.has(key))map.set(key,[]);map.get(key).push(o);});
 const out=new T.Group();
 for(const list of map.values()){
  if(list.length<2)continue;const first=list[0],b=new T.InstancedMesh(first.geometry,first.material,list.length);b.receiveShadow=true;b.castShadow=!first.name.includes('pebble');b.name='Shared '+first.name;
  list.forEach((o,i)=>{b.setMatrixAt(i,o.matrixWorld);o.visible=false;});b.computeBoundingSphere();out.add(b);
 }root.add(out);
}
function configureSceneMaterials(root){
 root.traverse(o=>{if(!o.isMesh)return;o.receiveShadow=true;o.castShadow=!o.name.includes('drift marks')&&!o.name.includes('starting line')&&!o.name.includes('grass')&&!o.name.includes('flower');
 for(const m of materialArray(o.material)){if(!m)continue;const name=m.name;
  if(/Curb red|Curb ivory|graphite impact/i.test(name)){m.roughness=.72;addTerrainDetail(m,.085);}
  if(/Cliff|stone|slab|bark/i.test(name)){m.roughness=.87;addTerrainDetail(m,.17);}
  if(/vertex color/.test(name)){m.vertexColors=true;addTerrainDetail(m,.15,true);}
  if(/Layered[ _]old[ _]tyre[ _]drift[ _]marks/i.test(o.name)){o.visible=false;o.castShadow=false;}
 }
 });}
const natureTime=nature.time;
function addTerrainDetail(m,strength=.13,caustic=false){
 if(m.userData.detail)return;m.userData.detail=true;
 m.onBeforeCompile=s=>{s.uniforms.natureTime=natureTime;s.vertexShader='varying vec3 dmWorld;\n'+s.vertexShader;s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 vec4 a=vec4(position,1.0);
 #ifdef USE_INSTANCING
 a=instanceMatrix*a;
 #endif
 dmWorld=(modelMatrix*a).xyz;`);
 s.fragmentShader='varying vec3 dmWorld; uniform float natureTime;\n'+s.fragmentShader;s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 float footprint=max(length(dFdx(dmWorld)),length(dFdy(dmWorld)));
 float gr=sin(dot(dmWorld,vec3(17.13,29.9,11.3)))*sin(dot(dmWorld,vec3(43.5,9.3,31.7)))*(1.0-smoothstep(.018,.075,footprint));
 float macro=sin(dmWorld.x*.93+sin(dmWorld.z*1.33))*sin(dmWorld.y*1.7+dmWorld.z*.83);
 diffuseColor.rgb*=1.0+${strength.toFixed(3)}*(gr*.64+macro*.36);
 ${caustic?'float a1=abs(sin(dmWorld.x*3.9+sin(dmWorld.z*2.3+natureTime*.9)));float a2=abs(sin(dmWorld.z*4.1+sin(dmWorld.x*1.9-natureTime*.7)));float ca=pow(max(0.0,1.0-min(a1,a2)),12.0)*(1.0-smoothstep(.08,.4,footprint));float depth=smoothstep(-2.8,-.15,dmWorld.y)*(1.0-smoothstep(-.08,.13,dmWorld.y));diffuseColor.rgb+=vec3(.04,.17,.14)*ca*depth;':''}
 `);};m.customProgramCacheKey=()=> 'hero-detail-'+strength+'-'+caustic;
}
const liveCarWeather=createVehicleWeatherPool(),replayCarWeather=createVehicleWeatherPool();
let carWeatherRenderPool=liveCarWeather;
const carWeatherDirt=c=>contactDirtBlend(track,c);
function makeCarMesh(root,lod){
 root.updateMatrixWorld(true);const parts=[],bounds=new T.Box3().setFromObject(root),rootInv=root.matrixWorld.clone().invert();
 const weatherBinding=createCarWeatherBinding(10);parts.weatherBinding=weatherBinding;
 for(const node of root.children){
  const name=node.name.replace(/-far$/,'');const pivot=node.position.clone();const inv=node.matrixWorld.clone().invert();
  node.traverse(o=>{if(!o.isMesh)return;const local=inv.clone().multiply(o.matrixWorld);const material=o.material.clone();
   const localToCar=rootInv.clone().multiply(o.matrixWorld);const isPaint=tuneCarFinish(material,{weatherBinding,localToCar,bounds});const liveryBinding=isPaint?garageGT3Controller.bindMaterial(material,{geometry:o.geometry,localToCar,bounds,capacity:10}):null;
   if(isPaint)bindLocalReflection(material);
   let batch=new T.InstancedMesh(o.geometry,material,10);batch.count=0;batch.frustumCulled=false;batch.castShadow=false;batch.receiveShadow=true;batch.name=lod+' '+name;scene.add(batch);parts.push({batch,isPaint,name,pivot,local,liveryBinding});
  });
 }
 return parts;
}
const palette=colors.map(c=>new T.Color(c)),factoryRed=new T.Color(0xe91d20);const partNames=['body','front-left','front-right','rear-left','rear-right'];const cachedVec=new T.Vector3(),customWheelAxis=new T.Vector3();
function syncCars(dt,cars=race.cars,physicalRace=race){
 if(!carBatches)return;const high=[],far=[],medium=[],distant=[];stats.visibleCars=0;
 for(const c of cars){const custom=c.id===physicalRace.playerIndex&&alternateParts?activeGarageModel:null;c.headlightMount=custom?.headlights?.map(p=>p.map(n=>n*.84))||null;const radius=custom?.wheelRadii?.['front-left']*.84||.30;c.spin=(c.spin||0)+(c.vx*Math.sin(c.yaw)+c.vz*Math.cos(c.yaw))*dt/radius;if(!respawnVisible(physicalRace.cars[c.id],physicalRace.time))continue;const dx=c.x-camera.position.x,dy=c.y-camera.position.y,dz=c.z-camera.position.z;c._dist=Math.hypot(dx,dy,dz);if(!visibleSphere(c.x,c.y+.8,c.z,2.75))continue;stats.visibleCars++;let px=projectedVehiclePixels(renderer.domElement.height,tiltPreviewOpen()?540:viewBox.height,c._dist,3.8,camera.fov,mobile,c.id===physicalRace.playerIndex);const prev=c._lod,lod=vehicleLod(px,prev,c.id===physicalRace.playerIndex);c._lod=lod;if(!(alternateParts&&c.id===physicalRace.playerIndex))({high,far,medium,distant})[lod].push(c);if(!c._base)c._base=new T.Matrix4();if(!c._bodyBase)c._bodyBase=new T.Matrix4();if(!c._parts)c._parts=Object.fromEntries(partNames.map(k=>[k,new T.Matrix4()]));composeVehicleFrames(c,c._base,c._bodyBase,scale);}
 // Cap expensive high-detail opponents to the closest two; cars still
 // use the faithfully shaped mid-distance mesh when the grid fills the view.
 const fullOpponents=high.filter(c=>c.id!==physicalRace.playerIndex).sort((a,b)=>a._dist-b._dist);
 for(const c of fullOpponents.slice(mobile?1:2)){high.splice(high.indexOf(c),1);c._lod='far';far.push(c);}
 // No change to nearby silhouettes; third LOD is for screen-small cars only.
 for(const [list,parts] of [[high,carBatches.high],[far,carBatches.far],[medium,carBatches.medium],[distant,carBatches.distant]]){
  syncLocalReflection(parts,list,track,carWeatherRenderPool===replayCarWeather?(replayWeather||weather):weather);
  for(const c of list){for(const name of partNames){const p=parts.find(x=>x.name===name);if(!p)continue;const mat=c._parts[name];mat.copy(name==='body'?c._bodyBase:c._base).multiply(mt.makeTranslation(p.pivot.x,p.pivot.y,p.pivot.z));if(name!=='body'){if(name.startsWith('front'))mat.multiply(mrot.makeRotationY(c.steer));mat.multiply(mrot.makeRotationX(c.spin));}}}
  parts.weatherBinding?.setCars(list,carWeatherRenderPool);
  for(const p of parts){p.batch.count=list.length;p.liveryBinding?.setPlayerIndex(list.findIndex(c=>c.id===physicalRace.playerIndex));
   for(let i=0;i<list.length;i++){const c=list[i];matrix.copy(c._parts[p.name]).multiply(p.local);p.batch.setMatrixAt(i,matrix);if(p.isPaint)p.batch.setColorAt(i,c.id===physicalRace.playerIndex?factoryRed:palette[1+(c.id-(c.id>physicalRace.playerIndex?1:0))%9]);}
   p.batch.instanceMatrix.needsUpdate=true;if(p.batch.instanceColor)p.batch.instanceColor.needsUpdate=true;
  }
 }
 if(alternateParts){
  const c=cars[physicalRace.playerIndex],visible=!!(c&&c._base&&respawnVisible(physicalRace.cars[c.id],physicalRace.time)&&visibleSphere(c.x,c.y+.8,c.z,2.75));
  alternateParts.weatherBinding?.setCar(0,c,carWeatherRenderPool);
  syncLocalReflection(alternateParts,visible?[c]:[],track,carWeatherRenderPool===replayCarWeather?(replayWeather||weather):weather);
  for(const p of alternateParts){p.batch.count=visible?1:0;if(!visible)continue;
   matrix.copy(p.name==='body'?c._bodyBase:c._base).multiply(mt.makeTranslation(p.pivot.x,p.pivot.y,p.pivot.z));
   if(p.name!=='body'){
    const axis=activeGarageModel.wheelAxes?.[p.name];
    // Preserve the source's static camber and rotate about its own axle.
    // The original wheels are displayed in a posed steer angle in the garage;
    // neutralize that angle only for gameplay, then apply real steering.
    if(p.name.startsWith('front'))matrix.multiply(mrot.makeRotationY(c.steer+(axis?Math.atan2(axis[2],axis[0]):0)));
    matrix.multiply(axis?mrot.makeRotationAxis(customWheelAxis.fromArray(axis),c.spin):mrot.makeRotationX(c.spin));
   }
   matrix.multiply(p.local);p.batch.setMatrixAt(0,matrix);p.batch.instanceMatrix.needsUpdate=true;
  }
 }
 if(shadows){shadows.count=cars.length;let contacts=0;for(const c of cars){
   const physical=physicalRace.cars[c.id];
   if(!respawnVisible(physical,physicalRace.time)){dummy.position.set(c.x,c.y,c.z);dummy.quaternion.identity();dummy.scale.set(0,0,0);dummy.updateMatrix();shadows.setMatrixAt(c.id,dummy.matrix);continue;}
   const q=physical?.air?routePose(track,physical.progress,physical.lateral):null;
   const surface=q?Object.assign(shadowPose,q,{yaw:c.yaw,air:false}):c;
   roadQuaternion(surface,shadowRoadQ);const groundY=q?q.y+rampElevation(physical.progress,track):c.y;
   dummy.position.set(c.x,groundY+.042,c.z);dummy.quaternion.copy(shadowRoadQ).multiply(shadowPlaneQ);dummy.scale.set(2.13,4.15,1);dummy.updateMatrix();shadows.setMatrixAt(c.id,dummy.matrix);
   if(tireShadows&&!physical?.air)for(const [lx,lz] of (c.id===physicalRace.playerIndex&&alternateParts&&activeGarageModel.wheelPivots?Object.values(activeGarageModel.wheelPivots).map(p=>[p[0]*.84,p[2]*.84]):[[-.647,-1.015],[-.647,1.043],[.647,-1.015],[.647,1.043]])){
    shadowOffset.set(lx,.046,lz).applyQuaternion(shadowRoadQ);dummy.position.set(c.x+shadowOffset.x,groundY+shadowOffset.y,c.z+shadowOffset.z);dummy.scale.set(.46,.62,1);dummy.updateMatrix();tireShadows.setMatrixAt(contacts++,dummy.matrix);
   }
  }shadows.instanceMatrix.needsUpdate=true;if(tireShadows){tireShadows.count=contacts;tireShadows.instanceMatrix.needsUpdate=true;}
 }
 if(shadowBands66?.active)shadowBands66.syncCars(cars,carBatches.distant,alternateParts,physicalRace.playerIndex,c=>respawnVisible(physicalRace.cars[c.id],physicalRace.time));
}

function createTreeBatches(high,far,distant,meta,leafTex){
 for(const [k,poses] of Object.entries(meta.trees)){
  const group={poses,high:[],far:[],distant:[]};let sourceLeaf;high.getObjectByName('Botanical-'+k)?.traverse(o=>{if(o.isMesh&&o.material.name.includes('Leaf shade'))sourceLeaf=o.geometry;});
  for(const [root,key,list] of [[high,'Botanical-'+k,group.high],[far,'Botanical-'+k+'-far',group.far],[distant,'Botanical-'+k+'-far',group.distant]]){
   const node=root.getObjectByName(key);if(!node)continue;
   node.traverse(o=>{if(!o.isMesh)return;let m=o.material.clone();m.side=T.DoubleSide;let geometry=o.geometry;if(sourceLeaf&&m.name.includes('Leaf shade')){geometry=leafCards(sourceLeaf,list===group.high?.054:list===group.far?.095:.17,1541+Number(k));leafMaterial(m,leafTex);}nature.wind(m,.038);const b=new T.InstancedMesh(geometry,m,poses.length);b.count=0;b.frustumCulled=false;b.castShadow=list!==group.distant&&!mobile;b.receiveShadow=true;windShadow(b,{gain:.038});scene.add(b);list.push(b);});
  }treeBatches.push(group);
 }
}
const staticTreeMatricesV65=createStaticTreeMatrixCache();
function syncTrees(){
 stats.visibleTrees=0;
 for(const group of treeBatches){const hi=[],lo=[],di=[];for(const p of group.poses){const radius=1.25*Math.max(...p.s);if(!visibleSphere(p.p[0],p.p[1]+p.s[1]*.6,p.p[2],radius))continue;const d=camera.position.distanceTo(cachedVec.set(...p.p));const px=screenPixels(d,1.3*Math.max(...p.s),true);const lod=px>(p.lod==='high'?165:190)?'high':px>(p.lod==='far'?62:78)?'far':'distant';p.lod=lod;({high:hi,far:lo,distant:di})[lod].push(p);stats.visibleTrees++;}
  for(const [poses,batches] of [[hi,group.high],[lo,group.far],[di,group.distant]])staticTreeMatricesV65.sync(poses,batches);
 }
}
// Cut only authored upper road triangles; leave the lower route and terrain intact.
function cutStuntGap(root){
 root.updateMatrixWorld(true);const v=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
 root.traverse(o=>{
  if(!o.isMesh)return;
  if(/Checkered[_ ]starting[_ ]line/i.test(o.name)){o.visible=false;return;}
  if(!materialArray(o.material).some(m=>/Scanned asphalt|Cast grey slab|Curb red|Curb ivory|Rounded graphite impact|Burnished tyre deposits/i.test(m.name)))return;
  if(/pier/i.test(o.name))return;
  const g=o.geometry,ps=g.attributes.position,ib=g.index,N=ib?.count??ps.count,keep=[],groups=g.groups.length?g.groups.slice():[{start:0,count:N,materialIndex:0}];g.clearGroups();
  for(const group of groups){const base=keep.length;
   for(let j=group.start;j<group.start+group.count;j+=3){
    const i1=ib?ib.getX(j):j,i2=ib?ib.getX(j+1):j+1,i3=ib?ib.getX(j+2):j+2;
    a.fromBufferAttribute(ps,i1).applyMatrix4(o.matrixWorld);b.fromBufferAttribute(ps,i2).applyMatrix4(o.matrixWorld);c.fromBufferAttribute(ps,i3).applyMatrix4(o.matrixWorld);v.copy(a).add(b).add(c).multiplyScalar(1/3);
    let cut=false;if(v.y>16&&Math.abs(v.x)<36&&Math.abs(v.z)<32){
     const q=projectHeroRoute(track,v.x,v.z,{previousIndex:0,window:101});
     const p=q.progress;
     // Remove the original rail/kerb and deck within the replacement ramps,
     // and the ENTIRE deck/slab across the physical air gap.
     const replace=p>=RAMP.start||p<=JUMP_LANDING.end;
     const upper=Math.sqrt(q.score)<track.width*.5+1.5&&Math.abs(v.y-q.height)<2.4;
     cut=upper&&(inJumpGap(p)||(replace&&materialArray(o.material).some(m=>/Scanned asphalt|Curb red|Curb ivory|Rounded graphite impact|Burnished tyre deposits/i.test(m.name))));
    }
    if(!cut)keep.push(i1,i2,i3);
   }g.addGroup(base,keep.length-base,group.materialIndex);
  }g.setIndex(keep);
 });
}
function createRamp(scan,roadProbe){
 const group=new T.Group();group.name='Cascade Cove full-width stunt jump';scene.add(group);
 const half=track.width*.5,edge=half-.50,outer=half+.22;
 const mat=(name,color,roughness=.84,metalness=0)=>{const m=new T.MeshStandardMaterial({name,color,roughness,metalness,side:T.DoubleSide});return m;};
 // All visible surfaces are built from the same route station and height used
 // by the simulation, including the eased toe and the vertical launch lip.
 const point=(i,d,h=0,base=false)=>{const q=routePose(track,i,d);return [q.x,q.y+(base?0:rampElevation(i))+h,q.z];};
 function mesh(name,positions,indices,m,uv=null){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
  const o=new T.Mesh(g,m);o.name=name;o.receiveShadow=true;o.castShadow=/deck|support/i.test(name);group.add(o);return o;
 }
 function data(){return {p:[],i:[]};}
 function quad(arr,a,b,c,d){const k=arr.p.length/3;arr.p.push(...a,...b,...c,...d);arr.i.push(k,k+1,k+2,k,k+2,k+3);}
 function finish(name,d,m){return mesh(name,d.p,d.i,m);}
 for(const section of [RAMP,JUMP_LANDING]){
 const receive=section===JUMP_LANDING,span=section.end-section.start,lipAt=receive?section.start:section.end;
 const positions=[],uv=[],indices=[];
 for(let i=section.start;i<=section.end;i++){
  for(const d of [-edge,edge]){const p=point(i,d,.025);positions.push(...p);uv.push(p[0]/3,-p[2]/3);}
  if(i<section.end){let k=(i-section.start)*2;indices.push(k,k+2,k+1,k+1,k+2,k+3);}
 }
 const asphalt=new T.MeshStandardMaterial({name:'Scanned asphalt • jump surface',color:0x474c50,map:scan.map,normalMap:scan.normalMap,roughnessMap:scan.roughnessMap,roughness:.82,side:T.DoubleSide});
 asphalt.userData.roadMap=scan.map;
 const deck=mesh(receive?'Full-width black asphalt receiving deck':'Full-width black asphalt launch deck',positions,indices,asphalt,uv);
 tuneRoadSurface(deck,track,roadProbe,{startIndex:section.start,endIndex:section.end,stunt:true});
 // Rounded kerb blocks are built once from the route in createRoundedKerbs.
 // Retain the existing ramp's graphite housing and structural trim.
 const side=data(),trim=data(),ribs=data();
 for(const sign of [-1,1]){
  for(let i=section.start;i<section.end;i++){
   // Graphite housing with a steel top cap and individually spaced vertical
   // joint ribs. Supports descend to the actual underlying banked road.
   // V39: the slimmer rounded painted curb sits on the original full-width
   // support cap. Fill its newly exposed shoulder with graphite, not a hole.
   // The black driving deck and actual collision width remain unchanged.
   quad(side,point(i,sign*edge,.020),point(i+1,sign*edge,.020),point(i+1,sign*outer,.020),point(i,sign*outer,.020));
   quad(side,point(i,sign*outer,-.025,true),point(i+1,sign*outer,-.025,true),point(i+1,sign*outer,.020),point(i,sign*outer,.020));
   quad(trim,point(i,sign*(outer+.006),-.07),point(i+1,sign*(outer+.006),-.07),point(i+1,sign*(outer+.006),.022),point(i,sign*(outer+.006),.022));
   if(i>section.start+3&&i%3===0){const a=i-.05,b=i+.20;quad(ribs,point(a,sign*(outer+.014),.025,true),point(b,sign*(outer+.014),.025,true),point(b,sign*(outer+.014),-.075),point(a,sign*(outer+.014),-.075));}
  }
 }
 // Actual vertical end wall plus an inset bumper beam, not a luminous flat ramp.
 quad(side,point(lipAt,-outer,-.03,true),point(lipAt,outer,-.03,true),point(lipAt,outer,.02),point(lipAt,-outer,.02));
 const beam=data();quad(beam,point(lipAt,-outer,-.20),point(lipAt,outer,-.20),point(lipAt,outer,-.025),point(lipAt,-outer,-.025));
 finish('Graphite triangular deck supports',side,mat('Stunt ramp charcoal steel and concrete',0x242b2e,.89,.15));
 finish('Graphite support edge caps',trim,mat('Stunt ramp edge steel',0x43535a,.69,.34));
 finish('Steel support panel joints',ribs,mat('Stunt ramp support ribs',0x3e484a,.82,.20));
 finish('Lip supporting crossbeam',beam,mat('Stunt ramp crossbeam',0x51585a,.70,.25));
 // Clear white directional arrow (proper seven-point polygon) and wide
 // saturated hazard stripe along the launch edge. No hovering decal geometry.
 const arrow=[[-.42,.29],[.42,.29],[.42,.58],[1.05,.58],[0,.86],[-1.05,.58],[-.42,.58]];
 const arrowP=arrow.flatMap(([d,f])=>point(section.start+f*span,d,.045)),arrowI=T.ShapeUtils.triangulateShape(arrow.map(([x,y])=>new T.Vector2(x,y)),[]).flat();
 mesh('White forward arrow on the ramp',arrowP,arrowI,mat('White directional road paint',0xf9f5e6,.82));
 const lip=data();quad(lip,point(receive?lipAt+1:lipAt-1,-edge,.048),point(lipAt,-edge,.048),point(lipAt,edge,.048),point(receive?lipAt+1:lipAt-1,edge,.048));
 finish('Bright yellow launch edge',lip,mat('Safety yellow-orange launch edge paint',0xffb315,.62));
 }
 const landing=data();for(const i of [JUMP_LANDING.start,JUMP_LANDING.end])for(const sign of [-1,1])for(let k=0;k<3;k++){
  const a=i+k*1.3,b=a+.64,lat=sign*(edge-.80),outerLat=sign*(edge-.04);
  quad(landing,point(a,lat,.044),point(b,lat,.044),point(b+.35,outerLat,.044),point(a+.35,outerLat,.044));
 }
 finish('Landing area approach and exit chevrons',landing,mat('Landing area safety marks',0xfab628,.73));

}
function normalTexture(phase=0){
 const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d'),im=g.createImageData(256,256);
 for(let y=0;y<256;y++)for(let x=0;x<256;x++){let a=(y*256+x)*4;const n=waterNormalSample(x/256,y/256,phase);im.data[a]=Math.round(127.5*(n[0]+1));im.data[a+1]=Math.round(127.5*(n[1]+1));im.data[a+2]=Math.round(127.5*(n[2]+1));im.data[a+3]=255;}g.putImageData(im,0,0);let t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(8,8);return t;
}
function softTexture(){let c=document.createElement('canvas');c.width=c.height=64;let g=c.getContext('2d');let grad=g.createRadialGradient(32,32,1,32,32,31);grad.addColorStop(0,'rgba(255,255,255,1)');grad.addColorStop(.45,'rgba(255,255,255,.66)');grad.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=grad;g.fillRect(0,0,64,64);return new T.CanvasTexture(c);}
function configureWater(root,ocean,flowing,fallNormal){
 waterNormal=normalTexture();nature.flow(waterNormal,.024,'x');const fineWater=normalTexture(4.7);fineWater.repeat.set(13,17);nature.flow(fineWater,-.018,'y');
 // Real changing reflective normals, depth-tinted original ocean vertex colors.
 ocean.traverse(o=>{if(!o.isMesh)return;if(!o.geometry.attributes.color){const n=o.geometry.attributes.position.count;o.geometry.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(n*3).fill(1),3));}
  const m=createOceanMaterial(natureTime);o.material=m;o.renderOrder=1;o.castShadow=false;o.receiveShadow=false;waterObjects.push(m);
 });
 nature.flow(flowing,.53);if(fallNormal)nature.flow(fallNormal,.53);
 root.traverse(o=>{if(!o.isMesh)return;o.castShadow=false;o.receiveShadow=true;
  if(o.name.includes('waterfall')){const m=new T.MeshPhysicalMaterial({color:0xffffff,map:flowing,ior:1.333,roughness:.24,clearcoat:.56,clearcoatRoughness:.075,normalMap:fallNormal||fineWater,normalScale:new T.Vector2(.38,.44),transparent:true,opacity:.96,depthWrite:false,side:T.DoubleSide,envMapIntensity:.88});m.onBeforeCompile=s=>{s.uniforms.natureTime=natureTime;s.vertexShader='varying vec2 fallUV; uniform float natureTime;\n'+s.vertexShader;s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 fallUV=uv;float flowEdge=.63*sin(fallUV.x*29.0+fallUV.y*8.0-natureTime*5.3)+.37*sin(fallUV.x*57.0+fallUV.y*19.0-natureTime*7.7);transformed.z+=.065*flowEdge*sin(fallUV.x*3.14159);
`);s.fragmentShader='varying vec2 fallUV; uniform float natureTime;\n'+s.fragmentShader;s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 float edgeWarp=.018*sin(fallUV.y*31.0-natureTime*3.8)+.012*sin(fallUV.y*61.0-natureTime*5.2);
 float fringe=smoothstep(0.0,.055,fallUV.x+edgeWarp)*(1.0-smoothstep(.945,1.0,fallUV.x+edgeWarp));
 float turbulence=.5+.5*sin(fallUV.x*33.1+sin(fallUV.y*21.3-natureTime*6.2)*1.9)*sin(fallUV.y*48.3-natureTime*9.2+fallUV.x*19.8);
 float poolFoam=1.0-smoothstep(.02,.13,fallUV.y);
 diffuseColor.a=fringe*clamp(diffuseColor.a*(.82+.18*turbulence)+poolFoam*.08,.0,.95);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.92,.97,1.0),poolFoam*.20);
`);};m.customProgramCacheKey=()=> 'waterfall-bloodshot-sheet-v1';o.material=m;o.renderOrder=3;}
  else if(/froth|foam/i.test(o.name)){const m=new T.MeshBasicMaterial({color:0xe7f8ed,transparent:true,opacity:.63,side:T.DoubleSide,depthWrite:false});m.onBeforeCompile=s=>{s.uniforms.natureTime=natureTime;s.vertexShader='varying vec3 frothWorld;\n'+s.vertexShader;s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n frothWorld=(modelMatrix*vec4(position,1.0)).xyz;');s.fragmentShader='varying vec3 frothWorld;uniform float natureTime;\n'+s.fragmentShader;s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 float tendrils=sin(frothWorld.x*5.4+sin(frothWorld.z*3.6+natureTime)*2.0)*sin(frothWorld.z*6.7-frothWorld.x*2.2-natureTime*.8);
 float ripple=.5+.5*sin(frothWorld.x*12.1+frothWorld.z*9.7+natureTime*1.7);
 diffuseColor.a*=smoothstep(-.50,.62,tendrils+.24*ripple); `);};m.customProgramCacheKey=()=> 'coast-froth-v10';o.material=m;o.renderOrder=2;}
  else {const n=waterNormal.clone();n.repeat.set(4,12);nature.flow(n,.095);o.material=new T.MeshPhysicalMaterial({color:0x399c9d,normalMap:n,normalScale:new T.Vector2(.67,.67),roughness:.17,clearcoat:.91,clearcoatRoughness:.08,transparent:true,opacity:.76,depthWrite:false,side:T.DoubleSide,envMapIntensity:1.25});if(!o.geometry.attributes.uv){let ar=[],p=o.geometry.attributes.position;for(let i=0;i<p.count;i++)ar.push(p.getX(i)/8,p.getZ(i)/8);o.geometry.setAttribute('uv',new T.Float32BufferAttribute(ar,2));}o.renderOrder=2;}
 });
}
function waterfallFX(paths){
 const n=mobile?430:760,arr=new Float32Array(n*3),col=new Float32Array(n*3),opacities=new Float32Array(n),sizes=new Float32Array(n),g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(arr,3).setUsage(T.DynamicDrawUsage));g.setAttribute('color',new T.BufferAttribute(col,3).setUsage(T.DynamicDrawUsage));g.setAttribute('aOpacity',new T.BufferAttribute(opacities,1).setUsage(T.DynamicDrawUsage));g.setAttribute('aScale',new T.BufferAttribute(sizes,1).setUsage(T.DynamicDrawUsage));foamTex=softTexture();
 const m=new T.PointsMaterial({size:.25,map:foamTex,vertexColors:true,transparent:true,opacity:.76,depthWrite:false,blending:T.NormalBlending,sizeAttenuation:true});m.onBeforeCompile=s=>{s.vertexShader='attribute float aOpacity; attribute float aScale; varying float fallOpacity;\n'+s.vertexShader;s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n fallOpacity=aOpacity;').replace('gl_PointSize = size;','gl_PointSize = size*aScale;');s.fragmentShader='varying float fallOpacity;\n'+s.fragmentShader;s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n diffuseColor.a*=fallOpacity;');};m.customProgramCacheKey=()=> 'waterfall-spray-v2';let mesh=new T.Points(g,m);mesh.frustumCulled=false;mesh.renderOrder=5;scene.add(mesh);
 // Independent droplets advance along the actual waterfall paths. Impact trajectories spread under gravity.
 const seed=Array.from({length:n},(_,i)=>({phase:(i*.61803398875)%1,path:i%paths.length,side:Math.sin(i*2.39),a:i*2.39996,speed:.78+(i%9)*.075,mist:i%5===0}));
 const ripple=[];for(let i=0;i<6;i++){const p=paths[0].at(-1),r=new T.Mesh(new T.RingGeometry(.92,1,40),new T.MeshBasicMaterial({color:0xc8f6f7,transparent:true,depthWrite:false,opacity:.28,side:T.DoubleSide}));r.rotation.x=-Math.PI/2;r.position.set(p[0],Math.max(.86,p[1]+.10),p[2]+.25);scene.add(r);ripple.push(r);}
 return{update(t){
  for(let i=0;i<n;i++){const z=seed[i],p=paths[z.path],u=(z.phase+t*z.speed*.46)%1,flow=u<.73,L=p.length;
   let x,y,zz,alpha;
   if(flow){let k=u/.73*(L-1),a=p[Math.floor(k)],b=p[Math.min(L-1,Math.floor(k)+1)],f=k%1;x=lerp(a[0],b[0],f)+z.side*(z.path===0?1.9:.52);y=lerp(a[1],b[1],f)+.1;zz=lerp(a[2],b[2],f)+.17*Math.sin(t*6+i);alpha=.7;}
   else {let f=(u-.73)/.27,a=p[L-1],radius=f*(z.mist?2.7:3.5);x=a[0]+Math.cos(z.a)*radius;y=Math.max(.92,a[1]+.16+f*(z.mist?3.4:2.0)-4.2*f*f);zz=a[2]+Math.sin(z.a)*radius;alpha=(1-f)*.85;}
   arr.set([x,y,zz],3*i);col.set([.91,.96,1],i*3);opacities[i]=alpha*(z.mist?.24:.72);sizes[i]=z.mist&&!flow?3.3+u*2.1:flow?.62:1.15;
  }g.attributes.position.needsUpdate=true;g.attributes.color.needsUpdate=true;g.attributes.aOpacity.needsUpdate=true;g.attributes.aScale.needsUpdate=true;
  ripple.forEach((r,i)=>{let f=(t*.8+i/6)%1;r.scale.setScalar(.30+f*3.1);r.material.opacity=(1-f)*.23;});
 }};
}
async function build3D(routeReady){
 renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});renderCaps=readRenderCapabilities(renderer);bindRuntimeContext(canvas);renderer.setPixelRatio(renderLimits().start);renderer.setSize(viewBox.width,viewBox.height,false);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;renderer.shadowMap.enabled=!mobile;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false;
 scene=new T.Scene();scene.background=new T.Color(0x7dcfdc);camera=new T.PerspectiveCamera(CAMERA_FOV,viewAspect,.15,420);
 const sun=new T.DirectionalLight(0xffd6a0,3.25);sun.name='Sun';sun.position.set(-80,46,39);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-82,right:82,top:82,bottom:-82,near:1,far:220});sun.shadow.normalBias=.016;sun.shadow.bias=-.00009;sun.shadow.radius=2.6;const ambient=new T.HemisphereLight(0xb7d7ff,0x3f4a30,.79);ambient.name='Ambient sky';scene.add(sun,sun.target,ambient);shadowBands66=createShadowBands(scene,renderer,{mobile});
 // All independent assets start together, while the smaller route loads.
 const jobs={
  'hero-course-ao.glb':()=>glb('hero-course-erosion-v60.glb'),'hero-props-grounded.glb':()=>glb('hero-props-grounded.glb'),
  'hero-water.glb':()=>glb('hero-water.glb'),'hero-ocean-depth.glb':()=>glb('hero-ocean-depth.glb'),
  'hero-botanical.glb':()=>glb('hero-botanical.glb'),'hero-botanical-far.glb':()=>glb('hero-botanical-far.glb'),'hero-botanical-distant.glb':()=>glb('hero-botanical-distant.glb'),
  'gt3-high.glb':()=>glb('gt3-high.glb'),'gt3-far.glb':()=>glb('gt3-far.glb'),'gt3-medium.glb':()=>glb('gt3-medium.glb'),'gt3-distant.glb':()=>glb('gt3-distant.glb'),
  'crag-variants.glb':()=>glb('crag-variants.glb'),
  'meadow_2_2k.hdr':()=>loadWeatherEnvironments(new RGBELoader(),assets,f=>prog('meadow_2_2k.hdr',f)),
  meta:()=>jsonAsset(assets+'hero-scene.json'),land:()=>loadLandMaterials(renderer,chosenCircuit.id==='cascade'?null:chosenCircuit.biome,{mobile}),scan:()=>roadScan(undefined,renderer,mobile),roadProbe:()=>loadRoadProbe(),foliage:()=>loadFoliage(renderer),ocean:()=>preloadOceanData(),waterfall:()=>waterfallTexture(),fallNormal:()=>waterfallNormalTexture(),finish:()=>preloadCarFinish(),colorGrade:()=>preloadColorGrades()
 };
 if(chosenCircuit.id!=='cascade'){for(const name of cascadeOnly)delete jobs[name];jobs.scannedProps=()=>loadScannedPropKit(glb,chosenCircuit.biome);if(circuitLightFieldPath(chosenCircuit,mobile))jobs.bakedCircuitLighting=()=>preloadCircuitLighting(chosenCircuit,mobile);}
 if(circuitWaterBakePath(chosenCircuit))jobs.bakedCircuitWater=()=>preloadCircuitWater(chosenCircuit);
 jobs.racePbr=()=>loadRaceSurfaceFinishes(renderer,{includeWood:chosenCircuit.id==='cascade'});
 const [loaded]=await Promise.all([startAssetJobs(jobs,progress,{paint:paintLoading,onFailure:()=>T.DefaultLoadingManager.abort?.()}),routeReady]);startupAssetPhase=false;
 const {'hero-course-ao.glb':course,'hero-props-grounded.glb':props,'hero-water.glb':water,'hero-ocean-depth.glb':ocean,'hero-botanical.glb':treesHigh,'hero-botanical-far.glb':treesFar,'hero-botanical-distant.glb':treesDistant,'gt3-high.glb':high,'gt3-far.glb':far,'gt3-medium.glb':medium,'gt3-distant.glb':distant,'crag-variants.glb':crags,'meadow_2_2k.hdr':hdr,meta,land:landTextures,scan,roadProbe,foliage,waterfall,fallNormal}=loaded;
 loading(.87,'Assembling the circuit and car grid');await paintLoading();
 weatherEnvironments=hdr;environment=hdr.sun;applyWeatherEnvironment(scene,weather,weatherEnvironments,{biome:chosenCircuit.id==='cascade'?'cascade':chosenCircuit.biome,proceduralSky:chosenCircuit.id!=='cascade'});
 if(chosenCircuit.id==='cascade'){
 cutStuntGap(course);configureSceneMaterials(course);hideAuthoredKerbs(course);configureSceneMaterials(props);replaceRockGeometry(props,crags);for(const root of [course,props])root.traverse(o=>{if(o.isMesh)for(const m of materialArray(o.material)){if(m.name.includes('Hero terrain vertex color'))naturalMaterial(m,landTextures,true);if(m.name.includes('Weathered layered stone'))naturalMaterial(m,landTextures,false);}});batchRepeated(course);await paintLoading();batchRepeated(props);scene.add(course,props,ocean,water);
 cascadeWeatherSky=createProceduralCircuitSky(scene,weather,'cascade');cascadeWeatherSky.sky.visible=weather!=='sun';
 course.traverse(o=>{if(o.isMesh)for(const m of materialArray(o.material))if(m.name.includes('Scanned asphalt')){Object.assign(m,scan);m.userData.roadMap=scan.map;m.color.setScalar(1.38);m.roughness=.77;tuneRoadSurface(o,track,roadProbe);m.needsUpdate=true;}});
 createRamp(scan,roadProbe);kerbVisual=createRoundedKerbs(scene,track);loading(.88,'Building trackside scenery');await paintLoading();createTreeBatches(treesHigh,treesFar,treesDistant,meta,foliage);configureWater(water,ocean,waterfall,fallNormal);fallPaths=meta.waterfall_paths;audio.setWaterfall(fallPaths);particles=waterfallFX(fallPaths);
 }else{ customWorld=createCircuitWorld(scene,track,chosenCircuit,{scan,landTextures,roadProbe,foliage,treesHigh,treesFar,treesDistant,crags,mobile,scannedProps:loaded.scannedProps,bakedWater:loaded.bakedCircuitWater});loading(.88,'Building distant landscape');await paintLoading();circuitHorizon=createCircuitHorizon(scene,track,chosenCircuit,{terrain:customWorld.terrain,bounds:customWorld.bounds,landTextures,mobile});scene.background=null;kerbVisual=createRoundedKerbs(scene,track);fallPaths=customWorld.fallPaths||[];audio.setWaterfall(fallPaths); }
 loading(.89,'Preparing race cars');await paintLoading();garageGT3Root=high;carBatches={high:makeCarMesh(high,'high'),far:makeCarMesh(far,'far'),medium:makeCarMesh(medium,'medium'),distant:makeCarMesh(distant,'distant')};Object.values(carBatches).forEach(preventProxySelfShadow);ghostView=createGhostView(scene,carBatches.medium);try{await applyGarageSelection(garageConfig,{persist:false});}catch(e){console.warn('Saved car unavailable, retaining GT3',e);await applyGarageSelection({...garageConfig,model:'gt3',preset:'original'},{persist:false});}setVehicleWeather(weather);await paintLoading();
 const shadowMat=new T.MeshBasicMaterial({map:softTexture(),color:0x081316,transparent:true,opacity:.62,depthWrite:false,side:T.DoubleSide});shadows=new T.InstancedMesh(new T.PlaneGeometry(1,1),shadowMat,10);shadows.frustumCulled=false;scene.add(shadows);const tireMat=new T.MeshBasicMaterial({map:softTexture(),color:0x03080b,transparent:true,opacity:.83,depthWrite:false,side:T.DoubleSide});tireShadows=new T.InstancedMesh(new T.PlaneGeometry(1,1),tireMat,40);tireShadows.name='GT3 tyre contact anchors';tireShadows.count=0;tireShadows.frustumCulled=false;scene.add(tireShadows);
 const dressing=createTrackDressing(scene,track);applyRaceSceneFinishes(scene,loaded.racePbr,dressing.group);startLamps=dressing.lamps;startLamps.material=new T.MeshBasicMaterial({color:0xffffff});sceneLife=track.stuntGap?createSceneryLife(scene,track,natureTime,{mobile}):customWorld;circuitLife=createCircuitLife(scene,track,chosenCircuit,{mobile});createCircuitHazards(scene,track,chosenCircuit);nightLights=createNightLights(scene,track);liveFxRoot=new T.Group();liveFxRoot.name='Live race effects';scene.add(liveFxRoot);actionFx=createActionFX(liveFxRoot,{mobile});spectacle=makeSpectacle3D(scene);postFx=createPostFX(renderer,{mobile,gradeLuts:loaded.colorGrade});postFx.setStyle(visualStyle);headlights=createHeadlights(scene,10);headlights.installReceivers(scene);raceFx=createRaceEffects(liveFxRoot,track,softTexture(),{mobile});weatherFx=createWeatherParticles(scene,mobile);if(track.stuntGap){camera.position.set(29,112,145);camera.lookAt(0,8,0);}else{const b=track.bounds,d=Math.max(b.width,b.depth);camera.far=Math.max(420,d*2.4,circuitHorizon?.recommendedFar||0);camera.updateProjectionMatrix();camera.position.set(b.centerX+d*.20,d*.73,b.centerZ+d*.78);camera.lookAt(b.centerX,3,b.centerZ);}updateFrustum();const visitedTextures=new Set();scene.traverse(o=>{if(o.isMesh)for(const m of materialArray(o.material))for(const k of ['map','normalMap','roughnessMap','aoMap','metalnessMap','emissiveMap','clearcoatNormalMap']){const tex=m[k];if(tex&&!visitedTextures.has(tex)){visitedTextures.add(tex);mipmapped(tex);}}});syncTrees();customWorld?.update(0,camera);syncCars(0);bridgeVisibility=(track.stuntGap||track.crossings?.length)?createBridgeVisibility(scene,track):null;sceneryOcclusion=customWorld?createSceneryOcclusion(scene,track):null;cameraClearance=createCameraClearance(scene,track);addAtmosphere(scene);renderer.shadowMap.needsUpdate=true;configureGraphics(profile);configureWeather(weather);updateRoadWater(0,weather,race.cars[race.playerIndex],{track,moving:false});sizeGameRenderer(renderLimits().start);flushGameRendererSize();
 // Readiness is declared only after rendering the same pipeline as the race.
 // Direct circuit launches never need to upload the unused overview geometry.
 await warmRaceViews(qa?['overview']:launchIntent?['chase']:['chase','overview'],true,.90);

}
let ctx2;
async function bakeCornerProbe(){
 if(!qa||!renderer||!scene)throw new Error('QA mode required');
 const dim=256,rt=new T.WebGLCubeRenderTarget(dim,{type:T.UnsignedByteType,generateMipmaps:false,depthBuffer:true}),cc=new T.CubeCamera(.2,150,rt);
 const p=routePose(track,323,1.6);cc.position.set(p.x,p.y+.46,p.z);const hidden=[];
 for(const parts of Object.values(carBatches))for(const part of parts){hidden.push([part.batch,part.batch.visible]);part.batch.visible=false;}
 const old=renderer.toneMapping,background=scene.background;if(cascadeWeatherSky){hidden.push([cascadeWeatherSky.sky,cascadeWeatherSky.sky.visible]);cascadeWeatherSky.sky.visible=false;}scene.background=environment;renderer.toneMapping=T.NoToneMapping;cc.update(renderer,scene);renderer.toneMapping=old;scene.background=background;
 for(const [b,v] of hidden)b.visible=v;
 const out=[];for(let face=0;face<6;face++){const px=new Uint8Array(dim*dim*4);renderer.readRenderTargetPixels(rt,0,0,dim,dim,px,face);const c=document.createElement('canvas');c.width=c.height=dim;const g=c.getContext('2d'),im=g.createImageData(dim,dim);for(let y=0;y<dim;y++)im.data.set(px.subarray(y*dim*4,(y+1)*dim*4),y*dim*4);g.putImageData(im,0,0);out.push(c.toDataURL('image/png'));}rt.dispose();return{faces:out,position:[p.x,p.y+.46,p.z]};
}
function setupFallback(){if(!render3d&&ctx2)return;render3d=false;const oldRenderer=renderer;gpuGate.reset(oldRenderer?.getContext());gpuTimers.attach(null,true);renderer=null;try{composer?.dispose?.();postFx?.dispose?.();oldRenderer?.dispose?.();oldRenderer?.forceContextLoss?.();}catch{}composer=null;postFx=null;ctx2=canvas.getContext('2d'); // cannot use same canvas after failed WebGL context
 if(!ctx2){const replacement=document.createElement('canvas');replacement.id='fallback-game';replacement.setAttribute('aria-label','Drive Maniac gameplay');canvas.replaceWith(replacement);ctx2=replacement.getContext('2d');bindCameraCanvas(replacement);}
 if(!ctx2)throw Error('2D graphics unavailable');$('renderMode').textContent='2D compatibility mode';refreshTiltControls();}
function fallbackFrame(cars=race.cars,physicalRace=race,lookWeather=weather,dt=0){
 const c=ctx2.canvas;const rw=Math.round(viewBox.width*devicePixelRatio),rh=Math.round(viewBox.height*devicePixelRatio);if(c.width!==rw)c.width=rw;if(c.height!==rh)c.height=rh;const g=ctx2,W=c.width,H=c.height,scale=Math.min(W/(track.stuntGap?145:(track.bounds?.width||145)),H/(track.stuntGap?125:(track.bounds?.depth||125)))*(overview?1:2.3/distance),player=cars[physicalRace.playerIndex];
 const leadEnabled=!overview&&!qa&&!replay.active&&!tiltPreviewOpen(),fd=H/(2*Math.max(.001,scale)*Math.tan(CAMERA_FOV*Math.PI/360));
 const lead=lookAhead.update(track,player,{yaw:0,elevation:Math.PI/2},fd,W/H,fd,dt,{enabled:leadEnabled});
 const tx=overview?(track.stuntGap?0:track.bounds.centerX):player.x+lead.x,tz=overview?(track.stuntGap?0:track.bounds.centerZ):player.z+lead.z;
 const kick=(playing||replay.active)?hitShake(physicalRace,reducedMotion.matches):null;
 cameraCenter.set(tx,player.y+CAMERA_TARGET_HEIGHT,tz);const ox=W/2-tx*scale+(kick?.x||0)*H,oy=H/2-tz*scale+(kick?.y||0)*H;g.fillStyle=chosenCircuit.id==='cascade'?'#137e8b':lookWeather==='snow'?'#c4d4dc':lookWeather==='night'?'#132033':track.gravel?'#af814d':'#537b48';g.fillRect(0,0,W,H);g.lineJoin='round';g.lineCap='round';
 const stroke=(w,col)=>{g.lineWidth=w*scale;g.strokeStyle=col;g.beginPath();for(const [i,p] of track.samples.entries())inJumpGap(i,track)?null:(i&&!inJumpGap(i-1,track)?g.lineTo(ox+p.x*scale,oy+p.z*scale):g.moveTo(ox+p.x*scale,oy+p.z*scale));if(track.stuntGap===false)g.closePath();g.stroke();};stroke(track.width+2.6,'#4d5356');stroke(track.width+.6,'#f34b43');drawLayeredRoute(g,track,(x,z)=>[ox+x*scale,oy+z*scale],{width:Math.max(.5,(track.width-.2)*scale),outline:'#4d5356',road:lookWeather==='snow'?'#b0c2cc':'#30343a',dirt:lookWeather==='snow'?'#a9b9be':'#ad875d',bridge:lookWeather==='snow'?'#b0c2cc':'#474c55'});
 paintSpectacle2D(g,physicalRace,cars,ox,oy,scale,true);drawGhost2D(g,ghostPose,player,ox,oy,scale,physicalRace.time);
 for(const car of cars){if(!respawnVisible(physicalRace.cars[car.id],physicalRace.time))continue;g.save();g.translate(ox+car.x*scale,oy+car.z*scale);g.rotate(Math.PI-car.yaw);g.fillStyle='#111';g.fillRect(-1.0*scale,-1.9*scale,2*scale,3.8*scale);g.fillStyle='#'+colors[car.id===physicalRace.playerIndex?0:1+(car.id-(car.id>physicalRace.playerIndex?1:0))%9].toString(16).padStart(6,'0');g.fillRect(-.77*scale,-1.7*scale,1.54*scale,3.4*scale);if(car.id===physicalRace.playerIndex&&garageFallbackPaint)g.drawImage(garageFallbackPaint,-.77*scale,-1.7*scale,1.54*scale,3.4*scale);g.fillStyle='#b9dce8';g.fillRect(-.53*scale,-.45*scale,1.06*scale,.75*scale);g.restore();}
 paintSpectacle2D(g,physicalRace,cars,ox,oy,scale,false);
}
function setSceneAA(samples){if(!renderer||!postFx)return;const before=postFx.state.msaaSamples;postFx.setSamples(samples);const n=postFx.state.msaaSamples;if(n!==before)gpuTimers.invalidate();if(composer)for(const target of [composer.renderTarget1,composer.renderTarget2])if(target.samples!==n){target.dispose();target.samples=n;}}
function configureGraphics(value){profile=value;nature.setQuality(value);headlights?.setEconomy(profile==='low');adaptiveResolution.reset();gpuTimers.invalidate();if(!render3d||!renderer)return;const limits=renderLimits(profile);const ratio=limits.start;sizeGameRenderer(ratio);document.body.dataset.graphicsTier=effectiveTier(mobile,renderProfile(),renderCaps);const select=$('graphics');if(select)select.title=profile==='ultra'&&renderCaps.gpu!=='discrete'?'Ultra uses the safe adapter cap':'Graphics quality';renderer.shadowMap.enabled=profile==='high'||profile==='ultra'||(!mobile&&profile!=='low');const wasShadow66=shadowBands66?.active;shadowBands66?.setEnabled(!!renderer.shadowMap.enabled&&!mobile&&profile!=='low'&&shadowOptIn66);if(wasShadow66!==shadowBands66?.active){shadowCenter.set(Infinity,Infinity,Infinity);shadowRadius=0;}applyWorldLighting(scene,weather,renderer.shadowMap.enabled,chosenCircuit.id==='cascade'?'cascade':chosenCircuit.biome);postOn=profile!=='low';postFx?.setContactAO(!mobile&&postOn&&contactAOOptIn66);postFx?.setBloom(true);maxSceneSamples=supportedSceneSamples(renderer,sceneSampleBudget(viewBox.width,viewBox.height,limits.ceiling,mobile,renderProfile()));setSceneAA(maxSceneSamples);renderer.shadowMap.needsUpdate=true;}
function circuitGrip(w){return (w==='rain'?.76:w==='snow'?.52:1)*(track?.gravel?.82:1);}
function configureWeather(w){weather=w;timeTrial.weatherChanged(w);race.grip=circuitGrip(w);applyWeatherLook(w,race.cars);}
function applyWeatherLook(w,cars){nature.setWeather(w);setVehicleWeather(w);surfaceWeather.value=w==='rain'?1:w==='snow'?2:0;if(!render3d||!scene||!renderer)return;renderer.toneMappingExposure=(GRADES[w]||GRADES.sun).exposure;setAtmosphere(scene,w);applyWorldLighting(scene,w,renderer.shadowMap.enabled,chosenCircuit.id==='cascade'?'cascade':chosenCircuit.biome);kerbVisual?.setWeather(w);const s=scene.getObjectByName('Sun');s.color.set(w==='rain'?0xd3e4fb:w==='snow'?0xf1f4ff:w==='night'?0xa6c5ef:0xffd6a0);s.intensity=w==='night'?.46:w==='rain'?1.0:w==='snow'?1.6:3.25;shadowBands66?.invalidate();applyWeatherEnvironment(scene,w,weatherEnvironments,{biome:chosenCircuit.id==='cascade'?'cascade':chosenCircuit.biome,proceduralSky:!!circuitHorizon||!!cascadeWeatherSky&&w!=='sun'});circuitHorizon?.setWeather(w);if(cascadeWeatherSky){cascadeWeatherSky.sky.visible=w!=='sun';cascadeWeatherSky.setWeather(w);}
 scene.traverse(o=>{if(o.isMesh)for(const m of materialArray(o.material))if(m.name.includes('Scanned asphalt')){m.roughness=w==='rain'?.77:w==='snow'?.84:.78;m.envMapIntensity=w==='rain'?1.5:.75;m.map=m.userData.roadMap;m.color.setScalar(1.38);m.needsUpdate=true;}});weatherFx?.setWeather?.(w);headlights?.setNight(w==='night',cars);postFx?.setWeather(w);sceneLife?.setWeather(w);circuitLife?.setWeather(w);nightLights?.setNight(w==='night');for(const m of waterObjects)m.userData.setWeather?.(w);renderer.shadowMap.needsUpdate=true;}
// Only the active scene pipeline owns large HDR/MSAA targets. The final
// full-screen composite is already antialiased by the offscreen scene.
let activePipeline=null,activeOptical=false;
function selectRenderPipeline(tilt,optical=false){
 const next=tilt?'tilt':'scene';
 if(next!==activePipeline){
  if(tilt)postFx?.releaseSceneTarget?.();
  else if(composer){composer.renderTarget1.dispose();composer.renderTarget2.dispose();bokeh?._renderTargetDepth?.dispose();}
  activePipeline=next;
 }
 if(!optical&&activeOptical)bokeh?._renderTargetDepth?.dispose();activeOptical=optical;
}
function ensureTiltComposer(){
 if(composer||!renderer)return;
 composer=new EffectComposer(renderer);composer.renderTarget1.samples=postFx.state.msaaSamples;composer.renderTarget2.samples=postFx.state.msaaSamples;composer.addPass(new RenderPass(scene,camera));
 bokeh=new BokehPass(scene,camera,{focus:54,aperture:.00015,maxblur:.012});composer.addPass(bokeh);
 tiltPasses=[new ShaderPass(tiltShader),new ShaderPass(tiltShader)];
 tiltPasses.forEach((pass,i)=>{pass.uniforms.resolution.value=new T.Vector2();pass.uniforms.direction.value=new T.Vector2(i===0?1:0,i===1?1:0);pass.uniforms.focusCenter.value=new T.Vector2();composer.addPass(pass);});
 composer.addPass(postFx.createPass());resizeComposer();
}
function renderTilt(center){
 const s=replay.active&&replay.mode==='tilt'?{...tiltSettings,enabled:true,type:'linear',blur:Math.max(8,tiltSettings.blur)}:tiltSettings,active=s.enabled&&s.blur>0&&!(tiltPreviewOpen()&&tiltCompare);
 selectRenderPipeline(active,active&&s.type==='optical');
 if(!active){if(postOn&&postFx)postFx.render(scene,camera);else{renderer.setRenderTarget(null);renderer.render(scene,camera);}return;}
 ensureTiltComposer();const optical=s.type==='optical';bokeh.enabled=optical;
 if(optical){bokeh.uniforms.focus.value=camera.position.distanceTo(center);bokeh.uniforms.aperture.value=.00008*(s.blur/12)*(27/s.radius)*(25/s.feather);bokeh.uniforms.maxblur.value=.0012*s.blur;}
 tiltBufferSize.set(composer.readBuffer.width,composer.readBuffer.height);focusProjection.copy(center).project(camera);
 for(const pass of tiltPasses){pass.enabled=!optical;const u=pass.uniforms;u.resolution.value.copy(tiltBufferSize);u.focusCenter.value.set(clamp(focusProjection.x*.5,-.49,.49),clamp(focusProjection.y*.5,-.49,.49));u.strength.value=s.blur;u.radius.value=s.radius/200;u.feather.value=s.feather/100;u.angle.value=s.angle*Math.PI/180;u.offset.value=s.offset/100;u.radial.value=s.type==='radial'?1:0;}
 composer.render();
}
function copyTiltPreview(t,source){
 if(!tiltPreviewOpen()||t-tiltPreviewClock<100)return;
 tiltPreviewClock=t;const target=$('tiltPreview'),ctx=target.getContext('2d');
 const w=source.width,h=source.height;if(!w||!h)return;
 const tw=Math.min(1200,Math.max(640,Math.round(Math.min(w,h*16/9)))),th=Math.round(tw*9/16);if(target.width!==tw||target.height!==th){target.width=tw;target.height=th;}
 const sw=Math.min(w,h*16/9),sh=Math.min(h,w*9/16);ctx.drawImage(source,(w-sw)/2,(h-sh)/2,sw,sh,0,0,tw,th);
}

function launchSettings(){return {graphics:profile,battle:battleMode,timeTrial:timeTrialMode,cornerAssist:!!$('cornerAssist')?.checked,autoThrottle:!!$('autoThrottle')?.checked};}
function navigateToCircuit(url,name){fullscreenController?.prepareNavigation();saveTilt(tiltStorage,tiltSettings);haptics.stop();flushCameraPreference();audio.unlock();audio.pause();playing=false;joystick?.setEnabled(false);$('menu').hidden=true;loadPanel.hidden=false;loading(.04,'Preparing '+name);if(!fullscreenHost?.navigate(window,url))location.assign(url);}
function loadCupStage(stage){cupAdvance?.cancel();const u=championshipStageURL(stage,location.href);navigateToCircuit(circuitLaunchURL(u,stage.trackId,{...launchSettings(),championship:true}),getCircuit(stage.trackId).name);}
function exitCup(){cupAdvance?.cancel();fullscreenController?.prepareNavigation();const u=new URL(location.href);u.searchParams.delete('cup');u.searchParams.delete('round');if(!fullscreenHost?.navigate(window,u.href))location.assign(u.href);}
function openRaceReplay(){
 if(!replay.available||replay.active)return;
 haptics.stop();replayReturn={result:!$('result').hidden,menu:!$('menu').hidden,overview};openTilt(false);playing=false;joystick?.setEnabled(false);$('result').hidden=true;$('menu').hidden=true;$('countdown').hidden=true;overview=false;raceHud?.setVisible(false);
 if(replay.open()){
 replayCarWeather.reset();
 if(render3d&&scene){if(!replayFxRoot){replayFxRoot=new T.Group();replayFxRoot.name='Isolated replay effects';scene.add(replayFxRoot);replayRaceFx=createRaceEffects(replayFxRoot,track,softTexture(),{mobile});replayActionFx=createActionFX(replayFxRoot,{mobile});}liveFxRoot.visible=false;replayFxRoot.visible=true;replayRaceFx.reset();replayActionFx.clear();}
 replayUI?.sync();replayUI?.focus();replayWeather=null;audio.start(false);}

}
function closeRaceReplay(){
 if(!replay.active)return;carWeatherRenderPool=liveCarWeather;replay.close();replayUI?.sync();audio.pause();replayWeather=null;applyWeatherLook(weather,race.cars);if(replayFxRoot){replayFxRoot.visible=false;liveFxRoot.visible=true;replayRaceFx.reset();replayActionFx.clear();}presentation.reset();orbit.ready=false;previewLens.reset();lookAhead.reset();last=performance.now();overview=replayReturn?.overview??true;
 $('menu').hidden=!replayReturn?.menu;$('result').hidden=!replayReturn?.result;replayReturn=null;if(!$('result').hidden)resultNavigation.open();
}
function changeReplay(type){if(type==='seek'||type==='highlight'){replayCarWeather.reset();replayRaceFx?.reset();replayActionFx?.clear();}if(replay.playing)audio.start(false);else audio.pause();}
function fullscreen(){void fullscreenController?.toggle();}
// Renderer warm-up state is separate from playing and physics: no countdown,
// replay frames, race time or adaptive samples can be consumed while covered.
let bootReady=false,warmInProgress=false,startPending=false,lastWarmKey=null,lastWarmChasePose=null,warmDiagnostics=null;
// A context loss or driver stall must pause the existing race, not leave an
// invisible simulation running or produce an infinite error/RAF loop.
const gpuGate=new GpuFrameGate(),presentationClock=new FramePresentationClock(),gpuTimers=new GpuTimerQueries(),adaptiveResolution=new AdaptiveResolution();
const stabilityStats={hitches:0,renderSkips:0,simulationSteps:0,droppedSeconds:0,contextLosses:0,restores:0,errors:0,lastFault:null};
let runtimeFault=null,recoveryPanel=null,recoveryTimer=null,recovering=false,lastSceneDraw=-Infinity,visualDebt=0,visualRaceDebt=0;
function resetFrameClocks(t=performance.now()){last=t;acc=0;frameMs=16.7;visualDebt=visualRaceDebt=0;presentationClock.reset();gpuTimers.invalidate();adaptiveResolution.reset(t);lastSceneDraw=-Infinity;}
function clearRuntimeInputs(){haptics.stop();joystick?.clear();Object.keys(keys).forEach(k=>keys[k]=false);}
function saveFault(type,error){const data={type,course:chosenCircuit.id,message:String(error?.message||error||'').slice(0,160),raceTime:race?.time??0,draws:stats.calls,triangles:stats.triangles,time:Date.now()};stabilityStats.lastFault=data;try{sessionStorage.setItem('drive-maniac-last-runtime-fault',JSON.stringify(data));}catch{}}
function faultPanel(){
 if(recoveryPanel)return recoveryPanel;
 const panel=document.createElement('div');panel.id='graphicsRecovery';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','Graphics recovery');
 Object.assign(panel.style,{position:'fixed',inset:'0',zIndex:'10000',background:'rgba(7,18,30,.90)',display:'none',alignItems:'center',justifyContent:'center',padding:'20px',touchAction:'manipulation'});
 const card=document.createElement('section');Object.assign(card.style,{width:'min(460px,100%)',padding:'28px',background:'#102b40',border:'1px solid #41637b',borderRadius:'18px',boxShadow:'0 16px 60px #0009',textAlign:'center'});
 const h=document.createElement('h2');h.textContent='Graphics paused';h.style.margin='0 0 12px';
 const p=document.createElement('p');p.id='graphicsRecoveryText';p.style.lineHeight='1.45';p.setAttribute('role','status');
 const buttons=document.createElement('div');Object.assign(buttons.style,{display:'grid',gap:'10px',marginTop:'20px'});
 const add=(id,label,action)=>{const b=document.createElement('button');b.id=id;b.textContent=label;b.type='button';Object.assign(b.style,{padding:'12px',minHeight:'46px',cursor:'pointer',fontWeight:'700'});b.onclick=action;buttons.append(b);return b;};
 add('graphicsRetry','Restore 3D',()=>void restoreRuntime(false));
 add('graphicsFallback','Continue in compatibility mode',()=>activateCompatibility());
 add('graphicsReload','Reload circuit',()=>{fullscreenController?.prepareNavigation();location.reload();});
 card.append(h,p,buttons);panel.append(card);document.body.append(panel);recoveryPanel=panel;return panel;
}
function showFault(text,actions=true){
 const p=faultPanel(),b=$('graphicsRetry'),f=$('graphicsFallback'),r=$('graphicsReload');$('graphicsRecoveryText').textContent=text;p.hidden=false;p.style.display='flex';b.hidden=!actions||!render3d||renderer?.getContext()?.isContextLost?.();f.hidden=!actions||!render3d;r.hidden=!actions;
 const focus=!b.hidden?b:!f.hidden?f:!r.hidden?r:null;if(focus)focus.focus({preventScroll:true});
}
function hideFault(){if(recoveryPanel){recoveryPanel.hidden=true;recoveryPanel.style.display='none';}clearTimeout(recoveryTimer);recoveryTimer=null;}
function freezeRuntime(type,error){
 if(runtimeFault||!bootReady)return;
 stabilityStats.errors+=type==='frame'?1:0;stabilityStats.contextLosses+=type==='lost'?1:0;saveFault(type,error);
 runtimeFault=type;clearRuntimeInputs();resetFrameClocks();try{garageUI?.close();}catch{}
 try{if(replay.active&&replay.playing)replay.playing=false;if(playing)pause();else audio.pause();}catch{playing=false;try{audio.pause();}catch{}}
 document.body.dataset.graphicsState=type;
 if(type==='lost'){showFault('The graphics driver lost its context. Your race is paused and its progress is retained. Waiting to restore graphics…',false);recoveryTimer=setTimeout(()=>{if(runtimeFault==='lost')showFault('The graphics driver has not recovered. You can continue your race without 3D or reload the circuit.');},6000);}
 else if(type==='stalled')showFault('The graphics driver has stopped completing frames. Your race is paused and its progress is retained. Try restoring 3D, or use compatibility mode.');
 else{console.error('Drive Maniac frame stopped:',error);showFault('A frame could not be completed. The race is paused. Restore graphics or reload the circuit.');}
}
async function restoreRuntime(automatic){
 if(!runtimeFault||recovering||!render3d||renderer?.getContext()?.isContextLost?.())return;
 recovering=true;clearTimeout(recoveryTimer);showFault('Restoring the current 3D scene. Race progress is safe.',false);
 try{
  gpuGate.reset(renderer.getContext());gpuTimers.attach(renderer.getContext(),true);renderCaps=readRenderCapabilities(renderer);renderer.setRenderTarget(null);renderer.shadowMap.needsUpdate=true;lastWarmKey=null;
  // Let the renderer recreate its GL state before submitting a covered frame.
  await warmRaceViews([overview?'overview':'resume'],true,.90);
  stabilityStats.restores++;runtimeFault=null;document.body.dataset.graphicsState='ready';resetFrameClocks();hideFault();
 }catch(e){saveFault('restore',e);runtimeFault='restore';showFault('Restoring 3D did not complete. Continue without 3D or reload the circuit.');}
 finally{recovering=false;}
}
function activateCompatibility(){
 if(recovering)return;
 try{setupFallback();runtimeFault=null;document.body.dataset.graphicsState='compatibility';resetFrameClocks();hideFault();if(race&&!race.done&&!playing&&!replay.active&&!finishShow)$('menu').hidden=false;}
 catch(e){saveFault('compatibility',e);showFault('Compatibility graphics could not start. Reload the circuit.');}
}
function bindRuntimeContext(glCanvas){
 glCanvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(render3d&&bootReady&&!warmInProgress&&!startPending)freezeRuntime('lost','WebGL context lost');});
 glCanvas.addEventListener('webglcontextrestored',()=>{if(runtimeFault==='lost'&&render3d)void restoreRuntime(true);});
}

function graphicsWarmKey(){
 const ratio=sceneRenderRatio??renderer?.getPixelRatio?.()??1;
 const buffer=renderer?.domElement;const viewport=buffer?{width:buffer.width,height:buffer.height}:viewBox;
 return warmupKey({profile,weather,tilt:tiltSettings,viewport,ratio,racers:race?.cars.length});
}
function warmChasePoseKey(){const p=race?.cars?.[race.playerIndex],pose=p?preferredStartPose(p):null;return pose?JSON.stringify([pose.yaw,pose.elevation,pose.distance]):null;}
function setStartingCamera(){
 const c=race.cars[race.playerIndex],pose=preferredStartPose(c);
 yaw=pose.yaw;elev=pose.elevation;distance=pose.distance;acc=0;
 presentation.reset();orbit.reset(yaw,elev,distance);previewLens.reset();lookAhead.reset();cameraClearance?.reset();
 if(render3d&&camera){camera.fov=CAMERA_FOV;camera.updateProjectionMatrix();cameraCenter.set(pose.center.x,c.y+CAMERA_TARGET_HEIGHT,pose.center.z);cameraFocus.copy(cameraCenter);if(!qa){const lead=lookAhead.update(track,c,orbit,CHASE_DISTANCE*orbit.distance,viewAspect,startDistance(viewAspect),1,{enabled:true});cameraCenter.x+=lead.x;cameraCenter.z+=lead.z;}const pos=orbit.position(cameraCenter,CHASE_DISTANCE,cameraOffset);camera.position.set(pos.x,pos.y,pos.z);camera.lookAt(cameraCenter);cameraClearance?.update(camera,cameraCenter,c,1,true);camera.updateMatrixWorld();}
}
function prepareWarmView(mode){
 flushGameRendererSize();const player=race.cars[race.playerIndex];
 const view=mode==='overview'?new SmoothOrbit().reset(yaw,elev,distance,'overview'):mode==='chase'?(()=>{const p=preferredStartPose(player);return new SmoothOrbit().reset(p.yaw,p.elevation,p.distance);})():new SmoothOrbit().reset(yaw,elev,distance);
 const overviewMode=mode==='overview',base=overviewMode?(track.stuntGap?168:Math.max(180,track.bounds.width,track.bounds.depth)*1.3):CHASE_DISTANCE;
 if(overviewMode)cameraCenter.set(track.stuntGap?0:track.bounds.centerX,track.stuntGap?9:3,track.stuntGap?-2:track.bounds.centerZ);
 else cameraCenter.set(player.x,player.y+CAMERA_TARGET_HEIGHT,player.z);
 cameraFocus.copy(cameraCenter);
 if(!overviewMode&&!qa&&!tiltPreviewOpen()){
  if(mode==='chase')lookAhead.reset();
  const lead=lookAhead.update(track,player,view,base*view.distance,viewAspect,startDistance(viewAspect),1,{enabled:true});
  cameraCenter.x+=lead.x;cameraCenter.z+=lead.z;
 }else lookAhead.reset();
 const p=view.position(cameraCenter,base,cameraOffset);camera.position.set(p.x,p.y,p.z);camera.lookAt(cameraCenter);camera.fov=CAMERA_FOV;camera.updateProjectionMatrix();cameraClearance?.update(camera,cameraCenter,player,.1,!overviewMode);
 fitShadow(cameraCenter,base*view.distance);updateFrustum();renderCars=presentation.sample(race.cars,1);
 syncCars(0,renderCars,race);spectacle?.update(race,renderCars,camera);headlights?.update(renderCars,renderCars.length);bridgeVisibility?.update(camera,player,.1,!overviewMode);sceneryOcclusion?.update(camera,player,.1,!overviewMode);syncTrees();
 const t=performance.now()*.001;circuitHorizon?.update(t,camera);cascadeWeatherSky?.update(t);sceneLife?.update(t,camera);circuitLife?.update(t);weatherFx?.update(0,player,weather);updateStartLamps();postFx?.setSpeed(0);postFx?.setVehicles(projectVehicleFocus(camera,renderCars,()=>true,vehicleFocusRects));scene.updateMatrixWorld(true);
}
function warmRenderTarget(){
 const active=tiltSettings.enabled&&tiltSettings.blur>0;selectRenderPipeline(active,active&&tiltSettings.type==='optical');
 if(active){ensureTiltComposer();return composer.readBuffer;}
 return postOn&&postFx?postFx.prepareSceneTarget():null;
}
async function warmRaceViews(views,compile,base=.90){
 warmInProgress=true;
 const audioReady=bounded(()=>audio.prepare?.(),1700);let stageProgress=base;
 try{
  warmDiagnostics=await warmRenderer({renderer,scene,camera,views,compile,batchCompile:true,uploadTextures:compile,prepare:prepareWarmView,draw:()=>renderTilt(cameraFocus),target:warmRenderTarget,paint:paintLoading,
   onProgress:(label,i,n)=>{stageProgress=Math.max(stageProgress,Math.min(.99,base+(.99-base)*(i+.15)/Math.max(1,n)));loading(stageProgress,label);}});
  lastWarmKey=graphicsWarmKey();if(views.includes('chase'))lastWarmChasePose=warmChasePoseKey();await audioReady;
 }finally{warmInProgress=false;gpuGate.reset(renderer?.getContext());resetFrameClocks();}
}
async function start(prepared=false){
 if(!bootReady||!race||replay.active||playing||finishShow||startPending||warmInProgress||runtimeFault)return;
 startPending=true;
 try{
  if(garageUI?.visible)garageUI.close();openTilt(false);
  if(finishShown||race.done){if(cupStage){exitCup();return;}reset();}
  const freshRace=race.time===0;
  if(freshRace)setStartingCamera();
  // A menu may have changed weather, graphics, grid size or viewport after
  // initial readiness. Rewarm the real chase before exposing it. A direct
  // launch has already drawn this frame under the initial loading screen.
  if(render3d){
   flushGameRendererSize();const key=graphicsWarmKey(),needsCompile=key!==lastWarmKey;
   if(needsCompile||(freshRace&&!prepared&&(!warmDiagnostics?.views?.includes('chase')||lastWarmChasePose!==warmChasePoseKey()))){
    loadPanel.hidden=false;$('menu').hidden=true;$('countdown').hidden=true;
    try{await warmRaceViews([freshRace?'chase':'resume'],needsCompile,.90);}
    catch(error){console.error('Race graphics preparation failed:',error);setupFallback();}
    if(freshRace&&render3d)setStartingCamera();
   }
  }
  if(freshRace){await timeTrial.begin(race,weather,{allowGhost:!qa,lapGhost:timeTrialMode});replayRecording.reset();replayRecording.record(race,{weather,force:true,carWeather:liveCarWeather.values});raceHud?.reset();actionFx?.clear();}
  playing=true;overview=false;countdown=freshRace?3:0;finishShown=false;
  powers.clear();powers.mode(battleMode,true,cupStage,timeTrialMode);
  $('racers').disabled=true;$('difficulty').disabled=!!cupStage||timeTrialMode;joystick?.setEnabled(mobile);
  $('menu').hidden=true;$('result').hidden=true;$('countdown').textContent=freshRace?'3':'';$('countdown').hidden=countdown===0;
  lastBeep=0;audio.start(freshRace);raceHud?.setVisible(true);
  resetFrameClocks();loading(1,'Ready');loadPanel.hidden=true;
 }finally{startPending=false;}
}
function pause(){if(!race)return;$('photoOpen').hidden=!render3d||race.time<=0||race.done;$('restart').hidden=race.time<=0;ghostPose=null;ghostView?.update(null);$('sectorHud').hidden=true;haptics.stop();powers.clear();flushCameraPreference();replayRecording.record(race,{weather,force:true,carWeather:liveCarWeather.values});replayUI?.updateEntries();playing=false;joystick?.setEnabled(false);$('menu').hidden=false;$('start').textContent=race.time>0?resumeLabel():startLabel();powers.mode(battleMode,false,cupStage,timeTrialMode);$('modeSwitchNotice').hidden=!!cupStage||race.time<=0||race.done;if(timeTrialMode&&timeTrial.best)$('trialBestBadge').textContent='Best lap '+formatSplitTime(timeTrial.best.bestTime);audio.pause();raceHud?.setVisible(false);garageUI?.refreshLabel();}
function startLabel(){return battleMode?'Start battle':timeTrialMode?'Start time trial':'Start race';}
function resumeLabel(){return battleMode?'Resume battle':timeTrialMode?'Resume time trial':'Resume race';}
function reset(){if(photoSession)closePhoto();$('photoOpen').hidden=true;liveCarWeather.reset();replayCarWeather.reset();carWeatherRenderPool=liveCarWeather;$('restart').hidden=true;$('modeSwitchNotice').hidden=true;timeTrial.reset();ghostPose=null;ghostView?.update(null);$('sectorHud').hidden=true;$('trialResult').hidden=true;$('sectorResults').hidden=true;haptics.stop();powers.clear();powers.mode(battleMode,false,cupStage,timeTrialMode);flushCameraPreference();replayRecording.reset();replayUI?.updateEntries();presentation.reset();orbit.ready=false;previewLens.reset();lookAhead.reset();acc=0;$('racers').disabled=!!cupStage||timeTrialMode;$('difficulty').disabled=!!cupStage||timeTrialMode;raceFx?.reset();race=createRace(track,{count:racerCount,difficulty:opponentDifficulty,battle:battleMode});race.grip=circuitGrip(weather);playing=false;joystick?.setEnabled(false);countdown=0;finishShown=false;overview=true;$('result').hidden=true;$('menu').hidden=false;$('start').textContent=startLabel();$('countdown').hidden=true;audio.menu();raceHud?.reset();raceHud?.setVisible(false);actionFx?.clear();garageUI?.refreshLabel();}
function gamepadCamera(dt,g){
 if(!g){lastR3=false;return;}
 const r3=g.buttons[11]?.pressed;if(r3&&!lastR3)camMode^=1;lastR3=r3;
 const axis=i=>{const a=g.axes[i]||0;return Math.abs(a)<.12?0:Math.sign(a)*(Math.abs(a)-.12)/.88;};
 const ax=axis(2),ay=axis(3);
 if(camMode)distance=clamp(distance*Math.exp(ay*1.05*dt),.40,2.2);
 else{yaw=wrapCameraYaw(yaw+ax*1.56*dt);elev=clamp(elev+ay*.84*dt,.38,1.53);}
 if(ay||(!camMode&&ax))rememberCamera();
}
const wrapCameraYaw=a=>Math.atan2(Math.sin(a),Math.cos(a));
let drivePad=null;
function input(g=selectDrivingGamepad(navigator.getGamepads?.(),drivePad)){
 const {stick,keySteer,gas,brake,hb}=primaryDriveControls(g,keys,handbrakeInput(g));
 const autoThrottle=$('autoThrottle').checked;
 const direct=calibratedStick(stick,handlingCalibration.deadZone)||keySteer;
 // Gamepad/keyboard win when intentionally used. Otherwise mobile takes
 // directional input from the floating joystick, including a neutral brake.
 if(useDirectionalTouch({mobile,playing,direct,gas,brake,hb,autoThrottle,active:joystick?.active})){
  return {...directionalInput(joystick?.active?joystick.vector:{x:0,y:0},race.cars[race.playerIndex],render3d?(orbit.ready?orbit.yaw:yaw):0,render3d?(orbit.ready?orbit.elevation:elev):Math.PI/2,race.grip*hazardGrip(track,race.cars[race.playerIndex],race.time)*mixedDirtGrip(track,race.cars[race.playerIndex]),$('cornerAssist').checked?mobileCornerLimit(track,race.cars[race.playerIndex],race.grip*hazardGrip(track,race.cars[race.playerIndex],race.time)):Infinity,handlingCalibration),steeringSensitivity,handlingBalance};
 }
 const steer=conventionalSteer(direct,handlingCalibration.response);
 return{steer,steeringSensitivity,handlingBalance,throttle:Math.max(gas,autoThrottle&&playing&&brake<.05&&hb<.05?1:0),brake,handbrake:hb};
}
const resultNavigation=createResultActionNavigation(document);
const menuNavigation=createMenuNavigation(document,{onGesture:()=>audio.unlock()});
function menuControllerScope(){
 const show=id=>{const e=$(id);return e&&!e.hidden&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0?e:null;};
 if(show('loading')||finishShow||show('result'))return null;
 if(replay.active&&show('replayHud'))return {root:$('replayHud'),defaultSelector:'#replayPlay',onBack:closeRaceReplay};
 if(show('customTracksContainer'))return {root:$('customTracksContainer'),defaultSelector:'[data-library-back]',onBack:()=>$('customTracksContainer').querySelector('[data-library-back]')?.click()};
 if(show('editorContainer'))return {root:$('editorContainer'),defaultSelector:'[data-e="close"]',onBack:()=>$('editorContainer').querySelector('[data-e="close"]')?.click()};
 if(show('championshipContainer'))return {root:$('championshipContainer'),defaultSelector:'.cup-head button',onBack:()=>$('championshipContainer').querySelector('.cup-head button')?.click()};
 if(show('photoPanel'))return {root:$('photoPanel'),defaultSelector:'#photoCapture',onBack:closePhoto};
 if(!show('menu'))return null;
 if(show('garagePanel'))return {root:$('garagePanel'),defaultSelector:'#garageClose',onBack:()=>garageUI?.close()};
 if(show('tiltPanel'))return {root:$('tiltPanel'),defaultSelector:'#tiltClose',onBack:()=>$('tiltClose').click()};
 const advanced=show('advancedSettings');
 if(advanced?.dataset.open==='true'&&getComputedStyle(advanced).position==='fixed')return {root:advanced,defaultSelector:'#advancedClose',onBack:()=>$('advancedClose').click()};
 return {root:$('menu'),defaultSelector:race?.time>0?'#start':'#raceMode button[aria-pressed="true"]',onBack:()=>{if(race?.time>0&&!race.done)start();}};
}
let cupAdvance=null;
function updateCupAdvance(dt=0){
 const banner=$('cupAutoStatus');if(!cupAdvance?.pending){banner.hidden=true;return;}
 const visible=!$('result').hidden&&!document.hidden&&!replay.active;
 if(cupAdvance.tick(dt,visible)){banner.hidden=true;return;}
 banner.hidden=false;const message='Next race in '+cupAdvance.remaining+'s';if(banner.textContent!==message)banner.textContent=message;
}
function onFinish(){if(finishShown)return;ghostPose=null;ghostView?.update(null);$('sectorHud').hidden=true;renderSectorResults($('sectorResults'),timeTrial);
 const resultRace=race,note=$('trialResult');note.hidden=true;void timeTrial.finish(race,weather).then(saved=>{if(race!==resultRace||!saved)return;note.hidden=false;note.textContent=saved.saved?(saved.persistent?(timeTrialMode?'New best-lap ghost saved':'New personal-best ghost saved'):'Ghost best saved for this session')+' · '+formatSplitTime(saved.record.bestTime):(timeTrialMode?'Best lap ':'Ghost PB ')+formatSplitTime(saved.record.bestTime);}).catch(()=>{});
 haptics.stop();replayRecording.record(race,{weather,force:true,carWeather:liveCarWeather.values});replayUI?.updateEntries();finishShown=true;playing=false;joystick?.setEnabled(false);const c=race.cars[race.playerIndex];audio.finish(c.rank);actionFx?.celebrate(c);raceHud?.setVisible(false);powers.clear();
 finishShow=createFinishShow(race,reducedMotion.matches);skipArmed=false;
 $('finishShow').hidden=false;$('finishTitle').textContent=finishTitle(race);
 $('flagTime').textContent=chosenCircuit.name+' · '+formatResultTime(c.finishTime);
 $('skipFinish').focus({preventScroll:true});
 $('racers').disabled=!!cupStage||timeTrialMode;$('difficulty').disabled=!!cupStage||timeTrialMode;updateResultsRoster();
 cupAdvance?.cancel();cupAdvance=null;$('resultTitle').textContent=timeTrialMode?'Time trial finished':'Race finished';$('positionCaption').textContent='Your position';$('timeCaption').textContent='Race time';$('raceStandingsTitle').textContent='Classification';$('cupAutoStatus').hidden=true;let finalCup=null;
 if(cupStage){const cupResult=submitChampionshipResult(cupStage,race,weather);$('cupResult').hidden=false;
  if(cupResult.ok&&cupResult.completed){$('resultTitle').textContent='Cup complete';finalCup=cupResult;}
  if(cupResult.ok&&cupResult.nextStage)cupAdvance=createChampionshipAdvance(cupResult,loadCupStage);
  mountChampionshipResult({container:$('cupResult'),result:cupResult,onLoad:stage=>cupAdvance?cupAdvance.advance():loadCupStage(stage),onClose:exitCup});$('again').hidden=false;
 }else{$('cupResult').hidden=true;$('again').hidden=false;}
 const record=$('record');record.classList.remove('new-best');
 if(race.mixedDifficulty){record.textContent='Difficulty changed · no fixed-difficulty record';return;}
 try{const key='drive-maniac-best-'+(battleMode?'battle-':'')+recordLayoutKey(track)+racerCount+'-'+weather+'-'+opponentDifficulty,old=+localStorage.getItem(key)||Infinity;
  if(c.finishTime<old){localStorage.setItem(key,String(c.finishTime));record.textContent='New personal best';record.classList.add('new-best');}
  else record.textContent='Personal best '+formatResultTime(old);
 }catch{record.textContent='Race time recorded for this session';}
 if(finalCup){
  const driver=finalCup.standings.find(d=>d.id===0),winner=championshipWinner(finalCup);
  const model=raceResultModel(race,{courseName:cupStage.cupName,weather,difficulty:opponentDifficulty});
  renderRaceResults(document,{...model,course:cupStage.cupName,context:finalCup.session.results.length+' rounds · '+(winner.id===0?'You won':winner.name+' won')+' · '+winner.points+' pts',
   position:driver.rank+' / '+finalCup.standings.length,time:String(driver.points),winner:driver.rank===1,podium:['','gold','silver','bronze'][driver.rank]||null});
  $('positionCaption').textContent='Cup position';$('timeCaption').textContent='Total points';$('raceStandingsTitle').textContent='Final race';record.classList.remove('new-best');record.textContent='Last race: '+formatResultTime(c.finishTime);
 }
}
function showResults(){
 if(!finishShow)return;
 finishShow=null;$('finishShow').hidden=true;$('result').hidden=false;resultNavigation.open();updateCupAdvance();
}
function advanceCelebration(dt,g){
 if(!finishShow)return;
 const held=!!(g?.buttons[0]?.pressed||g?.buttons[1]?.pressed||g?.buttons[2]?.pressed);
 const before=finishShow.frame.celebration,done=finishShow.update(dt);
 const salvo=Math.floor(finishShow.frame.celebration/.49);
 if((!before||salvo!==Math.floor(before/.49))&&salvo<10)audio.firework(salvo);
 if(!held)skipArmed=true;
 if(done||(skipArmed&&held&&before>.45))showResults();
}
const formatTime=s=>{s=Number(s)||0;return Math.floor(s/60)+':'+(s%60).toFixed(1).padStart(4,'0');};
// Auto DRS state is owned by the bounded reversible controller.
let qaFrames=0;const qaLimit=Number(new URLSearchParams(location.search).get('frames'))||0;
function frame(t){
 if(warmInProgress||startPending||runtimeFault){if(runtimeFault&&!recovering&&recoveryPanel&&!document.hidden)menuNavigation.poll(firstGamepad(navigator.getGamepads?.()),Math.min(.1,(t-last)/1000),{root:recoveryPanel});last=t;requestAnimationFrame(frame);return;}
 if(!qaLimit||++qaFrames<qaLimit)requestAnimationFrame(frame);
 if(document.hidden&&!qa){last=t;acc=0;visualDebt=visualRaceDebt=0;return;}
 try{frameTick(t);}catch(e){if(qa)throw e;freezeRuntime('frame',e);}
}
function frameTick(t){
 const gl=renderer?.getContext();if(render3d&&(!qa||gpuPassDiagnostics))gpuTimers.poll(gl,t);const gpu=render3d&&!qa?gpuGate.ready(gl,t):'render';
 if(gpu==='lost'||gpu==='stalled'){freezeRuntime(gpu,gpu==='lost'?'WebGL context lost':'GPU command backlog');return;}
 // Menu/garage preview work is not gameplay. The menu background only
 // needs 30Hz; the full-width tilt sample is already copied at 10Hz.
 const garageOpen=garageUI?.visible,menuOnly=!playing&&!replay.active&&!finishShow&&!$('menu').hidden;
 const idleSkip=!qa&&(garageOpen||(tiltPreviewOpen()?t-tiltPreviewClock<100:menuOnly&&t-lastSceneDraw<32));
 const draw3d=render3d&&gpu==='render'&&!idleSkip;
 if(render3d&&!draw3d&&gpu==='skip')stabilityStats.renderSkips++;
 if(draw3d)flushGameRendererSize();
 let raw=Math.max(.001,(t-last)/1000),dt=Math.min(.10,raw);last=t;
 if(raw>.1)stabilityStats.hitches++;
 frameMs=render3d&&!qa?presentationClock.estimate(t):lerp(frameMs,raw*1000,.06);const pads=navigator.getGamepads?.(),primary=firstGamepad(pads),gamepad=playing?(drivePad=selectDrivingGamepad(pads,drivePad||primary)):primary;handlingCalibrationUI?.tick(gamepad,t);resultNavigation.poll(gamepad);const menuScope=menuControllerScope(),menuPad=menuNavigation.poll(gamepad,raw,menuScope);if(menuPad.startEdge){if(playing)pause();else if(menuScope?.root===$('menu')&&race?.time>0&&!race.done&&!menuNavigation.editing)start();}if(startPending||warmInProgress||runtimeFault)return;powers.pad(gamepad);advanceCelebration(dt,gamepad);updateCupAdvance(Math.min(raw,.25));if(!finishShow&&$('result').hidden&&!replay.active&&$('editorContainer').hidden&&$('championshipContainer').hidden&&$('customTracksContainer').hidden)gamepadCamera(dt,gamepad);let inp=input(gamepad);
 if(playing){let raceDt=dt;
  if(countdown>0){const held=Math.min(dt,countdown);raceDt-=held;liveCarWeather.update(race.cars,weather,held,carWeatherDirt);countdown=Math.max(0,countdown-dt);$('countdown').textContent=countdown>0?Math.ceil(countdown):'GO!';const beep=countdown>0?Math.ceil(countdown):-1;if(beep!==lastBeep){lastBeep=beep;audio.countdown(Math.max(0,beep));}if(countdown<=0)setTimeout(()=>{if(countdown<=0)$('countdown').hidden=true;},550);}
  if(countdown===0&&raceDt>0){const budget=consumeFixedSteps(acc,raceDt,DT,()=>{presentation.capture(race.cars);powers.take(inp);stepRace(race,inp,DT);timeTrial.record(race,weather);liveCarWeather.update(race.cars,weather,DT,carWeatherDirt);replayRecording.record(race,{weather,throttle:inp.throttle,carWeather:liveCarWeather.values});for(const e of race.events){haptics.event(e,race.playerIndex,t);audio.event(e,race.playerIndex,race.lapGoal,{cars:race.cars,right:camera?{x:camera.matrixWorld.elements[0],z:camera.matrixWorld.elements[2]}:null,weather,gravel:track.gravel,biome:track.biome,track,surface:(()=>{const c=race.cars[e.id??e.a??race.playerIndex],h=hazardCue(track,c,0);return h?.active?h.kind:undefined})()});actionFx?.event(e,race,weather);raceHud?.event(e,race);powers.event(e,race);}return race.cars[race.playerIndex].finished;},{uncapped:!!qa});acc=budget.remainder;stabilityStats.simulationSteps+=budget.steps;stabilityStats.droppedSeconds+=budget.dropped;if(budget.finished||race.cars[race.playerIndex].finished)onFinish();}
 }
 const replayTick=replay.active?replay.tick(dt):null,replayFrame=replayTick?.frame;
 const displayRace=replayFrame?{...race,...replayFrame}:finishShow?.frame??race,lookWeather=replayFrame?.weather||weather;
 if(replayFrame&&replayWeather!==lookWeather){replayWeather=lookWeather;applyWeatherLook(lookWeather,displayRace.cars);}
 const player=displayRace.cars[displayRace.playerIndex];
 renderCars=replayFrame||finishShow?displayRace.cars:presentation.sample(race.cars,playing&&countdown<=0&&!qa?acc/DT:1);
 const visualPlayer=renderCars[displayRace.playerIndex];visualPlayer.progress=player.progress;visualPlayer.lateral=player.lateral;visualPlayer.curbContact=player.curbContact;visualPlayer.slip=player.slip;
 const hazard=hazardCue(track,player);const hazardHud=$('hazardNotice');if(hazardHud){const dirt=track.surfaceSectors?.length&&isDirtContact(track,player)&&!player.air;hazardHud.hidden=!playing||countdown>0||(!hazard&&!dirt);hazardHud.textContent=hazard?(hazard.active?'LOW GRIP: ':'AHEAD: ')+hazard.label+' · '+hazard.side:dirt?surfaceLabel(track,player,weather).toUpperCase()+' · reduced grip':'';}
 powers.update(race,playing,countdown<=0);
 const racing=playing&&countdown<=0;
 ghostPose=racing&&!replay.active?timeTrial.ghost(Math.max(0,race.time-DT+acc),ghostScratch):null;
 haptics.tick(t,{active:racing&&!qa&&!replay.active&&!document.hidden&&document.hasFocus(),pad:gamepad,speed:Math.hypot(player.vx,player.vz),slip:player.slip,dirt:contactDirtBlend(track,player),weather,surface:hazard?.active?hazard.kind:undefined,grounded:!player.air,curb:player.curbContact,roughness:Math.min(1,Math.abs(player.heaveVelocity||0)*1.4)});
 const replayMoving=!!(replayFrame&&replay.playing&&replayTick.delta>0),revs=replayFrame?null:raceHud?.update(dt,race,{throttle:inp.throttle||0,brake:inp.brake||0,noReverse:inp.noReverse,countdown:playing?countdown:0,racing,ghost:ghostPose});
 const displayDt=replayFrame?replayTick.delta:dt,displayRaceFx=replayFrame?replayRaceFx:raceFx,displayActionFx=replayFrame?replayActionFx:actionFx;
 if(replayFrame){replayUI?.sync();for(const e of replayTick.events){if(['impact','jump','landing','jump-miss','hit','shot','pickup','boost','fire'].includes(e.kind)){audio.event(e,displayRace.playerIndex,displayRace.lapGoal,{cars:displayRace.cars,weather:lookWeather,gravel:track.gravel,biome:track.biome,track});displayActionFx?.event(e,displayRace,lookWeather);}}if(!replay.playing&&audio.state.active)audio.pause();}
 if(render3d){visualDebt=Math.min(.12,visualDebt+dt);visualRaceDebt=Math.min(.12,visualRaceDebt+displayDt);}
 if(draw3d){
 const visualDt=visualDebt||dt,visualDisplayDt=visualRaceDebt||displayDt;visualDebt=visualRaceDebt=0;
 updateRoadWater(visualDisplayDt,lookWeather,player,{track,replay:!!replayFrame,moving:racing||replayMoving,time:displayRace.time});
 carWeatherRenderPool=replayFrame?replayCarWeather:liveCarWeather;
 if(replayFrame){if(replayFrame.carWeather)replayCarWeather.values.set(replayFrame.carWeather);else replayCarWeather.update(displayRace.cars,lookWeather,visualDisplayDt,carWeatherDirt);}
 nature.update(t*.001);particles?.update(t*.001);displayRaceFx?.update(visualDisplayDt,displayRace.cars,lookWeather,racing||replayMoving);weatherFx?.update(visualDisplayDt,player,lookWeather);
 const mode=replayFrame?'follow':qa==='corner'?'corner':overview&&!tiltPreviewOpen()?'overview':'follow',baseDistance=mode==='corner'?65:mode==='overview'?(track.stuntGap?168:Math.max(180,track.bounds.width,track.bounds.depth)*1.3):CHASE_DISTANCE;
 const center=mode==='corner'?cameraCenter.set(38,8,-8):mode==='overview'?cameraCenter.set(track.stuntGap?0:track.bounds.centerX,track.stuntGap?9:3,track.stuntGap?-2:track.bounds.centerZ):cameraCenter.set(visualPlayer.x,visualPlayer.y+CAMERA_TARGET_HEIGHT,visualPlayer.z);
 let d,fov;
 if(finishShow){
  const shot=finishShow.shot(camera.aspect);
  camera.position.set(shot.x,shot.y,shot.z);camera.lookAt(center);
  cameraFocus.copy(center);d=camera.position.distanceTo(center);fov=shot.fov;
 }
 else if(replayFrame){lookAhead.reset();const shot=replay.camera(track,camera.aspect,visualDt);camera.position.set(shot.position.x,shot.position.y,shot.position.z);center.set(shot.target.x,shot.target.y,shot.target.z);camera.lookAt(center);d=camera.position.distanceTo(center);fov=shot.fov;}
 else{orbit.update(yaw,elev,distance,visualDt,mode,Boolean(qa));d=baseDistance*orbit.distance;
  cameraFocus.copy(center);
  const follow=mode==='follow'&&!qa&&!tiltPreviewOpen(),lead=lookAhead.update(track,visualPlayer,orbit,d,camera.aspect,startDistance(camera.aspect),visualDt,{enabled:follow});
  center.x+=lead.x;center.z+=lead.z;
  const cam=orbit.position(center,baseDistance,cameraOffset);camera.position.set(cam.x,cam.y,cam.z);camera.lookAt(center);
  fov=follow&&racing?previewLens.update(previewFov(track,visualPlayer,orbit,d,camera.aspect,startDistance(camera.aspect),lead),visualDt):previewLens.reset();
 }
 if(Math.abs(camera.fov-fov)>1e-6){camera.fov=fov;camera.updateProjectionMatrix();}
 if(racing||replayMoving){
  const kick=hitShake(displayRace,reducedMotion.matches);
  if(kick){camera.translateX(kick.x*d);camera.translateY(kick.y*d);camera.rotateZ(kick.roll);}
 }
 if(!finishShow&&mode==='follow'){cameraClearance?.update(camera,center,visualPlayer,visualDt,true);d=camera.position.distanceTo(center);}else cameraClearance?.reset();
 fitShadow(center,d);updateFrustum();syncCars(replayFrame?0:racing||finishShow?visualDt:0,renderCars,displayRace);ghostView?.update(ghostPose,visualPlayer,race.time);
 spectacle?.update(displayRace,renderCars,camera);headlights?.update(renderCars.filter(c=>respawnVisible(displayRace.cars[c.id],displayRace.time)),renderCars.length);bridgeVisibility?.update(camera,visualPlayer,visualDt,mode==='follow');sceneryOcclusion?.update(camera,visualPlayer,visualDt,mode==='follow');
 detailClock+=visualDt;if(detailClock>.24){detailClock=0;syncTrees();}shadowClock+=visualDt;if(shadowClock>2.5){shadowClock=0;if(renderer.shadowMap.enabled)renderer.shadowMap.needsUpdate=true;}
 circuitHorizon?.update(t*.001,camera);cascadeWeatherSky?.update(t*.001);sceneLife?.update(t*.001,camera);circuitLife?.update(t*.001);displayActionFx?.update(replayFrame?visualDisplayDt:playing||finishShown?visualDt:0,{camera,height:sceneRenderHeight(),player:visualPlayer,halfWidth:track.width*.5,weather:lookWeather,racing:racing||replayMoving,revs:playing?revs:null});
 updateStartLamps();postFx?.setSpeed((racing||replayMoving)&&!tiltPreviewOpen()?Math.hypot(player.vx,player.vz):0);
 postFx?.setVehicles(projectVehicleFocus(camera,renderCars,c=>respawnVisible(displayRace.cars[c.id],displayRace.time),vehicleFocusRects));
 renderer.info.autoReset=false;renderer.info.reset();
 const renderWork=()=>renderTilt(replayFrame?center:cameraFocus);
 // Total-frame GPU intervals on live draws. Explicit per-pass diagnostics
 // sample sparse direct-post frames instead of illegally nesting queries.
 const timeGpu=(!qa||gpuPassDiagnostics)&&(playing||gpuPassDiagnostics),passFrame=timeGpu&&gpuPassDiagnostics&&postOn&&postFx&&!replayFrame&&!tiltSettings.enabled&&++gpuTimedFrames%12===0;
 if(passFrame){postFx.setGpuProfiler?.((label,work)=>gpuTimers.measure(label,t,work));try{renderWork();}finally{postFx.setGpuProfiler?.(null);}}
 else if(timeGpu)gpuTimers.measure('frame',t,renderWork);else renderWork();
 finishPhotoFrame(renderer.domElement);copyTiltPreview(t,renderer.domElement);if(!qa)gpuGate.submit(gl,t);lastSceneDraw=t;frameMs=qa?frameMs:presentationClock.presented(t);stats.triangles=renderer.info.render.triangles;stats.calls=renderer.info.render.calls;stats.ms=frameMs;stats.fps=1000/frameMs;if(qa&&qaSamples.length<120)qaSamples.push({dt:raw*1000,triangles:stats.triangles,calls:stats.calls});
 }else if(!render3d){fallbackFrame(renderCars,displayRace,lookWeather,dt);copyTiltPreview(t,ctx2.canvas);}
 const right=camera?.matrixWorld.elements,replayInput=replayFrame?{throttle:replayFrame.throttle,steer:player.steer,brake:0,handbrake:0}:inp;
 audio.update(player,replayInput,lookWeather,{dt:displayDt||dt,cars:displayRace.cars,playerIndex:displayRace.playerIndex,right:right?{x:right[0],z:right[2]}:null,countdown:playing?countdown:0,halfWidth:track.width*.5,gravel:track.gravel,surface:hazard?.active?hazard.kind:undefined,biome:track.biome,track});if(qaLimit&&qaFrames>=qaLimit)document.body.dataset.qaDone='true';

 hudClock+=raw;if(hudClock>.25){hudClock=0;updateSectorHud($('sectorHud'),timeTrial,race.time,racing&&!replay.active);$('lap').textContent=Math.min(5,player.lap+1)+'/5';$('pos').textContent=player.rank||1;$('posTotal').textContent='/'+race.cars.length;$('speed').textContent=Math.round(Math.hypot(player.vx,player.vz)*3.6);$('time').textContent=formatTime(finishShow?race.time:displayRace.time);$('fps').textContent=Math.round(1000/frameMs)+' FPS · '+(render3d?Math.round((tiltPreviewOpen()?960:viewBox.width)*(sceneRenderRatio??1))+'×'+sceneRenderHeight()+' → '+renderer.domElement.width+'×'+renderer.domElement.height+' · '+frameMs.toFixed(1)+'ms · '+Math.round(stats.triangles/1000)+'k tris · '+stats.calls+' draws':'2D');
  if(render3d&&profile==='auto'&&!qa){
   const limits=renderLimits(),ratio=sceneRenderRatio??renderer.getPixelRatio();
   const decision=adaptiveResolution.observe({t,active:racing&&!replay.active&&!finishShow&&!tiltPreviewOpen()&&!garageOpen,ratio,limits,frameMs,gpu:gpuTimers.recent('frame',t),samples:postFx?.state.msaaSamples??0,bloom:postFx?.state.bloom??false,maxSamples:maxSceneSamples});
   if(decision.action==='resize')sizeGameRenderer(decision.ratio);
   else if(decision.action==='aa2')setSceneAA(2);
   else if(decision.action==='aaRestore')setSceneAA(maxSceneSamples);
   else if(decision.action==='bloomOff'){postFx?.setBloom(false);gpuTimers.invalidate();if(mobile)headlights?.setEconomy(true);}
   else if(decision.action==='bloomOn'){postFx?.setBloom(true);gpuTimers.invalidate();if(mobile)headlights?.setEconomy(false);}
  }
 }
}
function updateStartLamps(){
 if(!startLamps)return;const state=playing&&countdown>0?'r'+Math.min(5,Math.floor((3-countdown)/.6)+1):race.time>0&&race.time<4?'go':'idle';
 if(state===lampState)return;lampState=state;const c=new T.Color();
 for(let i=0;i<5;i++){if(state==='go')c.setRGB(.2,6,.7);else if(state!=='idle'&&i<Number(state[1]))c.setRGB(7,.15,.08);else c.setRGB(.09,.02,.02);startLamps.setColorAt(i,c);}
 startLamps.instanceColor.needsUpdate=true;
}
function drawCoursePreview(route,spec){
 const mapCanvas=$('courseMap'),g=mapCanvas.getContext('2d'),map=mapTransform(route.samples,150,10);
 if(g){g.clearRect(0,0,150,150);drawLayeredRoute(g,route,map,{width:5,road:'#c3f0dd',center:true});
 const dot=(i,c,r)=>{const p=route.samples[i%route.n];if(!p)return;const at=map(p.x,p.z);g.fillStyle=c;g.beginPath();g.arc(at[0],at[1],r,0,Math.PI*2);g.fill();};dot(START_LINE,'#ff4039',5);for(const stunt of route.stunts||[])dot(stunt.lip,'#ffdc49',4);if(route.stuntGap)dot(RAMP.end,'#ffdc49',4);for(const hazard of route.hazards||[])dot(Math.round((hazard.start+hazard.end)/2),'#f19e39',3);}
 $('courseName').textContent=spec.name;const rampCount=route.stuntGap?1:(route.stunts?.length||0);$('courseDescription').textContent=Math.round(route.length)+' m / lap'+(rampCount?' · '+rampCount+' jump'+(rampCount>1?'s':''):'')+(route.crossings?.length?' · '+route.crossings.length+' flyover'+(route.crossings.length>1?'s':''):'')+(route.surfaceSectors?.length?' · mixed dirt / asphalt':route.gravel?' · dirt / gravel':'');$('courseMap').setAttribute('aria-label',spec.name+' circuit: red starting point, yellow jump markers, blue elevated crossings and tan dirt');
}
function updateResultsRoster(){
 if(!race)return;
 renderRaceResults(document,raceResultModel(race,{courseName:chosenCircuit.name,weather,difficulty:opponentDifficulty}));
}
function clearPhotoResult(){
 if(photoDownloadURL)URL.revokeObjectURL(photoDownloadURL);photoDownloadURL=null;photoResult=null;
 $('photoDownload').hidden=true;$('photoShare').hidden=true;
}
function openPhoto(){
 if(photoSession||playing||replay.active||!render3d||!race||race.time<=0||race.done||runtimeFault)return;
 flushCameraPreference();photoSession={yaw,elev,distance,overview,camMode};photoGeneration++;photoPending=false;clearPhotoResult();overview=false;
 $('menu').hidden=true;$('photoPanel').hidden=false;document.body.dataset.photo='true';$('photoFrame').dataset.crop=$('photoAspect').value;
 $('photoStatus').textContent='Drag to orbit · scroll/pinch to zoom';$('photoCapture').disabled=false;$('photoCapture').focus({preventScroll:true});
}
function closePhoto(){
 if(!photoSession)return;const saved=photoSession;photoSession=null;photoPending=false;photoGeneration++;clearPhotoResult();
 ({yaw,elev,distance,overview,camMode}=saved);orbit.ready=false;lookAhead.reset();previewLens.reset();
 delete document.body.dataset.photo;$('photoPanel').hidden=true;$('menu').hidden=false;clearRuntimeInputs();$('photoOpen').focus({preventScroll:true});
}
function requestPhoto(){
 if(!photoSession||photoPending||$('photoCapture').disabled)return;photoPending=true;clearPhotoResult();$('photoCapture').disabled=true;$('photoStatus').textContent='Capturing…';
}
function finishPhotoFrame(source){
 if(!photoPending||!photoSession)return;photoPending=false;const token=photoGeneration,aspect=$('photoAspect').value;
 captureScene(document,source,aspect).then(result=>{
  if(token!==photoGeneration||!photoSession)return;
  photoResult={...result,name:photoFileName(chosenCircuit.name)};
  photoDownloadURL=URL.createObjectURL(result.blob);const dl=$('photoDownload');dl.href=photoDownloadURL;dl.download=photoResult.name;dl.hidden=false;
  try{$('photoShare').hidden=!navigator.canShare||!navigator.canShare({files:[new File([result.blob],photoResult.name,{type:'image/png'})]});}catch{$('photoShare').hidden=true;}
  $('photoStatus').textContent=result.width+' × '+result.height+' · PNG ready';$('photoCapture').disabled=false;
 }).catch(()=>{if(token!==photoGeneration||!photoSession)return;$('photoStatus').textContent='Capture unavailable. Try again.';$('photoCapture').disabled=false;});
}
function bindCameraCanvas(target){
 target.addEventListener('wheel',e=>{distance=clamp(distance+e.deltaY*.001,.40,2.2);rememberCamera();e.preventDefault();},{passive:false});target.addEventListener('pointerdown',e=>{fingers.set(e.pointerId,[e.clientX,e.clientY]);target.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY];});target.addEventListener('pointermove',e=>{if(!fingers.has(e.pointerId))return;fingers.set(e.pointerId,[e.clientX,e.clientY]);if(fingers.size===2){let [a,b]=fingers.values(),d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch){distance=clamp(distance*pinch/d,.40,2.2);rememberCamera();}pinch=d;}else if(drag){yaw+=(e.clientX-drag[0])*.005;elev=clamp(elev+(e.clientY-drag[1])*.004,.38,1.53);drag=[e.clientX,e.clientY];rememberCamera();}});for(const n of ['pointerup','pointercancel'])target.addEventListener(n,e=>{fingers.delete(e.pointerId);drag=null;pinch=0;});
}
function setupControls(){
 garageUI=mountGarage({document,models:garageModels,getConfig:()=>garageConfig,onApply:applyGarageSelection,onPreview:previewGarage,canEdit:canEditGarage});garageUI.refreshLabel();
 raceHud=createRaceHud(document,track,colors);replayUI=mountReplayControls(document,replay,{onOpen:openRaceReplay,onClose:closeRaceReplay,onChange:changeReplay,can3d:()=>render3d});drawCoursePreview(track,chosenCircuit);$('courseHud').textContent=chosenCircuit.name.toUpperCase();
 const advanced=$('advancedSettings'),advancedOpen=$('advancedOpen');
 const openAdvanced=visible=>{advanced.dataset.open=String(visible);for(const e of document.querySelectorAll('#menu .menu-top,#menu #raceMode,#menu .menu-intro,#menu .menu-settings,#menu .menu-footer'))e.inert=visible;advancedOpen.setAttribute('aria-expanded',String(visible));if(visible)$('advancedClose').focus({preventScroll:true});else advancedOpen.focus({preventScroll:true});};
 advancedOpen.onclick=()=>openAdvanced(true);$('advancedClose').onclick=()=>openAdvanced(false);
 mountCodecSettings(document,{mobile,renderer,storage:tiltStorage,onReload:value=>{const u=new URL(location.href);u.searchParams.set('gpuAssets',value);navigateToCircuit(u.href,chosenCircuit.name);}});
 const list=$('circuit');let pendingCircuit=null,pendingWeather=null,previewSeq=0;const previewCache=new Map([[chosenCircuit.id,track]]);
 const syncStartLabel=()=>{$('start').textContent=pendingCircuit?(battleMode?'Load battle':timeTrialMode?'Load time trial':'Load circuit'):race.time>0&&!race.done?resumeLabel():startLabel();};
 let bestBadgeSeq=0;
 async function refreshTrialBest(){
  const badge=$('trialBestBadge'),seq=++bestBadgeSeq;badge.hidden=!timeTrialMode;
  if(!timeTrialMode)return;
  const route=previewCache.get(pendingCircuit||chosenCircuit.id);
  if(!route){badge.textContent='Best lap ghost';return;}
  badge.textContent='Checking best lap…';
  try{const best=await timeTrial.bestLapFor(route,pendingWeather||weather);if(seq===bestBadgeSeq&&timeTrialMode)badge.textContent=best?'Best lap '+formatSplitTime(best.bestTime):'Best lap ghost · first run';}
  catch{if(seq===bestBadgeSeq)badge.textContent='Best lap ghost';}
 }
 function syncModeOptions(){
  $('raceSetupTitle').textContent=timeTrialMode?'Time trial setup':battleMode?'Battle setup':'Race setup';
  $('racerOption').hidden=timeTrialMode;$('difficultyOption').hidden=timeTrialMode;
  $('racers').disabled=!!cupStage||timeTrialMode||(race.time>0&&!race.done);
  $('difficulty').disabled=!!cupStage||timeTrialMode;
  $('racers').value=String(racerCount);
  $('racerBadge').textContent=timeTrialMode?'Solo · PB ghost':racerCount+' racers';
  $('posTotal').textContent='/'+racerCount;
  void refreshTrialBest();
 }
 const refreshCircuitList=()=>{list.replaceChildren(...CIRCUITS.map(t=>new Option(t.name,t.id)),...listPlayableCustomCircuits().map(t=>new Option('Custom · '+t.name,t.id)));list.value=chosenCircuit.id;pendingCircuit=null;pendingWeather=null;$('weather').value=weather;drawCoursePreview(track,chosenCircuit);syncStartLabel();void refreshTrialBest();};
 refreshCircuitList();$('weather').value=weather;
 const loadCircuit=id=>{const spec=isCustomCircuitId(id)?readCustomCircuit(id):getCircuit(id);if(!spec)return;navigateToCircuit(circuitLaunchURL(location.href,id,{...launchSettings(),weather:id===pendingCircuit?pendingWeather:spec.weather}),spec.name);};

 let championship=null;const cup=$('championshipContainer');
 $('championshipButton').onclick=()=>{championship??=mountChampionship({container:cup,onLoad:loadCupStage,onClose:()=>{cup.hidden=true;$('championshipButton').setAttribute('aria-pressed',String(!!cupStage));$('championshipButton').focus({preventScroll:true});}});cup.hidden=false;$('championshipButton').setAttribute('aria-pressed','true');championship.show?.();};
 if(cupStage){$('cupBadge').hidden=false;$('cupBadge').textContent=cupStage.cupName+' · Round '+(Number(cupStage.round)+1)+' / '+cupStage.totalRounds;list.disabled=true;$('trackEditor').disabled=true;$('difficulty').disabled=true;$('weather').disabled=true;$('racers').disabled=true;}
 $('exitCup').hidden=!cupStage;$('exitCup').onclick=exitCup;
 list.onchange=async()=>{const id=list.value,seq=++previewSeq,spec=isCustomCircuitId(id)?readCustomCircuit(id):getCircuit(id);if(!spec)return;
  pendingCircuit=id===chosenCircuit.id?null:id;pendingWeather=pendingCircuit?spec.weather:null;$('weather').value=pendingWeather||weather;syncStartLabel();$('courseName').textContent=spec.name;$('courseDescription').textContent='Preparing route map…';
  try{let route=isCustomCircuitId(id)?null:previewCache.get(id);if(!route){route=id==='cascade'?await jsonAsset('./assets/hero/hero-route.json').then(d=>{const t=prepareHeroRoute(d);t.stuntGap=true;t.id='cascade';return t;}):makeCircuitRoute(spec);route.surfaceSectors=planCircuitSurfaces(route,spec);route.hazards=planCircuitHazards(route,spec);previewCache.set(id,route);}
  if(seq===previewSeq){drawCoursePreview(route,spec);void refreshTrialBest();}}
  catch(error){if(seq===previewSeq)$('courseDescription').textContent='Could not preview this layout. Choose another circuit.';}
 };
 const editorContainer=$('editorContainer'),libraryContainer=$('customTracksContainer');let editor,library;
 const syncLibraryExit=()=>{
  $('trackEditor').setAttribute('aria-pressed','false');refreshCircuitList();
  if(isCustomCircuitId(chosenCircuit.id)&&!readCustomCircuit(chosenCircuit.id)){list.value='cascade';void list.onchange();}
  $('trackEditor').focus({preventScroll:true});
 };
 const showEditor=id=>{
  if(!editor)editor=mountCircuitEditor({container:editorContainer,onPlay:loadCircuit,onClose:()=>{editorContainer.hidden=true;library.show();},initialId:id||undefined});
  editor.show(id);
 };
 $('trackEditor').onclick=()=>{library??=mountCustomTrackLibrary({container:libraryContainer,onEdit:showEditor,onPlay:loadCircuit,onClose:syncLibraryExit,onChange:id=>{previewCache.delete(id);refreshCircuitList();}});$('trackEditor').setAttribute('aria-pressed','true');library.show();};

 if(launchIntent){$('autoThrottle').checked=launchIntent.autoThrottle;$('cornerAssist').checked=launchIntent.cornerAssist;}else if(mobile)$('autoThrottle').checked=false;
 $('difficulty').value=opponentDifficulty;$('difficulty').disabled=false;$('difficulty').onchange=()=>{const value=$('difficulty').value;if(!setRaceDifficulty(race,value))return;opponentDifficulty=value;try{localStorage.setItem('drive-maniac-opponent-difficulty-v13',value);}catch{}};
 powers.mode(battleMode,false,cupStage,timeTrialMode);
 function chooseMode(value){
  if(cupStage||playing||replay.active||value===(timeTrialMode?'trial':battleMode?'battle':'race'))return;
  if(!timeTrialMode)normalRacerCount=Math.max(2,racerCount);
  battleMode=value==='battle';timeTrialMode=value==='trial';
  racerCount=timeTrialMode?1:normalRacerCount;
  try{localStorage.setItem('drive-maniac-mode-v54',value);if(!timeTrialMode)localStorage.setItem('drive-maniac-racer-count',String(racerCount));}catch{}
  // The paused-race warning is visible before switching; selecting another
  // mode intentionally starts a fresh setup, not an in-progress rule change.
  reset();syncModeOptions();syncStartLabel();
 }
 $('classicMode').onclick=()=>chooseMode('race');
 $('battleMode').onclick=()=>chooseMode('battle');
 $('timeTrialMode').onclick=()=>chooseMode('trial');
 $('racers').onchange=()=>{
  const count=clamp(Math.round(Number($('racers').value)||5),1,10);
  if(count===1&&!cupStage){chooseMode('trial');return;}
  racerCount=normalRacerCount=Math.max(2,count);try{localStorage.setItem('drive-maniac-racer-count',String(racerCount));}catch{}
  reset();syncModeOptions();syncStartLabel();
 };
 syncModeOptions();
 joystick=new FloatingJoystick({zone:$('joystickZone'),base:$('joystickBase'),knob:$('joystickKnob'),onCamera:({dx,dy,zoom,rotation})=>{distance=clamp(distance*zoom,.40,2.2);yaw+=dx*.005+rotation;elev=clamp(elev+dy*.004,.38,1.53);rememberCamera();}});
 joystick.setEnabled(false);
 // Controls are not selectable text or long-press context-menu targets.
 document.addEventListener('contextmenu',e=>{if(e.target.closest('button,#joystickZone,canvas'))e.preventDefault();});
 document.addEventListener('selectstart',e=>{if(e.target.closest('button,#joystickZone,canvas,.hud'))e.preventDefault();});
 $('skipFinish').onclick=showResults;$('photoOpen').onclick=openPhoto;$('photoClose').onclick=closePhoto;$('photoCapture').onclick=requestPhoto;
 $('photoAspect').onchange=()=>{clearPhotoResult();$('photoFrame').dataset.crop=$('photoAspect').value;$('photoStatus').textContent='Frame changed · take a new photo';};
 $('photoShare').onclick=async()=>{if(!photoResult)return;try{await navigator.share({files:[new File([photoResult.blob],photoResult.name,{type:'image/png'})]});}catch{}};

 const shadowControl=$('shadowBands66'),contactAOControl=$('contactAO66');
 shadowControl.checked=shadowOptIn66;contactAOControl.checked=contactAOOptIn66;shadowControl.disabled=mobile;contactAOControl.disabled=mobile;
 shadowControl.onchange=()=>setShadowBandsOptIn66(shadowControl.checked);contactAOControl.onchange=()=>setContactAOOptIn66(contactAOControl.checked);
 const styleControl=$('visualStyle');styleControl.value=visualStyle;styleControl.onchange=()=>{visualStyle=normalizeVisualStyle(styleControl.value);saveVisualStyle((()=>{try{return localStorage;}catch{return null;}})(),visualStyle);postFx?.setStyle(visualStyle);lastWarmKey=null;};
 $('start').onclick=()=>{advanced.dataset.open='false';advancedOpen.setAttribute('aria-expanded','false');return pendingCircuit?loadCircuit(pendingCircuit):start();};$('menuButton').onclick=()=>replay.active?closeRaceReplay():playing?pause():start();$('restart').onclick=()=>{reset();refreshCircuitList();syncModeOptions();};$('again').onclick=()=>{if(cupStage){exitCup();return;}reset();refreshCircuitList();syncModeOptions();$('start').focus({preventScroll:true});};$('graphics').onchange=e=>configureGraphics(e.target.value);$('weather').onchange=e=>{if(pendingCircuit){pendingWeather=e.target.value;void refreshTrialBest();return;}configureWeather(e.target.value);void refreshTrialBest();};configureTiltControls();$('sound').onchange=e=>{audio.setEnabled(e.target.checked);storePref('sound',e.target.checked);};$('music').onchange=e=>{audio.setMusicEnabled(e.target.checked);storePref('music',e.target.checked);};
 const vibrationToggle=$('vibrationEnabled');vibrationToggle.checked=vibrationPref.enabled;
 vibrationToggle.onchange=()=>{vibrationPref={...vibrationPref,enabled:vibrationToggle.checked};try{tiltStorage?.setItem(VIBRATION_KEY,vibrationPref.enabled?'on':'off');}catch{}haptics.configure(vibrationPref);};
 addEventListener('drive-maniac-vibration-change',e=>{vibrationPref={...vibrationPref,strength:Number.isFinite(e.detail?.strength)?e.detail.strength:readVibration(tiltStorage).strength};haptics.configure(vibrationPref);});
 for(const key of ['sound','music']){const on=readPref(key);$(key).checked=on;(key==='sound'?audio.setEnabled:audio.setMusicEnabled)(on);}
 installMusicVolumeControl({input:$('musicVolume'),output:$('musicVolumeValue'),audio});
 handlingCalibrationUI=mountHandlingCalibration(document,{initial:handlingCalibration,onChange:value=>{handlingCalibration=value;}});
 const steeringSlider=$('steeringSensitivity'),steeringOutput=$('steeringSensitivityValue');
 steeringSlider.min=String(Math.round(STEERING_MIN*100));steeringSlider.max=String(Math.round(STEERING_MAX*100));
 const showSteering=()=>{const value=Math.round(steeringSensitivity*100);steeringSlider.value=String(value);steeringOutput.value=value+'%';steeringOutput.textContent=value+'%';};
 showSteering();steeringSlider.addEventListener('input',()=>{steeringSensitivity=normalizeSteeringSensitivity(Number(steeringSlider.value)/100);showSteering();try{localStorage.setItem(steeringKey,String(steeringSensitivity));}catch{}});
 const balanceSlider=$('handlingBalance'),balanceOutput=$('handlingBalanceValue');
 balanceSlider.min=String(HANDLING_MIN*100);balanceSlider.max=String(HANDLING_MAX*100);
 const showBalance=()=>{const value=Math.round(handlingBalance*100),sign=value>0?'+':value<0?'−':'',label=value<0?'Understeer':value>0?'Oversteer':'Balanced';const desc=value===0?'0 · Balanced':sign+Math.abs(value)+' · '+label;
  balanceSlider.value=String(value);balanceOutput.value=desc;balanceOutput.textContent=desc;balanceSlider.setAttribute('aria-valuetext',desc);};
 showBalance();balanceSlider.addEventListener('input',()=>{handlingBalance=normalizeHandlingBalance(Number(balanceSlider.value)/100);showBalance();try{localStorage.setItem(handlingKey,String(handlingBalance));}catch{}});

 if(cupStage){for(const key of ['difficulty','weather','racers','circuit','trackEditor'])$(key).disabled=true;}
 // The first gesture anywhere unlocks audio and starts the menu theme.
 for(const type of ['pointerdown','pointerup','keydown','touchend'])addEventListener(type,()=>audio.unlock(),{capture:true});
 document.addEventListener('click',e=>{if(e.target.closest('button,select,input'))audio.click();});$('full').onclick=fullscreen;$('fullRace').onclick=fullscreen;
 const fullButtons=[$('full'),$('fullRace')];
 const updateFullscreen=({fullscreen:active,supported,pending})=>{
  const label=active?'Exit fullscreen':'Enter fullscreen';
  for(const b of fullButtons){b.hidden=!supported;b.disabled=!!pending;b.setAttribute('aria-pressed',String(active));b.setAttribute('aria-label',label);b.title=label+' (F)';}
  $('full').textContent=label;
  $('fullRaceIcon').setAttribute('d',active?'M3 9h6V3M15 3v6h6M9 21v-6H3m18 0h-6v6':'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6');
 };
 if(fullscreenController)fullscreenController.subscribe(updateFullscreen);else updateFullscreen({fullscreen:false,supported:false});
$('resetCamera').onclick=()=>{clearTimeout(cameraSaveTimer);cameraSaveTimer=0;savedCamera=null;cameraPreferenceDirty=false;writeCameraPreference(cameraStorage,null);if(race)setStartingCamera();};
 addEventListener('keydown',e=>{if(e.code==='KeyF'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!['INPUT','SELECT','TEXTAREA'].includes(e.target?.tagName)){e.preventDefault();fullscreen();return;}if(photoSession){if(e.code==='Escape'){e.preventDefault();closePhoto();}return;}if(replay.active){if(e.code==='Escape')closeRaceReplay();return;}if(!$('editorContainer').hidden||!$('championshipContainer').hidden||!$('customTracksContainer').hidden)return;if(finishShow){
  if(['Escape','Enter','Space'].includes(e.code)){e.preventDefault();if(!e.repeat)showResults();}
  return;
 }if(resultNavigation.key(e))return;if(!$('menu').hidden&&advanced.dataset.open==='true'&&e.code==='Escape'&&!tiltPreviewOpen()){e.preventDefault();openAdvanced(false);return;}
 if(!$('menu').hidden){if(prelaunchDriveKey(e)&&!garageUI?.visible&&!tiltPreviewOpen()&&advanced.dataset.open!=='true')keys[e.code]=true;if(e.code==='Escape'){e.preventDefault();if(garageUI?.visible)garageUI.close();else if(tiltPreviewOpen())openTilt(false);else if(race?.time>0&&!race.done)start();}return;}
 if(playing)powers.key(e);
 keys[e.code]=true;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();if(e.code==='Escape'){if(playing)pause();else{refreshCircuitList();start();}}});addEventListener('keyup',e=>keys[e.code]=false);
 bindCameraCanvas(canvas);
 addEventListener('keydown',e=>{if(!runtimeFault)return;e.stopImmediatePropagation();if(e.code==='Escape'||e.code.startsWith('Arrow'))e.preventDefault();},{capture:true});
 document.addEventListener('visibilitychange',()=>{resetFrameClocks();gpuGate.reset(renderer?.getContext());if(document.hidden){audio.suspend();clearRuntimeInputs();}else if(!runtimeFault)audio.resume();});
 observeViewport(window,document,next=>{
  const dpr=window.devicePixelRatio||1;if(next.width===viewBox.width&&next.height===viewBox.height&&dpr===lastRenderDpr)return;lastRenderDpr=dpr;
  const rotated=changedOrientation(viewBox,next);
  // Use actual CSS viewport dimensions and retain relative zoom throughout
  // intermediate Android rotation and browser-toolbar resize events.
  if(!overview&&!qa)distance=clamp(distance*startDistance(next.aspect)/startDistance(viewAspect),.40,2.2);
  if(rotated){joystick?.clear();fingers.clear();drag=null;pinch=0;}
  viewBox=next;viewAspect=next.aspect;adaptiveResolution.reset();gpuTimers.invalidate();
  if(renderer&&camera){const limits=renderLimits();const n=supportedSceneSamples(renderer,sceneSampleBudget(viewBox.width,viewBox.height,limits.ceiling,mobile,renderProfile()));maxSceneSamples=n;if((postFx?.state.msaaSamples??0)>n)setSceneAA(n);sizeGameRenderer(profile==='auto'?resolutionStep(pendingSceneRatio??sceneRenderRatio??renderer.getPixelRatio(),limits,0):limits.start);}
 });
 addEventListener('blur',()=>{haptics.stop();powers.clear();Object.keys(keys).forEach(k=>keys[k]=false);joystick?.clear();});
}
async function init(){
 void enforceFullscreenPolicy(document,window.screen,mobile);
 try{const garageReady=prepareGarageCatalog();profile=qa?'benchmark':launchIntent?.graphics||profile;if(qa&&circuitQuery.get('weather'))weather=circuitQuery.get('weather');loading(.04,'Preparing '+chosenCircuit.name);const routeReady=(chosenCircuit.id==='cascade'?jsonAsset('./assets/hero/hero-route.json').then(data=>{const r=prepareHeroRoute(data);r.stuntGap=true;r.id='cascade';return r;}):Promise.resolve().then(()=>makeCircuitRoute(chosenCircuit))).then(async r=>{await garageReady;track=r;track.name=chosenCircuit.name;track.surfaceSectors=planCircuitSurfaces(track,chosenCircuit);track.hazards=planCircuitHazards(track,chosenCircuit);if(!track.bounds){let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;for(const p of track.samples){minX=Math.min(minX,p.x);minZ=Math.min(minZ,p.z);maxX=Math.max(maxX,p.x);maxZ=Math.max(maxZ,p.z);}track.bounds={width:maxX-minX+30,depth:maxZ-minZ+30,centerX:(maxX+minX)/2,centerZ:(maxZ+minZ)/2};}if(qa){racerCount=clamp(Math.round(Number(new URLSearchParams(location.search).get('racers'))||5),1,10);timeTrialMode=false;battleMode=false;}race=createRace(track,{count:racerCount,difficulty:opponentDifficulty,battle:battleMode});race.grip=circuitGrip(weather);setupControls();prog('route',1);});
 try{await build3D(routeReady);const qaDrive=qa?Math.min(18000,Number(new URLSearchParams(location.search).get('drive'))||0):0;for(let i=0;i<qaDrive;i++)stepRace(race,{},DT,{autopilot:true});}catch(err){console.error('3D renderer unavailable:',err);startupAssetPhase=false;T.DefaultLoadingManager.abort?.();await routeReady;setupFallback();try{await applyGarageSelection(garageConfig,{persist:false});}catch{await applyGarageSelection({...garageConfig,preset:'original'},{persist:false});}await bounded(()=>audio.prepare?.(),1700);}
 bootReady=true;loading(1,'Ready');$('menu').hidden=Boolean(qa||launchIntent);if(qa||!launchIntent)loadPanel.hidden=true;
 if(!qa&&launchIntent){
  try{const url=clearCircuitLaunch(location.href);history.replaceState(history.state,'',url);fullscreenHost?.replaceURL(window,url);}catch{}
  if(launchIntent.graphics)$('graphics').value=launchIntent.graphics;
  await start(true);
 }
 if(qa){$('graphics').value='benchmark';profile='benchmark';$('renderMode').textContent=qaDisplay?'Display-density QA photo mode':'Fixed 75% QA photo mode';if(qa==='bridge'||qa==='follow'){
  const params=new URLSearchParams(location.search),num=(key,fallback)=>params.has(key)&&Number.isFinite(Number(params.get(key)))?Number(params.get(key)):fallback;
  const sample=clamp(num('sample',qa==='bridge'?521:993),0,track.n-1),lateral=clamp(num('lateral',0),-track.width*.5+.95,track.width*.5-.95);
  const p=routePose(track,sample,lateral);Object.assign(race.cars[race.playerIndex],p,{y:p.y+rampElevation(sample,track),yaw:num('carYaw',p.yaw),progress:sample,distance:(sample-START_LINE+track.n)%track.n,lateral,vx:0,vz:0,air:false});
  overview=false;yaw=num('yaw',qa==='bridge'?.5:p.yaw+Math.PI);elev=clamp(num('elev',qa==='bridge'?1.43:.66),.38,1.53);distance=clamp(num('zoom',qa==='bridge'?1.35:startDistance(viewAspect)/CHASE_DISTANCE),.40,2.2);
 }}
 window.__driveManiac={get stability(){return {...stabilityStats,gpu:gpuGate.status,gpuTimers:gpuTimers.status(),drs:adaptiveResolution.status,graphicsTier:effectiveTier(mobile,renderProfile(),renderCaps),renderMs:frameMs,graphicsState:runtimeFault||'ready'}},get garage(){return {config:{...garageConfig},model:activeGarageModel.id,models:garageModels.map(m=>m.id),alternate:!!alternateParts}},get warmup(){return {pending:warmInProgress||startPending,diagnostics:warmDiagnostics,lastWarmKey}},get championship(){return cupStage},get circuit(){return chosenCircuit},get race(){return race},get raceMode(){return timeTrialMode?'trial':battleMode?'battle':'race'},get timeTrial(){return {lapMode:timeTrialMode,best:timeTrial.best?.bestTime??null,ghost:!!ghostPose,splits:timeTrial.timer?.splits.slice()||[],mixedWeather:timeTrial.mixedWeather}},get replay(){return {active:replay.active,available:replay.available,time:replay.time,frames:replayRecording.frameCount,mode:replay.mode}},get tilt(){return {...tiltSettings,comparing:tiltCompare,previewOpen:tiltPreviewOpen()}},track,step:(n=1)=>{for(let i=0;i<n;i++){stepRace(race,{},DT,{autopilot:true});replayRecording.record(race,{weather,throttle:1});}return race.time;},get renderer(){return renderer},get camera(){return camera},get metrics(){return {...stats,samples:qaSamples.slice(0,120),shadowBands:shadowBands66?.state}},setShadowBandsOptIn66,get shadowBandsOptIn66(){return shadowOptIn66},setContactAOOptIn66,get contactAOOptIn66(){return contactAOOptIn66},get scene(){return scene},get mode(){return render3d?'3d':'2d'},get input(){return input()},get view(){return {yaw,elev,distance,actualYaw:orbit.yaw,actualElevation:orbit.elevation,actualDistance:orbit.distance,fov:camera?.fov,previewFov:previewLens.fov}},get audio(){return audio.state},get effects(){return {post:postOn?postFx?.state:null,action:actionFx?.alive,lamps:lampState}},get viewport(){return {...viewBox,handheld:mobile,nativeFullscreen:fullscreenController?.fullscreen??!!document.fullscreenElement}},get visualPlayer(){return renderCars?.[race.playerIndex]??race.cars[race.playerIndex]},get cameraTarget(){return cameraCenter.toArray()},get headlamps(){return headlights?{enabled:headlights.enabled,count:headlights.activeCount,poses:headlights.beams.filter(l=>l.visible&&l.intensity>0).map(l=>({position:l.position.toArray(),target:l.target.position.toArray(),intensity:l.intensity}))}:null},get scenery(){return customWorld?.stats},get horizon(){return circuitHorizon?.stats},get occlusion(){return sceneryOcclusion?.state},get cameraClearance(){return cameraClearance?.state},get bridge(){return bridgeVisibility?{...bridgeVisibility.state,overlayCount:bridgeVisibility.overlayCount}:null},get joystick(){return {active:joystick?.active,vector:{...joystick?.vector}}},bakeCornerProbe,reset};document.body.dataset.ready='true';
 const present=reason=>{resetFrameClocks();if(reason==='skip'||reason==='ended')audio.unlock();requestAnimationFrame(frame);};
 if(!fullscreenHost?.ready(window,present))present('ready');
 }catch(e){console.error(e);msg.textContent='Unable to load the circuit. Please refresh.';document.body.dataset.ready='error';fullscreenHost?.failed(window);}
}
init();
