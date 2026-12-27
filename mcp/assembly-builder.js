import { randomUUID } from 'node:crypto';
import { createMeshData, MESH_TYPES, validateMesh } from './mesh-generator.js';

const MAX_SOURCE_PARTS = 300;
const MAX_GENERATED_STUDS = 1600;
const STUD_PITCH = 0.6;
const STUD_HEIGHT = 0.12;
const STUD_DIAMETER = 0.18;

function finiteVector(value, fallback, label) {
  const v = Array.isArray(value) ? value.map(Number) : fallback;
  if (v.length !== 3 || v.some(n => !Number.isFinite(n))) {
    throw new Error(label + ' must contain three finite numbers');
  }
  return v;
}

function rotateOffset(v, rotation) {
  let [x, y, z] = v;
  const [rx, ry, rz] = rotation;
  let c = Math.cos(rx), s = Math.sin(rx);
  [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(ry); s = Math.sin(ry);
  [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(rz); s = Math.sin(rz);
  [x, y] = [x * c - y * s, x * s + y * c];
  return [x, y, z];
}

function safeName(value, fallback) {
  const name = String(value || fallback).trim().replace(/[^\p{L}\p{N}_ -]+/gu, '').slice(0, 64);
  return name || fallback;
}

export function buildAssembly(scene, input) {
  if (!Array.isArray(scene)) throw new Error('Scene storage is unavailable');
  if (!input || !Array.isArray(input.parts) || input.parts.length < 1) {
    throw new Error('At least one assembly part is required');
  }
  if (input.parts.length > MAX_SOURCE_PARTS) {
    throw new Error('An assembly can contain at most ' + MAX_SOURCE_PARTS + ' source parts per build');
  }

  if (scene.length + input.parts.length > 2000) throw new Error('The scene has insufficient capacity for this assembly');
  const availableStuds = Math.min(MAX_GENERATED_STUDS, 2000 - scene.length - input.parts.length);
  const assemblyId = randomUUID();
  const assemblyName = safeName(input.name, 'GeneratedAsset');
  const created = [];
  let studCount = 0;

  for (let index = 0; index < input.parts.length; index++) {
    const spec = input.parts[index] || {};
    const partName = safeName(spec.name, 'Part_' + (index + 1));
    const position = finiteVector(spec.position, [0, 1, 0], partName + ' position');
    const rotation = finiteVector(spec.rotation, [0, 0, 0], partName + ' rotation');
    const size = finiteVector(spec.size, [1, 1, 1], partName + ' size');
    if (size.some(n => n <= 0 || n > 2048)) throw new Error(partName + ' size values must be greater than 0 and no larger than 2048');
    const shape = spec.shape || 'block';
    const meshType = shape === 'block' ? 'Cube' : (MESH_TYPES.find(v => v.toLowerCase() === shape) || shape[0].toUpperCase() + shape.slice(1));
    if (!['block', 'sphere', 'cylinder', ...MESH_TYPES.map(v => v.toLowerCase())].includes(shape)) throw new Error(partName + ' has an unsupported shape');
    const color = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(spec.color || '')) ? spec.color : '#9b83e8';
    const id = randomUUID();
    const object = {
      id,
      name: assemblyName + '_' + partName,
      className: ['block','sphere','cylinder'].includes(shape) ? 'Part' : 'MeshPart',
      position,
      rotation,
      size,
      color,
      transparency: 0,
      properties: {
        anchored: true,
        canCollide: spec.canCollide !== false,
        canTouch: true,
        canQuery: true,
        internalAssemblyId: assemblyId,
        internalAssemblyRole: 'surface',
        ...( ['block','sphere','cylinder'].includes(shape) ? {} : { proceduralType: meshType, meshDetail: 24, customMeshData: createMeshData(meshType,24) } )
      }
    };
    if (shape === 'sphere' || shape === 'cylinder') object.properties.proceduralType = shape === 'sphere' ? 'Sphere' : 'Cylinder';
    if (object.className === 'MeshPart') validateMesh(object.properties.customMeshData);
    scene.push(object);
    created.push(object);

    if (shape !== 'block' || spec.studs === false || size[0] < 0.36 || size[2] < 0.36) continue;

    const countX = Math.max(1, Math.min(5, Math.floor((size[0] - 0.24) / STUD_PITCH) + 1));
    const countZ = Math.max(1, Math.min(5, Math.floor((size[2] - 0.24) / STUD_PITCH) + 1));
    const spanX = (countX - 1) * STUD_PITCH;
    const spanZ = (countZ - 1) * STUD_PITCH;

    for (let xIndex = 0; xIndex < countX; xIndex++) {
      for (let zIndex = 0; zIndex < countZ; zIndex++) {
        if (studCount >= availableStuds) break;
        const local = [
          -spanX / 2 + xIndex * STUD_PITCH,
          size[1] / 2 + STUD_HEIGHT / 2,
          -spanZ / 2 + zIndex * STUD_PITCH
        ];
        const offset = rotateOffset(local, rotation);
        const studId = randomUUID();
        const stud = {
          id: studId,
          name: assemblyName + '_' + partName + '_Stud_' + String(studCount + 1).padStart(4, '0'),
          className: 'Part',
          position: [position[0] + offset[0], position[1] + offset[1], position[2] + offset[2]],
          rotation,
          size: [Math.min(STUD_DIAMETER, size[0] * 0.4), STUD_HEIGHT, Math.min(STUD_DIAMETER, size[2] * 0.4)],
          color,
          transparency: 0,
          properties: {
            proceduralType: 'Cylinder',
            anchored: true,
            canCollide: false,
            canTouch: false,
            canQuery: false,
            internalAssemblyId: assemblyId,
            internalAssemblyRole: 'surface-detail',
            parent: id
          }
        };
        scene.push(stud);
        created.push(stud);
        studCount++;
      }
    }
  }

  return {
    assemblyId,
    name: assemblyName,
    sourcePartCount: input.parts.length,
    generatedObjectCount: created.length,
    studCount,
    detailsLimitedBySceneCapacity: studCount >= availableStuds && availableStuds < MAX_GENERATED_STUDS,
    objects: created
  };
}
