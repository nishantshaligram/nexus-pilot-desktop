# Changelog

All notable changes to nexus-pilot-desktop will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.5] - 2026-12-30

### Added
- Python dependency auto-provisioning: when required Python packages are missing, first `serve` run creates a cached virtualenv (keyed by package + version) and installs `requirements.txt` automatically, so `npx` works without manual `pip install`. Opt out with `NEXUSPILOT_NO_AUTO_INSTALL=1`; `NEXUSPILOT_PYTHON` override is respected and never provisioned. Falls back to fail-fast pip guidance on error.

## [1.0.4] - 2026-12-29

### Added
- MCP Registry metadata: `mcpName` in `package.json` and `server.json` for the official MCP Registry, plus `glama.json` maintainer file for Glama listing claim.

## [1.0.3] - 2026-12-29

### Fixed
- Python launcher resolution: synchronous probe with platform-aware candidates (Windows `py, python, python3`; otherwise `python3, python, py`), Python >= 3.10 verified, `NEXUSPILOT_PYTHON` override supported, and required Python dependencies checked up front so missing installs fail fast with pip guidance instead of hanging.

### Added
- Tool test coverage for all 15 MCP tools, including annotation-contract tests for every tool.


## [1.0.2] - 2026-12-26

### Added
- MCP tool annotations (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) on all 15 tools, verified on Windows; improves M8ven trust scoring and OpenAI directory eligibility.

### Added
- M8ven Verified Publisher badge in README.
- Codex MCP configuration snippet in README.
- `engines.node >= 18` declaration in package.json.
- This changelog.

### Changed
- npm keywords refreshed (added Codex; duplicates removed where present).

### Added
- CODE_OF_CONDUCT.md (Contributor Covenant), matching the rest of the NexusPilot family.
