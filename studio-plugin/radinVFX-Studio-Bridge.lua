-- radinVFX Studio Bridge
-- Imports a radinVFX project JSON file into native Roblox Instances and saves
-- the selected Model through Studio's native save-selection dialog (.rbxm).
-- Install this Script as a Roblox Studio plugin.

local HttpService = game:GetService("HttpService")
local Selection = game:GetService("Selection")
local ChangeHistoryService = game:GetService("ChangeHistoryService")

local TOOLBAR = plugin:CreateToolbar("radinVFX")
local BUTTON = TOOLBAR:CreateButton("radinVFX Import", "Import a radinVFX JSON project and save it as a native RBXM model", "")
BUTTON.ClickableWhenViewportHidden = true

local widgetInfo = DockWidgetPluginGuiInfo.new(
	Enum.InitialDockState.Float,
	false,
	false,
	520,
	620,
	360,
	300
)
local widget = plugin:CreateDockWidgetPluginGuiAsync("radinVFX_StudioBridge", widgetInfo)
widget.Title = "radinVFX · Studio Bridge"

local root = Instance.new("Frame")
root.Name = "Root"
root.BackgroundColor3 = Color3.fromRGB(24, 23, 34)
root.BorderSizePixel = 0
root.Size = UDim2.fromScale(1, 1)
root.Parent = widget

local title = Instance.new("TextLabel")
title.BackgroundTransparency = 1
title.Position = UDim2.fromOffset(14, 10)
title.Size = UDim2.new(1, -28, 0, 28)
title.Font = Enum.Font.GothamBold
title.Text = "radinVFX → Native Roblox Model"
title.TextColor3 = Color3.fromRGB(240, 235, 255)
title.TextSize = 16
title.TextXAlignment = Enum.TextXAlignment.Left
title.Parent = root

local help = Instance.new("TextLabel")
help.BackgroundTransparency = 1
help.Position = UDim2.fromOffset(14, 42)
help.Size = UDim2.new(1, -28, 0, 40)
help.Font = Enum.Font.Gotham
help.Text = "Paste the complete project JSON exported by radinVFX. Import creates native Instances; Studio then opens its own .rbxm save dialog."
help.TextColor3 = Color3.fromRGB(174, 168, 193)
help.TextSize = 11
help.TextWrapped = true
help.TextXAlignment = Enum.TextXAlignment.Left
help.TextYAlignment = Enum.TextYAlignment.Top
help.Parent = root

local input = Instance.new("TextBox")
input.Name = "ProjectJSON"
input.Position = UDim2.fromOffset(14, 88)
input.Size = UDim2.new(1, -28, 1, -190)
input.BackgroundColor3 = Color3.fromRGB(15, 15, 23)
input.BorderColor3 = Color3.fromRGB(68, 62, 91)
input.ClearTextOnFocus = false
input.Font = Enum.Font.Code
input.MultiLine = true
input.Text = ""
input.TextColor3 = Color3.fromRGB(229, 224, 245)
input.TextSize = 12
input.TextXAlignment = Enum.TextXAlignment.Left
input.TextYAlignment = Enum.TextYAlignment.Top
input.TextWrapped = false
input.PlaceholderText = "Paste radinVFX-project.json here…"
input.Parent = root

local importButton = Instance.new("TextButton")
importButton.Position = UDim2.new(0, 14, 1, -88)
importButton.Size = UDim2.new(1, -28, 0, 34)
importButton.BackgroundColor3 = Color3.fromRGB(111, 78, 196)
importButton.BorderSizePixel = 0
importButton.Font = Enum.Font.GothamBold
importButton.Text = "Import into Workspace + Save .rbxm"
importButton.TextColor3 = Color3.new(1, 1, 1)
importButton.TextSize = 12
importButton.Parent = root

local status = Instance.new("TextLabel")
status.Position = UDim2.new(0, 14, 1, -48)
status.Size = UDim2.new(1, -28, 0, 38)
status.BackgroundTransparency = 1
status.Font = Enum.Font.Gotham
status.Text = "Ready · no project imported"
status.TextColor3 = Color3.fromRGB(177, 220, 190)
status.TextSize = 11
status.TextWrapped = true
status.TextXAlignment = Enum.TextXAlignment.Left
status.Parent = root

