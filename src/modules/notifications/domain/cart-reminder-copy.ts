import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'
import { DEFAULT_RECOVERY } from '@/modules/store/domain/marketing'

const defaultMessages = DEFAULT_RECOVERY.steps.map(step => step.message)
const itemsPrefix = 'کالاها: '
const morePrefix = 'تعداد کالاهای دیگر: '
const couponPrefix = 'با کد تخفیف '
const couponSuffix = ' خریدتان را کامل کنید.'
const persianDigits = '۰۱۲۳۴۵۶۷۸۹'
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export const cartReminderNotice = {
  kind: 'CART_REMINDER', href: '/cart', title: 'سبد خرید شما منتظر شماست',
  bodyPattern: `^(${defaultMessages.map(escape).join('|')})\n${itemsPrefix}([^\r\n]+)(?:\n${morePrefix}([۱-۹][۰-۹]{0,8}))?(?:\n${couponPrefix}([A-Z0-9_-]{1,32})${escape(couponSuffix)})?$`,
} as const

type CartCopy = readonly [title: string, first: string, second: string, items: string, more: string, coupon: string]
const copies: Record<TranslationLocale, CartCopy> = {
  en: ['Your cart is waiting', 'The items you selected are still waiting in your cart.', 'Your cart is still available; some items may have limited stock.', 'Items: {names}', 'Other items: {count}', 'Complete your purchase with discount code {code}.'],
  ar: ['سلة التسوق بانتظارك', 'المنتجات التي اخترتها لا تزال في سلتك.', 'سلة التسوق لا تزال متاحة؛ قد تكون كمية بعض المنتجات محدودة.', 'المنتجات: {names}', 'منتجات أخرى: {count}', 'أكمل الشراء باستخدام رمز الخصم {code}.'],
  tr: ['Sepetiniz sizi bekliyor', 'Seçtiğiniz ürünler hâlâ sepetinizde.', 'Sepetiniz hâlâ duruyor; bazı ürünlerin stoğu sınırlı olabilir.', 'Ürünler: {names}', 'Diğer ürünler: {count}', 'Alışverişinizi {code} indirim koduyla tamamlayın.'],
  de: ['Ihr Warenkorb wartet auf Sie', 'Die ausgewählten Artikel befinden sich noch in Ihrem Warenkorb.', 'Ihr Warenkorb ist weiterhin verfügbar; einige Artikel können begrenzt vorrätig sein.', 'Artikel: {names}', 'Weitere Artikel: {count}', 'Schließen Sie Ihren Einkauf mit dem Rabattcode {code} ab.'],
  fr: ['Votre panier vous attend', 'Les articles sélectionnés sont toujours dans votre panier.', 'Votre panier est toujours disponible ; certains articles peuvent être en stock limité.', 'Articles : {names}', 'Autres articles : {count}', 'Finalisez votre achat avec le code de réduction {code}.'],
  es: ['Tu carrito te espera', 'Los productos que elegiste siguen en tu carrito.', 'Tu carrito sigue disponible; algunos productos pueden tener existencias limitadas.', 'Productos: {names}', 'Otros productos: {count}', 'Completa tu compra con el código de descuento {code}.'],
  it: ['Il tuo carrello ti aspetta', 'Gli articoli che hai selezionato sono ancora nel carrello.', 'Il carrello è ancora disponibile; alcuni articoli potrebbero avere scorte limitate.', 'Articoli: {names}', 'Altri articoli: {count}', 'Completa il tuo acquisto con il codice sconto {code}.'],
  pt: ['Seu carrinho está esperando', 'Os produtos que você escolheu ainda estão no carrinho.', 'O carrinho continua disponível; alguns produtos podem ter estoque limitado.', 'Produtos: {names}', 'Outros produtos: {count}', 'Conclua a compra com o código de desconto {code}.'],
  ru: ['Ваша корзина ждёт вас', 'Выбранные товары всё ещё в вашей корзине.', 'Корзина по-прежнему доступна; запасы некоторых товаров могут быть ограничены.', 'Товары: {names}', 'Другие товары: {count}', 'Завершите покупку с кодом скидки {code}.'],
  uk: ['Ваш кошик чекає на вас', 'Вибрані товари все ще у вашому кошику.', 'Кошик усе ще доступний; запаси деяких товарів можуть бути обмежені.', 'Товари: {names}', 'Інші товари: {count}', 'Завершіть покупку з кодом знижки {code}.'],
  nl: ['Uw winkelwagen wacht op u', 'De artikelen die u hebt gekozen staan nog in uw winkelwagen.', 'Uw winkelwagen is nog beschikbaar; sommige artikelen kunnen beperkt op voorraad zijn.', 'Artikelen: {names}', 'Andere artikelen: {count}', 'Rond uw aankoop af met kortingscode {code}.'],
  sv: ['Din varukorg väntar på dig', 'Varorna du valde ligger kvar i din varukorg.', 'Din varukorg är fortfarande tillgänglig; vissa varor kan ha begränsat lager.', 'Varor: {names}', 'Övriga varor: {count}', 'Slutför köpet med rabattkoden {code}.'],
  pl: ['Twój koszyk czeka na Ciebie', 'Wybrane produkty nadal znajdują się w koszyku.', 'Koszyk jest nadal dostępny; niektóre produkty mogą mieć ograniczone zapasy.', 'Produkty: {names}', 'Inne produkty: {count}', 'Dokończ zakup z kodem rabatowym {code}.'],
  hi: ['आपकी कार्ट आपका इंतज़ार कर रही है', 'आपके चुने हुए उत्पाद अभी भी कार्ट में हैं।', 'आपकी कार्ट उपलब्ध है; कुछ उत्पादों का स्टॉक सीमित हो सकता है।', 'उत्पाद: {names}', 'अन्य उत्पाद: {count}', 'छूट कोड {code} से अपनी खरीद पूरी करें।'],
  ur: ['آپ کی کارٹ آپ کی منتظر ہے', 'آپ کی منتخب کردہ اشیا اب بھی کارٹ میں ہیں۔', 'آپ کی کارٹ دستیاب ہے؛ کچھ اشیا کا اسٹاک محدود ہو سکتا ہے۔', 'اشیا: {names}', 'دیگر اشیا: {count}', 'رعایتی کوڈ {code} کے ساتھ اپنی خریداری مکمل کریں۔'],
  bn: ['আপনার কার্ট অপেক্ষা করছে', 'আপনার বেছে নেওয়া পণ্যগুলো এখনো কার্টে আছে।', 'আপনার কার্ট এখনো উপলব্ধ; কিছু পণ্যের স্টক সীমিত হতে পারে।', 'পণ্য: {names}', 'অন্যান্য পণ্য: {count}', 'ছাড়ের কোড {code} দিয়ে কেনাকাটা সম্পূর্ণ করুন।'],
  ja: ['カートに商品が残っています', '選択した商品はまだカートに入っています。', 'カートは引き続き利用できます。一部商品の在庫には限りがある場合があります。', '商品：{names}', 'その他の商品：{count}', '割引コード {code} を使って購入を完了してください。'],
  ko: ['장바구니가 기다리고 있습니다', '선택한 상품이 아직 장바구니에 있습니다.', '장바구니를 계속 이용할 수 있습니다. 일부 상품의 재고가 제한적일 수 있습니다.', '상품: {names}', '기타 상품: {count}', '할인 코드 {code}로 구매를 완료하세요.'],
  'zh-cn': ['您的购物车正在等待您', '您选择的商品仍在购物车中。', '您的购物车仍然可用；部分商品的库存可能有限。', '商品：{names}', '其他商品：{count}', '使用优惠码 {code} 完成购买。'],
  'zh-tw': ['您的購物車正在等待您', '您選擇的商品仍在購物車中。', '您的購物車仍然可用；部分商品的庫存可能有限。', '商品：{names}', '其他商品：{count}', '使用優惠碼 {code} 完成購買。'],
  az: ['Səbətiniz sizi gözləyir', 'Seçdiyiniz məhsullar hələ də səbətinizdədir.', 'Səbətiniz hələ də əlçatandır; bəzi məhsulların stoku məhdud ola bilər.', 'Məhsullar: {names}', 'Digər məhsullar: {count}', '{code} endirim kodu ilə alışınızı tamamlayın.'],
  id: ['Keranjang Anda menunggu', 'Produk yang Anda pilih masih ada di keranjang.', 'Keranjang Anda masih tersedia; stok beberapa produk mungkin terbatas.', 'Produk: {names}', 'Produk lain: {count}', 'Selesaikan pembelian dengan kode diskon {code}.'],
  he: ['עגלת הקניות שלך מחכה לך', 'הפריטים שבחרת עדיין בעגלת הקניות שלך.', 'העגלה עדיין זמינה; ייתכן שמלאי חלק מהפריטים מוגבל.', 'פריטים: {names}', 'פריטים נוספים: {count}', 'השלימו את הרכישה עם קוד ההנחה {code}.'],
  ckb: ['سەبەتەکەت چاوەڕێتە', 'ئەو کاڵایانەی هەڵتبژاردوون هێشتا لە سەبەتەکەتدان.', 'سەبەتەکەت هێشتا بەردەستە؛ بڕی هەندێک کاڵا لەوانەیە سنووردار بێت.', 'کاڵاکان: {names}', 'کاڵای تر: {count}', 'بە کۆدی داشکاندنی {code} کڕینەکەت تەواو بکە.'],
  ps: ['ستاسو د پېرود ټوکرۍ ستاسو په تمه ده', 'هغه توکي چې تاسو غوره کړي لا هم په ټوکرۍ کې دي.', 'ټوکرۍ لا هم شته؛ د ځینو توکو زېرمه ښايي محدوده وي.', 'توکي: {names}', 'نور توکي: {count}', 'خپل پېرود د تخفیف کوډ {code} سره بشپړ کړئ.'],
}

