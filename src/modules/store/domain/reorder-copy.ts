import type { TranslationLocale } from '@/i18n/publication-languages'
import { reorderEastCopy } from './reorder-copy-east'
import { reorderRtlCopy } from './reorder-copy-rtl'
import { reorderWestCopy } from './reorder-copy-west'

const keys = [
  'title', 'intro', 'refresh', 'loading', 'loadError', 'unknownResult', 'priceUnavailable',
  'line', 'priceChanged', 'viewProduct', 'stock', 'empty', 'added', 'nothingAdded',
  'review', 'adding', 'add', 'skipped', 'unavailable', 'members', 'restricted',
  'variantChanged', 'soldOut', 'limited', 'reviewInputs', 'reenterDetails', 'noLongerEligible', 'addFailed',
] as const
type ReorderCopy = Record<(typeof keys)[number], string>
type TextRow<Fields> = { readonly [Index in keyof Fields]: string }
type Language = 'fa' | TranslationLocale
export type ReorderIssue = 'unavailable' | 'members' | 'restricted' | 'variantChanged' | 'soldOut' | 'limited' | 'reviewInputs' | 'reenterDetails' | 'noLongerEligible' | 'addFailed'

const rows: Record<Language, TextRow<typeof keys>> = {
  ...reorderWestCopy,
  ...reorderEastCopy,
  ...reorderRtlCopy,
  fa: [
    'سفارش دوباره', 'قیمت و موجودی امروز بررسی می‌شود؛ پرداخت و تخفیف قبلی منتقل نمی‌شود.', 'بررسی دوباره', 'در حال بررسی قیمت و موجودی…',
    'پیش‌نمایش سفارش دریافت نشد؛ دوباره تلاش کنید.', 'وضعیت درخواست مشخص نیست؛ برای جلوگیری از افزودن تکراری، سفارش را تازه کنید.',
    'قیمت فعلی در دسترس نیست', 'تعداد {count} · قیمت فعلی هر عدد: {price}', 'قیمت از زمان سفارش قبلی تغییر کرده است',
    'رفتن به صفحهٔ کالا', 'موجودی فعلی: {count}', 'ردیفی برای سفارش مجدد در این سفارش پیدا نشد.',
    '{count} ردیف به سبد خرید اضافه شد. سبد خرید با قیمت روز آمادهٔ بررسی است.', 'کالایی به سبد خرید اضافه نشد. سبد خرید با قیمت روز آمادهٔ بررسی است.',
    'بررسی سبد خرید', 'در حال افزودن…', 'افزودن {count} ردیف به سبد', 'ردیف سفارش {line}: {reason}',
    'این کالا دیگر در فروشگاه در دسترس نیست', 'این کالا مخصوص اعضای ویژه است', 'این کالا برای سطح دسترسی شما باز نیست',
    'نوع کالا تغییر کرده؛ گزینهٔ فعلی را در صفحهٔ کالا انتخاب کنید', 'این کالا یا نوع انتخاب‌شده ناموجود است',
    'فقط {count} عدد موجود است؛ تعداد سفارش تغییر کرده', 'اطلاعات لازم برای این خدمت را دوباره در صفحهٔ کالا وارد کنید',
    'اطلاعات این خدمت را دوباره در صفحهٔ کالا وارد کنید', 'این کالا برای افزودن دوباره آماده نیست', 'افزودن کالا انجام نشد؛ دوباره بررسی کنید',
  ],
  en: [
    'Buy again', 'We check current prices and stock. Previous payments and discounts do not carry over.', 'Refresh preview', 'Checking prices and stock…',
    'We could not load the order preview. Try again.', 'The result is uncertain. Refresh this order before adding items again.',
    'Current price unavailable', 'Quantity {count} · Current unit price: {price}', 'The price has changed since your last order',
    'View product', 'Currently in stock: {count}', 'This order has no items to buy again.',
    'Items added to your cart: {count}. Review your cart at today’s prices.', 'No items were added. You can review your cart at today’s prices.',
    'Review cart', 'Adding…', 'Add selected items ({count}) to cart', 'Order item {line}: {reason}',
    'This product is no longer available', 'This product is for members only', 'Your account does not have access to this product',
    'This variant has changed. Choose a current option on the product page', 'This product or variant is out of stock',
    'Only {count} in stock. Your previous order quantity is unavailable', 'Enter the required service details again on the product page',
    'Enter the service details again on the product page', 'This item cannot be added again', 'We could not add this item. Check it again',
  ],
  es: [
    'Volver a comprar', 'Comprueba el precio y las existencias actuales. Los pagos y descuentos anteriores no se transfieren.', 'Actualizar vista previa', 'Comprobando precios y existencias…',
    'No se pudo cargar la vista previa del pedido. Inténtalo de nuevo.', 'No se pudo confirmar el resultado. Actualiza el pedido antes de volver a añadir artículos.',
    'Precio actual no disponible', 'Cantidad {count} · Precio unitario actual: {price}', 'El precio ha cambiado desde el pedido anterior',
    'Ver producto', 'Existencias actuales: {count}', 'Este pedido no tiene artículos que puedas volver a comprar.',
    'Artículos añadidos al carrito: {count}. Revisa el carrito con los precios de hoy.', 'No se añadió ningún artículo. Puedes revisar el carrito con los precios de hoy.',
    'Revisar carrito', 'Añadiendo…', 'Añadir al carrito la selección ({count})', 'Artículo {line} del pedido: {reason}',
    'Este producto ya no está disponible', 'Este producto es exclusivo para miembros', 'Tu cuenta no tiene acceso a este producto',
    'La variante ha cambiado. Elige una opción actual en la página del producto', 'Este producto o variante está agotado',
    'Solo quedan {count} unidades. La cantidad del pedido anterior no está disponible', 'Vuelve a introducir los datos obligatorios del servicio en la página del producto',
    'Vuelve a introducir los datos del servicio en la página del producto', 'Este artículo no se puede volver a añadir', 'No se pudo añadir el artículo. Compruébalo de nuevo',
  ],
  ar: [
    'الشراء مرة أخرى', 'نتحقق من السعر والمخزون الحاليين. لا تُنقل المدفوعات والخصومات السابقة.', 'تحديث المعاينة', 'جارٍ التحقق من الأسعار والمخزون…',
    'تعذر تحميل معاينة الطلب. حاول مرة أخرى.', 'تعذر تأكيد النتيجة. حدّث الطلب قبل إضافة العناصر مجددًا.',
    'السعر الحالي غير متاح', 'الكمية {count} · سعر الوحدة الحالي: {price}', 'تغير السعر منذ الطلب السابق',
    'عرض المنتج', 'المتاح حاليًا: {count}', 'لا يتضمن هذا الطلب عناصر يمكن شراؤها مجددًا.',
    'عناصر أُضيفت إلى السلة: {count}. راجع السلة بالأسعار الحالية.', 'لم تُضف أي عناصر. يمكنك مراجعة السلة بالأسعار الحالية.',
    'مراجعة السلة', 'جارٍ الإضافة…', 'إضافة العناصر المحددة ({count}) إلى السلة', 'عنصر الطلب {line}: {reason}',
    'هذا المنتج لم يعد متاحًا', 'هذا المنتج مخصص للأعضاء', 'حسابك لا يملك صلاحية الوصول للمنتج',
    'تغير خيار المنتج. اختر خيارًا متاحًا من صفحة المنتج', 'نفد مخزون هذا المنتج أو الخيار المحدد',
    'المتاح {count} فقط. كمية الطلب السابق غير متاحة', 'أدخل البيانات المطلوبة للخدمة مجددًا في صفحة المنتج',
    'أدخل بيانات الخدمة مجددًا في صفحة المنتج', 'لا يمكن إضافة هذا العنصر مجددًا', 'تعذرت إضافة العنصر. تحقّق منه مجددًا',
  ],
}

export function reorderCopy(locale: Language) {
  const language = rows[locale] ? locale : 'en'
  const row = rows[language] ?? rows.en
  const copy = Object.fromEntries(keys.map((key, index) => [key, row[index]])) as ReorderCopy
  return { copy, language }
}

export function reorderCopyCoverage(codes: readonly TranslationLocale[]) {
  return { total: keys.length, live: Object.fromEntries(codes.map(code => [code, rows[code]?.filter(Boolean).length ?? 0])) }
}

export function reorderTemplate(template: string, values: Record<string, string>) {
  return template.replace(/\{(count|price|line|reason)\}/g, (token, key: string) => values[key] ?? token)
}
