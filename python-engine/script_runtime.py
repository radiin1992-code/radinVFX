"""Restricted Python-like scene scripting for radinVFX.

This is an AST interpreter, not Python exec/eval. It intentionally excludes imports,
file/network access, attribute mutation, user-defined functions and unbounded loops.
"""
from __future__ import annotations

import ast
import math
from typing import Any

MAX_SCRIPT_CHARS = 50_000
MAX_STEPS = 10_000
MAX_COMMANDS = 500
MAX_RANGE = 400
MAX_DEPTH = 40


class ScriptError(ValueError):
    pass


def _finite(value: Any) -> Any:
    if isinstance(value, float) and not math.isfinite(value):
        raise ScriptError("Numbers must be finite")
    if isinstance(value, list):
        if len(value) > 2_000:
            raise ScriptError("List size limit exceeded")
        return [_finite(x) for x in value]
    if isinstance(value, tuple):
        return [_finite(x) for x in value]
    if isinstance(value, dict):
        return {str(k): _finite(v) for k, v in value.items()}
    if isinstance(value, (str, int, float, bool)) or value is None:
        if isinstance(value, str) and len(value) > 10_000:
            raise ScriptError("Text value is too long")
        return value
    raise ScriptError("Unsupported value type")


class SceneRuntime:
    def __init__(self) -> None:
        self.env: dict[str, Any] = {}
        self.commands: list[dict[str, Any]] = []
        self.steps = 0

    def tick(self) -> None:
        self.steps += 1
        if self.steps > MAX_STEPS:
            raise ScriptError("Script instruction limit exceeded")

    def emit(self, op: str, **values: Any) -> str | None:
        if len(self.commands) >= MAX_COMMANDS:
            raise ScriptError(f"Scene command limit is {MAX_COMMANDS}")
        command = {"op": op, **{k: _finite(v) for k, v in values.items() if v is not None}}
        self.commands.append(command)
        return values.get("name") or values.get("target")

    def scene_call(self, name: str, args: list[Any], kwargs: dict[str, Any]) -> Any:
        self.tick()
        if name == "effect":
            if args:
                kwargs.setdefault("name", args[0])
            return self.emit("effect_create", **kwargs)
        if name == "light":
            if args:
                kwargs.setdefault("name", args[0])
            return self.emit("light_create", **kwargs)
        if name == "attach":
            if len(args) >= 2:
                kwargs.setdefault("target", args[0])
                kwargs.setdefault("parent", args[1])
            return self.emit("attach", **kwargs)
        if name == "beam":
            if len(args) >= 2:
                kwargs.setdefault("attachment0", args[0])
                kwargs.setdefault("attachment1", args[1])
            return self.emit("beam_create", **kwargs)
        if name == "trail":
            if len(args) >= 2:
                kwargs.setdefault("attachment0", args[0])
                kwargs.setdefault("attachment1", args[1])
            return self.emit("trail_create", **kwargs)
        if name == "material":
            if args:
                kwargs.setdefault("target", args[0])
            return self.emit("material", **kwargs)
        if name == "create":
            if args:
                kwargs.setdefault("type", args[0])
            return self.emit("create", **kwargs)
        if name == "mesh":
            if args:
                kwargs.setdefault("primitive", args[0])
            primitive = kwargs.pop("primitive", kwargs.pop("type", "Cube"))
            return self.emit("mesh_create", type=primitive, **kwargs)
        if name == "set":
            if len(args) >= 3:
                return self.emit("set", target=args[0], property=args[1], value=args[2])
            return self.emit("set", **kwargs)
        if name == "duplicate":
            if args:
                kwargs.setdefault("target", args[0])
            return self.emit("duplicate", **kwargs)
        if name == "delete":
            return self.emit("delete", target=args[0] if args else kwargs.get("target"))
        if name == "modifier":
            if len(args) >= 2:
                kwargs.setdefault("target", args[0])
                kwargs.setdefault("modifier", args[1])
            return self.emit("mesh_modifier", **kwargs)
        if name == "modifier_stack":
            if len(args) >= 2:
                kwargs.setdefault("target", args[0])
                kwargs.setdefault("modifiers", args[1])
            return self.emit("mesh_stack", **kwargs)
        if name == "sculpt":
            if len(args) >= 2:
                kwargs.setdefault("target", args[0])
                kwargs.setdefault("brush", args[1])
            return self.emit("mesh_sculpt", **kwargs)
        if name == "face":
            if len(args) >= 3:
                kwargs.setdefault("target", args[0])
                kwargs.setdefault("face", args[1])
                kwargs.setdefault("action", args[2])
            return self.emit("mesh_face", **kwargs)
        if name == "vertex":
            if len(args) >= 4:
                kwargs.setdefault("target", args[0])
                kwargs.setdefault("vertex", args[1])
                kwargs.setdefault("action", args[2])
                kwargs.setdefault("value", args[3])
            return self.emit("mesh_vertex", **kwargs)
        if name == "keyframe":
            if len(args) >= 4:
                kwargs.setdefault("target", args[0])
                kwargs.setdefault("time", args[1])
                kwargs.setdefault("property", args[2])
                kwargs.setdefault("value", args[3])
            return self.emit("keyframe", **kwargs)
        if name == "camera":
            if len(args) >= 3:
                kwargs.setdefault("time", args[0])
                kwargs.setdefault("position", args[1])
                kwargs.setdefault("target", args[2])
            return self.emit("camera", **kwargs)
        if name == "marker":
            if args:
                kwargs.setdefault("time", args[0])
            return self.emit("marker", **kwargs)
        if name == "duration":
            return self.emit("duration", seconds=args[0] if args else kwargs.get("seconds"))
        if name == "fps":
            return self.emit("fps", value=args[0] if args else kwargs.get("value"))
        if name == "grid":
            return self.emit("grid", **kwargs)
        if name == "ring":
            return self.emit("ring", **kwargs)
        if name == "validate":
            return self.emit("mesh_validate", target=args[0] if args else kwargs.get("target"))
        raise ScriptError(f"Unknown scene operation: {name}")

    def eval_expr(self, node: ast.AST, depth: int = 0) -> Any:
        self.tick()
        if depth > MAX_DEPTH:
            raise ScriptError("Expression nesting limit exceeded")
        child = depth + 1
        if isinstance(node, ast.Constant):
            return _finite(node.value)
        if isinstance(node, ast.Name):
            if node.id in self.env:
                return self.env[node.id]
            if node.id in ("True", "False", "None"):
                return {"True": True, "False": False, "None": None}[node.id]
            if node.id == "math":
                return "math"
            raise ScriptError(f"Unknown variable: {node.id}")
        if isinstance(node, (ast.List, ast.Tuple)):
            if len(node.elts) > 2_000:
                raise ScriptError("List size limit exceeded")
            values = [self.eval_expr(x, child) for x in node.elts]
            return values
        if isinstance(node, ast.Dict):
            if len(node.keys) > 500:
                raise ScriptError("Dictionary size limit exceeded")
            return {self.eval_expr(k, child): self.eval_expr(v, child) for k, v in zip(node.keys, node.values)}
        if isinstance(node, ast.BinOp):
            a, b = self.eval_expr(node.left, child), self.eval_expr(node.right, child)
            ops = {
                ast.Add: lambda: a + b,
                ast.Sub: lambda: a - b,
                ast.Mult: lambda: a * b,
                ast.Div: lambda: a / b,
                ast.FloorDiv: lambda: a // b,
                ast.Mod: lambda: a % b,
                ast.Pow: lambda: a ** b,
            }
            fn = ops.get(type(node.op))
            if not fn:
                raise ScriptError("Unsupported math operator")
            if isinstance(node.op, ast.Pow) and (abs(float(a)) > 10_000 or abs(float(b)) > 8):
                raise ScriptError("Power operation exceeds safe limits")
            if isinstance(node.op, ast.Add) and (isinstance(a, str) or isinstance(b, str)) and len(str(a)) + len(str(b)) > 10_000:
                raise ScriptError("Text concatenation limit exceeded")
            if isinstance(node.op, ast.Mult):
                if isinstance(a, (str, list, tuple)) and isinstance(b, int) and len(a) * abs(b) > 2_000:
                    raise ScriptError("Collection multiplication limit exceeded")
                if isinstance(b, (str, list, tuple)) and isinstance(a, int) and len(b) * abs(a) > 2_000:
                    raise ScriptError("Collection multiplication limit exceeded")
            try:
                return _finite(fn())
            except (ArithmeticError, TypeError, ValueError, OverflowError) as exc:
                raise ScriptError(f"Math error: {exc}") from exc
        if isinstance(node, ast.UnaryOp):
            value = self.eval_expr(node.operand, child)
            if isinstance(node.op, ast.USub):
                return _finite(-value)
            if isinstance(node.op, ast.UAdd):
                return _finite(+value)
            if isinstance(node.op, ast.Not):
                return not value
            raise ScriptError("Unsupported unary operator")
        if isinstance(node, ast.BoolOp):
            values = [self.eval_expr(v, child) for v in node.values]
            return all(values) if isinstance(node.op, ast.And) else any(values)
        if isinstance(node, ast.Compare):
            left = self.eval_expr(node.left, child)
            for op, comparator in zip(node.ops, node.comparators):
                right = self.eval_expr(comparator, child)
                try:
                    if isinstance(op, ast.Eq): result = left == right
                    elif isinstance(op, ast.NotEq): result = left != right
                    elif isinstance(op, ast.Lt): result = left < right
                    elif isinstance(op, ast.LtE): result = left <= right
                    elif isinstance(op, ast.Gt): result = left > right
                    elif isinstance(op, ast.GtE): result = left >= right
                    elif isinstance(op, ast.In): result = left in right
                    elif isinstance(op, ast.NotIn): result = left not in right
                    else: raise ScriptError("Unsupported comparison")
                except TypeError as exc:
                    raise ScriptError("Incompatible values in comparison") from exc
                if not result:
                    return False
                left = right
            return True
        if isinstance(node, ast.IfExp):
            return self.eval_expr(node.body if self.eval_expr(node.test, child) else node.orelse, child)
        if isinstance(node, ast.Subscript):
            value = self.eval_expr(node.value, child)
            index = self.eval_expr(node.slice, child)
            try:
                return value[index]
            except (IndexError, KeyError, TypeError) as exc:
                raise ScriptError("Invalid list or dictionary index") from exc
        if isinstance(node, ast.JoinedStr):
            return "".join(str(self.eval_expr(v, child)) if isinstance(v, ast.FormattedValue) else str(v.value) for v in node.values)
        if isinstance(node, ast.FormattedValue):
            return str(self.eval_expr(node.value, child))
        if isinstance(node, ast.Call):
            args = [self.eval_expr(a, child) for a in node.args]
            kwargs = {k.arg: self.eval_expr(k.value, child) for k in node.keywords if k.arg is not None}
            if isinstance(node.func, ast.Name):
                name = node.func.id
                builtins = {
                    "range": lambda *x: self._range(*x),
                    "min": min, "max": max, "abs": abs, "round": round,
                    "int": int, "float": float, "len": len, "str": str,
                }
                if name in builtins:
                    try:
                        return _finite(builtins[name](*args, **kwargs))
                    except (TypeError, ValueError, OverflowError) as exc:
                        raise ScriptError(f"Invalid {name} call: {exc}") from exc
                raise ScriptError("Only approved built-ins and scene/math calls are allowed")
            if isinstance(node.func, ast.Attribute) and isinstance(node.func.value, ast.Name):
                owner, name = node.func.value.id, node.func.attr
                if owner == "scene":
                    return self.scene_call(name, args, kwargs)
                if owner == "math" and name in ("sin", "cos", "tan", "sqrt", "floor", "ceil", "log", "exp", "radians", "degrees"):
                    fn = getattr(math, name)
                    try:
                        return _finite(fn(*args, **kwargs))
                    except (ValueError, TypeError, OverflowError) as exc:
                        raise ScriptError(f"Math error: {exc}") from exc
            raise ScriptError("Only scene.* and approved math.* calls are allowed")
        if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name) and node.value.id == "math" and node.attr in ("pi", "e", "tau"):
            return getattr(math, node.attr)
        raise ScriptError(f"Unsupported Python syntax: {type(node).__name__}")

    def _range(self, *args: Any) -> list[int]:
        if not 1 <= len(args) <= 3:
            raise ScriptError("range() expects one to three arguments")
        values = [int(x) for x in args]
        result = list(range(*values))
        if len(result) > MAX_RANGE:
            raise ScriptError(f"range() is limited to {MAX_RANGE} items")
        return result

    def exec_stmt(self, node: ast.stmt, depth: int = 0) -> None:
        self.tick()
        if depth > MAX_DEPTH:
            raise ScriptError("Statement nesting limit exceeded")
        child = depth + 1
        if isinstance(node, ast.Expr):
            self.eval_expr(node.value, child)
            return
        if isinstance(node, ast.Assign):
            value = self.eval_expr(node.value, child)
            for target in node.targets:
                if not isinstance(target, ast.Name):
                    raise ScriptError("Only simple variable assignments are supported")
                self.env[target.id] = value
            return
        if isinstance(node, ast.AugAssign) and isinstance(node.target, ast.Name):
            current = self.env.get(node.target.id, 0)
            fake = ast.BinOp(left=ast.Constant(current), op=node.op, right=node.value)
            self.env[node.target.id] = self.eval_expr(fake, child)
            return
        if isinstance(node, ast.For) and isinstance(node.target, ast.Name):
            values = self.eval_expr(node.iter, child)
            if not isinstance(values, (list, tuple)) or len(values) > MAX_RANGE:
                raise ScriptError("for loops must iterate a bounded list or range")
            for value in values:
                self.tick()
                self.env[node.target.id] = value
                for statement in node.body:
                    self.exec_stmt(statement, child)
            for statement in node.orelse:
                self.exec_stmt(statement, child)
            return
        if isinstance(node, ast.If):
            branch = node.body if self.eval_expr(node.test, child) else node.orelse
            for statement in branch:
                self.exec_stmt(statement, child)
            return
        if isinstance(node, ast.Pass):
            return
        raise ScriptError(f"Unsupported Python statement: {type(node).__name__}")


def run_scene_script(script: str) -> dict[str, Any]:
    if not isinstance(script, str) or len(script) > MAX_SCRIPT_CHARS:
        raise ScriptError(f"Script must be text under {MAX_SCRIPT_CHARS} characters")
    try:
        tree = ast.parse(script, mode="exec")
    except SyntaxError as exc:
        raise ScriptError(f"Python syntax error on line {exc.lineno}: {exc.msg}") from exc
    runtime = SceneRuntime()
    for statement in tree.body:
        runtime.exec_stmt(statement)
    return {
        "ok": True,
        "language": "radin-safe-python",
        "command_count": len(runtime.commands),
        "commands": runtime.commands,
        "steps": runtime.steps,
        "limits": {"commands": MAX_COMMANDS, "steps": MAX_STEPS, "range": MAX_RANGE},
    }
