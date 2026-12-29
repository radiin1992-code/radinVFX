export const ROBLOX_MESH_TRIANGLE_LIMIT=20000;
export function isRobloxAssetUri(v){return typeof v==='string'&&(/^rbxasset(?:id)?:\/\/[A-Za-z0-9_./-]+$/.test(v)||/^https:\/\/(www\.)?roblox\.com\/asset\/?\?id=\d+$/i.test(v))}
export function getObjectMesh(o,radinMesh){const p=o?.properties||{},m=p.customMeshData||o?.meshData;if(m?.positions&&m?.indices)return m;const t=p.proceduralType||p.meshType;return radinMesh?.createMeshData&&t?radinMesh.createMeshData(t,p.meshDetail||24,p.meshModifiers||[]):null}
export function assessMeshPart(o,radinMesh){const p=o?.properties||{},meshId=p.meshId||o?.meshId||'',mesh=getObjectMesh(o,radinMesh),triangles=mesh?.indices?.length?Math.floor(mesh.indices.length/3):0;if(isRobloxAssetUri(meshId))return{status:'has-asset',meshId,triangles,warnings:[]};if(!triangles)return{status:'no-geometry',meshId:'',triangles:0,warnings:['No valid geometry or Roblox MeshId']};const warnings=['Custom geometry is exported as OBJ; upload it in Roblox Studio and assign the resulting asset ID to MeshId'];if(triangles>ROBLOX_MESH_TRIANGLE_LIMIT)warnings.push('Mesh exceeds the configured 20,000-triangle advisory limit');return{status:'needs-asset-upload',meshId:'',triangles,warnings}}
export function meshToObj(m,name='radinVFX_Mesh'){const p=m?.positions,ix=m?.indices;if(!p||!ix||p.length<9||p.length%3||ix.length<3||ix.length%3)throw Error('Mesh has no valid triangle geometry');const vc=p.length/3;if([...p].some(v=>!Number.isFinite(v)))throw Error('Mesh contains non-finite vertices');if([...ix].some(i=>!Number.isInteger(i)||i<0||i>=vc))throw Error('Mesh contains invalid triangle indices');const n=new Float64Array(p.length);for(let i=0;i<ix.length;i+=3){const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3,ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2],q=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];for(const k of [a,b,c])for(let j=0;j<3;j++)n[k+j]+=q[j]}for(let i=0;i<n.length;i+=3){const l=Math.hypot(n[i],n[i+1],n[i+2])||1;for(let j=0;j<3;j++)n[i+j]/=l}const uv=Array.isArray(m.uvs)&&m.uvs.length===vc*2?m.uvs:null;if(uv&&uv.some(v=>!Number.isFinite(v)))throw Error('Mesh contains non-finite UV coordinates');const lines=['# radinVFX OBJ export','o '+String(name).replace(/[^A-Za-z0-9_-]+/g,'_')];for(let i=0;i<p.length;i+=3)lines.push('v '+p[i]+' '+p[i+1]+' '+p[i+2]);if(uv)for(let i=0;i<uv.length;i+=2)lines.push('vt '+uv[i]+' '+uv[i+1]);for(let i=0;i<n.length;i+=3)lines.push('vn '+n[i]+' '+n[i+1]+' '+n[i+2]);for(let i=0;i<ix.length;i+=3)lines.push('f '+[ix[i],ix[i+1],ix[i+2]].map(v=>uv?(v+1)+'/'+(v+1)+'/'+(v+1):(v+1)+'//'+(v+1)).join(' '));return lines.join('\n')+'\n'}


// Convert editable triangle meshes to Roblox-native WedgeParts. Roblox binary
// models cannot embed arbitrary editor vertex buffers as a MeshPart; this
// surface-shell fallback mirrors the practical strategy used by RuForma Studio.
// The caller supplies the scene transform and matrix-to-Euler conversion so
// this module stays independent of Three.js and can be unit-tested.
export const ROBLOX_WEDGE_TRIANGLE_LIMIT = 20000;

