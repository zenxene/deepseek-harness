/** Layout command and preference labels. */
export const zh = { toggle: '展开／收起左侧栏', keepSidebarRail: '收起左侧栏时保留图标栏' }
/** English labels for layout commands and preferences. */
export const en: Record<keyof typeof zh, string> = { toggle: 'Toggle left sidebar', keepSidebarRail: 'Keep icons when the left sidebar is collapsed' }

/** Japanese copy, checked against the English keys. */
export const ja = {
  'toggle': '左サイドバーを切り替え',
  keepSidebarRail: '左サイドバーを折りたたんだときにアイコンを表示',
} satisfies Record<keyof typeof en, string>

/** Spanish dictionary, checked against the English keys. */
export const es = { toggle: 'Alternar barra lateral izquierda', keepSidebarRail: 'Conservar los iconos al contraer la barra lateral izquierda' } satisfies Record<keyof typeof en, string>

/** French dictionary, checked against the English keys. */
export const fr = { toggle: 'Basculer la barre latérale gauche', keepSidebarRail: 'Conserver les icônes lorsque la barre latérale gauche est réduite' } satisfies Record<keyof typeof en, string>

/** German dictionary, checked against the English keys. */
export const de = { toggle: 'Linke Seitenleiste umschalten', keepSidebarRail: 'Symbole in der eingeklappten linken Seitenleiste anzeigen' } satisfies Record<keyof typeof en, string>

/** Russian dictionary, checked against the English keys. */
export const ru = { toggle: 'Переключить левую боковую панель', keepSidebarRail: 'Показывать значки в свёрнутой левой боковой панели' } satisfies Record<keyof typeof en, string>

/** Portuguese dictionary, checked against the English keys. */
export const pt = { toggle: 'Alternar barra lateral esquerda', keepSidebarRail: 'Manter os ícones quando a barra lateral esquerda estiver recolhida' } satisfies Record<keyof typeof en, string>
