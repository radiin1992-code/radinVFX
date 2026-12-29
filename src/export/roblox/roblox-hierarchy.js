// Preserve Roblox Explorer hierarchy when the editor exports a flat scene list.
// Parent IDs become actual Instance children; slash-separated names create nested Models.
const xmlEscape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
}[ch]));

function renameRootInstance(xml, name) {
  const replacement = '<string name="Name">' + xmlEscape(name) + '</string>';
  return String(xml).replace(/<string\s+name=["']Name["']\s*>[\s\S]*?<\/string>/, replacement);
}

function appendRootChildren(xml, children) {
  if (!children) return xml;
  const end = String(xml).lastIndexOf('</Item>');
  if (end < 0) throw new Error('Roblox export item has no closing Item element');
  return xml.slice(0, end) + children + xml.slice(end);
}

function modelGroup(name, inner, index) {
  return '<Item class="Model" referent="RBX_RADINVFX_GROUP_' + index +
    '"><Properties><string name="Name">' + xmlEscape(name) +
    '</string></Properties>' + inner + '</Item>';
}

/**
 * entries: [{ id, parentId?, name, xml }]
 * Returns a nested XML body suitable for insertion inside the export root Model.
 */
export function nestRobloxInstances(entries) {
  if (!Array.isArray(entries)) throw new TypeError('Roblox hierarchy entries must be an array');
  const byId = new Map();
  const records = [];

  for (const entry of entries) {
    if (!entry || entry.id == null || typeof entry.xml !== 'string' || !entry.xml.trim()) {
      throw new Error('Every Roblox hierarchy entry needs an ID and XML');
    }
    const id = String(entry.id);
    if (byId.has(id)) throw new Error('Duplicate Roblox hierarchy entry ID: ' + id);
    const rawName = String(entry.name || 'Object');
    const segments = rawName.split('/').map(part => part.trim()).filter(Boolean).slice(0, 12);
    const path = segments.length ? segments : ['Object'];
    const record = {
      id,
      parentId: entry.parentId == null || entry.parentId === '' ? null : String(entry.parentId),
      path,
      xml: renameRootInstance(entry.xml, path[path.length - 1]),
      children: []
    };
    byId.set(id, record);
    records.push(record);
  }

  const roots = [];
  const warnings = [];
  for (const record of records) {
    if (record.parentId && byId.has(record.parentId)) {
      if (record.parentId === record.id) throw new Error('Roblox hierarchy contains a self-parent cycle');
      byId.get(record.parentId).children.push(record);
    } else {
      if (record.parentId) warnings.push('Parent ' + record.parentId + ' was not exported; ' + record.path.join('/') + ' was placed at the model root.');
      roots.push(record);
    }
  }

  const active = new Set();
  const rendered = new Set();
  let groupIndex = 0;
  function render(record) {
    if (active.has(record.id)) throw new Error('Roblox hierarchy contains a parent cycle at ' + record.path.join('/'));
    active.add(record.id);
    rendered.add(record.id);
    let xml = appendRootChildren(record.xml, record.children.map(render).join(''));
    active.delete(record.id);
    for (const groupName of record.path.slice(0, -1).reverse()) {
      xml = modelGroup(groupName, xml, ++groupIndex);
    }
    return xml;
  }

  const xml = roots.map(render).join('');
  if (rendered.size !== records.length) throw new Error('Roblox hierarchy contains a parent cycle or unreachable parent chain');
  return { xml, warnings, objectCount: records.length, groupCount: groupIndex };
}
