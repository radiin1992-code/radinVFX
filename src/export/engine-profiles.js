/**
 * Independent engine/export profile model for radinVFX.
 * Profiles describe real interchange constraints; they do not pretend that
 * every file format can preserve every scene feature.
 */
export const ENGINE_PROFILES = Object.freeze({
  generic: Object.freeze({ id:'generic', label:'Generic 3D', axis:'y-up', unitScale:1, maxTriangles:200000, textures:'embed-local', animation:true, effects:false, lights:true, format:'glb' }),
  blender: Object.freeze({ id:'blender', label:'Blender', axis:'y-up', unitScale:1, maxTriangles:200000, textures:'embed-local', animation:true, effects:false, lights:true, format:'glb' }),
  unity: Object.freeze({ id:'unity', label:'Unity', axis:'y-up', unitScale:1, maxTriangles:200000, textures:'embed-local', animation:true, effects:false, lights:true, format:'glb' }),
  unreal: Object.freeze({ id:'unreal', label:'Unreal Engine', axis:'y-up', unitScale:100, maxTriangles:200000, textures:'embed-local', animation:true, effects:false, lights:true, format:'glb' }),
  godot: Object.freeze({ id:'godot', label:'Godot', axis:'y-up', unitScale:1, maxTriangles:200000, textures:'embed-local', animation:true, effects:false, lights:true, format:'glb' }),
  roblox: Object.freeze({ id:'roblox', label:'Roblox Studio', axis:'y-up', unitScale:1, maxTriangles:20000, textures:'external-asset-or-local', animation:false, effects:true, lights:true, format:'rbxm' })
});

export const EXPORT_FORMATS = Object.freeze({
  glb: Object.freeze({ extension:'glb', geometry:true, materials:true, textures:true, animation:true, lights:true, effects:false }),
  gltf: Object.freeze({ extension:'gltf', geometry:true, materials:true, textures:true, animation:true, lights:true, effects:false }),
  obj: Object.freeze({ extension:'obj', geometry:true, materials:'mtl-sidecar', textures:'mtl-sidecar', animation:false, lights:false, effects:false }),
  stl: Object.freeze({ extension:'stl', geometry:true, materials:false, textures:false, animation:false, lights:false, effects:false }),
  fbx: Object.freeze({ extension:'fbx', geometry:true, materials:'partial', textures:'partial', animation:'backend-dependent', lights:'backend-dependent', effects:false }),
  rbxm: Object.freeze({ extension:'rbxm', geometry:true, materials:'roblox-properties', textures:'asset-reference', animation:false, lights:true, effects:true }),
  rbxmx: Object.freeze({ extension:'rbxmx', geometry:true, materials:'roblox-properties', textures:'asset-reference', animation:false, lights:true, effects:true }),
  luau: Object.freeze({ extension:'luau', geometry:false, materials:false, textures:false, animation:false, lights:false, effects:false })
});

const finite=(value,fallback)=>Number.isFinite(Number(value))?Number(value):fallback;
export function resolveEngineProfile(id='generic', overrides={}) {
  const base=ENGINE_PROFILES[id]||ENGINE_PROFILES.generic;
  const scale=finite(overrides.unitScale,base.unitScale);
  const maxTriangles=Math.trunc(finite(overrides.maxTriangles,base.maxTriangles));
  if(scale<=0||scale>10000)throw new Error('Export unit scale must be greater than 0 and no more than 10000.');
  if(maxTriangles<1||maxTriangles>2000000)throw new Error('Triangle limit must be between 1 and 2,000,000.');
  const axis=overrides.axis??base.axis;
  if(!['y-up','z-up'].includes(axis))throw new Error('Unsupported export axis. Choose Y-up or Z-up.');
  return Object.freeze({...base,...overrides,unitScale:scale,maxTriangles,axis});
}
export function validateExportCompatibility(profileId,format,features={}) {
  const profile=resolveEngineProfile(profileId);
  const spec=EXPORT_FORMATS[format];
  if(!spec)throw new Error('Unsupported export format: '+format);
  const issues=[];
  const triangles=Math.max(0,Math.trunc(finite(features.triangles,0)));
  if(triangles>profile.maxTriangles)issues.push({level:'error',code:'triangle-limit',message:profile.label+' limit is '+profile.maxTriangles+' triangles; scene has '+triangles+'.'});
  for(const key of ['animation','lights','effects'])if(features[key]&&spec[key]===false)issues.push({level:'warning',code:'feature-loss-'+key,message:format.toUpperCase()+' cannot preserve '+key+'.'});
  if(features.textures&&spec.textures===false)issues.push({level:'warning',code:'feature-loss-textures',message:format.toUpperCase()+' cannot preserve textures.'});
  if(features.materials&&spec.materials===false)issues.push({level:'warning',code:'feature-loss-materials',message:format.toUpperCase()+' cannot preserve materials.'});
  return {valid:!issues.some(x=>x.level==='error'),profile,format:spec.extension,issues};
}
