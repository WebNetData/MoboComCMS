import type { TranslationLocale } from '@/i18n/publication-languages'

const fields = [
  'Preorder', 'Estimated ready by', 'Account ownership and terms of use', 'Account type',
  'Simultaneous user limit', 'Device limit', 'Change email', 'Change password', 'Transfer account',
  'Dedicated', 'Shared', 'Allowed', 'Restricted', 'Activation guide', 'Region', 'Plan', 'General guide',
] as const
type Values<Keys extends readonly string[]> = { [Index in keyof Keys]: string }

const copy: Record<Exclude<TranslationLocale, 'en'>, Values<typeof fields>> = {
  ar: ['طلب مسبق', 'الجاهزية المتوقعة بحلول', 'ملكية الحساب وشروط الاستخدام', 'نوع الحساب', 'حد المستخدمين المتزامنين', 'حد الأجهزة',
    'تغيير البريد الإلكتروني', 'تغيير كلمة المرور', 'نقل الحساب', 'مخصص', 'مشترك', 'مسموح', 'غير مسموح', 'دليل التفعيل', 'المنطقة', 'الباقة', 'دليل عام'],
  az: ['Öncədən sifariş', 'Təxmini hazırlıq tarixi', 'Hesabın sahibliyi və istifadə şərtləri', 'Hesab növü', 'Eyni vaxtda istifadəçi limiti', 'Cihaz limiti',
    'E-poçtu dəyişmə', 'Şifrəni dəyişmə', 'Hesabı ötürmə', 'Fərdi', 'Paylaşılan', 'İcazəlidir', 'Məhduddur', 'Aktivləşdirmə təlimatı', 'Region', 'Plan', 'Ümumi təlimat'],
  bn: ['আগাম অর্ডার', 'প্রস্তুতির আনুমানিক তারিখ', 'অ্যাকাউন্টের মালিকানা ও ব্যবহারের শর্ত', 'অ্যাকাউন্টের ধরন', 'একসঙ্গে ব্যবহারকারীর সীমা', 'ডিভাইসের সীমা',
    'ইমেইল পরিবর্তন', 'পাসওয়ার্ড পরিবর্তন', 'অ্যাকাউন্ট হস্তান্তর', 'ব্যক্তিগত', 'শেয়ার করা', 'অনুমোদিত', 'সীমাবদ্ধ', 'অ্যাক্টিভেশন নির্দেশিকা', 'অঞ্চল', 'প্ল্যান', 'সাধারণ নির্দেশিকা'],
  ckb: ['پێش‌داواکاری', 'بەرواری خەمڵێنراوی ئامادەبوون', 'خاوەندارێتی هەژمار و مەرجەکانی بەکارهێنان', 'جۆری هەژمار', 'سنووری بەکارهێنەری هاوکات', 'سنووری ئامێر',
    'گۆڕینی ئیمەیڵ', 'گۆڕینی وشەی نهێنی', 'گواستنەوەی هەژمار', 'تایبەتی', 'هاوبەش', 'ڕێگەپێدراو', 'سنووردار', 'ڕێنمای چالاککردن', 'ناوچە', 'پلان', 'ڕێنمای گشتی'],
  de: ['Vorbestellung', 'Voraussichtlich bereit bis', 'Kontoinhaberschaft und Nutzungsbedingungen', 'Kontotyp', 'Limit gleichzeitiger Nutzer', 'Gerätelimit',
    'E-Mail-Adresse ändern', 'Passwort ändern', 'Konto übertragen', 'Exklusiv', 'Geteilt', 'Erlaubt', 'Eingeschränkt', 'Anleitung zur Aktivierung', 'Region', 'Tarif', 'Allgemeine Anleitung'],
  es: ['Reserva anticipada', 'Fecha estimada de preparación', 'Titularidad y condiciones de uso de la cuenta', 'Tipo de cuenta', 'Límite de usuarios simultáneos', 'Límite de dispositivos',
    'Cambiar correo', 'Cambiar contraseña', 'Transferir cuenta', 'Exclusiva', 'Compartida', 'Permitido', 'Restringido', 'Guía de activación', 'Región', 'Plan', 'Guía general'],
  fr: ['Précommande', 'Date estimée de disponibilité', 'Propriété et conditions d’utilisation du compte', 'Type de compte', 'Limite d’utilisateurs simultanés', 'Limite d’appareils',
    'Modifier l’adresse e-mail', 'Modifier le mot de passe', 'Transférer le compte', 'Dédié', 'Partagé', 'Autorisé', 'Restreint', 'Guide d’activation', 'Région', 'Offre', 'Guide général'],
  he: ['הזמנה מוקדמת', 'מועד מוכנות משוער', 'בעלות על החשבון ותנאי שימוש', 'סוג חשבון', 'מגבלת משתמשים בו־זמנית', 'מגבלת מכשירים',
    'שינוי דוא״ל', 'שינוי סיסמה', 'העברת חשבון', 'ייעודי', 'משותף', 'מותר', 'מוגבל', 'מדריך הפעלה', 'אזור', 'מסלול', 'מדריך כללי'],
  hi: ['अग्रिम ऑर्डर', 'तैयार होने की अनुमानित तारीख', 'खाते का स्वामित्व और उपयोग की शर्तें', 'खाते का प्रकार', 'एक साथ उपयोगकर्ताओं की सीमा', 'डिवाइस की सीमा',
    'ईमेल बदलना', 'पासवर्ड बदलना', 'खाता हस्तांतरित करना', 'समर्पित', 'साझा', 'अनुमत', 'प्रतिबंधित', 'सक्रियण गाइड', 'क्षेत्र', 'प्लान', 'सामान्य गाइड'],
  id: ['Prapesan', 'Perkiraan siap pada', 'Kepemilikan dan ketentuan penggunaan akun', 'Jenis akun', 'Batas pengguna bersamaan', 'Batas perangkat',
    'Ubah email', 'Ubah kata sandi', 'Alihkan akun', 'Khusus', 'Bersama', 'Diizinkan', 'Dibatasi', 'Panduan aktivasi', 'Wilayah', 'Paket', 'Panduan umum'],
  it: ['Preordine', 'Disponibilità stimata entro', 'Titolarità e condizioni d’uso dell’account', 'Tipo di account', 'Limite di utenti simultanei', 'Limite di dispositivi',
    'Cambiare indirizzo email', 'Cambiare password', 'Trasferire l’account', 'Dedicato', 'Condiviso', 'Consentito', 'Limitato', 'Guida all’attivazione', 'Regione', 'Piano', 'Guida generale'],
  ja: ['予約注文', '準備完了予定日', 'アカウントの所有権と利用条件', 'アカウントの種類', '同時利用者数の上限', '端末数の上限',
    'メールアドレスの変更', 'パスワードの変更', 'アカウントの譲渡', '専用', '共有', '可', '制限あり', '有効化ガイド', '地域', 'プラン', '一般ガイド'],
  ko: ['예약 주문', '준비 완료 예정일', '계정 소유권 및 이용 조건', '계정 유형', '동시 사용자 제한', '기기 수 제한',
    '이메일 변경', '비밀번호 변경', '계정 양도', '전용', '공유', '허용', '제한', '활성화 안내', '지역', '요금제', '일반 안내'],
  nl: ['Voorbestelling', 'Naar verwachting gereed op', 'Accounteigendom en gebruiksvoorwaarden', 'Accounttype', 'Limiet voor gelijktijdige gebruikers', 'Apparaatlimiet',
    'E-mailadres wijzigen', 'Wachtwoord wijzigen', 'Account overdragen', 'Exclusief', 'Gedeeld', 'Toegestaan', 'Beperkt', 'Activeringshandleiding', 'Regio', 'Abonnement', 'Algemene handleiding'],
  pl: ['Zamówienie przedpremierowe', 'Szacowana data gotowości', 'Własność konta i warunki korzystania', 'Typ konta', 'Limit równoczesnych użytkowników', 'Limit urządzeń',
    'Zmiana adresu e-mail', 'Zmiana hasła', 'Przekazanie konta', 'Dedykowane', 'Współdzielone', 'Dozwolone', 'Ograniczone', 'Instrukcja aktywacji', 'Region', 'Plan', 'Instrukcja ogólna'],
  ps: ['مخکېنی فرمایش', 'د چمتو کېدو اټکلي نېټه', 'د حساب مالکیت او د کارونې شرطونه', 'د حساب ډول', 'د هممهالو کاروونکو حد', 'د وسایلو حد',
    'د برېښنالیک بدلول', 'د پټنوم بدلول', 'د حساب لېږد', 'ځانګړی', 'ګډ', 'اجازه لري', 'محدود', 'د فعالولو لارښود', 'سیمه', 'پلان', 'عمومي لارښود'],
  pt: ['Pré-encomenda', 'Data estimada de disponibilidade', 'Titularidade da conta e condições de utilização', 'Tipo de conta', 'Limite de utilizadores em simultâneo', 'Limite de dispositivos',
    'Alterar e-mail', 'Alterar palavra-passe', 'Transferir conta', 'Dedicada', 'Partilhada', 'Permitido', 'Restrito', 'Guia de ativação', 'Região', 'Plano', 'Guia geral'],
  ru: ['Предзаказ', 'Ожидаемая дата готовности', 'Владение аккаунтом и условия использования', 'Тип аккаунта', 'Лимит одновременных пользователей', 'Лимит устройств',
    'Смена электронной почты', 'Смена пароля', 'Передача аккаунта', 'Выделенный', 'Общий', 'Разрешено', 'Ограничено', 'Руководство по активации', 'Регион', 'Тариф', 'Общее руководство'],
  sv: ['Förbeställning', 'Beräknas vara klar', 'Kontoägande och användarvillkor', 'Kontotyp', 'Gräns för samtidiga användare', 'Enhetsgräns',
    'Ändra e-postadress', 'Ändra lösenord', 'Överföra konto', 'Dedikerat', 'Delat', 'Tillåtet', 'Begränsat', 'Aktiveringsguide', 'Region', 'Plan', 'Allmän guide'],
  tr: ['Ön sipariş', 'Tahmini hazırlanma tarihi', 'Hesap sahipliği ve kullanım koşulları', 'Hesap türü', 'Eşzamanlı kullanıcı sınırı', 'Cihaz sınırı',
    'E-postayı değiştirme', 'Şifreyi değiştirme', 'Hesabı devretme', 'Özel', 'Paylaşımlı', 'İzinli', 'Sınırlı', 'Etkinleştirme kılavuzu', 'Bölge', 'Paket', 'Genel kılavuz'],
  uk: ['Передзамовлення', 'Очікувана дата готовності', 'Право власності на обліковий запис та умови використання', 'Тип облікового запису', 'Ліміт одночасних користувачів', 'Ліміт пристроїв',
    'Зміна електронної пошти', 'Зміна пароля', 'Передача облікового запису', 'Виділений', 'Спільний', 'Дозволено', 'Обмежено', 'Посібник з активації', 'Регіон', 'Тариф', 'Загальний посібник'],
  ur: ['پیشگی آرڈر', 'تیار ہونے کی متوقع تاریخ', 'اکاؤنٹ کی ملکیت اور استعمال کی شرائط', 'اکاؤنٹ کی قسم', 'ایک وقت میں صارفین کی حد', 'آلات کی حد',
    'ای میل تبدیل کرنا', 'پاس ورڈ تبدیل کرنا', 'اکاؤنٹ منتقل کرنا', 'مختص', 'مشترکہ', 'اجازت ہے', 'محدود', 'فعالسازی کی رہنمائی', 'علاقہ', 'پلان', 'عمومی رہنمائی'],
  'zh-cn': ['预订', '预计备妥日期', '账户所有权与使用条款', '账户类型', '同时使用人数上限', '设备数量上限',
    '更改电子邮箱', '更改密码', '转让账户', '专用', '共享', '允许', '受限', '激活指南', '地区', '套餐', '通用指南'],
  'zh-tw': ['預購', '預計備妥日期', '帳戶所有權與使用條款', '帳戶類型', '同時使用人數上限', '裝置數量上限',
    '變更電子郵件', '變更密碼', '轉讓帳戶', '專用', '共用', '允許', '受限', '啟用指南', '地區', '方案', '通用指南'],
}

export function checkoutPurchaseCopy(locale: Exclude<TranslationLocale, 'en'>) {
  return Object.fromEntries(fields.map((key, index) => [key, copy[locale][index]]))
}
