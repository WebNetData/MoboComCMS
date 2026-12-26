import type { TranslationLocale } from '@/i18n/publication-languages'

const keys = [
  'title', 'loading', 'loadError', 'retry', 'recipient', 'accessAt', 'cancel', 'released',
  'terms', 'username', 'receiveAt', 'message', 'saving', 'save', 'saved', 'cancelled',
  'saveFailed', 'networkError', 'recipientUnavailable', 'invalidSchedule', 'conflict', 'rateLimited',
] as const
type Copy = Record<(typeof keys)[number], string>
type TextRow<Fields> = { readonly [Index in keyof Fields]: string }

const rows: Record<'fa' | TranslationLocale, TextRow<typeof keys>> = {
  fa: [
    'زمان‌بندی هدیهٔ دیجیتال', 'در حال دریافت وضعیت هدیه…', 'وضعیت هدیه دریافت نشد', 'دریافت دوبارهٔ وضعیت', 'گیرنده', 'زمان دسترسی', 'لغو زمان‌بندی', 'زمان دسترسی گیرنده رسیده است.',
    'گیرنده از زمان انتخابی به کد یا فایل این ردیف دسترسی دارد. دسترسی خرید در حساب شما هم باقی می‌ماند.', 'نام کاربری گیرنده', 'زمان دریافت به وقت تهران', 'پیام هدیه (اختیاری)', 'در حال ثبت…', 'ثبت زمان‌بندی', 'زمان‌بندی هدیه ثبت شد.', 'زمان‌بندی هدیه لغو شد.',
    'تغییر هدیه ثبت نشد', 'ارتباط با فروشگاه برقرار نشد', 'گیرندهٔ مجاز برای این هدیه پیدا نشد', 'زمان هدیه باید در ۹۰ روز آینده و پیش از پایان اعتبار خرید باشد', 'وضعیت این هدیه تغییر کرده است. وضعیت را دوباره بررسی کنید.', 'کمی بعد دوباره تلاش کنید',
  ],
  en: [
    'Schedule a digital gift', 'Loading gift status…', 'Could not load gift status', 'Retry loading status', 'Recipient', 'Access time', 'Cancel schedule', 'The recipient can now access the gift.',
    'The recipient can access this item’s code or file at the chosen time. The purchase remains available in your account.', 'Recipient username', 'Delivery date and time in Tehran', 'Gift message (optional)', 'Saving…', 'Save schedule', 'The gift schedule was saved.', 'The gift schedule was cancelled.',
    'Could not save the gift change', 'Could not connect to the store', 'No eligible recipient was found for this gift', 'Choose a time in the next 90 days and before the purchase access expires', 'This gift’s status changed. Check its current status.', 'Wait a moment and try again',
  ],
  ar: [
    'جدولة هدية رقمية', 'جارٍ تحميل حالة الهدية…', 'تعذر تحميل حالة الهدية', 'أعد تحميل الحالة', 'المستلم', 'وقت الوصول', 'إلغاء الجدولة', 'يمكن للمستلم الآن الوصول إلى الهدية.',
    'يمكن للمستلم الوصول إلى رمز هذا العنصر أو ملفه في الوقت المحدد. يبقى الشراء متاحًا في حسابك.', 'اسم مستخدم المستلم', 'تاريخ ووقت التسليم بتوقيت طهران', 'رسالة الهدية (اختيارية)', 'جارٍ الحفظ…', 'حفظ الجدولة', 'تم حفظ جدولة الهدية.', 'أُلغيت جدولة الهدية.',
    'تعذر حفظ تغيير الهدية', 'تعذر الاتصال بالمتجر', 'لم يُعثر على مستلم مؤهل لهذه الهدية', 'اختر وقتًا خلال التسعين يومًا القادمة وقبل انتهاء صلاحية الوصول إلى الشراء', 'تغيرت حالة الهدية. تحقق من حالتها الحالية.', 'انتظر قليلًا ثم أعد المحاولة',
  ],
  tr: [
    'Dijital hediye planla', 'Hediye durumu yükleniyor…', 'Hediye durumu yüklenemedi', 'Durumu yeniden yükle', 'Alıcı', 'Erişim zamanı', 'Planı iptal et', 'Alıcı artık hediyeye erişebilir.',
    'Alıcı, seçtiğiniz zamanda bu ürünün koduna veya dosyasına erişebilir. Satın aldığınız ürün hesabınızda da kalır.', 'Alıcının kullanıcı adı', 'Tahran saatine göre teslimat tarihi ve saati', 'Hediye mesajı (isteğe bağlı)', 'Kaydediliyor…', 'Planı kaydet', 'Hediye planı kaydedildi.', 'Hediye planı iptal edildi.',
    'Hediye değişikliği kaydedilemedi', 'Mağazaya bağlanılamadı', 'Bu hediye için uygun alıcı bulunamadı', 'Önümüzdeki 90 gün içinde ve satın alma erişimi sona ermeden önce bir zaman seçin', 'Hediyenin durumu değişti. Güncel durumunu kontrol edin.', 'Biraz bekleyip tekrar deneyin',
  ],
  de: [
    'Digitales Geschenk planen', 'Geschenkstatus wird geladen…', 'Geschenkstatus konnte nicht geladen werden', 'Status erneut laden', 'Empfänger', 'Zugriffszeitpunkt', 'Termin stornieren', 'Der Empfänger kann jetzt auf das Geschenk zugreifen.',
    'Zum gewählten Zeitpunkt kann der Empfänger auf den Code oder die Datei dieses Artikels zugreifen. Der Kauf bleibt auch in Ihrem Konto verfügbar.', 'Benutzername des Empfängers', 'Lieferdatum und Uhrzeit in Teheran', 'Geschenknachricht (optional)', 'Wird gespeichert…', 'Termin speichern', 'Der Geschenketermin wurde gespeichert.', 'Der Geschenketermin wurde storniert.',
    'Die Änderung am Geschenk konnte nicht gespeichert werden', 'Keine Verbindung zum Shop möglich', 'Für dieses Geschenk wurde kein berechtigter Empfänger gefunden', 'Wählen Sie einen Zeitpunkt in den nächsten 90 Tagen vor Ablauf des Kaufzugriffs', 'Der Status des Geschenks hat sich geändert. Prüfen Sie den aktuellen Status.', 'Warten Sie kurz und versuchen Sie es erneut',
  ],
  fr: [
    'Programmer un cadeau numérique', 'Chargement de l’état du cadeau…', 'Impossible de charger l’état du cadeau', 'Recharger l’état', 'Destinataire', 'Date et heure d’accès', 'Annuler la programmation', 'Le destinataire peut maintenant accéder au cadeau.',
    'Le destinataire pourra accéder au code ou au fichier de cet article à la date choisie. L’achat reste disponible dans votre compte.', 'Nom d’utilisateur du destinataire', 'Date et heure de remise à Téhéran', 'Message du cadeau (facultatif)', 'Enregistrement…', 'Enregistrer la programmation', 'La programmation du cadeau a été enregistrée.', 'La programmation du cadeau a été annulée.',
    'Impossible d’enregistrer la modification du cadeau', 'Impossible de joindre la boutique', 'Aucun destinataire éligible n’a été trouvé pour ce cadeau', 'Choisissez une date dans les 90 prochains jours et avant l’expiration de l’accès à l’achat', 'L’état du cadeau a changé. Vérifiez son état actuel.', 'Patientez un instant et réessayez',
  ],
  es: [
    'Programar regalo digital', 'Cargando el estado del regalo…', 'No se pudo cargar el estado del regalo', 'Volver a cargar el estado', 'Destinatario', 'Fecha y hora de acceso', 'Cancelar programación', 'El destinatario ya puede acceder al regalo.',
    'El destinatario podrá acceder al código o al archivo de este artículo en la fecha elegida. La compra seguirá disponible en tu cuenta.', 'Nombre de usuario del destinatario', 'Fecha y hora de entrega en Teherán', 'Mensaje del regalo (opcional)', 'Guardando…', 'Guardar programación', 'Se guardó la programación del regalo.', 'Se canceló la programación del regalo.',
    'No se pudo guardar el cambio del regalo', 'No se pudo conectar con la tienda', 'No se encontró un destinatario autorizado para este regalo', 'Elige una fecha en los próximos 90 días y antes de que caduque el acceso a la compra', 'Cambió el estado del regalo. Consulta su estado actual.', 'Espera un momento y vuelve a intentarlo',
  ],
  it: [
    'Programma un regalo digitale', 'Caricamento dello stato del regalo…', 'Impossibile caricare lo stato del regalo', 'Ricarica lo stato', 'Destinatario', 'Data e ora di accesso', 'Annulla programmazione', 'Il destinatario può ora accedere al regalo.',
    'Il destinatario potrà accedere al codice o al file di questo articolo all’orario scelto. L’acquisto rimane disponibile nel tuo account.', 'Nome utente del destinatario', 'Data e ora di consegna a Teheran', 'Messaggio del regalo (facoltativo)', 'Salvataggio…', 'Salva programmazione', 'La programmazione del regalo è stata salvata.', 'La programmazione del regalo è stata annullata.',
    'Impossibile salvare la modifica al regalo', 'Impossibile connettersi al negozio', 'Nessun destinatario idoneo trovato per questo regalo', 'Scegli una data entro i prossimi 90 giorni e prima della scadenza dell’accesso all’acquisto', 'Lo stato del regalo è cambiato. Controlla lo stato attuale.', 'Attendi un momento e riprova',
  ],
  pt: [
    'Agendar presente digital', 'A carregar o estado do presente…', 'Não foi possível carregar o estado do presente', 'Voltar a carregar o estado', 'Destinatário', 'Data e hora de acesso', 'Cancelar agendamento', 'O destinatário já pode aceder ao presente.',
    'O destinatário terá acesso ao código ou ficheiro deste artigo na data escolhida. A compra continua disponível na sua conta.', 'Nome de utilizador do destinatário', 'Data e hora de entrega em Teerão', 'Mensagem do presente (opcional)', 'A guardar…', 'Guardar agendamento', 'O agendamento do presente foi guardado.', 'O agendamento do presente foi cancelado.',
    'Não foi possível guardar a alteração do presente', 'Não foi possível ligar à loja', 'Não foi encontrado um destinatário elegível para este presente', 'Escolha uma data nos próximos 90 dias e antes de expirar o acesso à compra', 'O estado do presente mudou. Verifique o estado atual.', 'Aguarde um momento e tente novamente',
  ],
  ru: [
    'Запланировать цифровой подарок', 'Загрузка статуса подарка…', 'Не удалось загрузить статус подарка', 'Загрузить статус повторно', 'Получатель', 'Время доступа', 'Отменить отправку', 'Получатель уже может открыть подарок.',
    'В выбранное время получатель сможет открыть код или файл этого товара. Покупка останется доступной в вашем аккаунте.', 'Имя пользователя получателя', 'Дата и время доставки по Тегерану', 'Сообщение к подарку (необязательно)', 'Сохранение…', 'Сохранить время отправки', 'Время отправки подарка сохранено.', 'Запланированная отправка подарка отменена.',
    'Не удалось сохранить изменение подарка', 'Не удалось подключиться к магазину', 'Подходящий получатель этого подарка не найден', 'Выберите время в ближайшие 90 дней до окончания доступа к покупке', 'Статус подарка изменился. Проверьте текущий статус.', 'Подождите немного и повторите попытку',
  ],
  uk: [
    'Запланувати цифровий подарунок', 'Завантаження стану подарунка…', 'Не вдалося завантажити стан подарунка', 'Завантажити стан повторно', 'Одержувач', 'Час доступу', 'Скасувати планування', 'Одержувач уже має доступ до подарунка.',
    'У вибраний час одержувач отримає доступ до коду або файлу цього товару. Покупка також залишиться доступною у вашому обліковому записі.', 'Ім’я користувача одержувача', 'Дата й час доставки за Тегераном', 'Повідомлення до подарунка (необов’язково)', 'Збереження…', 'Зберегти планування', 'Планування подарунка збережено.', 'Планування подарунка скасовано.',
    'Не вдалося зберегти зміну подарунка', 'Не вдалося підключитися до магазину', 'Не знайдено одержувача, якому дозволено отримати цей подарунок', 'Виберіть час протягом наступних 90 днів до завершення доступу до покупки', 'Стан подарунка змінився. Перевірте поточний стан.', 'Зачекайте трохи й повторіть спробу',
  ],
  nl: [
    'Digitaal cadeau plannen', 'Cadeaustatus wordt geladen…', 'Cadeaustatus kon niet worden geladen', 'Status opnieuw laden', 'Ontvanger', 'Toegangstijd', 'Planning annuleren', 'De ontvanger heeft nu toegang tot het cadeau.',
    'De ontvanger kan de code of het bestand van dit artikel vanaf het gekozen moment openen. De aankoop blijft beschikbaar in je account.', 'Gebruikersnaam van de ontvanger', 'Bezorgdatum en -tijd in Teheran', 'Cadeaubericht (optioneel)', 'Wordt opgeslagen…', 'Planning opslaan', 'De cadeauplanning is opgeslagen.', 'De cadeauplanning is geannuleerd.',
    'De wijziging aan het cadeau kon niet worden opgeslagen', 'Geen verbinding met de winkel mogelijk', 'Geen geschikte ontvanger gevonden voor dit cadeau', 'Kies een tijdstip in de komende 90 dagen voordat de toegang tot de aankoop verloopt', 'De status van het cadeau is gewijzigd. Controleer de huidige status.', 'Wacht even en probeer het opnieuw',
  ],
  sv: [
    'Schemalägg digital gåva', 'Läser in gåvostatus…', 'Gåvostatusen kunde inte läsas in', 'Läs in status igen', 'Mottagare', 'Tid för åtkomst', 'Avbryt schemaläggning', 'Mottagaren har nu åtkomst till gåvan.',
    'Från den valda tidpunkten kan mottagaren öppna varans kod eller fil. Köpet finns fortfarande kvar på ditt konto.', 'Mottagarens användarnamn', 'Leveransdatum och tid i Teheran', 'Meddelande till gåvan (valfritt)', 'Sparar…', 'Spara schemaläggning', 'Gåvans schemaläggning har sparats.', 'Gåvans schemaläggning har avbrutits.',
    'Ändringen av gåvan kunde inte sparas', 'Det gick inte att ansluta till butiken', 'Ingen behörig mottagare hittades för gåvan', 'Välj en tid inom de närmaste 90 dagarna innan åtkomsten till köpet går ut', 'Gåvans status har ändrats. Kontrollera aktuell status.', 'Vänta en stund och försök igen',
  ],
  pl: [
    'Zaplanuj prezent cyfrowy', 'Wczytywanie stanu prezentu…', 'Nie udało się wczytać stanu prezentu', 'Wczytaj stan ponownie', 'Odbiorca', 'Czas uzyskania dostępu', 'Anuluj plan', 'Odbiorca ma już dostęp do prezentu.',
    'O wybranej porze odbiorca uzyska dostęp do kodu lub pliku produktu. Zakup nadal będzie dostępny na Twoim koncie.', 'Nazwa użytkownika odbiorcy', 'Data i godzina dostawy według czasu w Teheranie', 'Wiadomość do prezentu (opcjonalna)', 'Zapisywanie…', 'Zapisz plan', 'Plan przekazania prezentu został zapisany.', 'Plan przekazania prezentu został anulowany.',
    'Nie udało się zapisać zmiany prezentu', 'Nie udało się połączyć ze sklepem', 'Nie znaleziono uprawnionego odbiorcy tego prezentu', 'Wybierz czas w ciągu najbliższych 90 dni przed wygaśnięciem dostępu do zakupu', 'Stan prezentu się zmienił. Sprawdź bieżący stan.', 'Poczekaj chwilę i spróbuj ponownie',
  ],
  hi: [
    'डिजिटल उपहार का समय तय करें', 'उपहार की स्थिति लोड हो रही है…', 'उपहार की स्थिति लोड नहीं हो सकी', 'स्थिति फिर से लोड करें', 'प्राप्तकर्ता', 'पहुँच का समय', 'तय समय रद्द करें', 'प्राप्तकर्ता अब उपहार का उपयोग कर सकता है।',
    'प्राप्तकर्ता चुने हुए समय पर इस आइटम का कोड या फ़ाइल खोल सकता है। खरीदारी आपके खाते में भी उपलब्ध रहेगी।', 'प्राप्तकर्ता का उपयोगकर्ता नाम', 'तेहरान के समय के अनुसार डिलीवरी की तारीख और समय', 'उपहार संदेश (वैकल्पिक)', 'सेव हो रहा है…', 'तय समय सेव करें', 'उपहार का तय समय सेव हो गया।', 'उपहार का तय समय रद्द हो गया।',
    'उपहार में किया गया बदलाव सेव नहीं हो सका', 'स्टोर से संपर्क नहीं हो सका', 'इस उपहार के लिए कोई योग्य प्राप्तकर्ता नहीं मिला', 'अगले 90 दिनों में और खरीदारी की पहुँच समाप्त होने से पहले का समय चुनें', 'उपहार की स्थिति बदल गई है। मौजूदा स्थिति देखें।', 'कुछ देर रुककर फिर से कोशिश करें',
  ],
  ur: [
    'ڈیجیٹل تحفے کا وقت مقرر کریں', 'تحفے کی حالت لوڈ ہو رہی ہے…', 'تحفے کی حالت لوڈ نہیں ہو سکی', 'حالت دوبارہ لوڈ کریں', 'وصول کنندہ', 'رسائی کا وقت', 'مقررہ وقت منسوخ کریں', 'وصول کنندہ اب تحفے تک رسائی حاصل کر سکتا ہے۔',
    'وصول کنندہ منتخب وقت پر اس آئٹم کا کوڈ یا فائل کھول سکتا ہے۔ خریداری آپ کے اکاؤنٹ میں بھی دستیاب رہے گی۔', 'وصول کنندہ کا صارف نام', 'تہران کے وقت کے مطابق فراہمی کی تاریخ اور وقت', 'تحفے کا پیغام (اختیاری)', 'محفوظ کیا جا رہا ہے…', 'مقررہ وقت محفوظ کریں', 'تحفے کا مقررہ وقت محفوظ ہو گیا۔', 'تحفے کا مقررہ وقت منسوخ ہو گیا۔',
    'تحفے میں تبدیلی محفوظ نہیں ہو سکی', 'اسٹور سے رابطہ نہیں ہو سکا', 'اس تحفے کے لیے اہل وصول کنندہ نہیں ملا', 'اگلے 90 دنوں میں اور خریداری کی رسائی ختم ہونے سے پہلے کا وقت منتخب کریں', 'تحفے کی حالت بدل گئی ہے۔ موجودہ حالت دیکھیں۔', 'تھوڑی دیر انتظار کریں اور دوبارہ کوشش کریں',
  ],
  bn: [
    'ডিজিটাল উপহারের সময় ঠিক করুন', 'উপহারের অবস্থা লোড হচ্ছে…', 'উপহারের অবস্থা লোড করা যায়নি', 'অবস্থা আবার লোড করুন', 'প্রাপক', 'অ্যাক্সেসের সময়', 'নির্ধারিত সময় বাতিল করুন', 'প্রাপক এখন উপহারটি ব্যবহার করতে পারবেন।',
    'আপনার বেছে নেওয়া সময়ে প্রাপক এই পণ্যের কোড বা ফাইল ব্যবহার করতে পারবেন। কেনাকাটাটি আপনার অ্যাকাউন্টেও থাকবে।', 'প্রাপকের ব্যবহারকারীর নাম', 'তেহরানের সময় অনুযায়ী ডেলিভারির তারিখ ও সময়', 'উপহারের বার্তা (ঐচ্ছিক)', 'সংরক্ষণ হচ্ছে…', 'সময়সূচি সংরক্ষণ করুন', 'উপহারের সময়সূচি সংরক্ষিত হয়েছে।', 'উপহারের সময়সূচি বাতিল হয়েছে।',
    'উপহারের পরিবর্তন সংরক্ষণ করা যায়নি', 'স্টোরের সঙ্গে সংযোগ করা যায়নি', 'এই উপহারের জন্য কোনো যোগ্য প্রাপক পাওয়া যায়নি', 'আগামী ৯০ দিনের মধ্যে, কেনাকাটার অ্যাক্সেসের মেয়াদ শেষ হওয়ার আগের সময় বেছে নিন', 'উপহারের অবস্থা বদলেছে। বর্তমান অবস্থা দেখুন।', 'একটু অপেক্ষা করে আবার চেষ্টা করুন',
  ],
  ja: [
    'デジタルギフトの日時を指定', 'ギフトの状況を読み込み中…', 'ギフトの状況を読み込めませんでした', '状況を再読み込み', '受取人', 'アクセス可能日時', '予約をキャンセル', '受取人がギフトにアクセスできるようになりました。',
    '指定した日時から、受取人はこの商品のコードやファイルを利用できます。購入した商品はあなたのアカウントでも引き続き利用できます。', '受取人のユーザー名', 'テヘラン時間での配信日時', 'ギフトメッセージ（任意）', '保存中…', '予約を保存', 'ギフトの予約を保存しました。', 'ギフトの予約をキャンセルしました。',
    'ギフトの変更を保存できませんでした', 'ストアに接続できませんでした', 'このギフトを受け取れるユーザーが見つかりませんでした', '90日以内で、購入した商品の利用期限より前の日時を選択してください', 'ギフトの状況が変わりました。現在の状況をご確認ください。', '少し時間をおいてから再試行してください',
  ],
  ko: [
    '디지털 선물 예약', '선물 상태를 불러오는 중…', '선물 상태를 불러오지 못했습니다', '상태 다시 불러오기', '받는 사람', '이용 가능 시간', '예약 취소', '받는 사람이 이제 선물을 이용할 수 있습니다.',
    '받는 사람은 선택한 시간부터 이 상품의 코드나 파일을 이용할 수 있습니다. 구매 상품은 내 계정에도 계속 남습니다.', '받는 사람의 사용자 이름', '테헤란 현지 전달 날짜 및 시간', '선물 메시지 (선택 사항)', '저장 중…', '예약 저장', '선물 예약이 저장되었습니다.', '선물 예약이 취소되었습니다.',
    '선물 변경 사항을 저장할 수 없습니다', '스토어에 연결할 수 없습니다', '이 선물을 받을 수 있는 사용자를 찾지 못했습니다', '앞으로 90일 이내이며 구매 이용 기간이 끝나기 전인 시간을 선택하세요', '선물 상태가 변경되었습니다. 현재 상태를 확인하세요.', '잠시 후 다시 시도하세요',
  ],
  'zh-cn': [
    '预约发送数字礼物', '正在加载礼物状态…', '无法加载礼物状态', '重新加载状态', '收件人', '可访问时间', '取消预约', '收件人现在可以访问礼物了。',
    '从您选择的时间起，收件人可以访问此商品的代码或文件。您账户中的购买权限会保留。', '收件人的用户名', '交付日期和时间（德黑兰时间）', '礼物留言（选填）', '正在保存…', '保存预约', '礼物预约已保存。', '礼物预约已取消。',
    '无法保存礼物的更改', '无法连接商店', '未找到有资格接收此礼物的用户', '请选择未来 90 天内、且购买访问权限过期之前的时间', '礼物状态已变更。请查看当前状态。', '请稍等片刻后重试',
  ],
  'zh-tw': [
    '預約傳送數位禮物', '正在載入禮物狀態…', '無法載入禮物狀態', '重新載入狀態', '收件人', '可存取時間', '取消預約', '收件人現在可以存取禮物了。',
    '自您選擇的時間起，收件人就可以存取此商品的代碼或檔案。您帳號中的購買權限將會保留。', '收件人的使用者名稱', '交付日期和時間（德黑蘭時間）', '禮物留言（選填）', '正在儲存…', '儲存預約', '禮物預約已儲存。', '禮物預約已取消。',
    '無法儲存禮物的變更', '無法連線到商店', '找不到有資格接收此禮物的使用者', '請選擇未來 90 天內並於購買存取權限到期前的時間', '禮物狀態已變更。請查看目前狀態。', '請稍候再試一次',
  ],
  az: [
    'Rəqəmsal hədiyyəni planlaşdırın', 'Hədiyyənin vəziyyəti yüklənir…', 'Hədiyyənin vəziyyəti yüklənmədi', 'Vəziyyəti yenidən yükləyin', 'Alıcı', 'Giriş vaxtı', 'Planı ləğv edin', 'Alıcı indi hədiyyəyə daxil ola bilər.',
    'Alıcı seçilmiş vaxtdan etibarən bu məhsulun kodunu və ya faylını aça bilər. Alış hesabınızda da əlçatan qalır.', 'Alıcının istifadəçi adı', 'Tehran vaxtı ilə çatdırılma tarixi və saatı', 'Hədiyyə mesajı (istəyə bağlı)', 'Yadda saxlanılır…', 'Planı yadda saxlayın', 'Hədiyyə planı yadda saxlanıldı.', 'Hədiyyə planı ləğv edildi.',
    'Hədiyyə dəyişikliyi yadda saxlanılmadı', 'Mağazaya qoşulmaq mümkün olmadı', 'Bu hədiyyə üçün uyğun alıcı tapılmadı', 'Növbəti 90 gün ərzində və alışa giriş bitməzdən əvvəl vaxt seçin', 'Hədiyyənin vəziyyəti dəyişib. Cari vəziyyəti yoxlayın.', 'Bir az gözləyin və yenidən cəhd edin',
  ],
  id: [
    'Jadwalkan hadiah digital', 'Memuat status hadiah…', 'Status hadiah tidak dapat dimuat', 'Muat ulang status', 'Penerima', 'Waktu akses', 'Batalkan jadwal', 'Penerima kini dapat mengakses hadiah.',
    'Penerima dapat mengakses kode atau berkas produk ini mulai waktu yang dipilih. Pembelian tetap tersedia di akun Anda.', 'Nama pengguna penerima', 'Tanggal dan waktu pengiriman di Teheran', 'Pesan hadiah (opsional)', 'Menyimpan…', 'Simpan jadwal', 'Jadwal hadiah disimpan.', 'Jadwal hadiah dibatalkan.',
    'Perubahan hadiah tidak dapat disimpan', 'Tidak dapat terhubung ke toko', 'Tidak ditemukan penerima yang memenuhi syarat untuk hadiah ini', 'Pilih waktu dalam 90 hari ke depan sebelum akses pembelian kedaluwarsa', 'Status hadiah berubah. Periksa status terkini.', 'Tunggu sebentar lalu coba lagi',
  ],
  he: [
    'תזמון מתנה דיגיטלית', 'סטטוס המתנה בטעינה…', 'לא ניתן לטעון את סטטוס המתנה', 'טעינת הסטטוס מחדש', 'מקבל המתנה', 'מועד הגישה', 'ביטול התזמון', 'מקבל המתנה יכול כעת לגשת אליה.',
    'מקבל המתנה יוכל לגשת לקוד או לקובץ של הפריט מהמועד שנבחר. הרכישה תישאר זמינה גם בחשבון שלך.', 'שם המשתמש של מקבל המתנה', 'תאריך ושעת מסירה לפי שעון טהראן', 'הודעה למתנה (רשות)', 'שומר…', 'שמירת תזמון', 'תזמון המתנה נשמר.', 'תזמון המתנה בוטל.',
    'לא ניתן לשמור את השינוי במתנה', 'לא ניתן להתחבר לחנות', 'לא נמצא מקבל מורשה למתנה זו', 'יש לבחור מועד ב־90 הימים הקרובים לפני שתפוג הגישה לרכישה', 'סטטוס המתנה השתנה. יש לבדוק את הסטטוס הנוכחי.', 'יש להמתין רגע ולנסות שוב',
  ],
  ckb: [
    'دیاریکردنی کاتی دیاریی دیجیتاڵی', 'دۆخی دیارییەکە بار دەکرێت…', 'دۆخی دیارییەکە بار نەکرا', 'دۆخەکە دووبارە بار بکەوە', 'وەرگر', 'کاتی دەستگەیشتن', 'هەڵوەشاندنەوەی کاتی دیاریکراو', 'وەرگر ئێستا دەتوانێت دەستی بە دیارییەکە بگات.',
    'وەرگر لە کاتی هەڵبژێردراوەوە دەستی بە کۆد یان فایلی ئەم کاڵایە دەگات. کڕینەکە لە هەژمارەکەتیش بەردەست دەمێنێتەوە.', 'ناوی بەکارهێنەری وەرگر', 'بەروار و کاتی گەیاندن بە کاتی تاران', 'پەیامی دیاری (ئارەزوومەندانە)', 'پاشەکەوت دەکرێت…', 'کاتی دیاریکراو پاشەکەوت بکە', 'کاتی دیارییەکە پاشەکەوت کرا.', 'کاتی دیارییەکە هەڵوەشێندرایەوە.',
    'گۆڕانکاریی دیارییەکە پاشەکەوت نەکرا', 'پەیوەندی بە فرۆشگاکەوە بەسترا نەبوو', 'وەرگرێکی گونجاو بۆ ئەم دیارییە نەدۆزرایەوە', 'کاتێک لە ٩٠ ڕۆژی داهاتوو و پێش بەسەرچوونی دەستگەیشتن بە کڕینەکە هەڵبژێرە', 'دۆخی دیارییەکە گۆڕاوە. دۆخی ئێستا بپشکنە.', 'کەمێک چاوەڕێ بکە و دووبارە هەوڵ بدەوە',
  ],
  ps: [
    'د ډیجیټلي ډالۍ وخت وټاکئ', 'د ډالۍ حالت پورته کېږي…', 'د ډالۍ حالت پورته نه شو', 'حالت بیا پورته کړئ', 'ترلاسه کوونکی', 'د لاسرسي وخت', 'ټاکل شوی وخت لغوه کړئ', 'ترلاسه کوونکی اوس ډالۍ ته لاسرسی لري.',
    'ترلاسه کوونکی له ټاکلي وخت څخه د دې توکي کوډ یا فایل ته لاسرسی لري. پېرود ستاسو په حساب کې هم پاتې کېږي.', 'د ترلاسه کوونکي کارن نوم', 'د تهران په وخت د سپارلو نېټه او وخت', 'د ډالۍ پیغام (اختیاري)', 'خوندي کېږي…', 'ټاکل شوی وخت خوندي کړئ', 'د ډالۍ ټاکل شوی وخت خوندي شو.', 'د ډالۍ ټاکل شوی وخت لغوه شو.',
    'د ډالۍ بدلون خوندي نه شو', 'له پلورنځي سره اړیکه ټینګه نه شوه', 'د دې ډالۍ لپاره وړ ترلاسه کوونکی ونه موندل شو', 'په راتلونکو ۹۰ ورځو کې او پېرود ته د لاسرسي تر پای مخکې یو وخت وټاکئ', 'د ډالۍ حالت بدل شو. اوسنی حالت وګورئ.', 'لږ انتظار وکړئ او بیا هڅه وکړئ',
  ],
}

export function digitalGiftScheduleCopy(locale: 'fa' | TranslationLocale = 'fa'): Copy {
  return Object.fromEntries(keys.map((key, index) => [key, rows[locale][index]])) as Copy
}
