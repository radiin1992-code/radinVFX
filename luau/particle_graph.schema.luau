--!strict
-- Typed Luau shape for optional Roblox-facing graph adapters.
export type ForceNode = { id: string, type: "Force", x: number, y: number, z: number, enabled: boolean? }
export type DragNode = { id: string, type: "Drag", amount: number, enabled: boolean? }
export type ColorOverLifeNode = { id: string, type: "ColorOverLife", startColor: string, endColor: string, enabled: boolean? }
export type SizeOverLifeNode = { id: string, type: "SizeOverLife", startSize: number, endSize: number, enabled: boolean? }
export type Node = ForceNode | DragNode | ColorOverLifeNode | SizeOverLifeNode
export type Link = { from: string, to: string }
export type Graph = { nodes: {Node}, links: {Link} }
