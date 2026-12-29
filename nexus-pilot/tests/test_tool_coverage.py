"""
Tool test coverage for nexus-pilot-desktop.

M8ven flags tools not referenced in tests; these tests reference every MCP
tool by name and pin its annotation contract (readOnlyHint, destructiveHint,
idempotentHint, openWorldHint) so a hint cannot silently drift or go missing
(OpenAI's directory rejects missing/non-boolean hints).

The server module is parsed with ``ast`` instead of imported, so the tests
run without the MCP SDK or platform side effects.
"""

import ast
import os
import unittest

SERVER_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "server", "pilot_server.py",
)

# tool name -> (readOnlyHint, destructiveHint, idempotentHint, openWorldHint)
EXPECTED_TOOLS = {'capture_screen': (True, False, True, False), 'inspect_ui_tree': (True, False, True, False), 'find_element': (True, False, True, False), 'click_element': (False, True, False, True), 'mouse_click': (False, True, False, True), 'mouse_drag': (False, True, False, True), 'mouse_scroll': (False, False, False, True), 'send_keystrokes': (False, True, False, True), 'focus_window': (False, False, True, False), 'launch_app': (False, False, False, True), 'get_active_window': (True, False, True, False), 'set_safety_boundary': (False, False, True, False), 'reset_safety_failsafe': (False, True, True, False), 'set_visual_hud': (False, False, True, False), 'check_health': (True, False, True, False)}


def _discover_tools():
    """Return {tool_name: (readOnly, destructive, idempotent, openWorld)}."""
    with open(SERVER_PATH, encoding="utf-8") as fh:
        tree = ast.parse(fh.read())
    tools = {}
    for node in tree.body:
        if not isinstance(node, ast.FunctionDef):
            continue
        for decorator in node.decorator_list:
            if not (isinstance(decorator, ast.Call)
                    and isinstance(decorator.func, ast.Attribute)
                    and decorator.func.attr == "tool"):
                continue
            for keyword in decorator.keywords:
                if keyword.arg != "annotations":
                    continue
                call = keyword.value
                if isinstance(call.func, ast.Name) and call.func.id == "_annotations":
                    values = tuple(arg.value for arg in call.args)
                else:  # ToolAnnotations(readOnlyHint=..., ...)
                    hints = {kw.arg: kw.value.value for kw in call.keywords}
                    values = (
                        hints["readOnlyHint"],
                        hints["destructiveHint"],
                        hints["idempotentHint"],
                        hints["openWorldHint"],
                    )
                tools[node.name] = values
    return tools


class TestToolCoverage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tools = _discover_tools()

    def _assert_tool(self, name):
        self.assertIn(name, self.tools, f"tool {name} missing from server")
        hints = self.tools[name]
        self.assertEqual(len(hints), 4)
        for hint in hints:
            self.assertIsInstance(hint, bool, f"{name} hint must be explicit bool")
        self.assertEqual(hints, EXPECTED_TOOLS[name],
                         f"{name} annotation contract drifted")

    def test_all_tools_covered(self):
        self.assertEqual(set(self.tools), set(EXPECTED_TOOLS))

    def test_tool_capture_screen(self):
        """capture_screen exists with its shipped annotation contract."""
        self._assert_tool("capture_screen")

    def test_tool_inspect_ui_tree(self):
        """inspect_ui_tree exists with its shipped annotation contract."""
        self._assert_tool("inspect_ui_tree")

    def test_tool_find_element(self):
        """find_element exists with its shipped annotation contract."""
        self._assert_tool("find_element")

    def test_tool_click_element(self):
        """click_element exists with its shipped annotation contract."""
        self._assert_tool("click_element")

    def test_tool_mouse_click(self):
        """mouse_click exists with its shipped annotation contract."""
        self._assert_tool("mouse_click")

    def test_tool_mouse_drag(self):
        """mouse_drag exists with its shipped annotation contract."""
        self._assert_tool("mouse_drag")

    def test_tool_mouse_scroll(self):
        """mouse_scroll exists with its shipped annotation contract."""
        self._assert_tool("mouse_scroll")

    def test_tool_send_keystrokes(self):
        """send_keystrokes exists with its shipped annotation contract."""
        self._assert_tool("send_keystrokes")

    def test_tool_focus_window(self):
        """focus_window exists with its shipped annotation contract."""
        self._assert_tool("focus_window")

    def test_tool_launch_app(self):
        """launch_app exists with its shipped annotation contract."""
        self._assert_tool("launch_app")

    def test_tool_get_active_window(self):
        """get_active_window exists with its shipped annotation contract."""
        self._assert_tool("get_active_window")

    def test_tool_set_safety_boundary(self):
        """set_safety_boundary exists with its shipped annotation contract."""
        self._assert_tool("set_safety_boundary")

    def test_tool_reset_safety_failsafe(self):
        """reset_safety_failsafe exists with its shipped annotation contract."""
        self._assert_tool("reset_safety_failsafe")

    def test_tool_set_visual_hud(self):
        """set_visual_hud exists with its shipped annotation contract."""
        self._assert_tool("set_visual_hud")

    def test_tool_check_health(self):
        """check_health exists with its shipped annotation contract."""
        self._assert_tool("check_health")


if __name__ == "__main__":
    unittest.main()