export function meshToRobloxWedges(mesh, options = {}) {
  const positions = mesh?.positions;
  const indices = mesh?.indices;
  if (!Array.isArray(positions) && !ArrayBuffer.isView(positions)) {
    throw new Error('Mesh positions must be an array');
  }
  if (!Array.isArray(indices) && !ArrayBuffer.isView(indices)) {
    throw new Error('Mesh indices must be an array');
  }
  if (positions.length < 9 || positions.length % 3 || indices.length < 3 || indices.length % 3) {
    throw new Error('Mesh must contain complete triangle geometry');
  }
  const vertexCount = positions.length / 3;
  for (const value of positions) if (!Number.isFinite(Number(value))) {
    throw new Error('Mesh contains non-finite vertices');
  }
  for (const index of indices) if (!Number.isInteger(Number(index)) || index < 0 || index >= vertexCount) {
    throw new Error('Mesh contains invalid triangle indices');
  }
  const triangleCount = indices.length / 3;
  const requestedLimit = options.maxTriangles == null ? ROBLOX_WEDGE_TRIANGLE_LIMIT : Math.floor(Number(options.maxTriangles));
  if (!Number.isFinite(requestedLimit) || requestedLimit < 1) throw new Error('maxTriangles must be a positive integer');
  const limit = Math.min(ROBLOX_WEDGE_TRIANGLE_LIMIT, requestedLimit);
  if (triangleCount > limit) {
    throw new Error('Mesh has ' + triangleCount + ' triangles; Roblox wedge export is limited to ' + limit + ' triangles per object. Simplify the mesh before exporting.');
  }
  const transformPoint = typeof options.transformPoint === 'function'
    ? options.transformPoint : point => point;
  const rotationFromBasis = options.rotationFromBasis;
  if (typeof rotationFromBasis !== 'function') {
    throw new Error('A rotationFromBasis converter is required for WedgePart export');
  }
  const boundsMin = [Infinity, Infinity, Infinity], boundsMax = [-Infinity, -Infinity, -Infinity];
  const transformed = new Array(vertexCount);
  for (let i = 0; i < vertexCount; i++) {
    const p = transformPoint([Number(positions[i * 3]), Number(positions[i * 3 + 1]), Number(positions[i * 3 + 2])], i);
    if (!p || p.length !== 3 || p.some(v => !Number.isFinite(Number(v)))) {
      throw new Error('Mesh transform produced invalid coordinates');
    }
    transformed[i] = p.map(Number);
    for (let axis = 0; axis < 3; axis++) {
      boundsMin[axis] = Math.min(boundsMin[axis], transformed[i][axis]);
      boundsMax[axis] = Math.max(boundsMax[axis], transformed[i][axis]);
    }
  }
  const maxDimension = Math.max(...boundsMax.map((v, i) => v - boundsMin[i]), 0.001);
  const thickness = Math.max(0.001, Math.min(0.05, maxDimension * 0.02));
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const add = (a, b) => a.map((v, i) => v + b[i]);
  const mul = (a, k) => a.map(v => v * k);
  const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const length = a => Math.hypot(...a);
  const normalize = a => { const n = length(a); return n > 1e-10 ? mul(a, 1 / n) : [0, 0, 0]; };
  const wedges = [];
  for (let face = 0; face < triangleCount; face++) {
    const tri = [0, 1, 2].map(corner => transformed[Number(indices[face * 3 + corner])]);
    let normal = normalize(cross(sub(tri[1], tri[0]), sub(tri[2], tri[0])));
    if (length(normal) < 1e-8) continue;
    // Rotate the triangle so its longest edge is the base (opposite tri[0]).
    const q = tri.slice();
    const edgeLengthSq = (a, b) => dot(sub(q[a], q[b]), sub(q[a], q[b]));
    for (let turn = 0; turn < 3; turn++) {
      if (edgeLengthSq(1, 2) >= edgeLengthSq(0, 1) && edgeLengthSq(1, 2) >= edgeLengthSq(0, 2)) break;
      q.push(q.shift());
    }
    const [a, b, c] = q;
    const edge = normalize(sub(c, b));
    const projection = add(b, mul(edge, dot(sub(a, b), edge)));
    const altitude = sub(a, projection);
    const altitudeLength = length(altitude);
    if (altitudeLength < 1e-5) continue;
    const yAxis = normalize(altitude);
    for (const endpoint of [b, c]) {
      const side = sub(endpoint, projection);
      const sideLength = length(side);
      if (sideLength < 1e-5) continue;
      const zAxis = mul(normalize(side), -1);
      const xAxis = normalize(cross(yAxis, zAxis));
      if (length(xAxis) < 1e-8) continue;
      const position = mul(add(a, endpoint), 0.5).map((v, i) => v - normal[i] * thickness * 0.5);
      const size = [thickness, altitudeLength, sideLength];
      const rotation = rotationFromBasis(xAxis, yAxis, zAxis);
      if (!Array.isArray(rotation) || rotation.length < 3 || rotation.slice(0, 3).some(v => !Number.isFinite(Number(v)))) {
        throw new Error('Rotation conversion returned invalid Euler angles');
      }
      wedges.push({ position, rotation: rotation.slice(0, 3).map(Number), size, faceIndex: face });
    }
  }
  if (!wedges.length) throw new Error('Mesh has no non-degenerate triangles to export');
  return { wedges, triangleCount, skippedDegenerate: triangleCount - new Set(wedges.map(w => w.faceIndex)).size, thickness };
}
