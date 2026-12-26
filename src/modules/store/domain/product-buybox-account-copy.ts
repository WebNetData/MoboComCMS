import type { TranslationLocale } from '@/i18n/publication-languages'

type AccountLabels = readonly [
  separate: string, hint: string, heading: string, show: string, hide: string,
  protection: string, checking: string, uncertain: string, retrySame: string, added: string,
]

const labels: Record<'fa' | TranslationLocale, AccountLabels> = {
  fa: [
    'ثبت اطلاعات برای حساب جداگانه', 'با فعال‌کردن این گزینه، فرم برای ورود اطلاعات تازه پاک می‌شود. تعداد برای همان حساب است و نتیجهٔ آن جداگانه تحویل می‌شود.',
    'اطلاعات لازم برای انجام سفارش', 'نمایش', 'پنهان',
    'این اطلاعات رمزنگاری‌شده نگه داشته می‌شود، فقط کارشناسِ همین سفارش آن را می‌بیند و پس از انجام سفارش پاک می‌شود.',
    'در حال بررسی ثبت حساب جداگانه…', 'نتیجهٔ ثبت حساب جداگانه مشخص نیست. برای بررسی نتیجه، همان درخواست را دوباره بفرستید.', 'ارسال دوبارهٔ همان درخواست', 'حساب جداگانه به سبد خرید اضافه شد',
  ],
  en: [
    'Enter details for a separate account', 'Selecting this clears the form for new details. The quantity applies to this account and its order is fulfilled separately.',
    'Details needed to fulfill the order', 'Show', 'Hide',
    'These details are stored encrypted. Only the specialist handling this order can see them, and they are deleted after fulfillment.',
    'Checking the separate-account request…', 'The result is unclear. Resend the same request to check its outcome.', 'Resend the same request', 'Separate account added to the cart',
  ],
  ar: [
    'إدخال البيانات لحساب منفصل', 'يؤدي تحديد هذا الخيار إلى مسح النموذج لإدخال بيانات جديدة. تُطبّق الكمية على هذا الحساب ويُسلَّم طلبه على حدة.',
    'البيانات اللازمة لتنفيذ الطلب', 'إظهار', 'إخفاء',
    'تُحفظ هذه البيانات مشفّرة، ولا يطّلع عليها إلا المختص المسؤول عن هذا الطلب، وتُحذف بعد تنفيذه.',
    'يجري التحقق من طلب الحساب المنفصل…', 'نتيجة الطلب غير واضحة. أعد إرسال الطلب نفسه للتحقق من نتيجته.', 'أعد إرسال الطلب نفسه', 'أُضيف الحساب المنفصل إلى السلة',
  ],
  tr: [
    'Ayrı hesap bilgilerini gir', 'Bu seçenek formu temizler. Adet bu hesap için geçerlidir ve bu hesabın siparişi ayrı teslim edilir.',
    'Sipariş için gerekli bilgiler', 'Göster', 'Gizle',
    'Bu bilgiler şifreli saklanır. Yalnızca bu siparişin uzmanı bilgileri görebilir. Bilgiler sipariş tamamlanınca silinir.',
    'Ayrı hesap isteği kontrol ediliyor…', 'Sonuç henüz belli değil. Kontrol etmek için aynı isteği yeniden gönderin.', 'Aynı isteği yeniden gönder', 'Ayrı hesap sepete eklendi',
  ],
  de: [
    'Daten für ein separates Konto eingeben', 'Diese Auswahl leert das Formular. Die Menge gilt für dieses Konto und die Bestellung dafür wird separat erfüllt.',
    'Für die Bestellung erforderliche Angaben', 'Anzeigen', 'Ausblenden',
    'Diese Angaben werden verschlüsselt gespeichert. Nur die für diese Bestellung zuständige Fachkraft kann sie sehen. Nach der Ausführung werden sie gelöscht.',
    'Anfrage zum separaten Konto wird geprüft…', 'Das Ergebnis ist unklar. Senden Sie dieselbe Anfrage erneut, um ihren Status zu prüfen.', 'Dieselbe Anfrage erneut senden', 'Separates Konto wurde zum Warenkorb hinzugefügt',
  ],
  fr: [
    'Saisir les données d’un compte distinct', 'Cette option efface le formulaire pour permettre une nouvelle saisie. La quantité concerne ce compte et la commande est traitée séparément.',
    'Informations nécessaires à la commande', 'Afficher', 'Masquer',
    'Ces informations sont conservées sous forme chiffrée. Seule la personne chargée de cette commande peut les consulter. Elles sont supprimées après traitement.',
    'Vérification de la demande de compte distinct…', 'Le résultat est incertain. Renvoyez la même demande pour vérifier son résultat.', 'Renvoyer la même demande', 'Compte distinct ajouté au panier',
  ],
  es: [
    'Introducir datos de una cuenta separada', 'Esta opción vacía el formulario para introducir datos nuevos. La cantidad se aplica a esta cuenta y su pedido se entrega por separado.',
    'Datos necesarios para realizar el pedido', 'Mostrar', 'Ocultar',
    'Estos datos se guardan cifrados. Solo puede consultarlos el especialista encargado de este pedido y se eliminan al completarlo.',
    'Comprobando la solicitud de cuenta separada…', 'El resultado es incierto. Vuelve a enviar la misma solicitud para comprobarlo.', 'Reenviar la misma solicitud', 'Cuenta separada añadida al carrito',
  ],
  it: [
    'Inserisci i dati di un account separato', 'Questa opzione svuota il modulo per inserire nuovi dati. La quantità si riferisce a questo account e il relativo ordine viene evaso separatamente.',
    'Dati necessari per evadere l’ordine', 'Mostra', 'Nascondi',
    'Questi dati sono conservati in forma cifrata. Può consultarli solo chi è incaricato dell’ordine e vengono eliminati al termine.',
    'Verifica della richiesta per l’account separato…', 'L’esito non è chiaro. Invia di nuovo la stessa richiesta per verificarlo.', 'Invia di nuovo la stessa richiesta', 'Account separato aggiunto al carrello',
  ],
  pt: [
    'Introduzir dados de uma conta separada', 'Esta opção limpa o formulário para introduzir novos dados. A quantidade refere-se a esta conta e a encomenda é tratada em separado.',
    'Dados necessários para tratar a encomenda', 'Mostrar', 'Ocultar',
    'Estes dados são guardados de forma cifrada. Só o especialista responsável pela encomenda pode consultá-los e são eliminados após a conclusão.',
    'A verificar o pedido de conta separada…', 'O resultado não é claro. Volte a enviar o mesmo pedido para o verificar.', 'Voltar a enviar o mesmo pedido', 'Conta separada adicionada ao carrinho',
  ],
  ru: [
    'Ввести данные другого аккаунта', 'При выборе этого пункта форма очищается. Количество относится к этому аккаунту, а его заказ выполняется отдельно.',
    'Данные для выполнения заказа', 'Показать', 'Скрыть',
    'Данные хранятся в зашифрованном виде. Их видит только специалист по этому заказу. После выполнения заказа данные удаляются.',
    'Проверяем запрос для отдельного аккаунта…', 'Результат неизвестен. Отправьте тот же запрос повторно, чтобы его проверить.', 'Отправить тот же запрос повторно', 'Отдельный аккаунт добавлен в корзину',
  ],
  uk: [
    'Ввести дані окремого облікового запису', 'Ця опція очищує форму для нових даних. Кількість стосується цього облікового запису, а його замовлення виконують окремо.',
    'Дані, потрібні для виконання замовлення', 'Показати', 'Приховати',
    'Дані зберігаються зашифрованими. Їх бачить лише фахівець цього замовлення. Після виконання замовлення дані видаляються.',
    'Перевіряємо запит для окремого облікового запису…', 'Результат невідомий. Повторно надішліть той самий запит, щоб перевірити результат.', 'Повторно надіслати той самий запит', 'Окремий обліковий запис додано до кошика',
  ],
  nl: [
    'Gegevens voor een apart account invoeren', 'Deze optie maakt het formulier leeg voor nieuwe gegevens. Het aantal geldt voor dit account en de bestelling wordt apart verwerkt.',
    'Gegevens die nodig zijn om de bestelling uit te voeren', 'Tonen', 'Verbergen',
    'Deze gegevens worden versleuteld opgeslagen. Alleen de specialist voor deze bestelling kan ze inzien. Na verwerking worden ze verwijderd.',
    'Verzoek voor een apart account wordt gecontroleerd…', 'De uitkomst is onduidelijk. Verstuur hetzelfde verzoek opnieuw om de uitkomst te controleren.', 'Hetzelfde verzoek opnieuw versturen', 'Apart account aan het winkelmandje toegevoegd',
  ],
  sv: [
    'Ange uppgifter för ett separat konto', 'När du väljer detta töms formuläret för nya uppgifter. Antalet gäller det här kontot och dess beställning hanteras separat.',
    'Uppgifter som behövs för beställningen', 'Visa', 'Dölj',
    'Uppgifterna sparas krypterade. Endast den ansvariga specialisten kan se dem, och de raderas när beställningen är slutförd.',
    'Kontrollerar begäran för separat konto…', 'Resultatet är oklart. Skicka samma begäran igen för att kontrollera resultatet.', 'Skicka samma begäran igen', 'Separat konto har lagts till i varukorgen',
  ],
  pl: [
    'Wprowadź dane osobnego konta', 'Ta opcja czyści formularz, aby wprowadzić nowe dane. Ilość dotyczy tego konta, a zamówienie jest realizowane osobno.',
    'Dane potrzebne do realizacji zamówienia', 'Pokaż', 'Ukryj',
    'Dane są przechowywane w postaci zaszyfrowanej. Widzi je tylko specjalista realizujący to zamówienie. Dane są usuwane po realizacji.',
    'Sprawdzanie zgłoszenia dotyczącego osobnego konta…', 'Wynik jest nieznany. Wyślij ponownie to samo zgłoszenie, aby go sprawdzić.', 'Wyślij ponownie to samo zgłoszenie', 'Osobne konto dodano do koszyka',
  ],
  hi: [
    'अलग खाते के लिए विवरण दर्ज करें', 'यह विकल्प नए विवरण के लिए फ़ॉर्म खाली करता है। मात्रा इसी खाते पर लागू होती है और इसका ऑर्डर अलग से पूरा होता है।',
    'ऑर्डर पूरा करने के लिए आवश्यक विवरण', 'दिखाएँ', 'छिपाएँ',
    'ये विवरण एन्क्रिप्ट करके रखे जाते हैं। केवल इस ऑर्डर का विशेषज्ञ इन्हें देख सकता है। ऑर्डर पूरा होने पर इन्हें हटा दिया जाता है।',
    'अलग खाते के अनुरोध की जाँच हो रही है…', 'नतीजा स्पष्ट नहीं है। नतीजा जाँचने के लिए वही अनुरोध फिर भेजें।', 'वही अनुरोध फिर भेजें', 'अलग खाता कार्ट में जोड़ दिया गया',
  ],
  ur: [
    'الگ اکاؤنٹ کی تفصیلات درج کریں', 'یہ اختیار نئی تفصیلات کے لیے فارم خالی کرتا ہے۔ تعداد اسی اکاؤنٹ کے لیے ہے اور اس کا آرڈر الگ مکمل ہوگا۔',
    'آرڈر مکمل کرنے کے لیے ضروری تفصیلات', 'دکھائیں', 'چھپائیں',
    'یہ معلومات رمز بند حالت میں رکھی جاتی ہیں۔ انہیں صرف اس آرڈر کا ماہر دیکھ سکتا ہے، اور آرڈر مکمل ہونے پر حذف کر دیا جاتا ہے۔',
    'الگ اکاؤنٹ کی درخواست کی پڑتال ہو رہی ہے…', 'نتیجہ واضح نہیں ہے۔ نتیجہ جانچنے کے لیے وہی درخواست دوبارہ بھیجیں۔', 'وہی درخواست دوبارہ بھیجیں', 'الگ اکاؤنٹ کارٹ میں شامل ہو گیا',
  ],
  bn: [
    'আলাদা অ্যাকাউন্টের তথ্য দিন', 'এই বিকল্পটি নতুন তথ্য দেওয়ার জন্য ফর্ম খালি করে। পরিমাণটি এই অ্যাকাউন্টের জন্য, এবং এর অর্ডার আলাদাভাবে সম্পন্ন হয়।',
    'অর্ডার সম্পন্ন করার জন্য প্রয়োজনীয় তথ্য', 'দেখান', 'লুকান',
    'এই তথ্য এনক্রিপ্ট করে রাখা হয়। শুধু এই অর্ডারের দায়িত্বে থাকা বিশেষজ্ঞ এটি দেখতে পারেন। কাজ শেষ হলে তথ্য মুছে দেওয়া হয়।',
    'আলাদা অ্যাকাউন্টের অনুরোধ যাচাই করা হচ্ছে…', 'ফলাফল স্পষ্ট নয়। যাচাই করতে একই অনুরোধ আবার পাঠান।', 'একই অনুরোধ আবার পাঠান', 'আলাদা অ্যাকাউন্ট কার্টে যোগ হয়েছে',
  ],
  ja: [
    '別のアカウントの情報を入力', '選択すると、新しい情報を入力するためにフォームが消去されます。数量はこのアカウントに適用され、注文は個別に処理されます。',
    '注文処理に必要な情報', '表示', '非表示',
    'この情報は暗号化して保存されます。この注文の担当者のみが閲覧でき、注文処理後に削除されます。',
    '別アカウントのリクエストを確認中…', '結果を確認できませんでした。同じリクエストを再送して確認してください。', '同じリクエストを再送', '別のアカウントをカートに追加しました',
  ],
  ko: [
    '별도 계정 정보 입력', '이 옵션을 선택하면 새 정보를 입력할 수 있도록 양식이 초기화됩니다. 수량은 이 계정에만 적용되며 주문은 별도로 처리됩니다.',
    '주문 이행에 필요한 정보', '표시', '숨기기',
    '이 정보는 암호화해 저장합니다. 이 주문 담당자만 볼 수 있으며 주문 이행이 끝나면 삭제합니다.',
    '별도 계정 요청 확인 중…', '결과를 확인할 수 없습니다. 같은 요청을 다시 보내 결과를 확인하세요.', '같은 요청 다시 보내기', '별도 계정이 장바구니에 추가되었습니다',
  ],
  'zh-cn': [
    '填写独立账户的信息', '选择此项会清空表单，以便输入新信息。数量适用于此账户，该账户的订单将单独交付。',
    '履行订单所需的信息', '显示', '隐藏',
    '这些信息会加密保存。只有负责本订单的专员可以查看，订单履行后即删除。',
    '正在核查独立账户请求…', '结果尚不明确。请重新发送同一请求以核查结果。', '重新发送同一请求', '独立账户已加入购物车',
  ],
  'zh-tw': [
    '填寫獨立帳戶的資料', '選取此項會清空表單，以便輸入新資料。數量適用於此帳戶，該帳戶的訂單會分開交付。',
    '履行訂單所需的資料', '顯示', '隱藏',
    '這些資料會加密儲存。只有負責此訂單的專員可以查看，訂單履行後即刪除。',
    '正在核對獨立帳戶的請求…', '結果尚未確定。請重新送出同一請求以確認結果。', '重新送出同一請求', '獨立帳戶已加入購物車',
  ],
  az: [
    'Ayrı hesabın məlumatlarını daxil edin', 'Bu seçim yeni məlumat üçün formanı təmizləyir. Say bu hesaba aiddir və onun sifarişi ayrıca yerinə yetirilir.',
    'Sifarişi yerinə yetirmək üçün lazım olan məlumatlar', 'Göstər', 'Gizlət',
    'Bu məlumatlar şifrəli saxlanır. Onları yalnız sifarişə cavabdeh mütəxəssis görə bilər. Sifariş tamamlandıqdan sonra məlumatlar silinir.',
    'Ayrı hesabın sorğusu yoxlanılır…', 'Nəticə bəlli deyil. Yoxlamaq üçün eyni sorğunu yenidən göndərin.', 'Eyni sorğunu yenidən göndər', 'Ayrı hesab səbətə əlavə edildi',
  ],
  id: [
    'Masukkan data untuk akun terpisah', 'Pilihan ini mengosongkan formulir untuk data baru. Jumlah tersebut berlaku untuk akun ini dan pesanannya diproses secara terpisah.',
    'Data yang diperlukan untuk memenuhi pesanan', 'Tampilkan', 'Sembunyikan',
    'Data ini disimpan dalam keadaan terenkripsi. Hanya petugas yang menangani pesanan ini yang dapat melihatnya. Data dihapus setelah pesanan diselesaikan.',
    'Memeriksa permintaan untuk akun terpisah…', 'Hasilnya belum diketahui. Kirim ulang permintaan yang sama untuk memeriksa hasilnya.', 'Kirim ulang permintaan yang sama', 'Akun terpisah ditambahkan ke keranjang',
  ],
  he: [
    'הזנת פרטים לחשבון נפרד', 'בחירה זו מנקה את הטופס כדי להזין פרטים חדשים. הכמות חלה על חשבון זה וההזמנה עבורו מטופלת בנפרד.',
    'פרטים הדרושים לביצוע ההזמנה', 'הצגה', 'הסתרה',
    'פרטים אלה נשמרים בהצפנה. רק נציג הטיפול בהזמנה זו יכול לראות אותם, והם נמחקים לאחר השלמת ההזמנה.',
    'בקשת החשבון הנפרד נבדקת…', 'התוצאה אינה ברורה. יש לשלוח שוב את אותה הבקשה כדי לבדוק את התוצאה.', 'שליחה חוזרת של אותה בקשה', 'החשבון הנפרד נוסף לעגלה',
  ],
  ckb: [
    'زانیاریی هەژمارێکی جیاواز بنووسە', 'هەڵبژاردنی ئەم بژاردەیە فۆڕمەکە بۆ زانیاریی نوێ پاک دەکات. ژمارەکە بۆ ئەم هەژمارەیە و داواکارییەکەی بە جیا بەجێ دەهێنرێت.',
    'زانیاریی پێویست بۆ جێبەجێکردنی داواکاری', 'پیشان بدە', 'بیشارەوە',
    'ئەم زانیارییانە بە شێوەی کۆدکراو هەڵدەگیرێن. تەنها پسپۆڕی ئەم داواکارییە دەیانبینێت و دوای تەواوبوونی داواکاری دەسڕدرێنەوە.',
    'داواکاریی هەژماری جیاواز دەپشکنرێت…', 'ئەنجامەکە ڕوون نییە. هەمان داواکاری دووبارە بنێرە بۆ پشکنینی ئەنجامەکە.', 'هەمان داواکاری دووبارە بنێرە', 'هەژماری جیاواز زیاد کرا بۆ سەبەتە',
  ],
  ps: [
    'د جلا حساب معلومات ولیکئ', 'دا ټاکنه فورمه د نوو معلوماتو لپاره پاکوي. شمېر د همدې حساب لپاره دی او فرمایش یې جلا پوره کېږي.',
    'د فرمایش د پوره کولو لپاره اړین معلومات', 'وښایئ', 'پټ یې کړئ',
    'دا معلومات کوډ شوي ساتل کېږي. یوازې د همدې فرمایش متخصص یې لیدلی شي او د فرمایش له پوره کېدو وروسته پاکېږي.',
    'د جلا حساب غوښتنه کتل کېږي…', 'پایله څرګنده نه ده. د پایلې د کتلو لپاره هماغه غوښتنه بیا واستوئ.', 'هماغه غوښتنه بیا واستوئ', 'جلا حساب د پېر ټوکرۍ ته ورزیات شو',
  ],
}

export function productBuyboxAccountCopy(locale: 'fa' | TranslationLocale = 'fa') {
  const [separate, hint, heading, show, hide, protection, checking, uncertain, retrySame, accountAdded] = labels[locale]
  return { separate, hint, heading, show, hide, protection, checking, uncertain, retrySame, accountAdded }
}
