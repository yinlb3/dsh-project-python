<h3>
  <a href="README_cn.md">中文</a> | <strong>English</strong>
</h3>

# dsh-project-python

Expose a project's Python interpreter to DSH shell calls as DSH_PYTHON and shim python, pip, and console tools.

[![DSH 0.3.x](https://img.shields.io/badge/DSH-0.3.x-blue.svg)](https://github.com/deepseek-ai/deepseek-harness)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

## Table of Contents

- [Install](#install)
- [Usage](#usage)
- [Interpreter selection](#interpreter-selection)
- [Configuration](#configuration)
- [Compatibility and limits](#compatibility-and-limits)
- [Contributing](#contributing)
- [License](#license)
- [Milestones](#milestones)
- [Author](#author)

## Install

Requires DSH 0.3.x. The supported range is declared in `engines.dsh`; the plugin was verified against DSH 0.3.0-rc.2.

Install from npm. In DSH, open **Plugins**, choose **Add plugin**, enter `dsh-project-python`, and confirm. With the DSH CLI:

```sh
dsh plugin --profile <profile> add dsh-project-python
```

To install a local checkout instead, clone or download this repository. In DSH, open **Plugins**, choose **Add plugin**, and select the repository directory. Local installation links the directory, so keep it in place. With the DSH CLI, the checkout can also be installed from the directory that contains it:

```sh
dsh plugin --profile <profile> add ./dsh-project-python
```

The plugin has no dependencies and no build step. Use your active profile name in place of `<profile>`; for the Desktop app, fully quit DSH before running the command. Contributors can run `npm test` to execute the test suite.

## Usage

The plugin resolves one Python interpreter per shell call from the Session's current working directory and exposes its path as `DSH_PYTHON` (PowerShell: `$env:DSH_PYTHON`; bash: `$DSH_PYTHON`). By default it also prepends a shim directory to the **DSH process** PATH, so `python`, `python3`, `pip`, and `pip3` in DSH shell calls resolve to that interpreter. Background jobs started from the shell receive the same environment.

Console tools installed in the selected environment (for example `ipython`) are shimmed as well and follow the current interpreter choice. If the selected environment does not provide a command, the shim fails with an error instead of silently using another environment. System environment variables, cmd, PowerShell profiles, and external terminals are not changed. The plugin does not execute Python itself; it reads interpreter paths and injects environment variables.

Disabling or unloading the plugin removes its shim directory from the DSH process PATH.

## Interpreter selection

Each shell call picks the first existing interpreter in this order:

1. `python.defaultInterpreterPath` or `python.pythonPath` in the project's `.vscode/settings.json` (JSON comments and `${workspaceFolder}` are supported).
2. A Python interpreter in the project's `.venv`, `venv`, or `.env` directory.
3. The first existing entry in `fallbackInterpreters` from the plugin configuration.

The default `fallbackInterpreters` list is empty.

Interpreter paths are resolved against the Session working directory. The path from `.vscode/settings.json` is trusted; do not enable discovery for untrusted repositories.

## Configuration

Configure the row in the active DSH profile's `cordis.patch.yml`:

```yaml
- id: dsh-project-python
  name: dsh-project-python
  config:
    fallbackInterpreters:
      - '<PYTHON_EXE>'
```

Omitted fields use the defaults below. Overriding the row replaces its entire `config`; do not write the row when you want the defaults. Do not edit the `cordis.patch.yml` inside the plugin package.

| Field | Default | Meaning |
|---|---|---|
| `discoverVscodeSettings` | `true` | Read `python.defaultInterpreterPath` or `python.pythonPath` from `.vscode/settings.json`. |
| `discoverProjectVenvs` | `true` | Look for Python in `.venv`, `venv`, and `.env` under the Session working directory. |
| `pathShim` | `true` | Create and prepend the `DSH_PYTHON` shim directory. Set `false` to inject `DSH_PYTHON` only. |
| `toolShims` | `true` | Also shim console tools such as `ipython` from the selected Python environment. Set `false` to shim only `python` and `pip`. |
| `fallbackInterpreters` | `[]` | Absolute interpreter paths. The first existing path is used when project discovery finds nothing. |

## Compatibility and limits

- The PATH shim lives in `$DSH_HOME/dsh-project-python/shim` (normally `~/.dsh/dsh-project-python/shim`) and is removed from PATH when the plugin is disabled or unloaded.
- PATH changes apply only to the DSH process and its children; `python` in external cmd or PowerShell sessions is unchanged.
- Tool shims are created the first time an environment is seen; commands installed later in that environment are picked up on the next shell call.
- The plugin targets DSH 0.3.x; re-check it after upgrading DSH.

## Contributing

Contributions are welcome. Open an issue to report a bug or propose a change, keep pull requests focused, and run `npm test` before submitting. Do not include secrets or other sensitive data in issues or pull requests; report security problems privately to the author.

## License

MIT. See [LICENSE](LICENSE).

## Milestones

| Status | Milestone |
|---|---|
| Completed | v0.4.0: project interpreter discovery, `DSH_PYTHON` injection, in-process PATH shims, and per-environment console-tool shims |
| In Progress | None |
| Todo | None |

## Author

- **Author**: yinlb (yinlb3@foxmail.com)

**Last Updated**: 2026-12-16

[中文](README_cn.md)
