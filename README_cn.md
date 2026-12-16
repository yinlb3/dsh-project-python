<h3>
  <a href="README.md">English</a> | <strong>中文</strong>
</h3>

# dsh-project-python

把当前项目的 Python 解释器以 DSH_PYTHON 注入 DSH shell 调用，并为 python、pip 和控制台工具提供 shim。

[![DSH 0.3.x](https://img.shields.io/badge/DSH-0.3.x-blue.svg)](https://github.com/deepseek-ai/deepseek-harness)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

## 目录

- [安装](#安装)
- [用法](#用法)
- [解释器选择](#解释器选择)
- [配置](#配置)
- [兼容性与限制](#兼容性与限制)
- [贡献](#贡献)
- [许可证](#许可证)
- [里程碑](#里程碑)
- [作者](#作者)

## 安装

要求 DSH 0.3.x；支持的版本范围写在 `engines.dsh` 中，已按 DSH 0.3.0-rc.2 验证。

从 npm 安装：在 DSH 中打开 **Plugins**，选择 **Add plugin**，输入 `dsh-project-python` 并确认。使用 DSH CLI 时：

```sh
dsh plugin --profile <profile> add dsh-project-python
```

如需从本地目录安装，请克隆或下载本仓库。在 DSH 中打开 **Plugins**，选择 **Add plugin**，再选中本仓库目录。本地安装会链接该目录，请保留目录位置。已安装 DSH CLI 时，也可以在包含本仓库的目录中执行：

```sh
dsh plugin --profile <profile> add ./dsh-project-python
```

插件没有依赖，也不需要构建。将 `<profile>` 替换为当前 profile 名称；使用 Desktop 时请先退出 DSH 再执行。贡献者可运行 `npm test` 执行测试。

## 用法

插件在每次 shell 调用时按会话当前工作目录解析一个 Python 解释器，并把路径写入 `DSH_PYTHON`（PowerShell：`$env:DSH_PYTHON`；bash：`$DSH_PYTHON`）。默认情况下还会把一个 shim 目录前置到 **DSH 进程**的 PATH，使 DSH shell 调用中的 `python`、`python3`、`pip`、`pip3` 解析到该解释器。从 shell 启动的后台任务会获得相同的环境变量。

所选 Python 环境里安装的控制台工具（如 `ipython`）也会生成 shim，并跟随当前解释器切换。如果所选环境不提供某个命令，shim 会报错，而不是悄悄改用其他环境。插件不会修改系统环境变量、cmd、PowerShell 配置或外部终端。插件本身不执行 Python，只读取解释器路径并注入环境变量。

停用或卸载插件时，其 shim 目录会从 DSH 进程的 PATH 中移除。

## 解释器选择

每次 shell 调用按以下顺序选择第一个存在的解释器：

1. 项目 `.vscode/settings.json` 中的 `python.defaultInterpreterPath` 或 `python.pythonPath`（支持 JSON 注释与 `${workspaceFolder}`）。
2. 项目 `.venv`、`venv` 或 `.env` 目录中的 Python。
3. 插件配置 `fallbackInterpreters` 中第一个存在的路径。

`fallbackInterpreters` 默认为空。

解释器路径按会话工作目录解析。`.vscode/settings.json` 中的路径被视为可信；不要在不可信仓库中启用发现功能。

## 配置

在生效的 DSH profile 的 `cordis.patch.yml` 中配置该行：

```yaml
- id: dsh-project-python
  name: dsh-project-python
  config:
    fallbackInterpreters:
      - '<PYTHON_EXE>'
```

未写出的字段使用下表默认值。覆盖该行会替换其整个 `config`；需要使用默认值时不要写这一行。不要修改插件包内的 `cordis.patch.yml`。

| 字段 | 默认值 | 含义 |
|---|---|---|
| `discoverVscodeSettings` | `true` | 从 `.vscode/settings.json` 读取 `python.defaultInterpreterPath` 或 `python.pythonPath`。 |
| `discoverProjectVenvs` | `true` | 在会话工作目录下的 `.venv`、`venv`、`.env` 中查找 Python。 |
| `pathShim` | `true` | 创建并把 `DSH_PYTHON` shim 目录前置到 PATH。设为 `false` 时只注入 `DSH_PYTHON`。 |
| `toolShims` | `true` | 同时为所选 Python 环境里的控制台工具（如 `ipython`）生成 shim。设为 `false` 时只接管 `python` 和 `pip`。 |
| `fallbackInterpreters` | `[]` | 绝对解释器路径；项目发现不到时使用第一个存在的路径。 |

## 兼容性与限制

- PATH shim 位于 `$DSH_HOME/dsh-project-python/shim`（通常为 `~/.dsh/dsh-project-python/shim`），停用或卸载插件时会从 PATH 中移除。
- PATH 修改只作用于 DSH 进程及其子进程；外部 cmd 或 PowerShell 会话中的 `python` 不变。
- 工具 shim 在第一次遇到某个环境时生成；之后在该环境中新安装的命令会在下一次 shell 调用时补上。
- 插件针对 DSH 0.3.x；升级 DSH 后请重新核对。

## 贡献

欢迎贡献。报告问题或提出改动时请先创建 issue，请保持 pull request 聚焦，并在提交前运行 `npm test`。请勿在 issue 或 pull request 中包含密钥或其他敏感信息；安全问题请私下联系作者。

## 许可证

MIT，见 [LICENSE](LICENSE)。

## 里程碑

| 状态 | 里程碑 |
|---|---|
| 已完成 | v0.4.0：项目解释器发现、`DSH_PYTHON` 注入、进程内 PATH shim 与按环境生成的控制台工具 shim |
| 进行中 | 无 |
| 待办 | 无 |

## 作者

- **作者**：yinlb (yinlb3@foxmail.com)

**最后更新**：2026-12-16

[English](README.md)
