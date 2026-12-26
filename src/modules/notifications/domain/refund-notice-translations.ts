import type { TranslationLocale } from '@/i18n/publication-languages'

type RefundNoticeCopy = readonly [
  invoiceTitle: string,
  invoiceBody: string,
  expressTitle: string,
  expressBody: string,
]

export const refundNoticeTranslations: Record<TranslationLocale, RefundNoticeCopy> = {
  en: [
    'Refund for invoice {invoice}',
    'A refund of {amount} was recorded and your order was closed.',
    'Express service fee refunded',
    'The express service fee was returned to your wallet. Work on your order will continue.',
  ],
  ar: [
    'استرداد مبلغ الفاتورة {invoice}',
    'سُجِّل استرداد بقيمة {amount} وأُغلق طلبك.',
    'استرداد رسوم الخدمة السريعة',
    'أُعيدت رسوم الخدمة السريعة إلى محفظتك. سيستمر العمل على طلبك.',
  ],
  tr: [
    '{invoice} numaralı faturanın iadesi',
    '{amount} tutarında bir iade kaydedildi ve siparişiniz kapatıldı.',
    'Hızlı hizmet ücreti iade edildi',
    'Hızlı hizmet ücreti cüzdanınıza iade edildi. Siparişiniz üzerindeki çalışmalar devam edecek.',
  ],
  de: [
    'Rückerstattung zur Rechnung {invoice}',
    'Eine Rückerstattung über {amount} wurde erfasst und Ihre Bestellung wurde geschlossen.',
    'Gebühr für den Expressservice erstattet',
    'Die Gebühr für den Expressservice wurde Ihrer Wallet wieder gutgeschrieben. Ihre Bestellung wird weiter bearbeitet.',
  ],
  fr: [
    'Remboursement de la facture {invoice}',
    'Un remboursement de {amount} a été enregistré et votre commande a été clôturée.',
    'Frais de service express remboursés',
    'Les frais de service express ont été recrédités sur votre portefeuille. Le traitement de votre commande va se poursuivre.',
  ],
  es: [
    'Reembolso de la factura {invoice}',
    'Se ha registrado un reembolso de {amount} y se ha cerrado tu pedido.',
    'Cargo por servicio exprés reembolsado',
    'El cargo por servicio exprés se ha devuelto a tu monedero. Seguiremos tramitando tu pedido.',
  ],
  it: [
    'Rimborso per la fattura {invoice}',
    'È stato registrato un rimborso di {amount} e il tuo ordine è stato chiuso.',
    'Supplemento per il servizio espresso rimborsato',
    'Il supplemento per il servizio espresso è stato riaccreditato nel tuo portafoglio. Continueremo a elaborare il tuo ordine.',
  ],
  pt: [
    'Reembolso da fatura {invoice}',
    'Foi registado um reembolso de {amount} e o seu pedido foi encerrado.',
    'Taxa do serviço expresso reembolsada',
    'A taxa do serviço expresso foi devolvida à sua carteira. Continuaremos a processar o seu pedido.',
  ],
  ru: [
    'Возврат по счёту {invoice}',
    'Зарегистрирован возврат на сумму {amount}, и ваш заказ закрыт.',
    'Доплата за срочное обслуживание возвращена',
    'Мы вернули доплату за срочное обслуживание в ваш кошелёк. Работа над вашим заказом продолжится.',
  ],
  uk: [
    'Повернення коштів за рахунком {invoice}',
    'Зареєстровано повернення на суму {amount}, а ваше замовлення закрито.',
    'Доплату за термінове обслуговування повернено',
    'Доплату за термінове обслуговування повернено у ваш гаманець. Робота над замовленням продовжиться.',
  ],
  nl: [
    'Terugbetaling voor factuur {invoice}',
    'Er is een terugbetaling van {amount} geregistreerd en je bestelling is gesloten.',
    'Spoedtoeslag terugbetaald',
    'De spoedtoeslag is teruggestort in je wallet. We gaan verder met je bestelling.',
  ],
  sv: [
    'Återbetalning för faktura {invoice}',
    'En återbetalning på {amount} har registrerats och din beställning har stängts.',
    'Expressavgiften har återbetalats',
    'Expressavgiften har återbetalats till din plånbok. Arbetet med din beställning fortsätter.',
  ],
  pl: [
    'Zwrot środków za fakturę {invoice}',
    'Zarejestrowano zwrot w wysokości {amount}, a Twoje zamówienie zostało zamknięte.',
    'Dopłata za usługę ekspresową została zwrócona',
    'Dopłata za usługę ekspresową wróciła do Twojego portfela. Nadal będziemy realizować Twoje zamówienie.',
  ],
  hi: [
    'इनवॉइस {invoice} के लिए रिफ़ंड',
    '{amount} का रिफ़ंड दर्ज किया गया और आपका ऑर्डर बंद कर दिया गया।',
    'एक्सप्रेस सेवा का शुल्क वापस किया गया',
    'एक्सप्रेस सेवा का शुल्क आपके वॉलेट में वापस कर दिया गया है। आपके ऑर्डर पर काम जारी रहेगा।',
  ],
  ur: [
    'بل {invoice} کی رقم کی واپسی',
    '{amount} کی رقم کی واپسی درج ہو گئی ہے اور آپ کا آرڈر بند کر دیا گیا ہے۔',
    'فوری سروس کی فیس واپس کر دی گئی',
    'فوری سروس کی فیس آپ کے والٹ میں واپس کر دی گئی ہے۔ آپ کے آرڈر پر کام جاری رہے گا۔',
  ],
  bn: [
    'চালান {invoice} এর টাকা ফেরত',
    '{amount} ফেরতের রেকর্ড করা হয়েছে এবং আপনার অর্ডারটি বন্ধ করা হয়েছে।',
    'দ্রুত সেবার ফি ফেরত দেওয়া হয়েছে',
    'দ্রুত সেবার ফি আপনার ওয়ালেটে ফেরত দেওয়া হয়েছে। আপনার অর্ডারের কাজ চলতে থাকবে।',
  ],
  ja: [
    '請求書 {invoice} の返金',
    '{amount} の返金が記録され、ご注文は終了しました。',
    '特急サービスの料金を返金しました',
    '特急サービスの料金をウォレットに返金しました。ご注文の処理は引き続き行います。',
  ],
  ko: [
    '청구서 {invoice} 환불',
    '{amount} 환불이 기록되었으며 주문이 종료되었습니다.',
    '빠른 처리 서비스 수수료 환불',
    '빠른 처리 서비스 수수료가 회원님의 지갑으로 반환되었습니다. 주문 처리는 계속됩니다.',
  ],
  'zh-cn': [
    '账单 {invoice} 退款',
    '已记录金额为 {amount} 的退款，您的订单已关闭。',
    '加急服务费已退还',
    '加急服务费已退回您的钱包。您的订单将继续处理。',
  ],
  'zh-tw': [
    '帳單 {invoice} 退款',
    '已登記金額為 {amount} 的退款，您的訂單已關閉。',
    '加急服務費已退還',
    '加急服務費已退回您的錢包。您的訂單將繼續處理。',
  ],
  az: [
    '{invoice} nömrəli hesab üzrə geri ödəniş',
    '{amount} məbləğində geri ödəniş qeydə alındı və sifarişiniz bağlandı.',
    'Ekspres xidmət haqqı geri qaytarıldı',
    'Ekspres xidmət haqqı pul kisənizə qaytarıldı. Sifarişiniz üzərində iş davam edəcək.',
  ],
  id: [
    'Pengembalian dana untuk tagihan {invoice}',
    'Pengembalian dana sebesar {amount} telah dicatat dan pesanan Anda telah ditutup.',
    'Biaya layanan ekspres telah dikembalikan',
    'Biaya layanan ekspres telah dikembalikan ke dompet Anda. Pesanan Anda tetap diproses.',
  ],
  he: [
    'החזר עבור חשבונית {invoice}',
    'נרשם החזר בסך {amount}, וההזמנה שלכם נסגרה.',
    'התשלום עבור השירות המהיר הוחזר',
    'התשלום עבור השירות המהיר הוחזר לארנק שלכם. הטיפול בהזמנה יימשך.',
  ],
  ckb: [
    'گەڕاندنەوەی پارە بۆ فاکتوری {invoice}',
    'گەڕاندنەوەی بڕی {amount} تۆمار کرا و داواکارییەکەت داخرا.',
    'کرێی خزمەتگوزاریی خێرا گەڕێنرایەوە',
    'کرێی خزمەتگوزاریی خێرا بۆ جزدانەکەت گەڕێنرایەوە. کار لەسەر داواکارییەکەت بەردەوام دەبێت.',
  ],
  ps: [
    'د {invoice} بل د پیسو بېرته ورکول',
    'د {amount} بېرته ورکول ثبت شول او فرمایش مو وتړل شو.',
    'د چټک خدمت فیس بېرته ورکړل شو',
    'د چټک خدمت فیس بېرته ستاسو بټوې ته واچول شو. ستاسو پر فرمایش به کار دوام ولري.',
  ],
}