const pattern = new RegExp(cartReminderNotice.bodyPattern)
const substitute = (template: string, value: string) => template.replace(/\{names\}|\{count\}|\{code\}/g, () => value)

/** Preserve the configured message and coupon within the established notification size. */
export function cartReminderBody(message: string, names: readonly string[], coupon: string) {
  const summary = names.slice(0, 2).map(name => name.replace(/[\r\n]+/g, ' ')).join('، ')
  const count = Math.max(0, names.length - 2)
  const extra = count ? '\n' + morePrefix + String(count).replace(/\d/g, digit => persianDigits[Number(digit)]) : ''
  const offer = coupon ? '\n' + couponPrefix + coupon + couponSuffix : ''
  const prefix = message + '\n' + itemsPrefix
  const budget = Math.max(1, 300 - prefix.length - extra.length - offer.length)
  const items = summary.length <= budget ? summary : summary.slice(0, budget - 1).replace(/[\uD800-\uDBFF]$/, '') + '…'
  return prefix + items + extra + offer
}

export function localizedCartReminder(notice: { kind: string; href: string; titleFa: string; bodyFa: string }, locale: TranslationLocale) {
  if (notice.kind !== cartReminderNotice.kind || notice.href !== cartReminderNotice.href || notice.titleFa !== cartReminderNotice.title) return undefined
  const copy = copies[locale]
  const lang = languageTag(locale)
  const match = pattern.exec(notice.bodyFa)
  // Old and customized messages remain exactly as sent, including their coupon and item details.
  if (!match || match[0] !== notice.bodyFa) return { title: copy[0], body: notice.bodyFa, lang, bodyLang: 'fa' }
  const count = match[3] && Number(match[3].replace(/[۰-۹]/g, digit => String(persianDigits.indexOf(digit))))
  const body = [copy[match[1] === defaultMessages[0] ? 1 : 2], substitute(copy[3], match[2]),
    ...(count ? [substitute(copy[4], new Intl.NumberFormat(locale).format(count))] : []),
    ...(match[4] ? [substitute(copy[5], match[4])] : []),
  ].join('\n')
  return { title: copy[0], body, lang, bodyLang: lang }
}
