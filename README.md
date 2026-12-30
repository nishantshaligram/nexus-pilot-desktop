# NexusPilot: Desktop 🖥️⚡

[![Verified by M8ven](https://m8ven.ai/badge/mcp/nishantshaligram/nexus-pilot-desktop)](https://m8ven.ai/mcp/nishantshaligram/nexus-pilot-desktop?s=readme)
[![Glama](https://glama.ai/mcp/servers/nishantshaligram/nexus-pilot-desktop/badges/score.svg)](https://glama.ai/mcp/servers/nishantshaligram/nexus-pilot-desktop)

<p align="center">
  <img src="assets/demo.gif" width="800" alt="NexusPilot Desktop demo: doctor check, screen capture, app launch, element finding, typing and saving via MCP tools" />
</p>

<p align="center">
  <img src="docs/assets/brand_logo.jpg" width="460" alt="NexusPilot Desktop Banner" />
</p>

<p align="center">
  <strong>Universal Desktop Computer-Use MCP Suite & Antigravity Plugin</strong><br />
  <em>Empower AI agents with human-grade vision, mouse actuation, keyboard input, and Windows UI Automation.</em>
</p>

<p align="center">
  <a href="https://github.com/nishantshaligram/nexus-pilot-desktop/actions"><img src="https://img.shields.io/github/actions/workflow/status/nishantshaligram/nexus-pilot-desktop/ci.yml?branch=main&label=CI&logo=github" alt="CI Status" /></a>
  <a href="https://nishantshaligram.github.io/nexus-pilot-desktop/"><img src="https://img.shields.io/badge/Docs-VitePress%20Modern%20UI-38BDF8?logo=vitepress" alt="Documentation" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache%202.0-blue.svg" alt="License: Apache 2.0" /></a>
  <img src="https://img.shields.io/badge/Platform-Windows%2010%20%7C%2011-0078D6?logo=windows" alt="Platform: Windows" />
  <img src="https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python" alt="Python 3.10+" />
</p>

---

## Architecture Overview

**NexusPilot: Desktop** bridges the gap between text-native coding agents and native Windows software (IDEs, database clients, Figma Desktop, settings consoles) using **Dual-Modal Perception** and **Win32 `SendInput` Kinematics**:

```mermaid
flowchart TD
    subgraph AgentLayer["Agent Layer (MCP Clients)"]
        A1["Google Antigravity"]
        A2["Claude Code"]
        A3["Cursor / Windsurf"]
    end

    subgraph PluginLayer["NexusPilot Plugin & Skill Layer"]
        B1["SKILL.md (Observe-Plan-Act-Verify)"]
        B2["Safety Guardrails & Boundary Checks"]
    end

    subgraph MCPEngine["NexusPilot MCP Engine (Local Daemon)"]
        C1["Tool Dispatcher (JSON-RPC 2.0 stdio)"]
        C2["Perception Engine (MSS / DWM Window Cropping)"]
        C3["Semantic Engine (Windows UI Automation COM)"]
        C4["Actuation Engine (Win32 SendInput / DPI V2)"]
        C5["Failsafe Guardian (Corner Slam / Boundary Lock)"]
    end

    subgraph WindowsOS["Host Operating System (Windows 10 / 11)"]
        D1["Display Surfaces & Window Handles (HWND)"]
        D2["Mouse & Keyboard Event Queue"]
        D3["UI Automation Core (UIAutomationCore.dll)"]
    end

    AgentLayer --> PluginLayer
    PluginLayer --> MCPEngine
    MCPEngine --> WindowsOS
```

---

## Key Features

1. **Dual-Modal Perception**:
   - **Semantic Stream**: Interfaces with `UIAutomationCore.dll` via typed COM to extract interactive controls (Buttons, Text boxes, Menus) with exact pixel bounding boxes.
   - **Visual Stream**: Sub-30ms hardware screen capture with DWM extended frame bounds (eliminating invisible 7px drop shadow margins) and targeted window cropping.
2. **Per-Monitor DPI v2 Normalized Actuation**:
   - Dispatches mouse and keyboard events using native Win32 `SendInput`.
   - Immune to multi-monitor coordinate drift across 100%, 125%, 150%, and 200% display scaling.
3. **Safety Guardian & Failsafes**:
   - **Hardware Corner Failsafe**: Slamming the physical mouse cursor into `(0, 0)` immediately halts all automation.
   - **Application Boundary Isolation**: Restricts clicks strictly to authorized target window rectangles.
   - **Destructive Action Gates**: Detects high-risk operations (e.g. `format`, `drop table`, `rm -rf`) and triggers human confirmation.
4. **Universal Agent Compatibility**:
   - Implements standard Model Context Protocol (MCP).
   - Bundles native plugin integration for **Google Antigravity**, **Claude Code**, **Claude Desktop**, **Cursor**, and **Windsurf**.

---

## 1-Click Quickstart

### Option A: Zero-Install NPX CLI (Recommended)

Run the interactive installer directly via `npx` (requires Node.js & Python 3.10+):
```powershell
npx -y nexus-pilot-desktop install
```

> **Python dependencies:** on first `serve` run, if the required Python packages are missing, NexusPilot automatically creates a cached virtualenv (per package + version, in your user cache directory) and installs `requirements.txt` into it — no manual `pip install` needed. Set `NEXUSPILOT_NO_AUTO_INSTALL=1` to disable, or `NEXUSPILOT_PYTHON` to use your own interpreter (never auto-provisioned).

Or target a specific AI agent non-interactively:
```powershell
npx -y nexus-pilot-desktop install --agent all
npx -y nexus-pilot-desktop install --agent antigravity
npx -y nexus-pilot-desktop install --agent claude
npx -y nexus-pilot-desktop install --ide cursor
npx -y nexus-pilot-desktop install --ide windsurf
```

Other CLI commands:
```powershell
npx -y nexus-pilot-desktop doctor      # Run environment & accessibility diagnostics
npx -y nexus-pilot-desktop serve       # Start the MCP server daemon over stdio
npx -y nexus-pilot-desktop             # Default: start the MCP server daemon over stdio
npx -y nexus-pilot-desktop --help      # Show all CLI options and examples
```

### Option B: Local Repository Scripts

#### 1. Install Dependencies & Configure Agents
Run the universal installer from PowerShell:
```powershell
powershell -ExecutionPolicy Bypass -File nexus-pilot/scripts/install-agents.ps1
```
*(Or double-click `nexus-pilot/install-agents.bat` in Windows Explorer).*

#### 2. Verify Your Environment
```powershell
powershell -ExecutionPolicy Bypass -File nexus-pilot/scripts/verify-environment.ps1
```

#### 3. Run Automated Tests
```powershell
python nexus-pilot/tests/test_pilot.py
```

---


### Codex

Add the MCP server to `~/.codex/config.toml`:

```toml
[mcp_servers.nexus-pilot-desktop]
command = "npx"
args = ["-y", "nexus-pilot-desktop", "serve"]
```

Then restart Codex and ask it to list the nexus-pilot-desktop tools to verify the connection.

## MCP Tools Reference

| Tool | Parameters | Description |
|---|---|---|
| `capture_screen` | `monitor_index`, `window_title`, `crop_rect`, `max_dimension` | Captures high-res desktop or window screenshot as base64 PNG with DPI scale. |
| `inspect_ui_tree` | `window_title`, `max_depth`, `interactive_only` | Traverses the Windows UI Automation accessibility tree to return controls with coordinates. |
| `find_element` | `query`, `window_title` | Searches for a specific control by name, label, or automation ID. |
| `click_element` | `query`, `window_title`, `button`, `clicks` | Deterministically clicks a control by semantic name with automatic window focus. |
| `mouse_click` | `x`, `y`, `button`, `clicks` | Sends low-level Win32 `SendInput` mouse clicks. |
| `mouse_drag` | `start_x`, `start_y`, `end_x`, `end_y`, `speed_ms` | Performs mouse drag-and-drop gestures with smoothed trajectory. |
| `mouse_scroll` | `direction`, `amount`, `x`, `y` | Dispatches mouse wheel scroll events. |
| `send_keystrokes` | `text`, `keys`, `delay_ms` | Sends Unicode character typing or keyboard hotkey chords (e.g. `['ctrl', 'shift', 'p']`). |
| `focus_window` | `title_keyword` | Restores and brings window to foreground using Win32 thread input handshake. |
| `get_active_window` | *(none)* | Returns currently focused application window title, HWND, PID, rect, and DPI scale. |
| `set_safety_boundary` | `enabled`, `hwnd` | Locks click actuation exclusively within target window bounding box. |
| `reset_safety_failsafe` | *(none)* | Resets emergency corner abort flag. |
| `check_health` | *(none)* | Verifies screen metrics, cursor position, UIA COM status, and active safety guards. |

---

## Frequently Asked Questions (FAQ)

### What is NexusPilot: Desktop?
**NexusPilot: Desktop** is an open-source Desktop Computer-Use automation engine delivered as a Model Context Protocol (MCP) server and Google Antigravity plugin. It enables AI coding agents to control native Windows desktop applications using mouse actuation, keyboard typing, and accessibility perception.

### How does NexusPilot: Desktop compare to Anthropic Computer Use?
Anthropic Computer Use runs inside isolated cloud Docker containers with pure vision models. **NexusPilot: Desktop** runs **100% locally on your Windows developer workstation** and uses **Dual-Modal Perception**: it combines screen capture with the Windows UI Automation (UIA) accessibility tree to achieve 100% click precision without coordinate guessing.

### Which AI coding agents work with NexusPilot: Desktop?
NexusPilot adheres to the open Model Context Protocol (MCP) standard and is verified to work out-of-the-box with **Google Antigravity**, **Claude Code CLI**, **Claude Desktop**, **Cursor IDE**, and **Windsurf**.

### How does NexusPilot prevent multi-monitor and DPI scaling errors?
NexusPilot implements **Per-Monitor DPI Awareness v2**. It normalizes coordinates across varying monitor resolutions and display scales (100%, 125%, 150%, 200%) directly into Win32 normalized absolute units ($0 \text{ to } 65535$).

### How does the emergency stop failsafe work?
If an automated agent ever exhibits unexpected behavior, slam the physical mouse cursor into the top-left corner `(0, 0)`. The hardware failsafe immediately pauses all synthetic input and aborts the task.

---

## 🌐 The NexusPilot Autonomous Agent Suite

**NexusPilot: Desktop** is the interactive Computer-Use foundation of the broader **NexusPilot Suite** for AI coding agents:

| Component | Role | GitHub Repository | Description |
| :--- | :--- | :--- | :--- |
| 🖥️ **NexusPilot: Desktop** | **The Hands** | [`nishantshaligram/nexus-pilot-desktop`](https://github.com/nishantshaligram/nexus-pilot-desktop) | Universal Windows UI Automation, dual-modal perception, mouse actuation & foreground visual HUD. |
| 🧠 **NexusPilot Cortex** | **The Brain** | [`nishantshaligram/nexus-pilot-cortex`](https://github.com/nishantshaligram/nexus-pilot-cortex) | Cognitive telemetry badging, persistent long-term memory (NexusMem), and adaptive context compression. |
| ⚡ **NexusPilot Fleet** | **The Grid** | [`nishantshaligram/nexus-pilot-fleet`](https://github.com/nishantshaligram/nexus-pilot-fleet) | Distributed multi-agent swarm orchestrator, zero-collision Git worktree multiplexing, DAG scheduling & Two-Key consensus. |
| 📊 **NexusPilot Benchmarks** | **Validation** | [`nishantshaligram/nexus-pilot-benchmarks`](https://github.com/nishantshaligram/nexus-pilot-benchmarks) | Reproducible empirical benchmark harness and competitive leaderboard against industry baselines. |

---

## Documentation

Full documentation, architecture specifications, and agent guides are available at:
👉 **[https://nishantshaligram.github.io/nexus-pilot-desktop/](https://nishantshaligram.github.io/nexus-pilot-desktop/)**

---

## License

This project is licensed under the [Apache License, Version 2.0](LICENSE).
