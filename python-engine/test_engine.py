import base64
import unittest

from fastapi import HTTPException

from main import _mesh_metrics, _sprite_sheet, simulate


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

    def test_full_particle_graph_family_is_supported(self):
        kinds = ["Gravity", "Spring", "PlaneCollision", "SineForce", "VelocityOverLife",
                 "RotationOverLife", "Repulsor", "RadialForce", "Tornado", "Dampen",
                 "SpeedLimit", "CurlNoise", "Wind", "Orbit", "AlphaOverLife"]
        graph = [{"id": str(index), "type": kind} for index, kind in enumerate(kinds)]
        frames, ordered = simulate({"duration": 0.5, "fps": 12, "rate": 24, "seed": 12,
                                    "graph": graph, "links": []})
        self.assertEqual([node["type"] for node in ordered], kinds)
        self.assertTrue(any(frame["count"] for frame in frames))
        self.assertTrue(all("rotation" in particle for frame in frames for particle in frame["particles"]))

    def test_disc_ring_and_cylinder_emitter_shapes(self):
        for shape in ("Disc", "Ring", "Cylinder"):
            frames, _ = simulate({"duration": 0.5, "fps": 12, "rate": 24, "seed": 9,
                                  "emitterShape": shape, "shapeRadius": 1.5})
            self.assertTrue(any(frame["count"] for frame in frames), shape)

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
