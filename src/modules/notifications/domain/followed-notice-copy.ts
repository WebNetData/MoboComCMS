import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'

const id = '[1-9][0-9]{0,9}'
const slug = '(?:[A-Za-z0-9_.-]|%[0-9A-Fa-f]{2})+'
const name = '([^\r\n]+)'
export const followedNotice = {
  kind: 'FOLLOWED_UPDATE',
  templates: [
    { module: 'cinema', key: `^title:${id}:s[0-9]+e[0-9]+:aired:${id}$`, path: `^/cinema/${slug}$`, title: `^قسمت تازهٔ ${name}$` },
    { module: 'cinema', key: `^cinema:person:${id}:title:${id}:${id}$`, path: `^/cinema/${slug}$`, title: `^اثر تازه با حضور ${name}$` },
    // Track permalinks can have an alias, an artist segment or a custom layout. The persisted key identifies the producer.
    { module: 'music', key: `^music:track:${id}:release:${id}$`, path: `^/${slug}(?:/${slug})*$`, title: `^آهنگ تازه از ${name}$` },
    { module: 'games', key: `^game:update:${id}:release:${id}$`, path: `^/games/${slug}$`, title: `^آپدیت تازهٔ ${name}$` },
    { module: 'software', key: `^software:release:${id}:${id}$`, path: `^/software/${slug}$`, title: `^نسخهٔ تازهٔ ${name}$` },
    { module: 'studios', key: `^studio:game:${id}:published:${id}$`, path: `^/games/${slug}$`, title: '^بازی تازهٔ سازندهٔ دنبال‌شده$' },
    { module: 'studios', key: `^studio:software:${id}:published:${id}$`, path: `^/software/${slug}$`, title: '^نرم‌افزار تازهٔ سازندهٔ دنبال‌شده$' },
  ],
} as const

