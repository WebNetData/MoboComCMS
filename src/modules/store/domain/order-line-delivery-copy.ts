import type { TranslationLocale } from '@/i18n/publication-languages'
import { DELIVERY_CORRECTION_REASONS } from './delivery-revisions'
import { productDownloadCopy } from './product-download-copy'

const keys = [
  'title', 'loading', 'loadError', 'retry', 'refresh', 'lineCount', 'alternative',
  'versions', 'version', 'current', 'previousVersion', 'expires', 'reveal', 'hide',
  'codes', 'code', 'details', 'files', 'missingLink', 'empty', 'expiredHelp', 'partialHelp',
  'support', 'copy', 'copied', 'copyError', 'showValue', 'hideValue',
  'PENDING', 'PROCESSING', 'DELIVERED', 'PARTIAL', 'EXPIRED', 'RETURNED', 'UNPAID', 'UNAVAILABLE', 'CANCELLED',
  'firstDelivery', 'INCORRECT_VALUE', 'INCOMPLETE', 'FILE_REPLACED', 'CLARIFICATION', 'OTHER', 'correction',
] as const
type Copy = Record<(typeof keys)[number], string>
type TextRow<Fields> = { readonly [Index in keyof Fields]: string }
const FIRST_DELIVERY = 'تحویل نخست'

