/** General Settings control for the sidebar's collapsed appearance. */
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import css from './SidebarCollapseSetting.module.css'

/** Persisted preference and writer supplied by the layout registration. */
interface SidebarCollapseSettingInjected {
  hooks: { keepSidebarRail: HostObservable<boolean> }
  setKeepSidebarRail(value: boolean): void
}

/**
 * Render the preference shared with the frame.
 * @param props - preference, writer and localized label.
 * @returns the General Settings switch.
 */
export function SidebarCollapseSetting({ useKeepSidebarRail, setKeepSidebarRail, t }:
  PropsRuntime<'settings.general.item'> & PropsLocale<'shortcuts.layout'> & InjectFace<SidebarCollapseSettingInjected>) {
  const enabled = useKeepSidebarRail(value => value !== false)
  const label = t('keepSidebarRail')
  return <div className={css.row}>
    <span>{label}</span>
    <Switch checked={enabled} onChange={setKeepSidebarRail} label={label} />
  </div>
}
