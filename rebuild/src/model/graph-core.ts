/** Deterministic, platform-independent VFX graph contract for radinVFX. */

export const GRAPH_VERSION = 1;
export const MAX_GRAPH_NODES = 256;
export const MAX_GRAPH_LINKS = 768;

export const NODE_TYPES = [
  "Emitter", "Shape", "Force", "Gravity", "Turbulence", "Noise",
  "Drag", "Attractor", "Repulsor", "Vortex", "Wind", "Collision",
  "VelocityOverLife", "RotationOverLife", "ColorOverLife",
  "SizeOverLife", "AlphaOverLife", "MeshRenderer", "SpriteRenderer",
  "BeamRenderer", "TrailRenderer", "Light", "Output"
] as const;

export type NodeType = typeof NODE_TYPES[number];

export interface GraphNode {
  id: string;
  type: NodeType;
  label: string;
  enabled: boolean;
  position: { x: number; y: number };
  params: Record<string, unknown>;
}

export interface GraphLink {
  id: string;
  from: string;
  fromPort: string;
  to: string;
  toPort: string;
}

export interface EffectGraph {
  version: number;
  nodes: GraphNode[];
  links: GraphLink[];
}

export interface GraphValidation {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

const typeSet = new Set<string>(NODE_TYPES);

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function safeJson(value: unknown, depth = 0): boolean {
  if (depth > 12) return false;
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.length <= 2048 && value.every(v => safeJson(v, depth + 1));
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    return entries.length <= 256 && entries.every(([k, v]) => k.length <= 128 && safeJson(v, depth + 1));
  }
  return false;
}

/** Validate structure and links without mutating caller-owned data. */
export function validateGraph(graph: EffectGraph): GraphValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!graph || typeof graph !== "object") return { valid: false, errors: ["Graph must be an object"], warnings };
  if (graph.version !== GRAPH_VERSION) errors.push(`Unsupported graph version: ${String(graph.version)}`);
  if (!Array.isArray(graph.nodes) || !Array.isArray(graph.links)) {
    return { valid: false, errors: [...errors, "Nodes and links must be arrays"], warnings };
  }
  if (graph.nodes.length > MAX_GRAPH_NODES) errors.push(`Graph exceeds ${MAX_GRAPH_NODES} nodes`);
  if (graph.links.length > MAX_GRAPH_LINKS) errors.push(`Graph exceeds ${MAX_GRAPH_LINKS} links`);

  const nodeIds = new Set<string>();
  const linkIds = new Set<string>();
  for (const [index, node] of graph.nodes.entries()) {
    const label = node?.label || `Node ${index + 1}`;
    if (!node || typeof node !== "object") { errors.push(`${label}: node must be an object`); continue; }
    if (typeof node.id !== "string" || !node.id.trim() || nodeIds.has(node.id)) errors.push(`${label}: missing or duplicate ID`);
    else nodeIds.add(node.id);
    if (!typeSet.has(node.type)) errors.push(`${label}: unsupported type ${String(node.type)}`);
    if (typeof node.label !== "string" || node.label.length > 120) errors.push(`${label}: invalid label`);
    if (typeof node.enabled !== "boolean") errors.push(`${label}: enabled must be boolean`);
    if (!node.position || !finite(node.position.x) || !finite(node.position.y)) errors.push(`${label}: invalid position`);
    if (!node.params || typeof node.params !== "object" || Array.isArray(node.params) || !safeJson(node.params)) {
      errors.push(`${label}: params must be bounded JSON data with finite numbers`);
    }
  }

  for (const [index, link] of graph.links.entries()) {
    const label = `Link ${index + 1}`;
    if (!link || typeof link !== "object") { errors.push(`${label}: link must be an object`); continue; }
    if (typeof link.id !== "string" || !link.id.trim() || linkIds.has(link.id)) errors.push(`${label}: missing or duplicate ID`);
    else linkIds.add(link.id);
    if (!nodeIds.has(link.from) || !nodeIds.has(link.to)) errors.push(`${label}: references a missing node`);
    if (link.from === link.to) errors.push(`${label}: self-links are not allowed`);
    if (typeof link.fromPort !== "string" || !link.fromPort || link.fromPort.length > 80) errors.push(`${label}: invalid source port`);
    if (typeof link.toPort !== "string" || !link.toPort || link.toPort.length > 80) errors.push(`${label}: invalid destination port`);
  }

  if (errors.length === 0) {
    const order = topologicalOrder(graph);
    if (order.length !== graph.nodes.length) errors.push("Effect graph contains a cycle");
    if (!graph.nodes.some(node => node.type === "Output")) warnings.push("Graph has no Output node");
    if (!graph.nodes.some(node => node.type === "Emitter")) warnings.push("Graph has no Emitter node");
  }
  return { valid: errors.length === 0, errors, warnings };
}

/** Stable Kahn ordering: ties preserve the original node order. */
export function topologicalOrder(graph: Pick<EffectGraph, "nodes" | "links">): GraphNode[] {
  const index = new Map(graph.nodes.map((node, i) => [node.id, i]));
  const indegree = new Map(graph.nodes.map(node => [node.id, 0]));
  const outgoing = new Map(graph.nodes.map(node => [node.id, [] as string[]]));
  for (const link of graph.links) {
    if (!indegree.has(link.from) || !indegree.has(link.to)) continue;
    indegree.set(link.to, (indegree.get(link.to) || 0) + 1);
    outgoing.get(link.from)!.push(link.to);
  }
  const ready = graph.nodes.filter(node => indegree.get(node.id) === 0);
  const result: GraphNode[] = [];
  while (ready.length) {
    ready.sort((a, b) => (index.get(a.id) || 0) - (index.get(b.id) || 0));
    const node = ready.shift()!;
    result.push(node);
    for (const target of outgoing.get(node.id) || []) {
      const next = (indegree.get(target) || 0) - 1;
      indegree.set(target, next);
      if (next === 0) {
        const candidate = graph.nodes.find(item => item.id === target);
        if (candidate) ready.push(candidate);
      }
    }
  }
  return result;
}

/** Create a clean graph object; does not silently repair malformed input. */
export function createEmptyGraph(): EffectGraph {
  return { version: GRAPH_VERSION, nodes: [], links: [] };
}