const rows: Record<'fa' | TranslationLocale, TextRow<typeof keys>> = {
  fa: [
    'وضعیت تحویل هر کالا', 'در حال دریافت وضعیت تحویل…', 'جزئیات تحویل بارگذاری نشد', 'تلاش دوباره', 'تازه‌سازی تحویل', 'ردیف {line} · تعداد {quantity}', 'جایگزین انتخاب‌شده',
    'سابقهٔ نسخه‌های تحویل', 'نسخهٔ {number}', 'فعلی', 'در حال مشاهدهٔ نسخهٔ پیشین هستید. برای استفاده، نسخهٔ فعلی را انتخاب کنید.', 'اعتبار تا', 'نمایش جزئیات تحویل', 'پنهان‌کردن جزئیات',
    'کدهای تحویل‌شده', 'کد {number}', 'اطلاعات تحویل', 'فایل‌های تحویل‌شده', 'پیوند در دسترس نیست', 'جزئیات تحویل برای این کالا ثبت نشده است.', 'مدت اعتبار این تحویل پایان یافته است. برای راهنمایی با پشتیبانی همین سفارش تماس بگیرید.', 'بخشی از تعداد سفارش تحویل شده است. وضعیت باقی‌مانده را از پشتیبانی پیگیری کنید.',
    'پیگیری این کالا از پشتیبانی سفارش', 'کپی', 'کپی شد', 'کپی در دسترس نیست', 'نمایش', 'پنهان',
    'در انتظار تحویل', 'در حال آماده‌سازی', 'تحویل شده', 'بخشی تحویل شده', 'اعتبار پایان یافته', 'برگشت‌خورده', 'در انتظار پرداخت', 'در دسترس نیست', 'لغوشده',
    FIRST_DELIVERY, DELIVERY_CORRECTION_REASONS.INCORRECT_VALUE, DELIVERY_CORRECTION_REASONS.INCOMPLETE, DELIVERY_CORRECTION_REASONS.FILE_REPLACED, DELIVERY_CORRECTION_REASONS.CLARIFICATION, DELIVERY_CORRECTION_REASONS.OTHER, 'اصلاحیه',
  ],
  en: [
    'Delivery status by item', 'Loading delivery status…', 'Delivery details could not be loaded', 'Try again', 'Refresh delivery', 'Item {line} · Quantity {quantity}', 'Selected replacement',
    'Delivery version history', 'Version {number}', 'Current', 'You are viewing an earlier version. Select the current version to use it.', 'Valid until', 'Show delivery details', 'Hide details',
    'Delivered codes', 'Code {number}', 'Delivery information', 'Delivered files', 'Link unavailable', 'No delivery details have been recorded for this item.', 'Access has expired. Contact order support for help.', 'Part of the order quantity has been delivered. Contact support about the rest.',
    'Contact support about this item', 'Copy', 'Copied', 'Copy unavailable', 'Show', 'Hide',
    'Awaiting delivery', 'Preparing', 'Delivered', 'Partially delivered', 'Expired', 'Returned', 'Awaiting payment', 'Unavailable', 'Cancelled',
    'First delivery', 'Corrected delivery information', 'Completed the previous delivery', 'Replaced a file', 'Added clarification', 'Other correction', 'Correction',
  ],
  ar: [
    'حالة التسليم لكل عنصر', 'جارٍ تحميل حالة التسليم…', 'تعذر تحميل تفاصيل التسليم', 'أعد المحاولة', 'تحديث التسليم', 'البند {line} · الكمية {quantity}', 'البديل المحدد',
    'سجل إصدارات التسليم', 'الإصدار {number}', 'الحالي', 'أنت تعرض إصدارًا سابقًا. اختر الإصدار الحالي لاستخدامه.', 'صالح حتى', 'عرض تفاصيل التسليم', 'إخفاء التفاصيل',
    'الرموز المسلّمة', 'الرمز {number}', 'معلومات التسليم', 'الملفات المسلّمة', 'الرابط غير متاح', 'لم تُسجّل تفاصيل تسليم لهذا العنصر.', 'انتهت صلاحية الوصول. تواصل مع دعم الطلب للمساعدة.', 'تم تسليم جزء من الكمية. تواصل مع الدعم بشأن الباقي.',
    'تواصل مع الدعم بشأن هذا العنصر', 'نسخ', 'تم النسخ', 'النسخ غير متاح', 'عرض', 'إخفاء',
    'بانتظار التسليم', 'قيد التحضير', 'تم التسليم', 'سُلّم جزئيًا', 'انتهت الصلاحية', 'تم الإرجاع', 'بانتظار الدفع', 'غير متاح', 'أُلغي',
    'التسليم الأول', 'تصحيح معلومات التسليم', 'إكمال التسليم السابق', 'استبدال ملف', 'إضافة توضيح', 'تصحيح آخر', 'تصحيح',
  ],
  tr: [
    'Ürün bazında teslimat durumu', 'Teslimat durumu yükleniyor…', 'Teslimat ayrıntıları yüklenemedi', 'Tekrar deneyin', 'Teslimatı yenile', 'Kalem {line} · Adet {quantity}', 'Seçilen alternatif',
    'Teslimat sürüm geçmişi', 'Sürüm {number}', 'Güncel', 'Önceki bir sürümü görüntülüyorsunuz. Kullanmak için güncel sürümü seçin.', 'Son geçerlilik', 'Teslimat ayrıntılarını göster', 'Ayrıntıları gizle',
    'Teslim edilen kodlar', 'Kod {number}', 'Teslimat bilgileri', 'Teslim edilen dosyalar', 'Bağlantı kullanılamıyor', 'Bu kalem için teslimat ayrıntısı kaydedilmedi.', 'Erişim süresi doldu. Yardım için sipariş desteğiyle iletişime geçin.', 'Sipariş miktarının bir kısmı teslim edildi. Kalanı için desteğe başvurun.',
    'Bu ürün için destek alın', 'Kopyala', 'Kopyalandı', 'Kopyalanamadı', 'Göster', 'Gizle',
    'Teslimat bekleniyor', 'Hazırlanıyor', 'Teslim edildi', 'Kısmen teslim edildi', 'Süresi doldu', 'İade edildi', 'Ödeme bekleniyor', 'Kullanılamıyor', 'İptal edildi',
    'İlk teslimat', 'Teslimat bilgileri düzeltildi', 'Önceki teslimat tamamlandı', 'Dosya değiştirildi', 'Açıklama eklendi', 'Diğer düzeltme', 'Düzeltme',
  ],
  de: [
    'Lieferstatus je Artikel', 'Lieferstatus wird geladen…', 'Lieferdetails konnten nicht geladen werden', 'Erneut versuchen', 'Lieferung aktualisieren', 'Position {line} · Menge {quantity}', 'Gewählter Ersatz',
    'Versionsverlauf der Lieferung', 'Version {number}', 'Aktuell', 'Sie sehen eine frühere Version. Wählen Sie zur Nutzung die aktuelle Version.', 'Gültig bis', 'Lieferdetails anzeigen', 'Details ausblenden',
    'Gelieferte Codes', 'Code {number}', 'Lieferinformationen', 'Gelieferte Dateien', 'Link nicht verfügbar', 'Für diesen Artikel wurden keine Lieferdetails erfasst.', 'Der Zugriff ist abgelaufen. Wenden Sie sich an den Bestellsupport.', 'Ein Teil der Menge wurde geliefert. Fragen Sie den Support nach dem Rest.',
    'Support zu diesem Artikel kontaktieren', 'Kopieren', 'Kopiert', 'Kopieren nicht möglich', 'Anzeigen', 'Ausblenden',
    'Wartet auf Lieferung', 'In Vorbereitung', 'Geliefert', 'Teilweise geliefert', 'Abgelaufen', 'Zurückgegeben', 'Wartet auf Zahlung', 'Nicht verfügbar', 'Storniert',
    'Erste Lieferung', 'Lieferinformationen korrigiert', 'Vorherige Lieferung ergänzt', 'Datei ersetzt', 'Erläuterung ergänzt', 'Sonstige Korrektur', 'Korrektur',
  ],
  fr: [
    'État de livraison par article', 'Chargement de l’état de livraison…', 'Impossible de charger les détails de livraison', 'Réessayer', 'Actualiser la livraison', 'Ligne {line} · Quantité {quantity}', 'Produit de remplacement sélectionné',
    'Historique des versions de la livraison', 'Version {number}', 'Actuelle', 'Vous consultez une ancienne version. Sélectionnez la version actuelle pour l’utiliser.', 'Valable jusqu’au', 'Afficher les détails de livraison', 'Masquer les détails',
    'Codes livrés', 'Code {number}', 'Informations de livraison', 'Fichiers livrés', 'Lien indisponible', 'Aucun détail de livraison n’est enregistré pour cet article.', 'L’accès a expiré. Contactez l’assistance de la commande.', 'Une partie de la quantité a été livrée. Contactez l’assistance pour le reste.',
    'Contacter l’assistance pour cet article', 'Copier', 'Copié', 'Copie indisponible', 'Afficher', 'Masquer',
    'En attente de livraison', 'En préparation', 'Livré', 'Partiellement livré', 'Expiré', 'Retourné', 'En attente de paiement', 'Indisponible', 'Annulé',
    'Première livraison', 'Informations de livraison corrigées', 'Livraison précédente complétée', 'Fichier remplacé', 'Précision ajoutée', 'Autre correction', 'Correction',
  ],
  es: [
    'Estado de entrega por artículo', 'Cargando el estado de entrega…', 'No se pudieron cargar los detalles de entrega', 'Reintentar', 'Actualizar entrega', 'Línea {line} · Cantidad {quantity}', 'Alternativa seleccionada',
    'Historial de versiones de entrega', 'Versión {number}', 'Actual', 'Estás viendo una versión anterior. Selecciona la versión actual para usarla.', 'Válido hasta', 'Mostrar detalles de entrega', 'Ocultar detalles',
    'Códigos entregados', 'Código {number}', 'Información de entrega', 'Archivos entregados', 'Enlace no disponible', 'No se registraron detalles de entrega para este artículo.', 'El acceso ha caducado. Ponte en contacto con el servicio de asistencia del pedido.', 'Se entregó parte de la cantidad. Consulta a asistencia por el resto.',
    'Contactar con asistencia sobre este artículo', 'Copiar', 'Copiado', 'No se puede copiar', 'Mostrar', 'Ocultar',
    'Pendiente de entrega', 'En preparación', 'Entregado', 'Entregado parcialmente', 'Caducado', 'Devuelto', 'Pendiente de pago', 'No disponible', 'Cancelado',
    'Primera entrega', 'Datos de entrega corregidos', 'Entrega anterior completada', 'Archivo sustituido', 'Aclaración añadida', 'Otra corrección', 'Corrección',
  ],
  it: [
    'Stato della consegna per articolo', 'Caricamento dello stato della consegna…', 'Impossibile caricare i dettagli di consegna', 'Riprova', 'Aggiorna consegna', 'Riga {line} · Quantità {quantity}', 'Alternativa selezionata',
    'Cronologia delle versioni della consegna', 'Versione {number}', 'Attuale', 'Stai visualizzando una versione precedente. Seleziona quella attuale per usarla.', 'Valido fino al', 'Mostra i dettagli di consegna', 'Nascondi dettagli',
    'Codici consegnati', 'Codice {number}', 'Informazioni di consegna', 'File consegnati', 'Link non disponibile', 'Nessun dettaglio di consegna registrato per questo articolo.', 'L’accesso è scaduto. Contatta l’assistenza dell’ordine.', 'È stata consegnata parte della quantità. Contatta l’assistenza per il resto.',
    'Contatta l’assistenza per questo articolo', 'Copia', 'Copiato', 'Copia non disponibile', 'Mostra', 'Nascondi',
    'In attesa di consegna', 'In preparazione', 'Consegnato', 'Consegnato parzialmente', 'Scaduto', 'Restituito', 'In attesa di pagamento', 'Non disponibile', 'Annullato',
    'Prima consegna', 'Informazioni di consegna corrette', 'Consegna precedente completata', 'File sostituito', 'Chiarimento aggiunto', 'Altra correzione', 'Correzione',
  ],
  pt: [
    'Estado da entrega por artigo', 'A carregar o estado da entrega…', 'Não foi possível carregar os detalhes da entrega', 'Tentar novamente', 'Atualizar entrega', 'Linha {line} · Quantidade {quantity}', 'Alternativa selecionada',
    'Histórico de versões da entrega', 'Versão {number}', 'Atual', 'Está a ver uma versão anterior. Selecione a versão atual para a utilizar.', 'Válido até', 'Mostrar detalhes da entrega', 'Ocultar detalhes',
    'Códigos entregues', 'Código {number}', 'Informações de entrega', 'Ficheiros entregues', 'Ligação indisponível', 'Não foram registados detalhes de entrega para este artigo.', 'O acesso expirou. Contacte o apoio da encomenda.', 'Parte da quantidade foi entregue. Contacte o apoio para saber sobre o restante.',
    'Contactar o apoio sobre este artigo', 'Copiar', 'Copiado', 'Cópia indisponível', 'Mostrar', 'Ocultar',
    'A aguardar entrega', 'Em preparação', 'Entregue', 'Parcialmente entregue', 'Expirado', 'Devolvido', 'A aguardar pagamento', 'Indisponível', 'Cancelado',
    'Primeira entrega', 'Informações de entrega corrigidas', 'Entrega anterior concluída', 'Ficheiro substituído', 'Esclarecimento acrescentado', 'Outra correção', 'Correção',
  ],
  ru: [
    'Статус доставки по товарам', 'Загрузка статуса доставки…', 'Не удалось загрузить сведения о доставке', 'Повторить', 'Обновить статус доставки', 'Позиция {line} · Количество {quantity}', 'Выбранная замена',
    'История версий доставки', 'Версия {number}', 'Текущая', 'Вы просматриваете предыдущую версию. Для использования выберите текущую.', 'Действительно до', 'Показать сведения о доставке', 'Скрыть сведения',
    'Доставленные коды', 'Код {number}', 'Сведения о доставке', 'Доставленные файлы', 'Ссылка недоступна', 'Сведения о доставке этого товара не записаны.', 'Срок доступа истёк. Обратитесь в службу поддержки по заказу.', 'Доставлена часть количества. За сведениями об остатке обратитесь в поддержку.',
    'Обратиться в поддержку по этому товару', 'Копировать', 'Скопировано', 'Копирование недоступно', 'Показать', 'Скрыть',
    'Ожидает доставки', 'Готовится', 'Доставлено', 'Доставлено частично', 'Срок истёк', 'Возвращено', 'Ожидает оплаты', 'Недоступно', 'Отменено',
    'Первая доставка', 'Сведения о доставке исправлены', 'Предыдущая доставка дополнена', 'Файл заменён', 'Добавлено уточнение', 'Другое исправление', 'Исправление',
  ],
  uk: [
    'Стан доставки за товарами', 'Завантаження стану доставки…', 'Не вдалося завантажити відомості про доставку', 'Повторити', 'Оновити стан доставки', 'Позиція {line} · Кількість {quantity}', 'Вибрана заміна',
    'Історія версій доставки', 'Версія {number}', 'Поточна', 'Ви переглядаєте попередню версію. Для використання виберіть поточну.', 'Дійсно до', 'Показати відомості про доставку', 'Приховати відомості',
    'Доставлені коди', 'Код {number}', 'Відомості про доставку', 'Доставлені файли', 'Посилання недоступне', 'Відомості про доставку цього товару не записано.', 'Термін доступу минув. Зверніться до служби підтримки замовлення.', 'Доставлено частину кількості. Зверніться до підтримки щодо решти.',
    'Звернутися до підтримки щодо цього товару', 'Копіювати', 'Скопійовано', 'Копіювання недоступне', 'Показати', 'Приховати',
    'Очікує доставки', 'Готується', 'Доставлено', 'Доставлено частково', 'Термін минув', 'Повернено', 'Очікує оплати', 'Недоступно', 'Скасовано',
    'Перша доставка', 'Відомості про доставку виправлено', 'Попередню доставку доповнено', 'Файл замінено', 'Додано уточнення', 'Інше виправлення', 'Виправлення',
  ],
  nl: [
    'Leveringsstatus per artikel', 'Leveringsstatus wordt geladen…', 'Leveringsgegevens konden niet worden geladen', 'Opnieuw proberen', 'Levering vernieuwen', 'Regel {line} · Aantal {quantity}', 'Gekozen vervanging',
    'Versiegeschiedenis van levering', 'Versie {number}', 'Huidig', 'Je bekijkt een eerdere versie. Kies de huidige versie om die te gebruiken.', 'Geldig tot', 'Leveringsgegevens tonen', 'Details verbergen',
    'Geleverde codes', 'Code {number}', 'Leveringsinformatie', 'Geleverde bestanden', 'Link niet beschikbaar', 'Voor dit artikel zijn geen leveringsgegevens vastgelegd.', 'De toegang is verlopen. Neem contact op met de ondersteuning voor deze bestelling.', 'Een deel van het aantal is geleverd. Neem contact op met de ondersteuning over de rest.',
    'Contact opnemen over dit artikel', 'Kopiëren', 'Gekopieerd', 'Kopiëren niet beschikbaar', 'Tonen', 'Verbergen',
    'Wacht op levering', 'In voorbereiding', 'Geleverd', 'Gedeeltelijk geleverd', 'Verlopen', 'Geretourneerd', 'Wacht op betaling', 'Niet beschikbaar', 'Geannuleerd',
    'Eerste levering', 'Leveringsinformatie gecorrigeerd', 'Vorige levering aangevuld', 'Bestand vervangen', 'Toelichting toegevoegd', 'Andere correctie', 'Correctie',
  ],
  sv: [
    'Leveransstatus per vara', 'Läser in leveransstatus…', 'Leveransdetaljerna kunde inte läsas in', 'Försök igen', 'Uppdatera leverans', 'Rad {line} · Antal {quantity}', 'Vald ersättningsvara',
    'Leveransens versionshistorik', 'Version {number}', 'Aktuell', 'Du tittar på en tidigare version. Välj den aktuella versionen för att använda den.', 'Giltig till', 'Visa leveransdetaljer', 'Dölj detaljer',
    'Levererade koder', 'Kod {number}', 'Leveransinformation', 'Levererade filer', 'Länken är inte tillgänglig', 'Inga leveransdetaljer har registrerats för den här varan.', 'Åtkomsten har upphört. Kontakta ordersupporten för hjälp.', 'En del av antalet har levererats. Kontakta supporten om resten.',
    'Kontakta supporten om den här varan', 'Kopiera', 'Kopierat', 'Kopiering är inte tillgänglig', 'Visa', 'Dölj',
    'Väntar på leverans', 'Förbereds', 'Levererad', 'Delvis levererad', 'Utgången', 'Returnerad', 'Väntar på betalning', 'Inte tillgänglig', 'Annullerad',
    'Första leveransen', 'Leveransinformationen rättad', 'Tidigare leverans kompletterad', 'Fil ersatt', 'Förtydligande tillagt', 'Annan rättelse', 'Rättelse',
  ],
  pl: [
    'Stan dostawy według produktu', 'Wczytywanie stanu dostawy…', 'Nie udało się wczytać szczegółów dostawy', 'Spróbuj ponownie', 'Odśwież dostawę', 'Pozycja {line} · Ilość {quantity}', 'Wybrany zamiennik',
    'Historia wersji dostawy', 'Wersja {number}', 'Aktualna', 'Wyświetlasz wcześniejszą wersję. Aby skorzystać z dostawy, wybierz aktualną wersję.', 'Ważne do', 'Pokaż szczegóły dostawy', 'Ukryj szczegóły',
    'Dostarczone kody', 'Kod {number}', 'Informacje o dostawie', 'Dostarczone pliki', 'Link jest niedostępny', 'Brak zapisanych szczegółów dostawy tego produktu.', 'Dostęp wygasł. Skontaktuj się z pomocą dotyczącą zamówienia.', 'Dostarczono część zamówionej ilości. O pozostałą część zapytaj pomoc.',
    'Skontaktuj się z pomocą w sprawie produktu', 'Kopiuj', 'Skopiowano', 'Kopiowanie jest niedostępne', 'Pokaż', 'Ukryj',
    'Oczekuje na dostawę', 'W przygotowaniu', 'Dostarczono', 'Dostarczono częściowo', 'Wygasło', 'Zwrócono', 'Oczekuje na płatność', 'Niedostępne', 'Anulowano',
    'Pierwsza dostawa', 'Poprawiono dane dostawy', 'Uzupełniono poprzednią dostawę', 'Wymieniono plik', 'Dodano wyjaśnienie', 'Inna korekta', 'Korekta',
  ],
  hi: [
    'हर आइटम की डिलीवरी की स्थिति', 'डिलीवरी की स्थिति लोड हो रही है…', 'डिलीवरी के विवरण लोड नहीं हो सके', 'फिर से कोशिश करें', 'डिलीवरी की स्थिति अपडेट करें', 'आइटम {line} · मात्रा {quantity}', 'चुना गया विकल्प',
    'डिलीवरी के संस्करणों का इतिहास', 'संस्करण {number}', 'मौजूदा', 'आप पिछला संस्करण देख रहे हैं। इस्तेमाल करने के लिए मौजूदा संस्करण चुनें।', 'मान्य होने की अंतिम तारीख', 'डिलीवरी के विवरण दिखाएँ', 'विवरण छिपाएँ',
    'डिलीवर किए गए कोड', 'कोड {number}', 'डिलीवरी की जानकारी', 'डिलीवर की गई फ़ाइलें', 'लिंक उपलब्ध नहीं है', 'इस आइटम के लिए डिलीवरी के विवरण दर्ज नहीं हैं।', 'पहुँच की अवधि समाप्त हो गई है। मदद के लिए ऑर्डर सहायता से संपर्क करें।', 'मात्रा का कुछ हिस्सा डिलीवर हो गया है। बाकी के बारे में सहायता से संपर्क करें।',
    'इस आइटम के बारे में सहायता से संपर्क करें', 'कॉपी करें', 'कॉपी हो गया', 'कॉपी करना उपलब्ध नहीं है', 'दिखाएँ', 'छिपाएँ',
    'डिलीवरी का इंतज़ार है', 'तैयार हो रहा है', 'डिलीवर हो गया', 'कुछ हिस्सा डिलीवर हो गया', 'अवधि समाप्त', 'वापस किया गया', 'भुगतान का इंतज़ार है', 'उपलब्ध नहीं है', 'रद्द किया गया',
    'पहली डिलीवरी', 'डिलीवरी की जानकारी सुधारी गई', 'पिछली डिलीवरी पूरी की गई', 'फ़ाइल बदली गई', 'स्पष्टीकरण जोड़ा गया', 'अन्य सुधार', 'सुधार',
  ],
  ur: [
    'ہر آئٹم کی فراہمی کی حالت', 'فراہمی کی حالت لوڈ ہو رہی ہے…', 'فراہمی کی تفصیلات لوڈ نہیں ہو سکیں', 'دوبارہ کوشش کریں', 'فراہمی کی حالت تازہ کریں', 'آئٹم {line} · مقدار {quantity}', 'منتخب متبادل',
    'فراہمی کے ورژنز کی تاریخ', 'ورژن {number}', 'موجودہ', 'آپ پچھلا ورژن دیکھ رہے ہیں۔ استعمال کے لیے موجودہ ورژن منتخب کریں۔', 'اس تاریخ تک درست', 'فراہمی کی تفصیلات دکھائیں', 'تفصیلات چھپائیں',
    'فراہم کردہ کوڈز', 'کوڈ {number}', 'فراہمی کی معلومات', 'فراہم کردہ فائلیں', 'لنک دستیاب نہیں', 'اس آئٹم کے لیے فراہمی کی تفصیلات درج نہیں ہیں۔', 'رسائی کی مدت ختم ہو گئی ہے۔ آرڈر کی مدد سے رابطہ کریں۔', 'مقدار کا کچھ حصہ فراہم ہو گیا ہے۔ باقی کے لیے مدد سے رابطہ کریں۔',
    'اس آئٹم کے بارے میں مدد سے رابطہ کریں', 'کاپی کریں', 'کاپی ہو گیا', 'کاپی دستیاب نہیں', 'دکھائیں', 'چھپائیں',
    'فراہمی کا انتظار ہے', 'تیاری جاری ہے', 'فراہم ہو گیا', 'جزوی طور پر فراہم ہوا', 'مدت ختم ہو گئی', 'واپس ہوا', 'ادائیگی کا انتظار ہے', 'دستیاب نہیں', 'منسوخ',
    'پہلی فراہمی', 'فراہمی کی معلومات درست کی گئیں', 'گزشتہ فراہمی مکمل کی گئی', 'فائل تبدیل کی گئی', 'وضاحت شامل کی گئی', 'دیگر درستگی', 'درستگی',
  ],
  bn: [
    'প্রতিটি পণ্যের ডেলিভারির অবস্থা', 'ডেলিভারির অবস্থা লোড হচ্ছে…', 'ডেলিভারির বিবরণ লোড করা যায়নি', 'আবার চেষ্টা করুন', 'ডেলিভারির অবস্থা হালনাগাদ করুন', 'আইটেম {line} · পরিমাণ {quantity}', 'নির্বাচিত বিকল্প',
    'ডেলিভারির সংস্করণের ইতিহাস', 'সংস্করণ {number}', 'বর্তমান', 'আপনি আগের একটি সংস্করণ দেখছেন। ব্যবহার করতে বর্তমান সংস্করণ বেছে নিন।', 'মেয়াদ শেষ হবে', 'ডেলিভারির বিবরণ দেখুন', 'বিবরণ লুকান',
    'সরবরাহ করা কোড', 'কোড {number}', 'ডেলিভারির তথ্য', 'সরবরাহ করা ফাইল', 'লিংক উপলভ্য নয়', 'এই পণ্যের ডেলিভারির বিবরণ লেখা হয়নি।', 'অ্যাক্সেসের মেয়াদ শেষ। সাহায্যের জন্য অর্ডার সহায়তার সঙ্গে যোগাযোগ করুন।', 'কিছু পরিমাণ সরবরাহ করা হয়েছে। বাকিটা সম্পর্কে সহায়তার সঙ্গে যোগাযোগ করুন।',
    'এই পণ্য সম্পর্কে সহায়তার সঙ্গে যোগাযোগ করুন', 'কপি করুন', 'কপি হয়েছে', 'কপি করা যাচ্ছে না', 'দেখুন', 'লুকান',
    'ডেলিভারির অপেক্ষায়', 'প্রস্তুত হচ্ছে', 'ডেলিভারি হয়েছে', 'আংশিক ডেলিভারি হয়েছে', 'মেয়াদ শেষ', 'ফেরত দেওয়া হয়েছে', 'পেমেন্টের অপেক্ষায়', 'উপলভ্য নয়', 'বাতিল',
    'প্রথম ডেলিভারি', 'ডেলিভারির তথ্য সংশোধন করা হয়েছে', 'আগের ডেলিভারি সম্পূর্ণ করা হয়েছে', 'ফাইল বদলানো হয়েছে', 'ব্যাখ্যা যোগ করা হয়েছে', 'অন্য সংশোধন', 'সংশোধন',
  ],
  ja: [
    '商品ごとの配信状況', '配信状況を読み込み中…', '配信詳細を読み込めませんでした', '再試行', '配信状況を更新', '明細 {line} · 数量 {quantity}', '選択した代替品',
    '配信のバージョン履歴', 'バージョン {number}', '現在', '以前のバージョンを表示しています。使用するには現在のバージョンを選択してください。', '有効期限', '配信詳細を表示', '詳細を非表示',
    '配信されたコード', 'コード {number}', '配信情報', '配信されたファイル', 'リンクを利用できません', 'この商品の配信詳細は登録されていません。', 'アクセス期限が切れました。注文サポートへお問い合わせください。', '注文数量の一部を配信しました。残りはサポートへお問い合わせください。',
    'この商品についてサポートに問い合わせる', 'コピー', 'コピーしました', 'コピーできません', '表示', '非表示',
    '配信待ち', '準備中', '配信済み', '一部配信済み', '期限切れ', '返品済み', '支払い待ち', '利用不可', 'キャンセル済み',
    '初回の配信', '配信情報を修正', '前回の配信を補完', 'ファイルを差し替え', '補足説明を追加', 'その他の修正', '修正',
  ],
  ko: [
    '상품별 전달 상태', '전달 상태를 불러오는 중…', '전달 세부 정보를 불러오지 못했습니다', '다시 시도', '전달 상태 새로고침', '항목 {line} · 수량 {quantity}', '선택한 대체 상품',
    '전달 버전 기록', '버전 {number}', '현재', '이전 버전을 보고 있습니다. 이용하려면 현재 버전을 선택하세요.', '유효 기한', '전달 세부 정보 보기', '세부 정보 숨기기',
    '전달된 코드', '코드 {number}', '전달 정보', '전달된 파일', '링크를 사용할 수 없습니다', '이 상품의 전달 세부 정보가 기록되지 않았습니다.', '이용 기간이 만료되었습니다. 주문 지원팀에 문의하세요.', '주문 수량 일부를 전달했습니다. 나머지는 지원팀에 문의하세요.',
    '이 상품에 대해 지원팀에 문의', '복사', '복사됨', '복사할 수 없습니다', '보기', '숨기기',
    '전달 대기 중', '준비 중', '전달 완료', '일부 전달 완료', '만료됨', '반품됨', '결제 대기 중', '이용 불가', '취소됨',
    '첫 전달', '전달 정보 수정', '이전 전달 내용 보완', '파일 교체', '추가 설명', '기타 수정', '수정',
  ],
  'zh-cn': [
    '各商品的交付状态', '正在加载交付状态…', '无法加载交付详情', '重试', '刷新交付状态', '第 {line} 项 · 数量 {quantity}', '已选择的替代商品',
    '交付版本记录', '版本 {number}', '当前', '您正在查看旧版本。请选择当前版本使用。', '有效期至', '显示交付详情', '隐藏详情',
    '已交付的代码', '代码 {number}', '交付信息', '已交付的文件', '链接不可用', '此商品没有已记录的交付详情。', '访问权限已过期。请联系订单客服寻求帮助。', '订单中的部分数量已交付。请向客服咨询其余商品。',
    '就此商品联系客服', '复制', '已复制', '无法复制', '显示', '隐藏',
    '等待交付', '准备中', '已交付', '部分交付', '已过期', '已退回', '等待付款', '不可用', '已取消',
    '首次交付', '已更正交付信息', '已补齐上次交付内容', '已替换文件', '已添加说明', '其他更正', '更正',
  ],
  'zh-tw': [
    '各商品的交付狀態', '正在載入交付狀態…', '無法載入交付詳細資料', '重試', '重新整理交付狀態', '第 {line} 項 · 數量 {quantity}', '已選取的替代商品',
    '交付版本記錄', '版本 {number}', '目前', '您正在檢視先前的版本。請選取目前的版本使用。', '有效期限至', '顯示交付詳細資料', '隱藏詳細資料',
    '已交付的代碼', '代碼 {number}', '交付資訊', '已交付的檔案', '連結無法使用', '此商品未記錄交付詳細資料。', '存取權限已到期。請聯絡訂單客服以取得協助。', '部分數量已交付。請向客服詢問其餘商品。',
    '就此商品聯絡客服', '複製', '已複製', '無法複製', '顯示', '隱藏',
    '等待交付', '準備中', '已交付', '部分交付', '已到期', '已退回', '等待付款', '無法使用', '已取消',
    '首次交付', '已更正交付資訊', '已補齊上次交付內容', '已替換檔案', '已新增說明', '其他更正', '更正',
  ],
  az: [
    'Məhsul üzrə çatdırılma vəziyyəti', 'Çatdırılma vəziyyəti yüklənir…', 'Çatdırılma təfərrüatları yüklənmədi', 'Yenidən cəhd edin', 'Çatdırılmanı yeniləyin', 'Sətir {line} · Say {quantity}', 'Seçilmiş əvəzləyici',
    'Çatdırılma versiyalarının tarixçəsi', 'Versiya {number}', 'Cari', 'Əvvəlki versiyaya baxırsınız. İstifadə üçün cari versiyanı seçin.', 'Etibarlılıq tarixi', 'Çatdırılma təfərrüatlarını göstərin', 'Təfərrüatları gizləyin',
    'Çatdırılan kodlar', 'Kod {number}', 'Çatdırılma məlumatları', 'Çatdırılan fayllar', 'Keçid əlçatan deyil', 'Bu məhsul üçün çatdırılma təfərrüatları qeydə alınmayıb.', 'Giriş müddəti bitib. Kömək üçün sifariş dəstəyinə müraciət edin.', 'Sifariş sayının bir hissəsi çatdırılıb. Qalanı üçün dəstəyə müraciət edin.',
    'Bu məhsulla bağlı dəstəyə müraciət edin', 'Kopyalayın', 'Kopyalandı', 'Kopyalama əlçatan deyil', 'Göstərin', 'Gizləyin',
    'Çatdırılma gözlənilir', 'Hazırlanır', 'Çatdırılıb', 'Qismən çatdırılıb', 'Müddəti bitib', 'Qaytarılıb', 'Ödəniş gözlənilir', 'Əlçatan deyil', 'Ləğv edilib',
    'İlk çatdırılma', 'Çatdırılma məlumatları düzəldildi', 'Əvvəlki çatdırılma tamamlandı', 'Fayl əvəzləndi', 'İzah əlavə olundu', 'Digər düzəliş', 'Düzəliş',
  ],
  id: [
    'Status pengiriman per produk', 'Memuat status pengiriman…', 'Detail pengiriman tidak dapat dimuat', 'Coba lagi', 'Muat ulang status pengiriman', 'Baris {line} · Jumlah {quantity}', 'Pengganti yang dipilih',
    'Riwayat versi pengiriman', 'Versi {number}', 'Saat ini', 'Anda sedang melihat versi sebelumnya. Pilih versi saat ini untuk menggunakannya.', 'Berlaku hingga', 'Tampilkan detail pengiriman', 'Sembunyikan detail',
    'Kode yang dikirim', 'Kode {number}', 'Informasi pengiriman', 'Berkas yang dikirim', 'Tautan tidak tersedia', 'Tidak ada detail pengiriman yang tercatat untuk produk ini.', 'Akses telah kedaluwarsa. Hubungi dukungan pesanan untuk mendapatkan bantuan.', 'Sebagian jumlah pesanan telah dikirim. Hubungi dukungan untuk menanyakan sisanya.',
    'Hubungi dukungan terkait produk ini', 'Salin', 'Disalin', 'Tidak dapat menyalin', 'Tampilkan', 'Sembunyikan',
    'Menunggu pengiriman', 'Sedang disiapkan', 'Sudah dikirim', 'Dikirim sebagian', 'Kedaluwarsa', 'Dikembalikan', 'Menunggu pembayaran', 'Tidak tersedia', 'Dibatalkan',
    'Pengiriman pertama', 'Informasi pengiriman diperbaiki', 'Pengiriman sebelumnya dilengkapi', 'Berkas diganti', 'Penjelasan ditambahkan', 'Perbaikan lainnya', 'Perbaikan',
  ],
  he: [
    'סטטוס מסירה לפי פריט', 'סטטוס המסירה בטעינה…', 'לא ניתן לטעון את פרטי המסירה', 'ניסיון נוסף', 'רענון המסירה', 'שורה {line} · כמות {quantity}', 'הפריט החלופי שנבחר',
    'היסטוריית גרסאות המסירה', 'גרסה {number}', 'נוכחית', 'מוצגת גרסה קודמת. לשימוש יש לבחור בגרסה הנוכחית.', 'בתוקף עד', 'הצגת פרטי המסירה', 'הסתרת פרטים',
    'קודים שנמסרו', 'קוד {number}', 'מידע על המסירה', 'קבצים שנמסרו', 'הקישור לא זמין', 'לא נרשמו פרטי מסירה לפריט זה.', 'תוקף הגישה פג. יש לפנות לתמיכה של ההזמנה לעזרה.', 'חלק מהכמות נמסר. יש לפנות לתמיכה לגבי היתרה.',
    'פנייה לתמיכה לגבי פריט זה', 'העתקה', 'הועתק', 'לא ניתן להעתיק', 'הצגה', 'הסתרה',
    'בהמתנה למסירה', 'בהכנה', 'נמסר', 'נמסר חלקית', 'פג תוקף', 'הוחזר', 'בהמתנה לתשלום', 'לא זמין', 'בוטל',
    'מסירה ראשונה', 'פרטי המסירה תוקנו', 'המסירה הקודמת הושלמה', 'הקובץ הוחלף', 'נוספה הבהרה', 'תיקון אחר', 'תיקון',
  ],
  ckb: [
    'دۆخی گەیاندنی هەر کاڵایەک', 'دۆخی گەیاندن بار دەکرێت…', 'وردەکارییەکانی گەیاندن بار نەکران', 'دووبارە هەوڵ بدەوە', 'دۆخی گەیاندن نوێ بکەرەوە', 'ڕیز {line} · ژمارە {quantity}', 'جێگرەوەی هەڵبژێردراو',
    'مێژووی وەشانەکانی گەیاندن', 'وەشانی {number}', 'ئێستا', 'وەشانێکی پێشوو دەبینیت. بۆ بەکارهێنان وەشانی ئێستا هەڵبژێرە.', 'بەسەرناچێت تا', 'وردەکارییەکانی گەیاندن پیشان بدە', 'وردەکارییەکان بشارەوە',
    'کۆدە گەیێندراوەکان', 'کۆدی {number}', 'زانیاریی گەیاندن', 'فایلە گەیێندراوەکان', 'بەستەر بەردەست نییە', 'وردەکاریی گەیاندن بۆ ئەم کاڵایە تۆمار نەکراوە.', 'ماوەی دەستگەیشتن بەسەرچووە. پەیوەندی بە پشتیوانی داواکارییەکەوە بکە.', 'بەشێک لە ژمارەی داواکراو گەیێندراوە. بۆ بەشەکەی تر پەیوەندی بە پشتیوانییەوە بکە.',
    'بۆ ئەم کاڵایە پەیوەندی بە پشتیوانییەوە بکە', 'کۆپی بکە', 'کۆپی کرا', 'کۆپی کردن بەردەست نییە', 'پیشان بدە', 'بشارەوە',
    'چاوەڕوانی گەیاندن', 'لە ئامادەکردندایە', 'گەیێندرا', 'بەشێکی گەیێندرا', 'ماوەکەی بەسەرچوو', 'گەڕێندرایەوە', 'چاوەڕوانی پارەدان', 'بەردەست نییە', 'هەڵوەشێندرایەوە',
    'یەکەم گەیاندن', 'زانیاریی گەیاندن ڕاست کرایەوە', 'گەیاندنی پێشوو تەواو کرا', 'فایل گۆڕدرا', 'ڕوونکردنەوە زیاد کرا', 'ڕاستکردنەوەی تر', 'ڕاستکردنەوە',
  ],
  ps: [
    'د هر توکي د سپارلو حالت', 'د سپارلو حالت پورته کېږي…', 'د سپارلو جزیات پورته نه شول', 'بیا هڅه وکړئ', 'د سپارلو حالت تازه کړئ', 'کرښه {line} · شمېر {quantity}', 'ټاکل شوی بدیل',
    'د سپارلو د نسخو تاریخچه', 'نسخه {number}', 'اوسنۍ', 'تاسو پخوانۍ نسخه ګورئ. د کارولو لپاره اوسنۍ نسخه وټاکئ.', 'اعتبار تر', 'د سپارلو جزیات وښایئ', 'جزیات پټ کړئ',
    'سپارل شوي کوډونه', 'کوډ {number}', 'د سپارلو معلومات', 'سپارل شوي فایلونه', 'لینک نشته', 'د دې توکي د سپارلو جزیات نه دي ثبت شوي.', 'د لاسرسي موده پای ته رسېدلې. له فرمایشي ملاتړ سره اړیکه ونیسئ.', 'د فرمایش یو څه شمېر سپارل شوی. د پاتې توکو په اړه له ملاتړ سره اړیکه ونیسئ.',
    'د دې توکي په اړه له ملاتړ سره اړیکه ونیسئ', 'کاپي کړئ', 'کاپي شو', 'کاپي کول نشته', 'وښایئ', 'پټ کړئ',
    'د سپارلو په تمه', 'د چمتو کولو په حال کې', 'وسپارل شو', 'یوه برخه سپارل شوې', 'موده پای ته رسېدلې', 'بېرته ورکړل شوی', 'د تادیې په تمه', 'شتون نه لري', 'لغوه شوی',
    'لومړی سپارل', 'د سپارلو معلومات سم شول', 'پخوانی سپارل بشپړ شول', 'فایل بدل شو', 'وضاحت ورزیات شو', 'بل سمون', 'سمون',
  ],
}

export type OrderLineDeliveryCopy = Copy & { download: string; versionReasons: Record<string, string> }

export function orderLineDeliveryCopy(locale: 'fa' | TranslationLocale = 'fa'): OrderLineDeliveryCopy {
  const copy = Object.fromEntries(keys.map((key, index) => [key, rows[locale][index]])) as Copy
  const reasons = Object.keys(DELIVERY_CORRECTION_REASONS) as (keyof typeof DELIVERY_CORRECTION_REASONS)[]
  const versionReasons = Object.fromEntries(reasons.map(key => [DELIVERY_CORRECTION_REASONS[key], copy[key]]))
  versionReasons[FIRST_DELIVERY] = copy.firstDelivery
  return { ...copy, download: productDownloadCopy(locale).download, versionReasons }
}
