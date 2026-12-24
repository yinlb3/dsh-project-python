window.__ModuleLoader__.load({
  id: 'dsh-project-python',
  factory(require) {
    const PKG_NAME = 'dsh-project-python'
    const ROW_ID = 'project-python'

    const COPY = {
      en: {
        title: 'Python interpreter settings',
        subtitle: 'Saved changes apply immediately without restarting the plugin or DSH. Changes are written to the active profile.',
        discoverVscode: 'Read interpreter from .vscode/settings.json',
        discoverVenvs: 'Discover .venv, venv, or .env in the project directory',
        pathShim: 'Prepend the Python shim directory to the DSH process PATH (python, pip)',
        toolShims: 'Also shim console tools from the selected environment (e.g. ipython)',
        fallbacks: 'Fallback interpreter paths (one per line, tried in order)',
        save: 'Save',
        saving: 'Saving...',
        discard: 'Discard changes',
        saved: 'Saved. Changes are now active.',
        saveFailed: 'Save was refused or the configuration changed elsewhere; your draft is kept.',
        loading: 'Loading settings...',
        unavailable: 'Configuration form is not available in this profile yet.',
        locked: 'Configuration is read-only (overridden by a higher-priority layer).',
      },
      zh: {
        title: 'Python 解释器设置',
        subtitle: '保存后立即热更新生效，不会重启插件或 DSH；配置写入当前生效的 profile。',
        discoverVscode: '读取项目 .vscode/settings.json 中的解释器路径',
        discoverVenvs: '自动发现项目目录下的 .venv、venv 或 .env 虚拟环境',
        pathShim: '在 DSH 进程 PATH 前置 Python shim 目录（接管 python、pip 等命令）',
        toolShims: '同时为所选环境的控制台工具生成 shim（如 ipython）',
        fallbacks: '备用解释器路径（每行一个，按顺序尝试）',
        save: '保存',
        saving: '保存中…',
        discard: '放弃更改',
        saved: '已保存，已立即生效。',
        saveFailed: '保存被拒绝，或配置已在其他位置修改；已保留你的草稿。',
        loading: '正在加载设置…',
        unavailable: '当前 profile 的配置表单暂不可用。',
        locked: '当前配置为只读（被更高优先级配置覆盖）。',
      },
    }

    const styles = {
      wrap: {
        display: 'flex', flexDirection: 'column', gap: '12px',
        padding: '14px 16px', margin: '10px 0', borderRadius: '10px',
        border: '1px solid var(--dsw-alias-border-l4, rgba(128,128,128,0.25))',
        color: 'var(--dsw-alias-label-primary, inherit)',
      },
      title: { margin: 0, fontSize: '15px', fontWeight: 600 },
      sub: {
        margin: 0, fontSize: '12px', lineHeight: 1.5,
        color: 'var(--dsw-alias-label-tertiary, #8a8f98)',
      },
      label: {
        display: 'flex', alignItems: 'center', gap: '8px',
        fontSize: '13px', cursor: 'pointer', padding: '3px 0',
      },
      textarea: {
        width: '100%', minHeight: '76px', padding: '8px 10px', boxSizing: 'border-box',
        borderRadius: '6px', font: '13px/1.5 monospace', resize: 'vertical',
        background: 'var(--dsw-alias-bg-base, transparent)',
        color: 'var(--dsw-alias-label-primary, inherit)',
        border: '1px solid var(--dsw-alias-border-l4, rgba(128,128,128,0.35))',
      },
      btnRow: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' },
      btn: {
        minHeight: '32px', padding: '0 14px', borderRadius: '6px', cursor: 'pointer',
        font: 'inherit', border: '1px solid var(--dsw-alias-border-l4, rgba(128,128,128,0.35))',
        background: 'var(--dsw-alias-bg-base, transparent)',
        color: 'var(--dsw-alias-label-primary, inherit)',
      },
      primary: {
        minHeight: '32px', padding: '0 16px', borderRadius: '6px', cursor: 'pointer',
        font: 'inherit', border: 'none', fontWeight: 500,
        background: 'var(--dsw-alias-button-primary-bg, #247bbf)',
        color: 'var(--dsw-alias-button-primary-label, #ffffff)',
      },
      ok: { fontSize: '12px', color: 'var(--dsw-alias-label-tertiary, #4c9a2a)' },
      err: { fontSize: '12px', color: 'var(--dsw-alias-status-danger, #d9534f)' },
    }

    function buildDraft(value) {
      const fallbacks = Array.isArray(value?.fallbackInterpreters)
        ? value.fallbackInterpreters
        : typeof value?.fallbackInterpreters === 'string'
          ? [value.fallbackInterpreters]
          : []
      return {
        discoverVscodeSettings: value?.discoverVscodeSettings !== false,
        discoverProjectVenvs: value?.discoverProjectVenvs !== false,
        pathShim: value?.pathShim !== false,
        toolShims: value?.toolShims !== false,
        fallbackText: fallbacks.filter((v) => typeof v === 'string').join('\n'),
      }
    }

    const React = require('react')
    const h = React.createElement
    const { useEffect, useMemo, useState } = React

    class Boundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { failed: false, message: '' }
      }
      static getDerivedStateFromError(error) {
        return { failed: true, message: String(error?.message ?? error) }
      }
      render() {
        if (this.state.failed) {
          return h('div', { style: styles.wrap },
            h('p', { style: styles.err }, `${this.props.errorText}: ${this.state.message}`))
        }
        return this.props.children
      }
    }

    function createPanel(ctx) {
      function SettingsPanel() {
        const loc = ctx.locale?.getLocale?.()
        const locId = String(
          loc?.active ?? loc?.id ?? globalThis.navigator?.language ?? 'en',
        )
        const t = locId.toLowerCase().startsWith('zh') ? COPY.zh : COPY.en

        const [, setLocaleTick] = useState(0)
        useEffect(() => {
          if (typeof ctx.locale?.subscribe !== 'function') return undefined
          return ctx.locale.subscribe(() => setLocaleTick((n) => n + 1))
        }, [])

        const scope = useMemo(() => {
          try {
            return ctx.configForms.get(ROW_ID)
          } catch {
            return null
          }
        }, [])

        const [snapshot, setSnapshot] = useState(() => scope?.getSnapshot())
        const [draft, setDraft] = useState(null)
        const [dirty, setDirty] = useState(false)
        const [saving, setSaving] = useState(false)
        const [notice, setNotice] = useState('')

        useEffect(() => {
          if (!scope) return undefined
          setSnapshot(scope.getSnapshot())
          return scope.subscribe(() => setSnapshot(scope.getSnapshot()))
        }, [scope])

        useEffect(() => {
          if (!dirty && snapshot?.status === 'ready' && snapshot.value) {
            setDraft(buildDraft(snapshot.value))
          }
        }, [snapshot, dirty])

        const edit = (patch) => {
          setDraft((prev) => (prev ? { ...prev, ...patch } : prev))
          setDirty(true)
          setNotice('')
        }

        const save = async () => {
          if (!scope || !draft || !snapshot || saving) return
          setSaving(true)
          setNotice('')
          const fallbackInterpreters = draft.fallbackText
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter((line) => line !== '')
          const ops = [
            { op: 'set', path: ['discoverVscodeSettings'], value: draft.discoverVscodeSettings },
            { op: 'set', path: ['discoverProjectVenvs'], value: draft.discoverProjectVenvs },
            { op: 'set', path: ['pathShim'], value: draft.pathShim },
            { op: 'set', path: ['toolShims'], value: draft.toolShims },
            { op: 'set', path: ['fallbackInterpreters'], value: fallbackInterpreters },
          ]
          try {
            const ok = await scope.mutate(ops, snapshot.revision)
            setDirty(false)
            setNotice(ok ? t.saved : t.saveFailed)
          } catch {
            setNotice(t.saveFailed)
          } finally {
            setSaving(false)
          }
        }

        if (!scope || !snapshot || snapshot.status === 'loading' || !draft) {
          return h('div', { style: styles.wrap }, h('p', { style: styles.sub }, t.loading))
        }
        if (snapshot.status !== 'ready') {
          return h('div', { style: styles.wrap },
            h('h3', { style: styles.title }, t.title),
            h('p', { style: styles.sub }, t.unavailable))
        }

        const checkbox = (key, label) => h('label', { key, style: styles.label },
          h('input', {
            type: 'checkbox',
            style: { accentColor: '#247bbf' },
            checked: draft[key],
            onChange: (e) => edit({ [key]: e.target.checked }),
          }), label)

        return h('div', { style: styles.wrap }, [
          h('h3', { key: 'title', style: styles.title }, t.title),
          h('p', { key: 'sub', style: styles.sub }, t.subtitle),
          checkbox('discoverVscodeSettings', t.discoverVscode),
          checkbox('discoverProjectVenvs', t.discoverVenvs),
          checkbox('pathShim', t.pathShim),
          checkbox('toolShims', t.toolShims),
          h('div', { key: 'fbLabel', style: styles.sub }, t.fallbacks),
          h('textarea', {
            key: 'fallbacks',
            style: styles.textarea,
            value: draft.fallbackText,
            onChange: (e) => edit({ fallbackText: e.target.value }),
          }),
          h('div', { key: 'btns', style: styles.btnRow },
            h('button', {
              type: 'button',
              style: {
                ...styles.primary,
                opacity: !dirty || saving || !snapshot.writable ? 0.55 : 1,
              },
              disabled: !dirty || saving || !snapshot.writable,
              onClick: () => { void save() },
            }, saving ? t.saving : t.save),
            h('button', {
              type: 'button',
              style: styles.btn,
              disabled: !dirty || saving,
              onClick: () => {
                setDraft(buildDraft(snapshot.value))
                setDirty(false)
                setNotice('')
              },
            }, t.discard),
            snapshot.writable === false
              ? h('span', { key: 'lock', style: styles.sub }, t.locked)
              : null,
            notice
              ? h('span', {
                  key: 'notice',
                  style: notice === t.saved ? styles.ok : styles.err,
                }, notice)
              : null),
        ])
      }

      return function PanelRoot(props) {
        if (props?.view === 'summary') {
          return h('span', { style: styles.sub }, 'Python interpreter settings')
        }
        return h(Boundary, { errorText: 'Python settings panel error' }, h(SettingsPanel))
      }
    }

    return {
      name: PKG_NAME,
      inject: ['slots', 'configForms', 'locale'],
      apply(ctx) {
        ctx.slots.inject('plugins.bundle.config', () => (
          ctx.slots.register({
            name: 'plugins.bundle.config',
            key: PKG_NAME,
          }, createPanel(ctx))
        ))
      },
    }
  },
})
