<h3>
  <a href="README.md">English</a> | <strong>中文</strong>
</h3>

# dsh-project-python

把当前项目的 Python 解释器以 DSH_PYTHON 注入 DSH shell 调用，并为 python、pip 和控制台工具提供 shim。

[![DSH 0.4.x](https://img.shields.io/badge/DSH-0.4.x-blue.svg)](https://github.com/deepseek-ai/deepseek-harness)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

## 目录

- [安装](#安装)
- [用法](#用法)
- [配置](#配置)
- [兼容性与限制](#兼容性与限制)
- [贡献](#贡献)
- [许可证](#许可证)
- [里程碑](#里程碑)
- [作者](#作者)

## 安装

要求 DSH 0.4.x（已在 0.4.0-alpha.1 验证）。在 DSH 中打开 **Plugins（插件）**，选择 **Add plugin（添加插件）**，输入 `dsh-project-python` 并确认。使用 DSH CLI 时，将 `<profile>` 替换为你的 profile 名称，并先完全退出 DSH（Desktop 含系统托盘）再执行：

```sh
dsh plugin --profile <profile> add dsh-project-python
```

插件无需构建；`@deepseek-ai/schemastery` 会随安装自动装上，用于配置校验与设置表单。

## 用法

每次 shell 调用按会话当前工作目录解析一个 Python 解释器并写入 `DSH_PYTHON`（PowerShell `$env:DSH_PYTHON`，bash `$DSH_PYTHON`）。路径相对该目录解析，`.vscode/settings.json` 中的路径视为可信（不可信仓库请关闭该发现）。按以下顺序取第一个存在的候选：

1. `.vscode/settings.json` 中的 `python.defaultInterpreterPath` 或 `python.pythonPath`（支持 JSON 注释与 `${workspaceFolder}`）。
2. 项目 `.venv`、`venv` 或 `.env` 目录中的 Python。
3. `fallbackInterpreters` 中第一个存在的路径（默认为空）。

默认还会通过进程内 PATH shim 让 `python`、`python3`、`pip`、`pip3` 解析到该解释器，并为其控制台工具（如 `ipython`）生成 shim。所选环境缺少某命令时，shim 会报错而不是回退到其他环境。插件本身不执行 Python，也不修改系统环境变量。

## 配置

在 DSH 中打开 **插件 (Plugins)** → **项目 Python 解释器** → **设置 (Settings)**，修改字段并点击 **保存**。所有字段均为 `.volatile()` 热更新字段，保存后立即原地生效，不重启插件或 DSH。

也可手动编辑生效 profile 的 `cordis.patch.yml` 行覆盖（覆盖会替换该行整个 `config`，请勿修改插件包内的 patch 文件）：

```yaml
- id: project-python
  name: dsh-project-python
  config:
    fallbackInterpreters:
      - '<PYTHON_EXE>'
```

| 字段 | 默认值 | 含义 |
|---|---|---|
| `discoverVscodeSettings` | `true` | 从 `.vscode/settings.json` 读取解释器。 |
| `discoverProjectVenvs` | `true` | 在会话工作目录的 `.venv`、`venv`、`.env` 中查找 Python。 |
| `pathShim` | `true` | 把 Python shim 目录前置到 DSH 进程 PATH；设为 `false` 时只注入 `DSH_PYTHON`。 |
| `toolShims` | `true` | 同时为所选环境的控制台工具（如 `ipython`）生成 shim。 |
| `fallbackInterpreters` | `[]` | 项目发现不到解释器时按顺序尝试的备用路径。 |

## 兼容性与限制

- 不声明 `engines.dsh` 版本锁。启动时检查 `shellEnv.register`、`systemPrompt.section` 和 `workingDirectory.get`，缺少任一接口时明确报错并拒绝启动。
- shim 目录（`$DSH_HOME/dsh-project-python/shim`，通常为 `~/.dsh/dsh-project-python/shim`）只影响 DSH 进程及其子进程，外部 cmd 或 PowerShell 会话不变。
- 停用或卸载插件会从 PATH 移除该 shim 目录。工具 shim 在首次遇到某环境时生成，之后新安装的命令在下一次 shell 调用时补上。

## 贡献

提交聚焦的 pull request 前请运行 `npm ci && npm test`。在本地 profile 测试构建时，请安装打包产物（先运行 `npm pack`，再用带新文件名的 `dsh plugin --profile <profile> add file:<tgz路径>` 安装 `.tgz`），而非 `file:` 目录——后者可能被 pnpm 路径缓存跳过。请勿在 issue 中公开密钥；漏洞请按 [SECURITY.md](SECURITY.md) 私下报告。

## 许可证

MIT，见 [LICENSE](LICENSE)。

## 里程碑

| 状态 | 里程碑 |
|---|---|
| 已完成 | v0.5.0：设置面板 Config 表单、移除 `engines.dsh` 版本锁并改为启动时运行时接口自检，完成 DSH 0.4.x 兼容验证 |
| 已完成 | v0.4.0：项目解释器发现、`DSH_PYTHON` 注入、进程内 PATH shim 与按环境生成的控制台工具 shim |
| 进行中 | 无 |
| 待办 | 无 |

## 作者

- **作者**：yinlb (yinlb3@foxmail.com)

**最后更新**：2026-12-25

[English](README.md)
