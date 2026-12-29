import base64
import math
import unittest

from fastapi import HTTPException

from main import _mesh_metrics, _run_modeling_script, _sprite_sheet, simulate


class ParticleEngineTests(unittest.TestCase):
    def test_simulation_is_deterministic(self):
        payload = {"duration": 0.5, "fps": 12, "rate": 24, "seed": 77}
        first, _ = simulate(payload)
        second, _ = simulate(payload)
        self.assertEqual(first, second)
        self.assertEqual(len(first), 6)
        self.assertTrue(any(frame["count"] > 0 for frame in first))

    def test_sphere_and_box_emitter_shapes_are_deterministic(self):
        for shape in ("Sphere", "Box"):
            payload = {"duration": 0.5, "fps": 12, "rate": 24, "seed": 77,
                       "emitterShape": shape, "shapeRadius": 1.25}
            first, _ = simulate(payload)
            second, _ = simulate(payload)
            self.assertEqual(first, second)
            self.assertTrue(any(frame["count"] > 0 for frame in first))
        point, _ = simulate({"duration": 0.5, "fps": 12, "rate": 24, "seed": 77})
        sphere, _ = simulate({"duration": 0.5, "fps": 12, "rate": 24, "seed": 77,
                              "emitterShape": "Sphere", "shapeRadius": 1.25})
        self.assertNotEqual(point, sphere)

    def test_mesh_analysis_reports_geometry_and_topology(self):
        cube = {
            "positions": [-1,-1,-1, 1,-1,-1, 1,1,-1, -1,1,-1,
                          -1,-1,1, 1,-1,1, 1,1,1, -1,1,1],
            "indices": [0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,
                        1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]
        }
        result = _mesh_metrics(cube)
        self.assertEqual(result["vertices"], 8)
        self.assertEqual(result["triangles"], 12)
        self.assertEqual(result["boundary_edges"], 0)
        self.assertEqual(result["non_manifold_edges"], 0)
        self.assertTrue(result["watertight"])
        self.assertAlmostEqual(result["volume"], 8.0, places=6)
        self.assertAlmostEqual(result["surface_area"], 24.0, places=6)

    def test_mesh_analysis_rejects_bad_indices_and_non_finite_vertices(self):
        with self.assertRaises(HTTPException):
            _mesh_metrics({"positions": [0,0,0], "indices": [0,1,4]})
        with self.assertRaises(HTTPException):
            _mesh_metrics({"positions": [0,0,float("nan")], "indices": [0,0,0]})

    def test_restricted_python_modeling_builds_smooth_parts(self):
        result = _run_modeling_script({"code": '''
import math
body = part("Kitsune Body", color="#d9dce6", detail=20)
ellipsoid(body, at=(0, 0, 0), size=(2, 1.2, 1), blend=0.2)
ellipsoid(body, at=(0, 0.5, -0.5), size=(0.8, 0.7, 0.8), color="#f4eee2", blend=0.15)
for i in range(3):
    tail = part(f"Tail {i}", color="#c7c9d2", position=(i * 0.2, 0, 1))
    capsule(tail, at=(0, 0, 0), to=(0, 0.5, 1), radius=0.16, end_radius=0.05)
cut_ellipsoid(body, at=(0, 0.1, -0.9), size=(0.2, 0.2, 0.2))
print("built", len(range(3)), "tails")
'''})
        self.assertEqual(result["object_count"], 4)
        self.assertEqual(result["shape_count"], 6)
        self.assertEqual(result["objects"][0]["name"], "Kitsune Body")
        self.assertEqual(result["objects"][0]["shapes"][-1]["operation"], "cut")
        self.assertEqual(result["sandbox"]["network"], False)
        self.assertEqual(result["printed"], ["built 3 tails"])

    def test_modeling_sandbox_supports_nine_tail_math_loops(self):
        code = '''
import math
for i in range(9):
    angle = -1.0 + i * 0.25
    tail = part("Tail " + str(i), color="#f1eee8", position=(math.sin(angle), 0, math.cos(angle)))
    capsule(tail, at=(0, 0, 0), to=(math.sin(angle), 0.5, math.cos(angle)), radius=0.2, end_radius=0.02)
'''
        result = _run_modeling_script({"code": code})
        self.assertEqual(result["object_count"], 9)
        self.assertEqual(result["shape_count"], 9)
        self.assertTrue(all(item["name"].startswith("Tail ") for item in result["objects"]))

    def test_modeling_sandbox_rejects_network_and_unbounded_loops(self):
        with self.assertRaises(HTTPException):
            _run_modeling_script({"code": "import os"})
        with self.assertRaises(HTTPException):
            _run_modeling_script({"code": "for i in range(100000):\\n    pass"})
        with self.assertRaises(HTTPException):
            _run_modeling_script({"code": "part('Bad', color='red')\\n"})


        with self.assertRaises(HTTPException):
            _run_modeling_script({"code": "x = 2 ** 1000000000"})
        with self.assertRaises(HTTPException):
            _run_modeling_script({"code": "import math as m"})
        with self.assertRaises(HTTPException):
            _run_modeling_script({"code": "x = [0] * 100000000"})

    def test_graph_order_and_particle_modifiers(self):
        payload = {
            "duration": 0.5,
            "fps": 12,
            "rate": 24,
            "graph": [
                {"id": "a", "type": "Force", "x": 1, "y": 0, "z": 0},
                {"id": "b", "type": "Drag", "amount": 0.2},
            ],
            "links": [{"from": "a", "to": "b"}],
        }
        frames, ordered = simulate(payload)
        self.assertEqual([node["type"] for node in ordered], ["Force", "Drag"])
        self.assertEqual(len(frames), 6)

    def test_attractor_vortex_and_noise_are_deterministic(self):
        payload = {
            "duration": 0.75, "fps": 12, "rate": 20, "seed": 91,
            "graph": [
                {"id": "a", "type": "Attractor", "x": 0, "y": 2, "z": 0, "strength": 5, "radius": 10},
                {"id": "b", "type": "Vortex", "strength": 2, "radius": 8},
                {"id": "c", "type": "Noise", "strength": 0.4, "frequency": 2},
            ],
            "links": [{"from": "a", "to": "b"}, {"from": "b", "to": "c"}],
        }
        first, _ = simulate(payload)
        second, _ = simulate(payload)
        self.assertEqual(first, second)
        self.assertTrue(any(frame["count"] for frame in first))

    def test_all_typescript_graph_nodes_are_supported_by_cloud_engine(self):
        node_types = [
            "Force", "Gravity", "Spring", "PlaneCollision", "SineForce",
            "VelocityOverLife", "RotationOverLife", "Turbulence", "VelocityScale",
            "Drag", "Attractor", "Repulsor", "RadialForce", "Vortex", "Tornado",
            "Dampen", "SpeedLimit", "Noise", "CurlNoise", "Wind", "Orbit",
            "Collision", "ColorOverLife", "SizeOverLife", "AlphaOverLife",
        ]
        graph = [{"id": str(i), "type": kind, "strength": 0.1, "radius": 4,
                  "startSize": 0.2, "endSize": 0.1, "startAlpha": 1, "endAlpha": 0.2}
                 for i, kind in enumerate(node_types)]
        frames, ordered = simulate({"duration": 0.25, "fps": 8, "rate": 20, "graph": graph})
        self.assertEqual(len(ordered), len(node_types))
        self.assertEqual(len(frames), 2)
        self.assertTrue(all(math.isfinite(value) for frame in frames for p in frame["particles"]
                            for value in p["position"] + [p["size"], p["alpha"], p["rotation"]]))

    def test_unknown_node_type_is_rejected(self):
        payload = {"graph": [{"id": "bad", "type": "ImaginaryNode"}]}
        with self.assertRaises(HTTPException):
            simulate(payload)

    def test_graph_links_must_reference_existing_nodes(self):
        payload = {
            "graph": [{"id": "a", "type": "Force"}],
            "links": [{"from": "a", "to": "missing"}],
        }
        with self.assertRaises(HTTPException):
            simulate(payload)

    def test_graph_cycles_are_rejected(self):
        payload = {
            "duration": 0.2,
            "fps": 10,
            "graph": [{"id": "a", "type": "Force"}, {"id": "b", "type": "Drag"}],
            "links": [{"from": "a", "to": "b"}, {"from": "b", "to": "a"}],
        }
        with self.assertRaises(HTTPException):
            simulate(payload)

    def test_sprite_sheet_is_a_png(self):
        payload = {"duration": 0.25, "fps": 8, "rate": 20}
        frames, _ = simulate(payload)
        encoded = _sprite_sheet(frames, payload)
        raw = base64.b64decode(encoded)
        self.assertTrue(raw.startswith(b"\x89PNG\r\n\x1a\n"))


if __name__ == "__main__":
    unittest.main()
