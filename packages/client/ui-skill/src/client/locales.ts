/** `skill` namespace dictionaries for the dedicated tool row. */

/** Dictionary namespace owned by this plugin. */
export const NS = 'skill'

/** Simplified Chinese dictionary (the key-set source of truth). */
export const zh = {
  'browser.title': '会话技能',
  'browser.scope': '当前会话的可用技能',
  'browser.search': '搜索名称、说明或路径',
  'browser.loading': '正在加载技能',
  'browser.error': '技能目录加载失败，请重试',
  'browser.retry': '重试',
  'browser.empty': '此会话没有可用技能',
  'browser.noMatches': '没有匹配的技能',
  'browser.unavailable': '请在普通会话中浏览技能',
  'browser.add': '添加到输入框',
  'browser.preview': '预览文件',
  'browser.insertFailed': '暂时无法编辑此会话的输入框，请返回会话检查后重试',
  'row.title': '加载技能',
  'row.running': '正在加载 skill',
  'row.preparing': '准备加载技能',
  'row.failed': 'skill 加载失败',
  'row.stopped': 'skill 加载已中止',
  'row.instructions': '说明',
  'row.inspect': '查看',
  'menu.userOnly': '仅用户',
} satisfies Record<string, string>

/** The skill namespace key union. */
export type SkillKey = keyof typeof zh

/** English dictionary, checked complete against the zh key set. */
export const en = {
  'browser.title': 'Session skills',
  'browser.scope': 'Skills available in this session',
  'browser.search': 'Search names, descriptions, or paths',
  'browser.loading': 'Loading skills',
  'browser.error': 'Could not load skills. Try again.',
  'browser.retry': 'Retry',
  'browser.empty': 'No skills available in this session',
  'browser.noMatches': 'No matching skills',
  'browser.unavailable': 'Browse skills in an ordinary session',
  'browser.add': 'Add to composer',
  'browser.preview': 'Preview file',
  'browser.insertFailed': 'This session’s composer cannot be edited right now. Return to the conversation and try again.',
  'row.title': 'Skill',
  'row.running': 'Loading skill',
  'row.preparing': 'Preparing to load a skill',
  'row.failed': 'Skill load failed',
  'row.stopped': 'Skill load stopped',
  'row.instructions': 'Instructions',
  'row.inspect': 'Inspect',
  'menu.userOnly': 'user-only',
} satisfies Record<SkillKey, string>

/** Japanese copy, checked against the English keys. */
export const ja = {
  'browser.title': 'セッションのスキル',
  'browser.scope': 'このセッションで利用できるスキル',
  'browser.search': '名前、説明、パスを検索',
  'browser.loading': 'スキルを読み込み中',
  'browser.error': 'スキルを読み込めませんでした。再試行してください。',
  'browser.retry': '再試行',
  'browser.empty': 'このセッションに利用可能なスキルはありません',
  'browser.noMatches': '一致するスキルはありません',
  'browser.unavailable': '通常のセッションでスキルを参照してください',
  'browser.add': '入力欄に追加',
  'browser.preview': 'ファイルを表示',
  'browser.insertFailed': '現在このセッションの入力欄は編集できません。会話に戻って再試行してください。',
  'row.title': 'スキル',
  'row.running': 'スキルを読み込み中',
  'row.preparing': 'スキルの読み込みを準備中',
  'row.failed': 'スキルの読み込みに失敗しました',
  'row.stopped': 'スキルの読み込みが停止しました',
  'row.instructions': '手順',
  'row.inspect': '詳細を確認',
  'menu.userOnly': 'ユーザー専用',
} satisfies Record<keyof typeof en, string>

/** Spanish dictionary, checked against the English keys. */
export const es = {
  'browser.title': 'Habilidades de la sesión',
  'browser.scope': 'Habilidades disponibles en esta sesión',
  'browser.search': 'Buscar nombres, descripciones o rutas',
  'browser.loading': 'Cargando habilidades',
  'browser.error': 'No se pudieron cargar las habilidades. Vuelve a intentarlo.',
  'browser.retry': 'Reintentar',
  'browser.empty': 'No hay habilidades disponibles en esta sesión',
  'browser.noMatches': 'No hay habilidades coincidentes',
  'browser.unavailable': 'Explora las habilidades en una sesión normal',
  'browser.add': 'Añadir al mensaje',
  'browser.preview': 'Ver archivo',
  'browser.insertFailed': 'No se puede editar el mensaje de esta sesión ahora. Vuelve a la conversación e inténtalo de nuevo.',
  'row.title': 'Habilidad',
  'row.running': 'Habilidad de carga',
  'row.preparing': 'Preparándose para cargar una habilidad',
  'row.failed': 'La carga de habilidades falló',
  'row.stopped': 'Carga de habilidades detenida',
  'row.instructions': 'Instrucciones',
  'row.inspect': 'inspeccionar',
  'menu.userOnly': 'solo usuario',
} satisfies Record<keyof typeof en, string>