type FollowedLocale = Exclude<TranslationLocale, 'en'>
type FollowedTitles = readonly [string, string, string, string, string, string, string]
const titles: Record<FollowedLocale, FollowedTitles> = {
  ar: ['حلقة جديدة من {name}', 'عمل جديد بمشاركة {name}', 'أغنية جديدة من {name}', 'تحديث جديد لـ{name}', 'إصدار جديد من {name}', 'لعبة جديدة من استوديو تتابعه', 'برنامج جديد من استوديو تتابعه'],
  tr: ['{name} dizisinin yeni bölümü', '{name} ile yeni bir yapım', '{name} tarafından yeni parça', '{name} için yeni güncelleme', '{name} için yeni sürüm', 'Takip ettiğiniz stüdyodan yeni oyun', 'Takip ettiğiniz stüdyodan yeni yazılım'],
  de: ['Neue Folge von {name}', 'Neues Werk mit {name}', 'Neuer Titel von {name}', 'Neues Update für {name}', 'Neue Version von {name}', 'Neues Spiel von einem Studio, dem du folgst', 'Neue Software von einem Studio, dem du folgst'],
  fr: ['Nouvel épisode de {name}', 'Nouvelle œuvre avec {name}', 'Nouveau titre de {name}', 'Nouvelle mise à jour pour {name}', 'Nouvelle version de {name}', 'Nouveau jeu d’un studio que vous suivez', 'Nouveau logiciel d’un studio que vous suivez'],
  es: ['Nuevo episodio de {name}', 'Nueva obra con {name}', 'Nueva canción de {name}', 'Nueva actualización de {name}', 'Nueva versión de {name}', 'Nuevo juego de un estudio que sigues', 'Nuevo software de un estudio que sigues'],
  it: ['Nuovo episodio di {name}', 'Nuova opera con {name}', 'Nuovo brano di {name}', 'Nuovo aggiornamento per {name}', 'Nuova versione di {name}', 'Nuovo gioco di uno studio che segui', 'Nuovo software di uno studio che segui'],
  pt: ['Novo episódio de {name}', 'Novo trabalho com {name}', 'Nova faixa de {name}', 'Nova atualização de {name}', 'Nova versão de {name}', 'Novo jogo de um estúdio que você segue', 'Novo software de um estúdio que você segue'],
  ru: ['Новая серия: {name}', 'Новая работа с участием {name}', 'Новая композиция: {name}', 'Новое обновление: {name}', 'Новая версия: {name}', 'Новая игра от студии, на которую вы подписаны', 'Новое приложение от студии, на которую вы подписаны'],
  uk: ['Нова серія: {name}', 'Нова робота за участю {name}', 'Нова композиція: {name}', 'Нове оновлення: {name}', 'Нова версія: {name}', 'Нова гра від студії, за якою ви стежите', 'Нова програма від студії, за якою ви стежите'],
  nl: ['Nieuwe aflevering van {name}', 'Nieuw werk met {name}', 'Nieuw nummer van {name}', 'Nieuwe update voor {name}', 'Nieuwe versie van {name}', 'Nieuwe game van een studio die je volgt', 'Nieuwe software van een studio die je volgt'],
  sv: ['Nytt avsnitt av {name}', 'Nytt verk med {name}', 'Ny låt av {name}', 'Ny uppdatering för {name}', 'Ny version av {name}', 'Nytt spel från en studio du följer', 'Ny programvara från en studio du följer'],
  pl: ['Nowy odcinek: {name}', 'Nowe dzieło z udziałem {name}', 'Nowy utwór od {name}', 'Nowa aktualizacja: {name}', 'Nowa wersja: {name}', 'Nowa gra od obserwowanego studia', 'Nowe oprogramowanie od obserwowanego studia'],
  hi: ['{name} का नया एपिसोड', '{name} की भागीदारी वाली नई रचना', '{name} का नया गाना', '{name} का नया अपडेट', '{name} का नया संस्करण', 'आपके फ़ॉलो किए गए स्टूडियो का नया गेम', 'आपके फ़ॉलो किए गए स्टूडियो का नया सॉफ़्टवेयर'],
  ur: ['{name} کی نئی قسط', '{name} کی شمولیت سے نئی تخلیق', '{name} کا نیا گانا', '{name} کی نئی اپ ڈیٹ', '{name} کا نیا ورژن', 'آپ کے زیر پیروی اسٹوڈیو کا نیا گیم', 'آپ کے زیر پیروی اسٹوڈیو کا نیا سافٹ ویئر'],
  bn: ['{name}-এর নতুন পর্ব', '{name}-এর অংশগ্রহণে নতুন কাজ', '{name}-এর নতুন গান', '{name}-এর নতুন আপডেট', '{name}-এর নতুন সংস্করণ', 'আপনার অনুসরণ করা স্টুডিওর নতুন গেম', 'আপনার অনুসরণ করা স্টুডিওর নতুন সফটওয়্যার'],
  ja: ['{name}の新エピソード', '{name}の出演する新作', '{name}の新曲', '{name}の新しいアップデート', '{name}の新バージョン', 'フォロー中のスタジオの新作ゲーム', 'フォロー中のスタジオの新しいソフトウェア'],
  ko: ['{name}의 새 에피소드', '{name}이(가) 참여한 새 작품', '{name}의 새 음원', '{name}의 새 업데이트', '{name}의 새 버전', '팔로우하는 스튜디오의 새 게임', '팔로우하는 스튜디오의 새 소프트웨어'],
  'zh-cn': ['《{name}》更新了一集', '{name} 参演的新作品', '{name} 的新歌', '{name} 发布了更新', '{name} 发布了新版本', '你关注的工作室发布了新游戏', '你关注的工作室发布了新软件'],
  'zh-tw': ['《{name}》更新了一集', '{name} 參演的新作品', '{name} 的新歌', '{name} 發布了更新', '{name} 發布了新版本', '你追蹤的工作室推出了新遊戲', '你追蹤的工作室推出了新軟體'],
  az: ['{name} serialının yeni bölümü', '{name} iştirakı ilə yeni əsər', '{name} ifaçısından yeni mahnı', '{name} üçün yeni yeniləmə', '{name} üçün yeni versiya', 'İzlədiyiniz studiyadan yeni oyun', 'İzlədiyiniz studiyadan yeni proqram'],
  id: ['Episode baru {name}', 'Karya baru yang menampilkan {name}', 'Lagu baru dari {name}', 'Pembaruan baru untuk {name}', 'Versi baru {name}', 'Gim baru dari studio yang Anda ikuti', 'Perangkat lunak baru dari studio yang Anda ikuti'],
  he: ['פרק חדש של {name}', 'יצירה חדשה בהשתתפות {name}', 'שיר חדש מאת {name}', 'עדכון חדש עבור {name}', 'גרסה חדשה של {name}', 'משחק חדש מאולפן במעקב שלך', 'תוכנה חדשה מאולפן במעקב שלך'],
  ckb: ['ئەڵقەیەکی نوێی {name}', 'بەرهەمێکی نوێ بە بەشداریی {name}', 'گۆرانییەکی نوێ لە {name}', 'نوێکردنەوەیەکی نوێ بۆ {name}', 'وەشانی نوێی {name}', 'یارییەکی نوێ لە ستۆدیۆیەک کە بەدوای دەکەویت', 'نەرمەکاڵایەکی نوێ لە ستۆدیۆیەک کە بەدوای دەکەویت'],
  ps: ['د {name} نوې برخه', 'د {name} په ګډون نوی اثر', 'د {name} نوې سندره', 'د {name} نوی اوسمهال', 'د {name} نوې نسخه', 'د هغه سټوډیو نوې لوبه چې تاسو یې تعقیبوئ', 'د هغه سټوډیو نوی سافټویر چې تاسو یې تعقیبوئ'],
}

const templates = followedNotice.templates.map(({ key, path, title }) => ({
  key: new RegExp(key), path: new RegExp(path), title: new RegExp(title),
}))

export function followedNoticeCopy(notice: { kind: string; dedupeKey?: string; href: string; titleFa: string; bodyFa: string }, locale: FollowedLocale) {
  if (notice.kind !== followedNotice.kind || !notice.dedupeKey) return undefined
  for (const [index, template] of templates.entries()) {
    if (template.key.exec(notice.dedupeKey)?.[0] !== notice.dedupeKey || template.path.exec(notice.href)?.[0] !== notice.href) continue
    const match = template.title.exec(notice.titleFa)
    if (!match || match[0] !== notice.titleFa) continue
    const title = titles[locale][index].replace('{name}', () => match[1] ?? '')
    return { title, body: notice.bodyFa, lang: languageTag(locale), bodyLang: 'fa' }
  }
  return undefined
}