local function vector3(value, fallback)
	if type(value) ~= "table" then
		return fallback
	end
	return Vector3.new(
		tonumber(value[1]) or fallback.X,
		tonumber(value[2]) or fallback.Y,
		tonumber(value[3]) or fallback.Z
	)
end

local function color3(hex)
	if type(hex) ~= "string" then
		return Color3.fromRGB(155, 131, 232)
	end
	local raw = hex:gsub("#", "")
	if #raw == 3 then
		raw = raw:sub(1, 1):rep(2) .. raw:sub(2, 2):rep(2) .. raw:sub(3, 3):rep(2)
	end
	if #raw ~= 6 or not raw:match("^%x%x%x%x%x%x$") then
		return Color3.fromRGB(155, 131, 232)
	end
	return Color3.fromRGB(
		tonumber(raw:sub(1, 2), 16),
		tonumber(raw:sub(3, 4), 16),
		tonumber(raw:sub(5, 6), 16)
	)
end

local function assetUri(value)
	if type(value) ~= "string" then
		return nil
	end
	if value:match("^rbxassetid://%d+$") or value:match("^rbxasset://[%w%._/%-]+$") then
		return value
	end
	return nil
end

local function numberRange(value, fallbackMin, fallbackMax)
	if type(value) == "table" then
		local first = tonumber(value[1]) or fallbackMin
		local last = tonumber(value[#value]) or first
		return NumberRange.new(first, last)
	end
	local number = tonumber(value)
	if number == nil then return NumberRange.new(fallbackMin, fallbackMax or fallbackMin) end
	return NumberRange.new(number, number)
end

local function numberSequence(values, fallbackStart, fallbackEnd)
	if type(values) ~= "table" or #values < 2 then
		return NumberSequence.new(tonumber(values) or fallbackStart, fallbackEnd or fallbackStart)
	end
	local points = {}
	for index, item in ipairs(values) do
		local value = type(item) == "table" and tonumber(item.value or item.v) or tonumber(item)
		local time = type(item) == "table" and tonumber(item.time) or nil
		if value == nil then value = fallbackStart end
		if time == nil then time = (index - 1) / (#values - 1) end
		table.insert(points, NumberSequenceKeypoint.new(math.clamp(time, 0, 1), value, 0))
	end
	table.sort(points, function(a, b) return a.Time < b.Time end)
	if points[1].Time > 0 then table.insert(points, 1, NumberSequenceKeypoint.new(0, points[1].Value, 0)) end
	if points[#points].Time < 1 then table.insert(points, NumberSequenceKeypoint.new(1, points[#points].Value, 0)) end
	return NumberSequence.new(points)
end

local function colorSequence(values, fallbackStart, fallbackEnd)
	if type(values) ~= "table" or #values < 2 then
		return ColorSequence.new(color3(fallbackStart), color3(fallbackEnd or fallbackStart))
	end
	local points = {}
	for index, item in ipairs(values) do
		local value = type(item) == "table" and (item.color or item.value) or item
		local time = type(item) == "table" and tonumber(item.time) or nil
		if time == nil then time = (index - 1) / (#values - 1) end
		table.insert(points, ColorSequenceKeypoint.new(math.clamp(time, 0, 1), color3(value)))
	end
	table.sort(points, function(a, b) return a.Time < b.Time end)
	if points[1].Time > 0 then table.insert(points, 1, ColorSequenceKeypoint.new(0, points[1].Value)) end
	if points[#points].Time < 1 then table.insert(points, ColorSequenceKeypoint.new(1, points[#points].Value)) end
	return ColorSequence.new(points)
end

local function makeHost(parent, name, position, rotation, size)
	local host = Instance.new("Part")
	host.Name = name .. "_Host"
	host.Size = size or Vector3.new(0.2, 0.2, 0.2)
	host.CFrame = CFrame.new(position) * CFrame.Angles(
		math.rad(rotation.X),
		math.rad(rotation.Y),
		math.rad(rotation.Z)
	)
	host.Anchored = true
	host.CanCollide = false
	host.CanTouch = false
	host.CanQuery = false
	host.Transparency = 1
	host.CastShadow = false
	host.Parent = parent
	return host
end

local function makeAttachment(parent, name, position, rotation)
	local attachment = Instance.new("Attachment")
	attachment.Name = name
	local offset = position or Vector3.zero
	local angles = rotation or Vector3.zero
	attachment.CFrame = CFrame.new(offset) * CFrame.Angles(math.rad(angles.X), math.rad(angles.Y), math.rad(angles.Z))
	attachment.Parent = parent
	return attachment
end

local function applyLight(instance, properties)
	instance.Brightness = tonumber(properties.brightness) or 2
	instance.Range = tonumber(properties.range) or 12
	instance.Enabled = properties.enabled ~= false
	if instance:IsA("SpotLight") or instance:IsA("SurfaceLight") then
		instance.Angle = math.clamp(tonumber(properties.angle) or 90, 0, 180)
		local faceName = tostring(properties.face or "Front")
		local face = Enum.NormalId[faceName]
		if face then instance.Face = face end
	end
	instance.Shadows = properties.shadows == true
end

local function createObject(data, model, warnings, refs)
	local className = data.className
	local name = tostring(data.name or className or "RadinVFXObject")
	local position = vector3(data.position, Vector3.new(0, 1, 0))
	local rotation = vector3(data.rotation, Vector3.zero)
	local size = vector3(data.size, Vector3.one)
	local tint = color3(data.color)
	local properties = type(data.properties) == "table" and data.properties or {}

	if className == "Part" then
		local part = Instance.new("Part")
		part.Name = name
		part.Size = size
		part.CFrame = CFrame.new(position) * CFrame.Angles(math.rad(rotation.X), math.rad(rotation.Y), math.rad(rotation.Z))
		part.Color = tint
		part.Transparency = math.clamp(tonumber(data.transparency) or 0, 0, 1)
		part.Anchored = true
		part.Parent = model
		return part
	elseif className == "MeshPart" then
		local meshId = assetUri(properties.meshId)
		if not meshId then
			local primitive = tostring(properties.proceduralType or "")
			local partShapes = { Cube = Enum.PartType.Block, Box = Enum.PartType.Block, Brick = Enum.PartType.Block, Sphere = Enum.PartType.Ball, UVSphere = Enum.PartType.Ball, Cylinder = Enum.PartType.Cylinder }
			if partShapes[primitive] then
				local part = Instance.new("Part")
				part.Name = name
				part.Shape = partShapes[primitive]
				part.Size = size
				part.CFrame = CFrame.new(position) * CFrame.Angles(math.rad(rotation.X), math.rad(rotation.Y), math.rad(rotation.Z))
				part.Color = tint
				part.Transparency = math.clamp(tonumber(data.transparency) or 0, 0, 1)
				part.Anchored = true
				part.Parent = model
				return part
			end
			table.insert(warnings, name .. ": procedural MeshPart skipped (upload a mesh asset or use Cube/Box/Brick, Sphere/UVSphere, Cylinder)")
			return nil
		end
		local mesh = Instance.new("MeshPart")
		mesh.Name = name
		mesh.Size = size
		mesh.CFrame = CFrame.new(position) * CFrame.Angles(math.rad(rotation.X), math.rad(rotation.Y), math.rad(rotation.Z))
		mesh.Color = tint
		mesh.Transparency = math.clamp(tonumber(data.transparency) or 0, 0, 1)
		local ok, err = pcall(function()
			mesh.MeshId = meshId
			local texture = assetUri(properties.textureId)
			if texture then
				mesh.TextureID = texture
			end
		end)
		if not ok then
			mesh:Destroy()
			table.insert(warnings, name .. ": MeshPart asset rejected by Studio: " .. tostring(err))
			return nil
		end
		mesh.Anchored = true
		mesh.Parent = model
		return mesh
	elseif className == "SpecialMesh" then
		local host = makeHost(model, name, position, rotation, size)
		local mesh = Instance.new("SpecialMesh")
		mesh.Name = name
		local ok, err = pcall(function()
			local meshType = tostring(properties.meshType or "FileMesh")
			local enumType = Enum.MeshType[meshType]
			if enumType then mesh.MeshType = enumType end
			local meshId = assetUri(properties.meshId)
			local textureId = assetUri(properties.textureId)
			if meshId then mesh.MeshId = meshId end
			if textureId then mesh.TextureId = textureId end
			mesh.Scale = vector3(properties.scale, Vector3.one)
			mesh.Offset = vector3(properties.offset, Vector3.zero)
			mesh.Parent = host
		end)
		if not ok then
			host:Destroy()
			table.insert(warnings, name .. ": SpecialMesh asset rejected by Studio: " .. tostring(err))
			return nil
		end
		return host
	elseif className == "Attachment" then
		local parentRef = tostring(data.parent or properties.parent or "")
		local parentObject = refs and refs[parentRef]
		if parentObject and (parentObject:IsA("BasePart") or parentObject:IsA("Attachment")) then
			return makeAttachment(parentObject, name, position, rotation)
		end
		local host = makeHost(model, name, position, rotation, size)
		return makeAttachment(host, name, Vector3.zero)
	elseif className == "ParticleEmitter" then
		local parentRef = tostring(data.parent or properties.parent or "")
		local parentObject = refs and refs[parentRef]
		local host = parentObject and parentObject:IsA("BasePart") and parentObject or nil
		local attachment = parentObject and parentObject:IsA("Attachment") and parentObject or nil
		if not host and not attachment then
			host = makeHost(model, name, position, rotation, size)
			attachment = makeAttachment(host, name .. "_Attachment", Vector3.zero)
		end
		local emitter = Instance.new("ParticleEmitter")
		emitter.Name = name
		emitter.Enabled = properties.enabled ~= false
		emitter.Rate = math.max(0, tonumber(properties.rate) or 35)
		emitter.Lifetime = numberRange(properties.lifetime, 1.6, 1.6)
		emitter.Speed = numberRange(properties.speed, 3.5, 3.5)
		local spread = type(properties.spread) == "table" and properties.spread or { properties.spreadAngle or 35, properties.spreadAngle or 35 }
		emitter.SpreadAngle = Vector2.new(math.clamp(tonumber(spread[1]) or 35, 0, 180), math.clamp(tonumber(spread[2]) or tonumber(spread[1]) or 35, 0, 180))
		local acceleration = properties.gravityVector and vector3(properties.gravityVector) or (vector3(properties.acceleration, Vector3.zero) + Vector3.new(0, tonumber(properties.gravity) or -1.5, 0))
		emitter.Acceleration = acceleration
		local graph = type(properties.graph) == "table" and properties.graph or {}
		local function findNode(kind)
			for _, node in ipairs(graph) do if node.type == kind and node.enabled ~= false then return node end end
			return nil
		end
		local dragNode = findNode("Drag")
		local dragProperties = dragNode and (type(dragNode.properties) == "table" and dragNode.properties or dragNode) or {}
		emitter.Drag = math.max(0, tonumber(dragProperties.amount) or tonumber(properties.drag) or 0)
		emitter.LightEmission = math.clamp(tonumber(properties.lightEmission) or 0, 0, 1)
		emitter.LightInfluence = math.clamp(tonumber(properties.lightInfluence) or 1, 0, 1)
		emitter.Brightness = math.max(0, tonumber(properties.brightness) or 1)
		emitter.Rotation = numberRange({ properties.rotationMin or 0, properties.rotationMax or 0 }, 0, 0)
		emitter.RotSpeed = numberRange({ properties.rotSpeedMin or 0, properties.rotSpeedMax or 0 }, 0, 0)
		emitter.ZOffset = tonumber(properties.zOffset) or 0
		emitter.LockedToPart = properties.lockedToPart == true
		emitter.VelocityInheritance = math.clamp(tonumber(properties.velocityInheritance) or 0, 0, 1)
		emitter.WindAffectsDrag = properties.windAffectsDrag == true
		emitter.TimeScale = math.clamp(tonumber(properties.timeScale) or 1, 0, 1)
		pcall(function() emitter.EmissionDirection = Enum.NormalId[properties.emissionDirection or "Top"] end)
		pcall(function() emitter.Orientation = Enum.ParticleOrientation[properties.orientation or "FacingCamera"] end)
		local shape = properties.shape or properties.emitterShape or "Box"
		if shape == "Point" then shape = "Box" end
		pcall(function() emitter.Shape = Enum.ParticleEmitterShape[shape] end)
		pcall(function() emitter.ShapeInOut = Enum.ParticleEmitterShapeInOut[properties.shapeInOut or "Outward"] end)
		pcall(function() emitter.ShapeStyle = Enum.ParticleEmitterShapeStyle[properties.shapeStyle or "Volume"] end)
		emitter.ShapePartial = math.clamp(tonumber(properties.shapePartial) or 1, 0, 1)
		emitter.Squash = numberSequence(properties.squash, 0, 0)
		local sizeNode = findNode("SizeOverLife")
		local sizeProperties = sizeNode and (type(sizeNode.properties) == "table" and sizeNode.properties or sizeNode) or {}
		local sizeValues = sizeProperties.sizeSequence or properties.size
		if sizeNode and type(sizeValues) ~= "table" then sizeValues = { tonumber(sizeProperties.startSize) or tonumber(properties.particleSize) or 0.12, tonumber(sizeProperties.endSize) or 0 } end
		emitter.Size = numberSequence(sizeValues or { properties.sizeStart or properties.particleSize or 0.12, properties.sizeEnd or 0.01 }, 0.12, 0.01)
		local colorNode = findNode("ColorOverLife")
		local colorProperties = colorNode and (type(colorNode.properties) == "table" and colorNode.properties or colorNode) or {}
		if colorNode and type(colorProperties.colorSequence) == "table" then
			emitter.Color = colorSequence(colorProperties.colorSequence, tint, tint)
		elseif colorNode then
			emitter.Color = colorSequence({ colorProperties.startColor or tint, colorProperties.endColor or tint }, tint, tint)
		elseif type(properties.colorSequence) == "table" then
			emitter.Color = colorSequence(properties.colorSequence, tint, tint)
		else
			emitter.Color = ColorSequence.new(tint)
		end
		local alphaNode = findNode("AlphaOverLife")
		local alphaProperties = alphaNode and (type(alphaNode.properties) == "table" and alphaNode.properties or alphaNode) or {}
		local transparency = properties.transparency
		if alphaNode and type(alphaProperties.transparencySequence) == "table" then transparency = alphaProperties.transparencySequence
		elseif alphaNode and type(alphaProperties.alphaSequence) == "table" then
			transparency = {}
			for _, key in ipairs(alphaProperties.alphaSequence) do
				local value = type(key) == "table" and (tonumber(key.value or key.v) or 1) or tonumber(key) or 1
				if type(key) == "table" then table.insert(transparency, { time = key.time, value = 1 - value }) else table.insert(transparency, 1 - value) end
			end
		elseif alphaNode then transparency = { 1 - (tonumber(alphaProperties.startAlpha) or 1), 1 - (tonumber(alphaProperties.endAlpha) or 0) }
		emitter.Transparency = numberSequence(transparency or { properties.transparencyStart or 0, properties.transparencyEnd or 1 }, 0, 1)
		local rows = math.clamp(math.floor(tonumber(properties.flipbookRows) or 1), 1, 64)
		local columns = math.clamp(math.floor(tonumber(properties.flipbookColumns) or 1), 1, 64)
		local layout = rows == 1 and columns == 1 and "None" or rows == 2 and columns == 2 and "Grid2x2" or rows == 4 and columns == 4 and "Grid4x4" or rows == 8 and columns == 8 and "Grid8x8" or "Custom"
		pcall(function() emitter.FlipbookLayout = Enum.ParticleFlipbookLayout[layout] end)
		pcall(function() emitter.FlipbookMode = Enum.ParticleFlipbookMode[properties.flipbookMode or "Loop"] end)
		emitter.FlipbookFramerate = numberRange(properties.flipbookFramerate, 12, 12)
		emitter.FlipbookSizeX = columns
		emitter.FlipbookSizeY = rows
		emitter.FlipbookStartRandom = properties.flipbookStartRandom == true
		emitter.FlipbookBlendFrames = properties.flipbookBlendFrames == true
		local texture = assetUri(properties.texture)
		if texture then emitter.Texture = texture elseif properties.texture then table.insert(warnings, name .. ": invalid particle texture URI ignored") end
		for _, node in ipairs(graph) do
			if node.enabled ~= false and node.type ~= "Drag" and node.type ~= "SizeOverLife" and node.type ~= "ColorOverLife" and node.type ~= "AlphaOverLife" then
				table.insert(warnings, name .. ": graph node " .. tostring(node.type) .. " is preview-only and was not converted to a native ParticleEmitter property")
			end
		end
		emitter.Parent = attachment or host
		return emitter
	elseif className == "Beam" or className == "Trail" then
		local attachment0 = refs and refs[tostring(properties.attachment0 or "")]
		local attachment1 = refs and refs[tostring(properties.attachment1 or "")]
		if not attachment0 or not attachment0:IsA("Attachment") or not attachment1 or not attachment1:IsA("Attachment") then
			table.insert(warnings, name .. ": Beam/Trail skipped because both attachment0 and attachment1 must resolve to imported Attachment objects")
			return nil
		end
		local effect = Instance.new(className)
		effect.Name = name
		effect.Attachment0 = attachment0
		effect.Attachment1 = attachment1
		effect.Color = colorSequence(properties.colorSequence or { properties.colorStart or tint, properties.colorEnd or tint }, tint, tint)
		effect.Enabled = properties.enabled ~= false
		effect.FaceCamera = properties.faceCamera ~= false
		effect.LightEmission = math.clamp(tonumber(properties.lightEmission) or 0, 0, 1)
		effect.LightInfluence = math.clamp(tonumber(properties.lightInfluence) or 0, 0, 1)
		local texture = assetUri(properties.texture)
		if texture then effect.Texture = texture elseif properties.texture and properties.texture ~= "" then table.insert(warnings, name .. ": invalid Beam/Trail texture URI ignored") end
		effect.TextureLength = math.max(0.01, tonumber(properties.textureLength) or 1)
		effect.TextureSpeed = tonumber(properties.textureSpeed) or 0
		local textureModes = { Stretch = Enum.TextureMode.Stretch, Wrap = Enum.TextureMode.Wrap, Static = Enum.TextureMode.Static }
		effect.TextureMode = textureModes[tostring(properties.textureMode or "Stretch")] or Enum.TextureMode.Stretch
		local effectParent = attachment0.Parent
		if not effectParent or not effectParent:IsA("BasePart") then
			effectParent = makeHost(model, name, position, rotation, Vector3.new(math.max(0.2, size.X), 0.2, 0.2))
		end
		if className == "Beam" then
			effect.CurveSize0 = tonumber(properties.curveSize0) or 0
			effect.CurveSize1 = tonumber(properties.curveSize1) or 0
			effect.ZOffset = tonumber(properties.zOffset) or 0
			effect.Width0 = math.max(0, tonumber(properties.width0) or 0.35)
			effect.Width1 = math.max(0, tonumber(properties.width1) or 0.08)
			effect.Segments = math.clamp(math.floor(tonumber(properties.segments) or 12), 1, 100)
			effect.Transparency = numberSequence(properties.transparency or { properties.transparencyStart or 0, properties.transparencyEnd or 0 }, 0, 0)
		else
			effect.Lifetime = math.max(0.03, tonumber(properties.lifetime) or 0.35)
			effect.MinLength = math.max(0, tonumber(properties.minLength) or 0.1)
			effect.WidthScale = numberSequence(properties.widthScale or { properties.widthStart or 1, properties.widthEnd or 0 }, 1, 0)
			effect.Transparency = numberSequence(properties.transparency or { properties.transparencyStart or 0, properties.transparencyEnd or 1 }, 0, 1)
		end
		effect.Parent = effectParent
		return effect
	elseif className == "PointLight" or className == "SpotLight" or className == "SurfaceLight" then
		local host = makeHost(model, name, position, rotation, size)
		local light = Instance.new(className)
		light.Name = name
		light.Color = tint
		applyLight(light, properties)
		light.Parent = host
		return host
	end

	table.insert(warnings, name .. ": unsupported class " .. tostring(className))
	return nil
end

local busy = false
local function importAndSave()
	if busy then return end
	busy = true
	importButton.Active = false
	importButton.Text = "Importing…"
	local ok, result = pcall(function()
		if #input.Text == 0 then error("Paste a project JSON document first.") end
		if #input.Text > 2 * 1024 * 1024 then error("Project JSON exceeds the 2 MB safety limit.") end
		local data = HttpService:JSONDecode(input.Text)
		local objects = type(data) == "table" and data.objects
		if type(objects) ~= "table" then error("Project JSON must contain an objects array.") end
		if #objects > 5000 then error("This importer is limited to 5,000 objects per project.") end

		local model = Instance.new("Model")
		local projectName = tostring(data.projectName or data.name or "radinVFX_Project")
		projectName = projectName:gsub("[^%w_%- ]", ""):sub(1, 64)
		if projectName == "" then projectName = "radinVFX_Project" end
		model.Name = projectName
		local warnings = {}
		local imported = 0
		local refs = {}
		local orderedObjects = table.clone(objects)
		local function importPriority(objectData)
			local className = type(objectData) == "table" and objectData.className or ""
			if className == "Part" or className == "MeshPart" or className == "SpecialMesh" then return 1 end
			if className == "Attachment" then return 2 end
			if className == "ParticleEmitter" or className == "PointLight" or className == "SpotLight" or className == "SurfaceLight" then return 3 end
			if className == "Beam" or className == "Trail" then return 4 end
			return 5
		end
		table.sort(orderedObjects, function(a, b) return importPriority(a) < importPriority(b) end)
		for _, objectData in ipairs(orderedObjects) do
			if type(objectData) == "table" then
				local objectOk, created = pcall(createObject, objectData, model, warnings, refs)
				if objectOk and created then
					imported += 1
					if objectData.id ~= nil then refs[tostring(objectData.id)] = created end
					if objectData.name ~= nil then refs[tostring(objectData.name)] = created end
				elseif not objectOk then
					table.insert(warnings, tostring(objectData.name or objectData.className or "Object") .. ": import error: " .. tostring(created))
				end
			else
				table.insert(warnings, "Skipped malformed object entry")
			end
		end
		if imported == 0 then
			model:Destroy()
			error("No supported objects were imported. Check the class names and required MeshPart asset IDs.")
		end
		model.Parent = workspace
		Selection:Set({ model })
		ChangeHistoryService:SetWaypoint("radinVFX import")
		status.Text = string.format("Imported %d item(s). %d warning(s). Choose a location and save the native model.", imported, #warnings)
		if #warnings > 0 then
			warn("[radinVFX] Import warnings:\n" .. table.concat(warnings, "\n"))
		end
		local saved = plugin:PromptSaveSelectionAsync(projectName .. ".rbxm")
		if saved then
			status.Text = string.format("Saved native .rbxm · %d item(s) · %d warning(s)", imported, #warnings)
		else
			status.Text = string.format("Imported into Workspace; save dialog cancelled · %d warning(s)", #warnings)
		end
		return true
	end)
	if not ok then
		status.Text = "Import failed: " .. tostring(result)
		warn("[radinVFX] " .. tostring(result))
	end
	importButton.Text = "Import into Workspace + Save .rbxm"
	importButton.Active = true
	busy = false
end

importButton.Activated:Connect(importAndSave)
BUTTON.Click:Connect(function()
	widget.Enabled = not widget.Enabled
end)
