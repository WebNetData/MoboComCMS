import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'

const productPath = '/products/[A-Za-z0-9._%-]+'
export const stockBackNotice = {
  kind: 'STOCK_BACK',
  pathPattern: `^${productPath}(\\?variant=[1-9][0-9]{0,9})?$`,
  titlePattern: '^«([^\r\n]+)» موجود شد$',
  body: 'کالایی که منتظرش بودید دوباره موجود شد؛ موجودی ممکن است محدود باشد.',
} as const
export const priceDropNotice = {
  kind: 'PRODUCT_PRICE_DROP',
  pathPattern: `^${productPath}$`,
  titlePattern: '^قیمت ([^\r\n]+) کاهش یافت$',
  bodyPrefix: 'قیمت ثبت‌شدهٔ «',
  bodyMiddle: '» به ',
  bodySuffix: ' کاهش یافت؛ قیمت فعلی را در صفحهٔ محصول بررسی کنید.',
  lineBreakPattern: '[\r\n]',
} as const

type AdditionalLanguage = Exclude<TranslationLocale, 'en'>
type StoreCopy = readonly [stockTitle: string, stockBody: string, priceTitle: string, priceBody: string]
const copies: Record<AdditionalLanguage, StoreCopy> = {
  ar: ['عاد «{name}» إلى المخزون', 'المنتج الذي كنت تنتظره متوفر مجددًا؛ قد تكون الكمية محدودة.', 'انخفض سعر «{name}»', 'انخفض السعر المسجل لـ «{name}» إلى {price}. تحقق من صفحة المنتج لمعرفة السعر الحالي.'],
  tr: ['{name} yeniden stokta', 'Beklediğiniz ürün yeniden stokta; stok sınırlı olabilir.', '{name} fiyatı düştü', '{name} için kayıtlı fiyat {price} seviyesine düştü. Güncel fiyatı ürün sayfasından kontrol edin.'],
  de: ['{name} ist wieder verfügbar', 'Der Artikel, auf den Sie gewartet haben, ist wieder verfügbar. Der Bestand kann begrenzt sein.', 'Preis von {name} gesunken', 'Der erfasste Preis von {name} ist auf {price} gesunken. Prüfen Sie den aktuellen Preis auf der Produktseite.'],
  fr: ['{name} est de nouveau en stock', 'Le produit que vous attendiez est de nouveau disponible. Le stock peut être limité.', 'Le prix de {name} a baissé', 'Le prix enregistré de {name} est passé à {price}. Consultez la fiche du produit pour connaître le prix actuel.'],
  es: ['{name} vuelve a estar disponible', 'El producto que esperabas vuelve a estar disponible. Las existencias pueden ser limitadas.', 'Ha bajado el precio de {name}', 'El precio registrado de {name} ha bajado a {price}. Consulta la página del producto para conocer el precio actual.'],
  it: ['{name} è di nuovo disponibile', 'Il prodotto che aspettavi è di nuovo disponibile. Le scorte potrebbero essere limitate.', 'Il prezzo di {name} è diminuito', 'Il prezzo registrato di {name} è sceso a {price}. Consulta la pagina del prodotto per il prezzo attuale.'],
  pt: ['{name} voltou ao estoque', 'O produto que você esperava está disponível novamente. O estoque pode ser limitado.', 'O preço de {name} caiu', 'O preço registrado de {name} caiu para {price}. Consulte a página do produto para verificar o preço atual.'],
  ru: ['{name} снова в наличии', 'Товар, которого вы ждали, снова в наличии. Количество может быть ограничено.', 'Цена на {name} снизилась', 'Зафиксированная цена на {name} снизилась до {price}. Проверьте текущую цену на странице товара.'],
  uk: ['{name} знову в наявності', 'Товар, на який ви чекали, знову в наявності. Кількість може бути обмеженою.', 'Ціна на {name} знизилася', 'Зафіксована ціна на {name} знизилася до {price}. Перевірте поточну ціну на сторінці товару.'],
  nl: ['{name} is weer op voorraad', 'Het artikel waarop u wachtte is weer op voorraad. De voorraad kan beperkt zijn.', 'De prijs van {name} is gedaald', 'De geregistreerde prijs van {name} is gedaald naar {price}. Bekijk de actuele prijs op de productpagina.'],
  sv: ['{name} finns åter i lager', 'Varan du väntade på finns åter i lager. Lagret kan vara begränsat.', 'Priset på {name} har sjunkit', 'Det registrerade priset på {name} har sjunkit till {price}. Kontrollera det aktuella priset på produktsidan.'],
  pl: ['{name} jest ponownie dostępny', 'Produkt, na który czekasz, jest ponownie dostępny. Liczba sztuk może być ograniczona.', 'Cena produktu {name} spadła', 'Zarejestrowana cena produktu {name} spadła do {price}. Sprawdź aktualną cenę na stronie produktu.'],
  hi: ['{name} फिर से स्टॉक में है', 'जिस उत्पाद की आप प्रतीक्षा कर रहे थे, वह फिर से उपलब्ध है। स्टॉक सीमित हो सकता है।', '{name} की कीमत घटी', '{name} की दर्ज कीमत घटकर {price} हो गई है। वर्तमान कीमत उत्पाद के पृष्ठ पर देखें।'],
  ur: ['{name} دوبارہ دستیاب ہے', 'جس چیز کا آپ انتظار کر رہے تھے وہ دوبارہ دستیاب ہے۔ اسٹاک محدود ہو سکتا ہے۔', '{name} کی قیمت کم ہوئی', '{name} کی درج شدہ قیمت کم ہو کر {price} ہو گئی ہے۔ موجودہ قیمت پراڈکٹ کے صفحے پر دیکھیں۔'],
  bn: ['{name} আবার স্টকে এসেছে', 'আপনি যে পণ্যটির অপেক্ষায় ছিলেন তা আবার পাওয়া যাচ্ছে। স্টক সীমিত হতে পারে।', '{name}-এর দাম কমেছে', '{name}-এর রেকর্ড করা দাম কমে {price} হয়েছে। বর্তমান দাম পণ্যের পৃষ্ঠায় দেখুন।'],
  ja: ['{name} が再入荷しました', 'お待ちいただいていた商品が再入荷しました。在庫数には限りがある場合があります。', '{name} の価格が下がりました', '{name} の記録価格が {price} に下がりました。現在の価格は商品ページでご確認ください。'],
  ko: ['{name} 재입고 안내', '기다리시던 상품이 다시 입고되었습니다. 재고가 제한적일 수 있습니다.', '{name} 가격 인하', '{name}의 기록된 가격이 {price}(으)로 인하되었습니다. 현재 가격은 상품 페이지에서 확인하세요.'],
  'zh-cn': ['{name} 已重新到货', '您等待的商品已重新到货，库存可能有限。', '{name} 价格已下降', '{name} 的记录价格已降至 {price}。请在商品页面查看当前价格。'],
  'zh-tw': ['{name} 已重新到貨', '您等待的商品已重新到貨，庫存可能有限。', '{name} 價格已下降', '{name} 的記錄價格已降至 {price}。請在商品頁面查看目前價格。'],
  az: ['{name} yenidən stokdadır', 'Gözlədiyiniz məhsul yenidən stokdadır. Stok məhdud ola bilər.', '{name} məhsulunun qiyməti endi', '{name} üçün qeydə alınmış qiymət {price} səviyyəsinə endi. Cari qiyməti məhsul səhifəsində yoxlayın.'],
  id: ['{name} tersedia kembali', 'Produk yang Anda tunggu tersedia kembali. Stok mungkin terbatas.', 'Harga {name} turun', 'Harga tercatat untuk {name} turun menjadi {price}. Periksa harga saat ini di halaman produk.'],
  he: ['{name} חזר למלאי', 'המוצר שחיכית לו חזר למלאי. ייתכן שהמלאי מוגבל.', 'המחיר של {name} ירד', 'המחיר המתועד של {name} ירד ל־{price}. בדקו את המחיר העדכני בדף המוצר.'],
  ckb: ['{name} دووبارە بەردەستە', 'ئەو کاڵایەی چاوەڕێی بوویت دووبارە بەردەستە؛ بڕی کاڵا لەوانەیە سنووردار بێت.', 'نرخی {name} دابەزی', 'نرخی تۆمارکراوی {name} بۆ {price} دابەزی. نرخی ئێستا لە پەڕەی کاڵاکە بپشکنە.'],
  ps: ['{name} بیا په زېرمه کې شته', 'هغه توکی چې تاسو ورته په تمه وئ بیا شته؛ زېرمه ښايي محدوده وي.', 'د {name} بیه راټیټه شوه', 'د {name} ثبت شوې بیه {price} ته راټیټه شوه. اوسنۍ بیه د توکي پر پاڼه وګورئ.'],
}

