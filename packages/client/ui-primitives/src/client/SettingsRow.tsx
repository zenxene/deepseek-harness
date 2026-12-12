/** Shared label and control layout for General Settings. */
import { useId, useRef, useState, type ReactNode } from 'react'
import { IconChevronDownOutlineRegular } from './icons/index.tsx'
import { Menu } from './Menu.tsx'
import css from './SettingsRow.module.css'

/**
 * Align a settings label with its control.
 * @param props - localized title, optional description, and the control.
 * @returns the labelled settings group.
 */
export function SettingsRow({ title, description, children }: {
  title: string
  description?: string | undefined
  children: ReactNode
}) {
  const titleId = useId()
  return (
    <div className={css.row} role="group" aria-labelledby={titleId}>
      <div className={css.rowText}>
        <div className={css.title} id={titleId}>{title}</div>
        {description !== undefined && <div className={css.desc}>{description}</div>}
      </div>
      {children}
    </div>
  )
}

/**
 * Render a preference label and its menu; selection restores focus before publishing the new value.
 * @param props - localized copy, selected value, choices, and mutation callback.
 * @returns the settings row.
 */
export function SettingsSelectRow<Value extends string>({
  title, description, value, selectedLabel, options, onSelect, selection,
}: {
  title: string
  description?: string
  value: Value
  selectedLabel: string
  options: readonly { id: Value; label: string }[]
  onSelect: (value: Value) => void
  selection?: 'check' | 'fill'
}) {
  const [open, setOpen] = useState(false)
  const selectorRef = useRef<HTMLButtonElement>(null)
  const closeMenu = () => { setOpen(false) }
  const selectMode = (id: string) => {
    selectorRef.current?.focus({ preventScroll: true })
    closeMenu()
    const option = options.find(option => option.id === id)
    if (option !== undefined) onSelect(option.id)
  }
  const selector = (
    <button
      ref={selectorRef}
      type="button"
      className={css.selector}
      aria-haspopup="menu"
      aria-expanded={open}
      onClick={() => { setOpen(value => !value) }}
    >
      <span className={css.value}>{selectedLabel}</span>
      <IconChevronDownOutlineRegular className={css.chevron} />
    </button>
  )

  return (
    <SettingsRow title={title} description={description}>
      <Menu
        className={css.select}
        open={open}
        onClose={closeMenu}
        items={options}
        selectedId={value}
        onSelect={selectMode}
        selection={selection ?? 'check'}
        align="end"
        portal
        anchor={selector}
      />
    </SettingsRow>
  )
}
