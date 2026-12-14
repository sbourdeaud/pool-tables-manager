import * as React from 'react'

/**
 * Connects the header's Edit button to the dashboard. The dashboard registers
 * a save handler while it is mounted; the header only shows the button then.
 */
interface DashboardEditHandlers {
  /** Persist the draft. Resolve true to leave edit mode, false to stay in it. */
  save: () => Promise<boolean>
}

interface DashboardEditValue {
  available: boolean
  editing: boolean
  saving: boolean
  /** Enter edit mode, or save and leave it. */
  toggle: () => void
  /** Leave edit mode, discarding the draft. */
  cancel: () => void
  register: (handlers: DashboardEditHandlers) => () => void
}

const DashboardEditContext = React.createContext<DashboardEditValue | null>(null)

export function DashboardEditProvider({ children }: { children: React.ReactNode }) {
  const handlers = React.useRef<DashboardEditHandlers | null>(null)
  const [available, setAvailable] = React.useState(false)
  const [editing, setEditing] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const savingRef = React.useRef(false)

  const register = React.useCallback((next: DashboardEditHandlers) => {
    handlers.current = next
    setAvailable(true)
    return () => {
      if (handlers.current !== next) return
      handlers.current = null
      setAvailable(false)
      setEditing(false)
    }
  }, [])

  const toggle = React.useCallback(() => {
    if (savingRef.current) return
    if (!editing) {
      setEditing(true)
      return
    }
    const current = handlers.current
    if (!current) {
      setEditing(false)
      return
    }
    savingRef.current = true
    setSaving(true)
    void current.save().then(
      (done) => { if (done) setEditing(false) },
      () => undefined,
    ).finally(() => {
      savingRef.current = false
      setSaving(false)
    })
  }, [editing])

  const cancel = React.useCallback(() => {
    if (!savingRef.current) setEditing(false)
  }, [])

  const value = React.useMemo(() => ({ available, editing, saving, toggle, cancel, register }), [available, editing, saving, toggle, cancel, register])
  return <DashboardEditContext.Provider value={value}>{children}</DashboardEditContext.Provider>
}

const INACTIVE: DashboardEditValue = {
  available: false,
  editing: false,
  saving: false,
  toggle: () => undefined,
  cancel: () => undefined,
  register: () => () => undefined,
}

export function useDashboardEdit(): DashboardEditValue {
  return React.useContext(DashboardEditContext) ?? INACTIVE
}
