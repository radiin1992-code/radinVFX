import base64
import unittest

from fastapi import HTTPException

from main import _sprite_sheet, simulate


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
