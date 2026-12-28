const safeJson=value=>JSON.stringify(value,(key,v)=>typeof v==='number'&&!Number.isFinite(v)?0:v);
export function buildBlenderSceneScript({objects=[],tracks={},characterClip=null,sceneName='radinVFX Scene',fps=30,duration=10,meshResolver=null,timelineEvents=[]}={}){
 const payload={sceneName,objects:objects.map(o=>({id:o.id,name:o.name,className:o.className,parent:o.parent||o.properties?.parent||null,position:o.position||[0,0,0],rotation:o.rotation||[0,0,0],size:o.size||[1,1,1],color:o.color||'#9b83e8',transparency:o.transparency||0,properties:(()=>{const p={...(o.properties||{})};delete p.customMeshData;delete p.meshData;return p})(),mesh:(()=>{const raw=o.properties?.customMeshData||o.properties?.meshData||o.meshData||meshResolver?.(o);return raw?{positions:Array.from(raw.positions||[]),indices:Array.from(raw.indices||[]),uvs:Array.from(raw.uvs||[]),faceColors:Array.from(raw.faceColors||[])}:null})(),audioEmitters:o.audioEmitters||o.properties?.audioEmitters||[]})),tracks,characterClip,timelineEvents,fps,duration};
 const json=safeJson(payload);
 const py=`# radinVFX -> Blender scene bridge
# Generated scene builder. Run from Blender's Scripting workspace.
# Tested source format: radinVFX scene JSON payload embedded below.
import bpy, json, math, os
from mathutils import Euler, Vector, Quaternion
DATA = json.loads(${JSON.stringify(json)})
scene = bpy.context.scene
scene.name = DATA.get("sceneName", "radinVFX Scene")
scene.render.fps = max(1, min(240, int(DATA.get("fps", 30))))
scene.frame_end = max(1, int(float(DATA.get("duration", 10)) * scene.render.fps))
# Rebuild only objects created by this bridge; preserve unrelated startup objects.
for obj in list(bpy.data.objects):
    if obj.get("radinvfx_generated"):
        bpy.data.objects.remove(obj, do_unlink=True)
def hex_rgb(value):
    raw = str(value or "#9b83e8").lstrip("#")
    if len(raw) != 6: raw = "9b83e8"
    return tuple(int(raw[i:i+2],16)/255.0 for i in (0,2,4))
def make_material(row):
    props = row.get("properties") or {}
    rgb = hex_rgb(row.get("color"))
    mat = bpy.data.materials.new((row.get("name") or "Material") + "_Radin")
    material_alpha = max(0.0,min(1.0,1.0-float(row.get("transparency",0))))
    mat.diffuse_color = (*rgb, material_alpha)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
        # Viewport alpha alone does not affect rendered Principled materials.
        if "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = material_alpha
        if material_alpha < 0.999:
            if hasattr(mat,"surface_render_method"):
                mat.surface_render_method = "DITHERED"
            elif hasattr(mat,"blend_method"):
                mat.blend_method = "BLEND"
        bsdf.inputs["Roughness"].default_value = max(.04,min(1.0,float(props.get("roughness",.72))))
        bsdf.inputs["Metallic"].default_value = max(0.0,min(1.0,float(props.get("metalness",0))))
        # Preserve the expanded Principled material controls used by the studio.
        for socket, key, low, high in (("Coat Weight","clearcoat",0.0,1.0),("Transmission Weight","transmission",0.0,1.0),("IOR","ior",1.0,2.5),("Emission Strength","emissiveIntensity",0.0,100.0)):
            if socket in bsdf.inputs and key in props:
                bsdf.inputs[socket].default_value = max(low,min(high,float(props.get(key,0))))
        emission = props.get("emissiveColor", props.get("emissionColor"))
        if emission and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*hex_rgb(emission),1.0)
        elif emission and "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = (*hex_rgb(emission),1.0)
        alpha = max(0.0,min(1.0,1.0-float(row.get("transparency",0))))
        bsdf.inputs["Alpha"].default_value = alpha
        if alpha < .999:
            if hasattr(mat,'surface_render_method'): mat.surface_render_method = 'DITHERED'
            elif hasattr(mat,'blend_method'): mat.blend_method = 'BLEND'
        texture_data = props.get("textureData")
        if isinstance(texture_data, str) and texture_data.startswith("data:image/"):
            import base64, tempfile, mimetypes
            image_path = None
            try:
                header, encoded = texture_data.split(",", 1)
                if ";base64" not in header.lower():
                    raise ValueError("Embedded texture must use base64 data")
                mime_type = header[5:].split(";",1)[0].lower()
                suffix = mimetypes.guess_extension(mime_type) or ".img"
                if suffix == ".jpe": suffix = ".jpg"
                image_bytes = base64.b64decode(encoded, validate=True)
                if not image_bytes:
                    raise ValueError("Embedded texture is empty")
                with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as handle:
                    handle.write(image_bytes)
                    image_path = handle.name
                image = bpy.data.images.load(image_path, check_existing=True)
                image.pack()
                tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
                tex.image = image
                mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
            except Exception as exc:
                print("RadinVFX texture import warning:", exc)
            finally:
                if image_path and os.path.exists(image_path):
                    try: os.unlink(image_path)
                    except OSError as cleanup_exc: print("RadinVFX texture temp cleanup warning:", cleanup_exc)
    return mat
rigged_armatures = {}
particle_settings_by_id = {}
def set_key_easing(obj, data_path, frame, easing):
    value = str(easing or "linear").lower().replace("-","_")
    if not obj or not obj.animation_data or not obj.animation_data.action: return
    action = obj.animation_data.action
    curves = []
    # Blender <= 4.3 exposes Action.fcurves; Blender 4.4+ stores curves in layered channel bags.
    legacy = None
    # In some Blender releases, merely reading Action.fcurves on a layered
    # action raises RuntimeError instead of returning an empty collection.
    try: legacy = getattr(action,"fcurves",None)
    except Exception: legacy = None
    if legacy is not None:
        try: curves.extend(list(legacy))
        except Exception: pass
    if not curves:
        slot = getattr(obj.animation_data,"action_slot",None)
        for layer in getattr(action,"layers",[]):
            for strip in getattr(layer,"strips",[]):
                channelbag = None
                if slot is not None and hasattr(strip,"channelbag"):
                    try: channelbag = strip.channelbag(slot,ensure=False)
                    except Exception: channelbag = None
                if channelbag is not None:
                    curves.extend(list(getattr(channelbag,"fcurves",[])))
    if value == "step":
        interpolation = "CONSTANT"; mode = "AUTO"
    elif value == "linear":
        interpolation = "LINEAR"; mode = "AUTO"
    else:
        # Blender's native interpolation enum is BEZIER/LINEAR/CONSTANT.
        # Easing direction is preserved with the keyframe's easing mode.
        interpolation = "BEZIER"
        if value in ("in","ease_in"): mode = "EASE_IN"
        elif value in ("out","ease_out"): mode = "EASE_OUT"
        elif value in ("in_out","ease_in_out") or value.endswith("_in_out"): mode = "EASE_IN_OUT"
        elif value.endswith("_in"): mode = "EASE_IN"
        elif value.endswith("_out"): mode = "EASE_OUT"
        else: mode = "AUTO"
    for fc in curves:
        if fc.data_path != data_path: continue
        for point in fc.keyframe_points:
            if abs(float(point.co.x)-float(frame)) < .001:
                point.interpolation = interpolation
                if hasattr(point,"easing"): point.easing = mode
                if interpolation == "BEZIER" and hasattr(point,"handle_left_type"):
                    point.handle_left_type = "AUTO_CLAMPED"
                    point.handle_right_type = "AUTO_CLAMPED"
        fc.update()
def set_all_action_interpolation(obj, interpolation="LINEAR"):
    # Blender <= 4.3 exposes Action.fcurves; Blender 4.4+ uses layered
    # actions and channel bags. Particle bake keys must stay linear in both.
    if not obj or not obj.animation_data or not obj.animation_data.action: return
    action = obj.animation_data.action
    curves = []
    legacy = getattr(action,"fcurves",None)
    if legacy is not None:
        try: curves.extend(list(legacy))
        except Exception: pass
    if not curves:
        slot = getattr(obj.animation_data,"action_slot",None)
        for layer in getattr(action,"layers",[]):
            for strip in getattr(layer,"strips",[]):
                channelbag = None
                if slot is not None and hasattr(strip,"channelbag"):
                    try: channelbag = strip.channelbag(slot,ensure=False)
                    except Exception: channelbag = None
                if channelbag is not None:
                    curves.extend(list(getattr(channelbag,"fcurves",[])))
    for curve in curves:
        for point in curve.keyframe_points:
            point.interpolation = interpolation
        curve.update()
def create_rig_for_mesh(obj, rig, object_id):
    bones = rig.get("bones") or []
    if not bones: return None
    arm_data = bpy.data.armatures.new((obj.name or "Mesh")+"_RadinRig")
    arm = bpy.data.objects.new(arm_data.name, arm_data); bpy.context.collection.objects.link(arm)
    arm["radinvfx_generated"] = True
    bpy.context.view_layer.objects.active = arm; arm.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    edit_by_id = {}; names_by_id = {}
    for item in bones:
        bone_id = str(item.get("id","")); bone_name = str(item.get("name") or bone_id)
        if not bone_id: continue
        eb = arm_data.edit_bones.new(bone_name)
        head = Vector(item.get("position",[0,0,0]))
        eb.head = head; eb.tail = head + Vector((0,.25,0))
        edit_by_id[bone_id] = eb; names_by_id[bone_id] = bone_name
    for item in bones:
        bone_id = str(item.get("id","")); parent_id = str(item.get("parent") or "")
        if bone_id in edit_by_id and parent_id in edit_by_id: edit_by_id[bone_id].parent = edit_by_id[parent_id]
    bpy.ops.object.mode_set(mode='OBJECT'); arm.select_set(False)
    weights = rig.get("weights") or []
    for bone_id, bone_name in names_by_id.items():
        group = obj.vertex_groups.new(name=bone_name)
        for vertex_index, row in enumerate(weights):
            for influence in row or []:
                if str(influence.get("boneId")) == bone_id:
                    weight = max(0.0,min(1.0,float(influence.get("weight",0))))
                    if weight > 0: group.add([vertex_index],weight,'REPLACE')
    modifier = obj.modifiers.new("RadinVFX Armature","ARMATURE"); modifier.object = arm
    obj.parent = arm
    arm["radinvfx_bone_names_json"] = json.dumps(names_by_id,ensure_ascii=False)
    rigged_armatures[str(object_id)] = arm
    return arm
def make_object(row):
    name = str(row.get("name") or row.get("className") or "Object")
    mesh_data = row.get("mesh")
    if mesh_data and mesh_data.get("positions") and mesh_data.get("indices"):
        verts = [tuple(mesh_data["positions"][i:i+3]) for i in range(0,len(mesh_data["positions"]),3)]
        faces = [tuple(mesh_data["indices"][i:i+3]) for i in range(0,len(mesh_data["indices"]),3)]
        mesh = bpy.data.meshes.new(name+"_Mesh")
        mesh.from_pydata(verts, [], faces); mesh.update()
        uv_values = mesh_data.get("uvs") or []
        if len(uv_values) == len(verts)*2:
            layer = mesh.uv_layers.new(name="UVMap")
            for poly in mesh.polygons:
                for loop_index in poly.loop_indices:
                    vi = mesh.loops[loop_index].vertex_index
                    layer.data[loop_index].uv = (uv_values[vi*2],uv_values[vi*2+1])
        # Import per-face or per-corner colors into a native Blender color attribute.
        face_colors = mesh_data.get("faceColors") or []
        if face_colors:
            try:
                colors = mesh.color_attributes.new(name="RadinVFX_Color",type="FLOAT_COLOR",domain="CORNER")
                for poly in mesh.polygons:
                    for loop_index in poly.loop_indices:
                        vi = mesh.loops[loop_index].vertex_index
                        # Accept per-corner, per-face, or per-vertex color payloads.
                        if len(face_colors) == len(mesh.loops):
                            color_index = loop_index
                        elif len(face_colors) == len(mesh.polygons):
                            color_index = poly.index
                        else:
                            color_index = vi
                        raw = face_colors[color_index] if color_index < len(face_colors) else None
                        if isinstance(raw,(list,tuple)) and len(raw) >= 3:
                            rgba = [max(0.0,min(1.0,float(v))) for v in raw[:4]]
                            if len(rgba) == 3: rgba.append(1.0)
                            colors.data[loop_index].color = rgba
            except Exception as exc: print("RadinVFX vertex color import warning:",exc)
        obj = bpy.data.objects.new(name,mesh); bpy.context.collection.objects.link(obj)
    else:
        kind = row.get("className")
        if kind in ("PointLight","SpotLight","SurfaceLight"):
            data = bpy.data.lights.new(name+"_Light", 'POINT' if kind=="PointLight" else ('SPOT' if kind=="SpotLight" else 'AREA'))
            obj = bpy.data.objects.new(name,data); bpy.context.collection.objects.link(obj)
            light_props = row.get("properties") or {}
            data.energy = max(0.0,min(100000000.0,float(light_props.get("brightness",1))*100))
            data.color = hex_rgb(row.get("color"))
            data.cutoff_distance = max(.1,min(100000.0,float(light_props.get("range",8))))
            if kind == "SpotLight":
                if hasattr(data,"spot_size"): data.spot_size = max(.01,min(math.pi,float(light_props.get("angle",45))*math.pi/180.0))
                if hasattr(data,"spot_blend"): data.spot_blend = max(0.0,min(1.0,float(light_props.get("spotBlend",.15))))
            if kind == "SurfaceLight":
                if hasattr(data,"shape"): data.shape = "DISK"
                if hasattr(data,"size"): data.size = max(.01,min(10000.0,float(light_props.get("size",1))))
                if hasattr(data,"size_y"): data.size_y = max(.01,min(10000.0,float(light_props.get("sizeY",1))))
            if hasattr(data,"use_shadow"): data.use_shadow = bool(light_props.get("shadows",True))
        elif kind == "Camera":
            data=bpy.data.cameras.new(name+"_Camera");obj=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(obj)
            camera_props = row.get("properties") or {}
            data.lens = max(1.0,min(500.0,float(camera_props.get("focalLength",50))))
            data.clip_start = max(.001,min(100.0,float(camera_props.get("nearClip",.1))))
            data.clip_end = max(data.clip_start+.01,min(1000000.0,float(camera_props.get("farClip",1000))))
            if hasattr(data,"dof") and camera_props.get("depthOfField"):
                data.dof.use_dof = True
                data.dof.focus_distance = max(.01,min(100000.0,float(camera_props.get("focusDistance",10))))
                data.dof.aperture_fstop = max(.1,min(64.0,float(camera_props.get("fStop",2.8))))
        elif kind == "ParticleEmitter":
            bpy.ops.mesh.primitive_plane_add(size=.12);obj=bpy.context.object;obj.name=name
            obj.display_type='WIRE'
        elif kind in ("Beam","Trail","Attachment","Sound","SoundEffect","Folder","Model","Workspace","SpecialMesh","MeshPart","UnionOperation"):
            obj=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(obj)
            obj.empty_display_type='SPHERE' if kind=="SpecialMesh" else 'PLAIN_AXES'
            obj.empty_display_size=.18
        else:
            shape = (row.get("properties") or {}).get("shape", kind)
            if shape in ("Sphere","Ball"):
                bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16);obj=bpy.context.object;obj.name=name
            elif shape == "Cylinder":
                bpy.ops.mesh.primitive_cylinder_add(vertices=32);obj=bpy.context.object;obj.name=name
            elif shape == "Wedge":
                bpy.ops.mesh.primitive_cube_add(size=1);obj=bpy.context.object;obj.name=name
                bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.bisect(plane_co=(0,0,0),plane_no=(0,1,1));bpy.ops.object.mode_set(mode='OBJECT')
            else:
                bpy.ops.mesh.primitive_cube_add(size=1, location=(0,0,0));obj=bpy.context.object;obj.name=name
    obj["radinvfx_generated"] = True
    obj["radinvfx_id"] = str(row.get("id",""))
    obj["radinvfx_class"] = str(row.get("className",""))
    obj.location = Vector(row.get("position",[0,0,0]))
    obj.rotation_euler = Euler(row.get("rotation",[0,0,0]),'XYZ')
    if row.get("className") not in ("PointLight","SpotLight","SurfaceLight","Camera"):
        obj.scale = Vector(row.get("size",[1,1,1]))
    props = row.get("properties") or {}
    # Accept all graph containers emitted by the editor: graph.nodes, graph arrays,
    # graphNodes, or a top-level nodes array. Node controls may live in params,
    # properties, or data depending on the editor version.
    graph_data = props.get("graph") or props.get("graphNodes") or props.get("nodes") or []
    raw_graph_nodes = graph_data.get("nodes",[]) if isinstance(graph_data,dict) else graph_data
    graph_nodes = []
    for raw_node in raw_graph_nodes or []:
        if not isinstance(raw_node,dict): continue
        normalized_node = dict(raw_node)
        for nested_key in ("data","properties","params"):
            nested = raw_node.get(nested_key)
            if isinstance(nested,dict): normalized_node.update(nested)
        # Node-editor sockets are often serialized as inputs: {socket: {value: ...}}
        # or inputs: {socket: scalar}. Flatten values without discarding raw node data.
        # Socket payloads may be stored on the node itself or inside its
        # data/properties/params envelope. Prefer the outermost explicitly
        # serialized input map, then merge any missing socket values.
        socket_sources = [raw_node.get("inputs")]
        for nested_key in ("data","properties","params"):
            nested = raw_node.get(nested_key)
            if isinstance(nested,dict): socket_sources.append(nested.get("inputs"))
        seen_socket_names = set()
        for socket_inputs in socket_sources:
            if not isinstance(socket_inputs,dict): continue
            for socket_name, socket_value in socket_inputs.items():
                if socket_name in seen_socket_names: continue
                resolved = None
                has_resolved = False
                if isinstance(socket_value,dict):
                    for value_key in ("value","defaultValue","currentValue"):
                        if value_key in socket_value:
                            resolved = socket_value[value_key]
                            has_resolved = True
                            break
                elif isinstance(socket_value,(str,int,float,bool,list,tuple)):
                    resolved = socket_value
                    has_resolved = True
                if has_resolved:
                    normalized_node[socket_name] = resolved
                    seen_socket_names.add(socket_name)
        graph_nodes.append(normalized_node)
    if obj.type == 'MESH':
        material = make_material(row)
        obj.data.materials.append(material)
        # Connect imported vertex colors to the Principled shader, not just store an unused attribute.
        if material.use_nodes and obj.data.color_attributes.get("RadinVFX_Color"):
            try:
                bsdf = material.node_tree.nodes.get("Principled BSDF")
                if bsdf and "Base Color" in bsdf.inputs:
                    color_node = material.node_tree.nodes.new("ShaderNodeVertexColor")
                    color_node.layer_name = "RadinVFX_Color"
                    material.node_tree.links.new(color_node.outputs["Color"],bsdf.inputs["Base Color"])
            except Exception as exc: print("RadinVFX vertex color shader link warning:",exc)
        # Translate the editable RadinVFX modifier stack into native Blender modifiers.
        modifier_types = {
            "bevel":"BEVEL", "subdivision":"SUBSURF", "subsurf":"SUBSURF",
            "solidify":"SOLIDIFY", "mirror":"MIRROR", "array":"ARRAY",
            "decimate":"DECIMATE", "weightednormal":"WEIGHTED_NORMAL",
            "triangulate":"TRIANGULATE", "smooth":"SMOOTH", "displace":"DISPLACE"
        }
        for item in (props.get("modifiers") or []):
            if not isinstance(item,dict) or item.get("enabled",True) is False: continue
            kind = str(item.get("type") or item.get("name") or "").lower().replace(" ","").replace("_","")
            native_type = modifier_types.get(kind)
            if not native_type: continue
            try:
                modifier = obj.modifiers.new(str(item.get("name") or kind.title()),native_type)
                if native_type == "BEVEL":
                    modifier.width=max(0.0,min(10.0,float(item.get("width",item.get("amount",.1)))))
                    modifier.segments=max(1,min(16,int(item.get("segments",3))))
                elif native_type == "SUBSURF":
                    modifier.levels=max(0,min(6,int(item.get("levels",item.get("subdivisions",2)))))
                    modifier.render_levels=max(0,min(6,int(item.get("renderLevels",modifier.levels))))
                elif native_type == "SOLIDIFY": modifier.thickness=max(-10.0,min(10.0,float(item.get("thickness",.1))))
                elif native_type == "MIRROR":
                    axes=item.get("axes",["x"]);modifier.use_axis[0]="x" in axes;modifier.use_axis[1]="y" in axes;modifier.use_axis[2]="z" in axes
                elif native_type == "ARRAY":
                    modifier.count=max(1,min(1000,int(item.get("count",2))))
                    offset=item.get("relativeOffset",[1,0,0]);modifier.relative_offset_displace=tuple(float(v) for v in offset[:3])
                elif native_type == "DECIMATE": modifier.ratio=max(.01,min(1.0,float(item.get("ratio",.5))))
                elif native_type == "DISPLACE": modifier.strength=max(-100.0,min(100.0,float(item.get("strength",.1))))
                elif native_type == "SMOOTH": modifier.factor=max(0.0,min(2.0,float(item.get("factor",.5))))
            except Exception as exc: print("RadinVFX modifier skipped:",kind,exc)
    props = row.get("properties") or {}
    if obj.type == 'MESH' and isinstance(props.get("rigData"),dict):
        try: create_rig_for_mesh(obj,props["rigData"],row.get("id",""))
        except Exception as exc: print("RadinVFX rig import warning:",exc)
    # Preserve effect/audio authoring data as inspectable custom properties in Blender.
    for key in ("rate","lifetime","speed","spreadAngle","gravity","drag","maxParticles","texture","flipbookRows","flipbookColumns","orientation","emitterShape","meshId","textureId","soundId","volume","playbackSpeed","looped","roughness","metalness"):
        if key in props and isinstance(props[key],(str,int,float,bool)): obj["radinvfx_"+key] = props[key]
    if row.get("className") == "ParticleEmitter":
        obj["radinvfx_vfx_graph_json"] = json.dumps({"graph":props.get("graph",[]),"links":props.get("links",[]),"properties":props},ensure_ascii=False)
        if hasattr(bpy.ops.object, "particle_system_add"):
            try:
                bpy.context.view_layer.objects.active = obj
                obj.select_set(True)
                bpy.ops.object.particle_system_add()
                settings = obj.particle_systems[-1].settings
                emission_rate = max(0.0,float(props.get("rate",20)))
                requested_count = props.get("maxParticles")
                if requested_count is None: requested_count = emission_rate * max(.1,float(DATA.get("duration",10)))
                settings.count = max(1,min(100000,int(requested_count)))
                settings.frame_start = max(1,int(props.get("startFrame",1)))
                settings.frame_end = max(settings.frame_start+1,min(scene.frame_end,int(props.get("endFrame",scene.frame_end))))
                settings.lifetime = max(.1,min(10000.0,float(props.get("lifetime",1.6))))
                settings.normal_factor = max(-1000.0,min(1000.0,float(props.get("speed",3.5))))
                settings.particle_size = max(.001,min(100.0,float(props.get("particleSize",.12))))
                if hasattr(settings,"factor_random"):
                    settings.factor_random = max(0.0,min(1.0,float(props.get("spreadAngle",45))/180.0))
                if hasattr(settings,"size_random"):
                    settings.size_random = max(0.0,min(1.0,float(props.get("sizeRandom",0))))
                if hasattr(settings,"use_rotations"):
                    settings.use_rotations = bool(props.get("rotateParticles",True))
                if hasattr(settings,"rotation_mode") and props.get("orientation") in ("velocity","normal","global_x","global_y","global_z"):
                    settings.rotation_mode = props.get("orientation")
                if hasattr(settings,"angular_velocity_factor"):
                    settings.angular_velocity_factor = max(-10.0,min(10.0,float(props.get("angularSpeed",0))))
                if hasattr(settings,"effector_weights") and hasattr(settings.effector_weights,"gravity"):
                    settings.effector_weights.gravity = max(0.0,min(10.0,float(props.get("gravity",1))))
                graph_drag = next((node for node in graph_nodes if isinstance(node,dict) and node.get("type") == "Drag" and node.get("enabled",True) is not False),None)
                drag_amount = graph_drag.get("amount",props.get("drag",0)) if graph_drag else props.get("drag",0)
                if hasattr(settings,"drag_factor"):
                    settings.drag_factor = max(0.0,min(1.0,float(drag_amount)))
                size_node = next((node for node in graph_nodes if isinstance(node,dict) and node.get("type") == "SizeOverLife" and node.get("enabled",True) is not False),None)
                if size_node:
                    settings.particle_size = max(.001,min(100.0,float(size_node.get("startSize",props.get("particleSize",.12)))))
                    settings["radinvfx_size_over_life_json"] = json.dumps(size_node,ensure_ascii=False)
                color_node = next((node for node in graph_nodes if isinstance(node,dict) and node.get("type") == "ColorOverLife" and node.get("enabled",True) is not False),None)
                if color_node:
                    settings["radinvfx_color_over_life_json"] = json.dumps(color_node,ensure_ascii=False)
                alpha_node = next((node for node in graph_nodes if isinstance(node,dict) and node.get("type") == "AlphaOverLife" and node.get("enabled",True) is not False),None)
                if alpha_node:
                    settings["radinvfx_alpha_over_life_json"] = json.dumps(alpha_node,ensure_ascii=False)
                rotation_node = next((node for node in graph_nodes if isinstance(node,dict) and node.get("type") == "RotationOverLife" and node.get("enabled",True) is not False),None)
                if rotation_node:
                    settings["radinvfx_rotation_over_life_json"] = json.dumps(rotation_node,ensure_ascii=False)
                if color_node or alpha_node:
                    try:
                        particle_mat = bpy.data.materials.new((name or "RadinVFX")+" Particle Life")
                        particle_mat.use_nodes = True
                        if hasattr(particle_mat,"surface_render_method"): particle_mat.surface_render_method = "DITHERED"
                        elif hasattr(particle_mat,"blend_method"): particle_mat.blend_method = "BLEND"
                        nodes = particle_mat.node_tree.nodes
                        links = particle_mat.node_tree.links
                        bsdf = nodes.get("Principled BSDF")
                        info = nodes.new("ShaderNodeParticleInfo")
                        age_ratio = nodes.new("ShaderNodeMath"); age_ratio.operation = "DIVIDE"
                        links.new(info.outputs["Age"],age_ratio.inputs[0]); links.new(info.outputs["Lifetime"],age_ratio.inputs[1])
                        if bsdf and color_node:
                            ramp = nodes.new("ShaderNodeValToRGB")
                            ramp.color_ramp.elements[0].color = (*hex_rgb(color_node.get("startColor")),1.0)
                            ramp.color_ramp.elements[1].color = (*hex_rgb(color_node.get("endColor")),1.0)
                            links.new(age_ratio.outputs[0],ramp.inputs["Fac"])
                            links.new(ramp.outputs["Color"],bsdf.inputs["Base Color"])
                        if bsdf and alpha_node:
                            alpha = nodes.new("ShaderNodeMath"); alpha.operation = "MULTIPLY_ADD"
                            start_alpha = max(0.0,min(1.0,float(alpha_node.get("startAlpha",1))))
                            end_alpha = max(0.0,min(1.0,float(alpha_node.get("endAlpha",0))))
                            alpha.inputs[1].default_value = end_alpha-start_alpha
                            alpha.inputs[2].default_value = start_alpha
                            links.new(age_ratio.outputs[0],alpha.inputs[0])
                            links.new(alpha.outputs[0],bsdf.inputs["Alpha"])
                        if hasattr(obj.data,"materials"):
                            obj.data.materials.append(particle_mat)
                            if hasattr(settings,"material"): settings.material = len(obj.data.materials)
                    except Exception as exc: print("RadinVFX particle lifetime material warning:",exc)
                particle_settings_by_id[str(row.get("id",""))] = settings
            except Exception as exc: print("RadinVFX native particle conversion warning:",exc)
        # Convert supported force-like graph nodes into editable native Blender effectors.
        force_map = {"GRAVITY":"WIND","RADIAL":"FORCE","REPULSOR":"FORCE","ATTRACTOR":"FORCE","TORNADO":"VORTEX","CURL_NOISE":"TURBULENCE","NOISE":"TURBULENCE","TURBULENCE":"TURBULENCE","WIND":"WIND","VORTEX":"VORTEX","ORBIT":"VORTEX","HARMONIC":"HARMONIC","FORCE":"FORCE"}
        force_rows = list(props.get("forceFields") or props.get("forces") or [])
        graph_force_types = {"Force":"WIND","Gravity":"GRAVITY","Turbulence":"TURBULENCE","Attractor":"ATTRACTOR","Repulsor":"REPULSOR","RadialForce":"RADIAL","Vortex":"VORTEX","Tornado":"TORNADO","Noise":"NOISE","CurlNoise":"CURL_NOISE","Wind":"WIND","Orbit":"ORBIT"}
        for graph_node in graph_nodes:
            if not isinstance(graph_node,dict) or graph_node.get("enabled",True) is False: continue
            graph_type = graph_force_types.get(str(graph_node.get("type","")))
            if graph_type:
                force_rows.append({"type":graph_type,"name":graph_node.get("name"),"strength":graph_node.get("strength",math.sqrt(sum(float(graph_node.get(axis,0))**2 for axis in ("x","y","z")))),"flow":graph_node.get("lift",0),"noise":graph_node.get("frequency",graph_node.get("strength",1)),"seed":graph_node.get("seed",0),"distance":graph_node.get("radius",10),"position":[graph_node.get("x",0),graph_node.get("y",0),graph_node.get("z",0)] if graph_type not in ("FORCE","GRAVITY","WIND") else [0,0,0],"direction":[graph_node.get("x",0),graph_node.get("y",-1 if graph_type == "GRAVITY" else 0),graph_node.get("z",0)]})
        # PlaneCollision and Collision graph nodes become real collision surfaces.
        for collision_node in graph_nodes:
            if not isinstance(collision_node,dict) or collision_node.get("enabled",True) is False: continue
            collision_type = str(collision_node.get("type",""))
            if collision_type not in ("PlaneCollision","Collision"): continue
            try:
                if collision_type == "PlaneCollision":
                    normal = Vector([float(collision_node.get("nx",0)),float(collision_node.get("ny",1)),float(collision_node.get("nz",0))])
                    if normal.length < 1e-8: normal = Vector((0,1,0))
                    normal.normalize()
                    offset = float(collision_node.get("offset",0))
                    restitution = float(collision_node.get("restitution",.55))
                    friction = float(collision_node.get("friction",.2))
                    plane_location = obj.location + normal * offset
                else:
                    normal = Vector((0,1,0))
                    restitution = float(collision_node.get("restitution",.55))
                    friction = float(collision_node.get("friction",.2))
                    plane_location = obj.location + Vector((0,float(collision_node.get("floorY",0)),0))
                bpy.ops.mesh.primitive_plane_add(size=max(.1,min(10000.0,float(collision_node.get("size",100)))), location=plane_location)
                collision_obj = bpy.context.object
                collision_obj.name = str(collision_node.get("name") or ("RadinVFX Collision · "+name))
                collision_obj.rotation_euler = normal.to_track_quat("Z","Y").to_euler()
                collision_obj["radinvfx_generated"] = True
                collision_obj["radinvfx_collision_node"] = collision_type
                collision_obj.modifiers.new(name="RadinVFX Collision",type="COLLISION")
                if getattr(collision_obj,"collision",None):
                    if hasattr(collision_obj.collision,"damping_factor"): collision_obj.collision.damping_factor = max(0.0,min(1.0,1.0-restitution))
                    if hasattr(collision_obj.collision,"friction_factor"): collision_obj.collision.friction_factor = max(0.0,min(1.0,friction))
            except Exception as exc: print("RadinVFX collision surface skipped:",collision_type,exc)
        for force_row in force_rows:
            if not isinstance(force_row,dict) or force_row.get("enabled",True) is False: continue
            force_kind = str(force_row.get("type","FORCE")).upper().replace(" ","_")
            native_force = force_map.get(force_kind)
            if not native_force: continue
            try:
                force_position = force_row.get("position") or [0,0,0]
                field_location = obj.location + Vector(force_position)
                bpy.ops.object.effector_add(type=native_force, location=field_location)
                field_obj = bpy.context.object
                field_obj.name = str(force_row.get("name") or (native_force.title()+" · "+name))
                field_obj["radinvfx_generated"] = True
                field_obj["radinvfx_force_type"] = force_kind
                field_obj.parent = obj
                field_obj.matrix_parent_inverse = obj.matrix_world.inverted()
                direction_values = force_row.get("direction") or [force_row.get("x",0),force_row.get("y",-1 if force_kind == "GRAVITY" else 0),force_row.get("z",0)]
                if native_force == "WIND":
                    direction = Vector(direction_values)
                    if direction.length > 1e-8: field_obj.rotation_euler = direction.normalized().to_track_quat("Z","Y").to_euler()
                field = field_obj.field
                field.strength = max(-100000.0,min(100000.0,float(force_row.get("strength",force_row.get("value",1)))))
                if hasattr(field,"flow"): field.flow = max(-1.0,min(1.0,float(force_row.get("flow",0))))
                if hasattr(field,"noise"): field.noise = max(0.0,min(10.0,float(force_row.get("noise",1))))
                if hasattr(field,"seed"): field.seed = int(force_row.get("seed",0))
                if hasattr(field,"use_max_distance"): field.use_max_distance = bool(force_row.get("useMaxDistance",True))
                if hasattr(field,"distance_max"): field.distance_max = max(.01,min(100000.0,float(force_row.get("distance",10))))
            except Exception as exc: print("RadinVFX force field skipped:",force_kind,exc)
    if row.get("audioEmitters"):
        obj["radinvfx_audio_emitters_json"] = json.dumps(row["audioEmitters"],ensure_ascii=False)
    return obj
created = {}
for row in DATA.get("objects",[]):
    try: created[str(row.get("id"))] = make_object(row)
    except Exception as exc: print("radinVFX skipped",row.get("name"),exc)
for row in DATA.get("objects",[]):
    obj=created.get(str(row.get("id")));parent=created.get(str(row.get("parent")))
    if obj and parent and obj!=parent: obj.parent=parent
# Select an authored camera as the active render camera; prefer an explicitly active one.
camera_rows = [row for row in DATA.get("objects",[]) if row.get("className") == "Camera" and created.get(str(row.get("id")))]
active_camera_row = next((row for row in camera_rows if (row.get("properties") or {}).get("active") is True), camera_rows[0] if camera_rows else None)
if active_camera_row:
    scene.camera = created.get(str(active_camera_row.get("id")))
# Timeline transform tracks: preserve keyframe times and eased values as Blender F-curves.
for object_id, keys in (DATA.get("tracks") or {}).items():
    obj=created.get(str(object_id))
    if not obj: continue
    for key in keys or []:
        frame=max(1,int(round(float(key.get("t",0))*scene.render.fps))+1)
        if key.get("position") is not None:
            obj.location=Vector(key["position"]);obj.keyframe_insert(data_path="location",frame=frame,group="RadinVFX Transform");set_key_easing(obj,"location",frame,key.get("easing"))
        if key.get("rotation") is not None:
            obj.rotation_euler=Euler(key["rotation"],'XYZ');obj.keyframe_insert(data_path="rotation_euler",frame=frame,group="RadinVFX Transform");set_key_easing(obj,"rotation_euler",frame,key.get("easing"))
        if key.get("size") is not None:
            obj.scale=Vector(key["size"]);obj.keyframe_insert(data_path="scale",frame=frame,group="RadinVFX Transform");set_key_easing(obj,"scale",frame,key.get("easing"))
# Per-object rig timeline tracks: apply the same quaternion/translation pose deltas used by the editor.
for object_id, keys in (DATA.get("tracks") or {}).items():
    arm=rigged_armatures.get(str(object_id))
    if not arm: continue
    try: bone_names=json.loads(arm.get("radinvfx_bone_names_json","{}"))
    except Exception: bone_names={}
    for key in keys or []:
        frame=max(1,int(round(float(key.get("t",0))*scene.render.fps))+1)
        for bone_id, pose_data in (key.get("rigPose") or {}).items():
            bone_name=bone_names.get(str(bone_id))
            pose=arm.pose.bones.get(str(bone_name)) if bone_name else None
            if not pose: continue
            if pose_data.get("rotation") is not None:
                q=pose_data["rotation"]
                pose.rotation_mode='QUATERNION'
                pose.rotation_quaternion=Quaternion((float(q[3]),float(q[0]),float(q[1]),float(q[2])))
                pose.keyframe_insert(data_path="rotation_quaternion",frame=frame,group=str(bone_name));set_key_easing(arm,"pose.bones[\""+str(bone_name)+"\"].rotation_quaternion",frame,key.get("easing"))
            if pose_data.get("translation") is not None:
                pose.location=Vector(pose_data["translation"])
                pose.keyframe_insert(data_path="location",frame=frame,group=str(bone_name));set_key_easing(arm,"pose.bones[\""+str(bone_name)+"\"].location",frame,key.get("easing"))
# Create a simple editable armature for the character clip tracks.
clip=DATA.get("characterClip") or {}
joint_tracks=clip.get("tracks") or {}
if joint_tracks:
    arm=next(iter(rigged_armatures.values()),None)
    if arm is None:
        arm_data=bpy.data.armatures.new("RadinVFX_CharacterRig")
        arm=bpy.data.objects.new("RadinVFX Character Rig",arm_data);bpy.context.collection.objects.link(arm);arm["radinvfx_generated"]=True
        bpy.context.view_layer.objects.active=arm;arm.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
        for joint,keys in joint_tracks.items():
            bone=arm_data.edit_bones.new(str(joint));bone.head=(0,0,0);bone.tail=(0,.25,0)
        bpy.ops.object.mode_set(mode='OBJECT');arm.select_set(False)
    arm_data=arm.data
    for joint,keys in joint_tracks.items():
        bone=arm_data.bones.get(str(joint))
        if not bone: continue
        pose=arm.pose.bones.get(str(joint))
        if not pose: continue
        pose.rotation_mode='XYZ'
        for key in keys or []:
            frame=max(1,int(round(float(key.get("t",0))*scene.render.fps))+1)
            if key.get("r") is not None:
                pose.rotation_euler=Euler(key["r"],'XYZ');pose.keyframe_insert(data_path="rotation_euler",frame=frame,group=str(joint));set_key_easing(arm,"pose.bones[\""+str(joint)+"\"].rotation_euler",frame,key.get("easing"))
            if key.get("p") is not None:
                pose.location=Vector(key["p"]);pose.keyframe_insert(data_path="location",frame=frame,group=str(joint));set_key_easing(arm,"pose.bones[\""+str(joint)+"\"].location",frame,key.get("easing"))
# Spatial audio attachment placeholders resolve to WAV files exported by the SFX lab.
speakers_by_key = {}
for row in DATA.get("objects",[]):
    parent=created.get(str(row.get("id")))
    for emitter in row.get("audioEmitters",[]) or []:
        speaker_data=bpy.data.speakers.new("RadinVFX_"+str(emitter.get("name","Sound")))
        speaker=bpy.data.objects.new(speaker_data.name,speaker_data);bpy.context.collection.objects.link(speaker)
        if parent: speaker.parent=parent
        speaker["radinvfx_generated"] = True
        speaker.location = Vector(emitter.get("position",[0,0,0]))
        speaker_data.volume = max(0.0,min(2.0,float(emitter.get("volume",1.0))))
        speaker_data.pitch = max(.1,min(4.0,float(emitter.get("playbackSpeed",1.0))))
        if hasattr(speaker_data,"attenuation"):
            speaker_data.attenuation = max(0.0,min(1000.0,float(emitter.get("rolloff",1.0))))
        if hasattr(speaker_data,"distance_max"):
            speaker_data.distance_max = max(.1,min(100000.0,float(emitter.get("maxDistance",100.0))))
        if hasattr(speaker_data,"distance_reference"):
            speaker_data.distance_reference = max(.01,min(1000.0,float(emitter.get("referenceDistance",1.0))))
        if hasattr(speaker_data,"volume_min"):
            speaker_data.volume_min = max(0.0,min(1.0,float(emitter.get("minDistanceVolume",0.0))))
        if hasattr(speaker_data,"volume_max"):
            speaker_data.volume_max = max(0.0,min(1.0,float(emitter.get("maxDistanceVolume",1.0))))
        raw_id=str(emitter.get("sfx_id",""))
        safe_id="".join(ch if ch.isalnum() or ch in "_-" else "_" for ch in raw_id)
        speaker["radinvfx_sfx_id"]=raw_id
        speaker["radinvfx_audio_expected"]="audio/"+safe_id+".wav"
        speakers_by_key[str(row.get("id",""))+"::"+raw_id]=speaker_data
        wav=bpy.path.abspath("//audio/"+safe_id+".wav")
        if os.path.isfile(wav): speaker_data.sound=bpy.data.sounds.load(wav,check_existing=True)
        else: print("RadinVFX audio missing; export matching WAV from SFX Lab:",wav)
# Timeline events become Blender markers, sequencer audio strips, and keyed state changes.
# Sequencer strips provide actual timeline playback; speaker objects retain spatial authoring metadata.
audio_strips_by_key = {}
try:
    sequence_editor = scene.sequence_editor or scene.sequence_editor_create()
except Exception as exc:
    sequence_editor = None
    print("RadinVFX audio sequencer unavailable:",exc)
for event in DATA.get("timelineEvents",[]) or []:
    try:
        frame=max(1,int(round(float(event.get("time",0))*scene.render.fps))+1)
        action=str(event.get("action","event")); target_id=str(event.get("target_id",""))
        target=created.get(target_id)
        marker_name=action+" · "+str(event.get("sfx_id") or event.get("property") or target_id or "event")
        scene.timeline_markers.new(marker_name[:63],frame=frame)
        if target and action in ("start_vfx","stop_vfx"):
            enabled = action == "start_vfx"
            target["radinvfx_emission_enabled"] = enabled
            target.keyframe_insert(data_path='["radinvfx_emission_enabled"]',frame=frame,group="RadinVFX Events")
            settings = particle_settings_by_id.get(target_id)
            if settings:
                # Animate Blender's real particle count as well as the event metadata.
                settings.count = max(1,min(100000,int(target.get("radinvfx_maxParticles") or 500))) if enabled else 0
                settings.keyframe_insert(data_path="count",frame=frame,group="RadinVFX VFX Events")
        elif target and action=="set_visibility":
            visible=bool(event.get("value",True))
            target.hide_viewport=not visible;target.hide_render=not visible
            target.keyframe_insert(data_path="hide_viewport",frame=frame,group="RadinVFX Events")
            target.keyframe_insert(data_path="hide_render",frame=frame,group="RadinVFX Events")
        elif action in ("play_sfx","stop_sfx","set_sfx_gain"):
            sfx_id=str(event.get("sfx_id",""))
            value=float(event.get("value",1.0)) if action in ("set_sfx_gain","play_sfx") else 0.0
            speaker_data=speakers_by_key.get(target_id+"::"+sfx_id)
            if speaker_data:
                speaker_data.volume=max(0.0,min(2.0,value))
                speaker_data.keyframe_insert(data_path="volume",frame=frame,group="RadinVFX SFX Events")
            if sequence_editor is not None:
                strip_key=target_id+"::"+sfx_id
                strip=audio_strips_by_key.get(strip_key)
                if action=="play_sfx" and strip is None:
                    safe_id="".join(ch if ch.isalnum() or ch in "_-" else "_" for ch in sfx_id)
                    wav=bpy.path.abspath("//audio/"+safe_id+".wav")
                    if os.path.isfile(wav):
                        try:
                            strip=sequence_editor.strips.new_sound("RadinVFX · "+(sfx_id or "SFX"),wav,1,frame)
                            strip.volume=max(0.0,min(2.0,float(event.get("value",1.0))))
                            audio_strips_by_key[strip_key]=strip
                        except Exception as exc: print("RadinVFX sequencer strip skipped:",exc)
                elif strip is not None:
                    strip.volume=max(0.0,min(2.0,value))
                    strip.keyframe_insert(data_path="volume",frame=frame,group="RadinVFX SFX Events")
    except Exception as exc: print("RadinVFX timeline event skipped:",exc)
# Bake Size Over Life to per-particle mesh instances. Blender's legacy
# particle settings expose a single particle_size, not a per-particle age curve.
# The bounded bake samples each particle's own age and replaces native rendering.
MAX_RADINVFX_SIZE_BAKE_PARTICLES = 256
baked_size_particles = 0
for emitter_id, particle_settings in list(particle_settings_by_id.items()):
    baked_by_index = {}
    shared_mesh = None
    try:
        size_json = particle_settings.get("radinvfx_size_over_life_json")
        color_json = particle_settings.get("radinvfx_color_over_life_json")
        alpha_json = particle_settings.get("radinvfx_alpha_over_life_json")
        rotation_json = particle_settings.get("radinvfx_rotation_over_life_json")
        # Any per-particle life curve requires baked instances. Do not silently
        # skip Color/Alpha/Rotation Over Life when Size Over Life is absent.
        if not any((size_json,color_json,alpha_json,rotation_json)): continue
        emitter_obj = created.get(str(emitter_id))
        if emitter_obj is None or not getattr(emitter_obj, "particle_systems", None): continue
        particle_system = emitter_obj.particle_systems[-1]
        frame_start = max(1,int(particle_settings.frame_start))
        scene.frame_set(frame_start)
        bpy.context.view_layer.update()
        particle_slots = len(particle_system.particles)
        if particle_slots < 1: continue
        if particle_slots > MAX_RADINVFX_SIZE_BAKE_PARTICLES:
            print("RadinVFX SizeOverLife bake skipped: particle count exceeds",MAX_RADINVFX_SIZE_BAKE_PARTICLES,"for",emitter_obj.name)
            continue
        size_node = json.loads(size_json) if size_json else None
        # Without a SizeOverLife node, preserve the emitter's constant size.
        start_size = max(.001,min(4.0,float(size_node.get("startSize",particle_settings.particle_size)))) if size_node else max(.001,min(4.0,float(particle_settings.particle_size)))
        end_size = max(.001,min(4.0,float(size_node.get("endSize",start_size)))) if size_node else start_size
        base_particle_size = max(.001,float(particle_settings.particle_size))
        color_node = json.loads(color_json) if color_json else None
        alpha_node = json.loads(alpha_json) if alpha_json else None
        rotation_node = json.loads(rotation_json) if rotation_json else None
        color_start = hex_rgb(color_node.get("startColor")) if color_node else (1.0,1.0,1.0)
        color_end = hex_rgb(color_node.get("endColor")) if color_node else color_start
        alpha_start = max(0.0,min(1.0,float(alpha_node.get("startAlpha",1)))) if alpha_node else 1.0
        alpha_end = max(0.0,min(1.0,float(alpha_node.get("endAlpha",1)))) if alpha_node else alpha_start
        baked_collection = bpy.data.collections.get("RadinVFX Baked Particles")
        if baked_collection is None:
            baked_collection = bpy.data.collections.new("RadinVFX Baked Particles")
            scene.collection.children.link(baked_collection)
        # Keep a dedicated instance mesh per emitter so emitters with different
        # material slots never accidentally inherit the first emitter's material.
        mesh_name = "RadinVFX Particle Instance Mesh " + str(emitter_id)
        shared_mesh = bpy.data.meshes.get(mesh_name)
        if shared_mesh is None:
            shared_mesh = bpy.data.meshes.new(mesh_name)
            shared_mesh.from_pydata(
                [(1,0,0),(-1,0,0),(0,1,0),(0,-1,0),(0,0,1),(0,0,-1)],[],
                [(0,2,4),(2,1,4),(1,3,4),(3,0,4),(2,0,5),(1,2,5),(3,1,5),(0,3,5)])
            shared_mesh.update()
        else:
            shared_mesh.materials.clear()
        emitter_materials = getattr(getattr(emitter_obj,"data",None),"materials",[])
        material_index = int(getattr(particle_settings,"material",1))-1
        if 0 <= material_index < len(emitter_materials):
            # Never mutate the source mesh material: it may be shared by the
            # emitter mesh and unrelated scene objects.
            baked_material = emitter_materials[material_index].copy()
            baked_material.name = emitter_materials[material_index].name + " · RadinVFX Particle " + str(emitter_id)
            baked_material.use_nodes = True
            shared_mesh.materials.append(baked_material)
        if (color_node or alpha_node) and len(shared_mesh.materials) == 0:
            # Over-life color/alpha must also render for emitters without an
            # authored material; otherwise Object Color has no shader to drive.
            baked_material = bpy.data.materials.new("RadinVFX Particle Life Material " + str(emitter_id))
            baked_material.use_nodes = True
            shared_mesh.materials.append(baked_material)
        if color_node or alpha_node:
            for baked_material in shared_mesh.materials:
                if not baked_material or not baked_material.use_nodes: continue
                material_nodes = baked_material.node_tree.nodes
                material_links = baked_material.node_tree.links
                material_bsdf = material_nodes.get("Principled BSDF")
                if material_bsdf is None: continue
                object_info = material_nodes.new("ShaderNodeObjectInfo")
                for existing_link in list(material_links):
                    if existing_link.to_node == material_bsdf and existing_link.to_socket.name in ("Base Color","Alpha"):
                        material_links.remove(existing_link)
                if color_node:
                    material_links.new(object_info.outputs["Color"],material_bsdf.inputs["Base Color"])
                if alpha_node:
                    material_links.new(object_info.outputs["Alpha"],material_bsdf.inputs["Alpha"])
                    # A Principled Alpha input alone does not make an Eevee
                    # material transparent in Blender versions using render
                    # methods. Explicitly enable a transparent surface mode.
                    if hasattr(baked_material,"surface_render_method"):
                        baked_material.surface_render_method = "DITHERED"
                    elif hasattr(baked_material,"blend_method"):
                        baked_material.blend_method = "BLEND"
        baked_by_index = {}
        emission_start = frame_start
        emission_end = max(emission_start,int(particle_settings.frame_end))
        # Particles can outlive the emission window. Continue sampling through
        # the configured lifetime, bounded by the scene's end frame.
        max_lifetime_frames = max(1,int(math.ceil(float(particle_settings.lifetime))))
        frame_end = min(scene.frame_end,emission_end+max_lifetime_frames)
        for frame in range(frame_start,frame_end+1):
            scene.frame_set(frame)
            bpy.context.view_layer.update()
            for particle_index, particle in enumerate(particle_system.particles):
                state = str(particle.alive_state)
                is_alive = state in ("ALIVE","DYING")
                baked_obj = baked_by_index.get(particle_index)
                if is_alive and baked_obj is None:
                    baked_obj = bpy.data.objects.new(emitter_obj.name+" · Particle "+str(particle_index+1),shared_mesh)
                    baked_collection.objects.link(baked_obj)
                    baked_obj["radinvfx_generated"] = True
                    baked_obj["radinvfx_baked_particle"] = True
                    baked_obj["radinvfx_emitter_id"] = str(emitter_id)
                    baked_obj.hide_viewport = True
                    baked_obj.hide_render = True
                    baked_obj.keyframe_insert(data_path="hide_viewport",frame=frame_start)
                    baked_obj.keyframe_insert(data_path="hide_render",frame=frame_start)
                    baked_by_index[particle_index] = baked_obj
                if baked_obj is None: continue
                if is_alive:
                    life = max(1e-6,float(particle.lifetime))
                    age_ratio = max(0.0,min(1.0,(float(frame)-float(particle.birth_time))/life))
                    # Blender's Particle.size includes per-particle size
                    # randomness. Preserve that factor through the age curve.
                    sampled_particle_size = max(.001,float(getattr(particle,"size",base_particle_size)))
                    if size_node:
                        random_size_factor = max(0.0,min(10.0,sampled_particle_size/base_particle_size))
                        particle_scale = (start_size+(end_size-start_size)*age_ratio)*random_size_factor
                    else:
                        particle_scale = max(.001,min(4.0,sampled_particle_size))
                    baked_obj.location = particle.location.copy()
                    baked_obj.scale = (particle_scale,particle_scale,particle_scale)
                    if rotation_node:
                        rotation_start = math.radians(max(-3600.0,min(3600.0,float(rotation_node.get("startRotation",0)))))
                        rotation_end = math.radians(max(-3600.0,min(3600.0,float(rotation_node.get("endRotation",360)))))
                        baked_obj.rotation_mode = "XYZ"
                        source_rotation = getattr(particle,"rotation",None)
                        if hasattr(source_rotation,"to_euler"):
                            base_rotation = source_rotation.to_euler("XYZ")
                        elif hasattr(source_rotation,"copy"):
                            base_rotation = source_rotation.copy()
                        else:
                            base_rotation = Euler((0.0,0.0,0.0),"XYZ")
                        baked_obj.rotation_euler = base_rotation
                        baked_obj.rotation_euler.z += rotation_start+(rotation_end-rotation_start)*age_ratio
                        baked_obj.keyframe_insert(data_path="rotation_euler",frame=frame,group="RadinVFX Particle Bake")
                    if color_node or alpha_node:
                        particle_color = tuple(color_start[i]+(color_end[i]-color_start[i])*age_ratio for i in range(3))
                        particle_alpha = alpha_start+(alpha_end-alpha_start)*age_ratio
                        baked_obj.color = (*particle_color,particle_alpha)
                        baked_obj.keyframe_insert(data_path="color",frame=frame,group="RadinVFX Particle Bake")
                    baked_obj.hide_viewport = False
                    baked_obj.hide_render = False
                    baked_obj.keyframe_insert(data_path="location",frame=frame,group="RadinVFX Particle Bake")
                    baked_obj.keyframe_insert(data_path="scale",frame=frame,group="RadinVFX Particle Bake")
                    baked_obj.keyframe_insert(data_path="hide_viewport",frame=frame)
                    baked_obj.keyframe_insert(data_path="hide_render",frame=frame)
                elif not baked_obj.hide_render:
                    baked_obj.hide_viewport = True
                    baked_obj.hide_render = True
                    baked_obj.keyframe_insert(data_path="hide_viewport",frame=frame)
                    baked_obj.keyframe_insert(data_path="hide_render",frame=frame)
        # Disable native rendering only when at least one particle was
        # successfully sampled. If Blender's cache yielded no live particles,
        # preserve the native emitter instead of making it disappear.
        if baked_by_index:
            if hasattr(particle_settings,"render_type"):
                particle_settings.render_type = "NONE"
            baked_size_particles += len(baked_by_index)
        else:
            print("RadinVFX particle life bake produced no instances; native rendering preserved for",emitter_obj.name)
        for baked_obj in baked_by_index.values():
            set_all_action_interpolation(baked_obj,"LINEAR")
    except Exception as exc:
        # Roll back only this emitter's partial bake. Native particle rendering
        # remains enabled because render_type is changed only after a full bake.
        for partial_obj in list(baked_by_index.values()):
            try: bpy.data.objects.remove(partial_obj,do_unlink=True)
            except Exception as cleanup_exc: print("RadinVFX particle cleanup warning:",cleanup_exc)
        if shared_mesh is not None and getattr(shared_mesh,"users",0) == 0:
            try:
                orphan_materials = list(shared_mesh.materials)
                bpy.data.meshes.remove(shared_mesh)
                for orphan_material in orphan_materials:
                    if getattr(orphan_material,"users",0) == 0:
                        bpy.data.materials.remove(orphan_material)
            except Exception as cleanup_exc: print("RadinVFX particle datablock cleanup warning:",cleanup_exc)
        print("RadinVFX particle life bake rolled back for",emitter_id,":",exc)
print("RadinVFX particle life baked instances:",baked_size_particles)
scene.frame_set(1)
print("RadinVFX Blender import complete:",len(created),"scene objects; animation tracks:",sum(len(v) for v in (DATA.get("tracks") or {}).values()))
# Save a native Blender project beside the extracted package after generation.
try:
    scene_file_name = "".join(ch if ch.isalnum() or ch in "_- " else "_" for ch in str(DATA.get("sceneName","RadinVFX_Scene")))
    output_path = bpy.path.abspath("//"+scene_file_name+".blend")
    bpy.ops.wm.save_as_mainfile(filepath=output_path)
    print("Saved native Blender project:",output_path)
except Exception as exc:
    print("Could not auto-save .blend; use File > Save As:",exc)
`;
 return{script:py,stats:{objects:payload.objects.length,animatedObjects:Object.keys(tracks||{}).length,characterJoints:Object.keys(characterClip?.tracks||{}).length,hasSfx:payload.objects.some(o=>o.audioEmitters.length),vfxEmitters:payload.objects.filter(o=>o.className==='ParticleEmitter').length}};
}