/** French dictionary, checked against the English keys. */
export const fr = {
  'browser.title': 'Compétences de la session',
  'browser.scope': 'Compétences disponibles dans cette session',
  'browser.search': 'Rechercher un nom, une description ou un chemin',
  'browser.loading': 'Chargement des compétences',
  'browser.error': 'Impossible de charger les compétences. Réessayez.',
  'browser.retry': 'Réessayer',
  'browser.empty': 'Aucune compétence disponible dans cette session',
  'browser.noMatches': 'Aucune compétence correspondante',
  'browser.unavailable': 'Consultez les compétences dans une session normale',
  'browser.add': 'Ajouter au message',
  'browser.preview': 'Voir le fichier',
  'browser.insertFailed': 'Le message de cette session ne peut pas être modifié actuellement. Revenez à la conversation et réessayez.',
  'row.title': 'Compétence',
  'row.running': 'Compétence de chargement',
  'row.preparing': 'Préparation du chargement d’une compétence',
  'row.failed': 'Échec du chargement des compétences',
  'row.stopped': 'Chargement de compétences arrêté',
  'row.instructions': 'Instructions',
  'row.inspect': 'Inspecter',
  'menu.userOnly': 'utilisateur uniquement',
} satisfies Record<keyof typeof en, string>

/** German dictionary, checked against the English keys. */
export const de = {
  'browser.title': 'Sitzungsskills',
  'browser.scope': 'In dieser Sitzung verfügbare Skills',
  'browser.search': 'Namen, Beschreibungen oder Pfade suchen',
  'browser.loading': 'Skills werden geladen',
  'browser.error': 'Skills konnten nicht geladen werden. Bitte erneut versuchen.',
  'browser.retry': 'Erneut versuchen',
  'browser.empty': 'Keine Skills in dieser Sitzung verfügbar',
  'browser.noMatches': 'Keine passenden Skills',
  'browser.unavailable': 'Skills in einer normalen Sitzung durchsuchen',
  'browser.add': 'Zum Eingabefeld hinzufügen',
  'browser.preview': 'Datei anzeigen',
  'browser.insertFailed': 'Das Eingabefeld dieser Sitzung kann gerade nicht bearbeitet werden. Kehren Sie zum Gespräch zurück und versuchen Sie es erneut.',
  'row.title': 'Geschicklichkeit',
  'row.running': 'Ladefähigkeit',
  'row.preparing': 'Das Laden eines Skills wird vorbereitet',
  'row.failed': 'Das Laden des Skills ist fehlgeschlagen',
  'row.stopped': 'Das Laden der Fertigkeiten wurde gestoppt',
  'row.instructions': 'Anweisungen',
  'row.inspect': 'Inspizieren',
  'menu.userOnly': 'Nur für Benutzer',
} satisfies Record<keyof typeof en, string>

/** Russian dictionary, checked against the English keys. */
export const ru = {
  'browser.title': 'Навыки сеанса',
  'browser.scope': 'Навыки, доступные в этом сеансе',
  'browser.search': 'Поиск по имени, описанию или пути',
  'browser.loading': 'Загрузка навыков',
  'browser.error': 'Не удалось загрузить навыки. Повторите попытку.',
  'browser.retry': 'Повторить',
  'browser.empty': 'В этом сеансе нет доступных навыков',
  'browser.noMatches': 'Нет подходящих навыков',
  'browser.unavailable': 'Просматривайте навыки в обычном сеансе',
  'browser.add': 'Добавить в поле ввода',
  'browser.preview': 'Открыть файл',
  'browser.insertFailed': 'Поле ввода этого сеанса сейчас недоступно для редактирования. Вернитесь к разговору и повторите попытку.',
  'row.title': 'Навык',
  'row.running': 'Навык загрузки',
  'row.preparing': 'Подготовка к загрузке навыка',
  'row.failed': 'Не удалось загрузить навык',
  'row.stopped': 'Загрузка навыков остановлена',
  'row.instructions': 'Инструкции',
  'row.inspect': 'Осмотреть',
  'menu.userOnly': 'только для пользователей',
} satisfies Record<keyof typeof en, string>

/** Portuguese dictionary, checked against the English keys. */
export const pt = {
  'browser.title': 'Habilidades da sessão',
  'browser.scope': 'Habilidades disponíveis nesta sessão',
  'browser.search': 'Pesquisar nomes, descrições ou caminhos',
  'browser.loading': 'Carregando habilidades',
  'browser.error': 'Não foi possível carregar as habilidades. Tente novamente.',
  'browser.retry': 'Tentar novamente',
  'browser.empty': 'Nenhuma habilidade disponível nesta sessão',
  'browser.noMatches': 'Nenhuma habilidade correspondente',
  'browser.unavailable': 'Explore habilidades em uma sessão normal',
  'browser.add': 'Adicionar à mensagem',
  'browser.preview': 'Ver arquivo',
  'browser.insertFailed': 'Não é possível editar a mensagem desta sessão agora. Volte à conversa e tente novamente.',
  'row.title': 'Habilidade',
  'row.running': 'Habilidade de carregamento',
  'row.preparing': 'Preparando-se para carregar uma habilidade',
  'row.failed': 'Falha no carregamento da habilidade',
  'row.stopped': 'Carga de habilidade interrompida',
  'row.instructions': 'Instruções',
  'row.inspect': 'Inspecionar',
  'menu.userOnly': 'somente usuário',
} satisfies Record<keyof typeof en, string>
