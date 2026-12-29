import unittest

from script_runtime import ScriptError, run_scene_script


class SceneScriptTests(unittest.TestCase):
    def test_loop_generates_real_scene_commands(self):
        result = run_scene_script("""
radius = 4
for i in range(8):
    angle = math.tau * i / 8
    scene.create(type="Part", name=f"Ring_{i}", position=[math.cos(angle) * radius, 1, math.sin(angle) * radius], size=[0.3, 1, 0.3])
""")
        self.assertTrue(result["ok"])
        self.assertEqual(result["command_count"], 8)
        self.assertEqual(result["commands"][0]["op"], "create")
        self.assertEqual(result["commands"][0]["name"], "Ring_0")
        self.assertAlmostEqual(result["commands"][2]["position"][0], 0.0, places=6)

    def test_mesh_modifier_and_animation_commands(self):
        result = run_scene_script("""
scene.mesh("Icosphere", name="Crystal", detail=24, position=[0, 2, 0])
scene.modifier("Crystal", "twist", amount=0.5)
scene.sculpt("Crystal", "inflate", strength=0.2, radius=1.5)
scene.keyframe("Crystal", 0, "position", [0, 2, 0])
scene.camera(0, [8, 6, 8], [0, 1, 0])
""")
        self.assertEqual([x["op"] for x in result["commands"]], ["mesh_create", "mesh_modifier", "mesh_sculpt", "keyframe", "camera"])

    def test_composite_vfx_and_scene_authoring_apis(self):
        result = run_scene_script("""
scene.effect("Demonic Ring", position=[0, 0.1, 0],
    layers=[{"name":"embers","look":"Spark","rate":20,"colors":["#fff0aa","#ff4a18","#220022"]}],
    geometry=[{"type":"Torus","scale":[5,0.08,5],"emissiveColor":"#a020ff"}])
scene.light("Rim Light", className="PointLight", position=[0, 3, 0], color="#ff4400")
scene.attach("Muzzle", "Rifle", position=[0, 0, -1])
scene.beam("MuzzleA", "MuzzleB", name="Arc")
scene.trail("TrailA", "TrailB", name="Sword Trail")
scene.material("Demonic Ring_ROOT", preset="Neon", emissive="#a020ff", emissiveIntensity=3)
""")
        self.assertEqual([x["op"] for x in result["commands"]],
                         ["effect_create", "light_create", "attach", "beam_create", "trail_create", "material"])

    def test_rejects_imports_dynamic_code_and_file_access(self):
        for script in ("import os", "exec('print(1)')", "open('/tmp/x')", "while True:\n    pass"):
            with self.subTest(script=script):
                with self.assertRaises(ScriptError):
                    run_scene_script(script)

    def test_bounds_range_and_command_count(self):
        with self.assertRaises(ScriptError):
            run_scene_script("for i in range(401):\n    scene.marker(i)")
        with self.assertRaises(ScriptError):
            run_scene_script("\n".join("scene.marker(0)" for _ in range(501)))

    def test_syntax_and_unknown_api_are_reported(self):
        with self.assertRaises(ScriptError):
            run_scene_script("for i in range(:")
        with self.assertRaises(ScriptError):
            run_scene_script("scene.execute('anything')")


if __name__ == "__main__":
    unittest.main()
