<h3>
  <a href="README_cn.md">中文</a> | <strong>English</strong>
</h3>

# dsh-project-python

Expose a project's Python interpreter to DSH shell calls as DSH_PYTHON and shim python, pip, and console tools.

[![DSH 0.4.x](https://img.shields.io/badge/DSH-0.4.x-blue.svg)](https://github.com/deepseek-ai/deepseek-harness)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

## Table of Contents

- [Install](#install)
- [Usage](#usage)
- [Configuration](#configuration)
- [Compatibility and limits](#compatibility-and-limits)
- [Contributing](#contributing)
- [License](#license)
- [Milestones](#milestones)
- [Author](#author)

## Install

Requires DSH 0.4.x (verified on 0.4.0-alpha.1). In DSH, open **Plugins**, choose **Add plugin**, enter `dsh-project-python`, and confirm. With the DSH CLI, replace `<profile>` with your profile name and fully quit DSH (including the Desktop tray) before running:

```sh
dsh plugin --profile <profile> add dsh-project-python
```

The plugin has no build step; `@deepseek-ai/schemastery` is installed automatically for configuration validation and the settings form.

## Usage

Each shell call resolves one Python interpreter from the Session's current working directory and exposes it as `DSH_PYTHON` (PowerShell `$env:DSH_PYTHON`, bash `$DSH_PYTHON`). Paths are resolved against that directory, and a path from `.vscode/settings.json` is trusted—disable discovery for untrusted repositories. The first existing candidate wins:

1. `python.defaultInterpreterPath` or `python.pythonPath` in `.vscode/settings.json` (JSON comments and `${workspaceFolder}` supported).
2. Python in the project's `.venv`, `venv`, or `.env` directory.
3. The first existing entry in `fallbackInterpreters` (empty by default).

By default, an in-process PATH shim also makes `python`, `python3`, `pip`, and `pip3` resolve to that interpreter, and shims its console tools (such as `ipython`). A command missing from the selected environment fails with an error instead of falling back to another environment. The plugin never runs Python itself or modifies system environment variables.

## Configuration

Open **Plugins (插件)** → **Project Python interpreter (项目 Python 解释器)** → **Settings (设置)** in DSH, edit the fields, and click **Save**. All fields are `.volatile()` and apply immediately in place without restarting the plugin or DSH.

Alternatively, edit the row override in the active profile's `cordis.patch.yml` (an override replaces the row's entire `config`; do not edit the package's own patch file):

```yaml
- id: project-python
  name: dsh-project-python
  config:
    fallbackInterpreters:
      - '<PYTHON_EXE>'
```

| Field | Default | Meaning |
|---|---|---|
| `discoverVscodeSettings` | `true` | Read the interpreter from `.vscode/settings.json`. |
| `discoverProjectVenvs` | `true` | Look for Python in `.venv`, `venv`, and `.env` under the Session directory. |
| `pathShim` | `true` | Prepend the Python shim directory to the DSH process PATH; `false` injects `DSH_PYTHON` only. |
| `toolShims` | `true` | Also shim console tools such as `ipython` from the selected environment. |
| `fallbackInterpreters` | `[]` | Fallback interpreter paths tried in order when project discovery finds nothing. |

## Compatibility and limits

- No `engines.dsh` lock is declared. Startup checks `shellEnv.register`, `systemPrompt.section`, and `workingDirectory.get` and fails with an explicit error if a host lacks any of them.
- The shim directory (`$DSH_HOME/dsh-project-python/shim`, normally `~/.dsh/dsh-project-python/shim`) affects only the DSH process and its children; external cmd or PowerShell sessions are unchanged.
- Disabling or unloading the plugin removes the shim directory from PATH. Tool shims appear the first time an environment is used; later-installed commands are added on the next shell call.

## Contributing

Run `npm ci && npm test` before submitting focused pull requests. To test a build in a local profile, install a packed tarball (`npm pack`, then `dsh plugin --profile <profile> add file:<path-to-tgz>` with a fresh filename per rebuild) rather than a `file:` directory, which pnpm may skip reinstalling from its path cache. Do not post secrets in issues; report vulnerabilities privately per [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).

## Milestones

| Status | Milestone |
|---|---|
| Completed | v0.5.0: settings-panel Config form, `engines.dsh` lock replaced by startup runtime-interface checks, and DSH 0.4.x compatibility verification |
| Completed | v0.4.0: project interpreter discovery, `DSH_PYTHON` injection, in-process PATH shims, and per-environment console-tool shims |
| In Progress | None |
| Todo | None |

## Author

- **Author**: yinlb (yinlb3@foxmail.com)

**Last Updated**: 2026-12-25

[中文](README_cn.md)