const stockPath = new RegExp(stockBackNotice.pathPattern)
const stockTitle = new RegExp(stockBackNotice.titlePattern)
const pricePath = new RegExp(priceDropNotice.pathPattern)
const priceTitle = new RegExp(priceDropNotice.titlePattern)
const lineBreak = new RegExp(priceDropNotice.lineBreakPattern)
const exactMatch = (pattern: RegExp, value: string) => {
  const match = pattern.exec(value)
  return match?.[0] === value ? match : undefined
}

const render = (template: string, name: string, price = '') =>
  template.replace(/\{name\}|\{price\}/g, token => token === '{name}' ? name : price)

/** Localize the producer's fixed copy while retaining the original product and recorded price. */
export function storeNoticeCopy(notice: { kind: string; href: string; titleFa: string; bodyFa: string }, locale: AdditionalLanguage) {
  const copy = copies[locale]
  const lang = languageTag(locale)
  if (notice.kind === stockBackNotice.kind) {
    const title = exactMatch(stockTitle, notice.titleFa)
    if (!title || !exactMatch(stockPath, notice.href) || notice.bodyFa !== stockBackNotice.body) return undefined
    return { title: render(copy[0], title[1]), body: copy[1], lang }
  }
  if (notice.kind !== priceDropNotice.kind || !exactMatch(pricePath, notice.href)) return undefined
  const title = exactMatch(priceTitle, notice.titleFa)
  if (!title || lineBreak.test(notice.bodyFa)) return undefined
  const prefix = priceDropNotice.bodyPrefix + title[1] + priceDropNotice.bodyMiddle
  const suffix = priceDropNotice.bodySuffix
  if (!notice.bodyFa.startsWith(prefix) || !notice.bodyFa.endsWith(suffix) || notice.bodyFa.length <= prefix.length + suffix.length) return undefined
  const price = notice.bodyFa.slice(prefix.length, -suffix.length)
  return { title: render(copy[2], title[1]), body: render(copy[3], title[1], price), lang }
}
