import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'

export const cloudResultNotice = {
  kind: 'HOSTING',
  title: 'عملیات سرویس ابری تکمیل شد',
  pathPattern: '^/cloud/dashboard/(services/[1-9][0-9]{0,9}|domains)$',
  bodies: [
    'نتیجهٔ قطعی سامانه دریافت و وضعیت سرویس شما به‌روز شد.',
    'تصویر بازیابی سرویس ساخته شد.',
    'پشتیبان‌گیری خودکار سرویس فعال شد.',
    'طرح ارتقایافته روی سرویس اعمال شد.',
    'بازیابی سرویس تأیید شد. برای دسترسی، اعتبار ورود را بررسی یا بازنشانی کنید.',
  ],
} as const

type CloudCopy = readonly [title: string, result: string, snapshot: string, backup: string, upgrade: string, restore: string]
type AdditionalLanguage = Exclude<TranslationLocale, 'en'>

const copies: Record<AdditionalLanguage, CloudCopy> = {
  ar: ['اكتملت عملية الخدمة السحابية', 'أكد المزود العملية وتم تحديث حالة خدمتك.', 'تم إنشاء صورة استعادة لخدمتك.', 'تم تفعيل النسخ الاحتياطي التلقائي للخدمة.', 'تم تطبيق الخطة المطوّرة على الخدمة.', 'تم تأكيد استعادة الخدمة. تحقق من بيانات تسجيل الدخول أو أعد تعيينها للوصول.'],
  tr: ['Bulut hizmeti işlemi tamamlandı', 'Sağlayıcı işlemi doğruladı ve hizmet durumu güncellendi.', 'Hizmetiniz için bir kurtarma görüntüsü oluşturuldu.', 'Hizmet için otomatik yedekleme etkinleştirildi.', 'Yükseltilmiş plan hizmete uygulandı.', 'Hizmetin geri yüklenmesi doğrulandı. Erişim için oturum açma bilgilerinizi kontrol edin veya sıfırlayın.'],
  de: ['Cloud-Dienstvorgang abgeschlossen', 'Der Anbieter hat den Vorgang bestätigt und der Dienststatus wurde aktualisiert.', 'Ein Wiederherstellungsabbild für Ihren Dienst wurde erstellt.', 'Automatische Sicherungen für den Dienst wurden aktiviert.', 'Der erweiterte Tarif wurde auf den Dienst angewendet.', 'Die Wiederherstellung des Dienstes wurde bestätigt. Prüfen oder erneuern Sie Ihre Anmeldedaten für den Zugriff.'],
  fr: ['Opération du service cloud terminée', 'Le fournisseur a confirmé l’opération et le statut du service a été mis à jour.', 'Une image de récupération a été créée pour votre service.', 'Les sauvegardes automatiques du service sont activées.', 'La formule supérieure a été appliquée au service.', 'La restauration du service est confirmée. Vérifiez ou réinitialisez vos identifiants pour y accéder.'],
  es: ['Operación del servicio en la nube completada', 'El proveedor confirmó la operación y el estado del servicio se actualizó.', 'Se creó una imagen de recuperación del servicio.', 'Se activaron las copias de seguridad automáticas del servicio.', 'Se aplicó el plan mejorado al servicio.', 'Se confirmó la restauración del servicio. Comprueba o restablece tus credenciales para acceder.'],
  it: ['Operazione del servizio cloud completata', 'Il fornitore ha confermato l’operazione e lo stato del servizio è aggiornato.', 'È stata creata un’immagine di ripristino del servizio.', 'I backup automatici del servizio sono stati attivati.', 'Il piano aggiornato è stato applicato al servizio.', 'Il ripristino del servizio è stato confermato. Verifica o reimposta le credenziali di accesso.'],
  pt: ['Operação do serviço em nuvem concluída', 'O provedor confirmou a operação e o status do serviço foi atualizado.', 'Uma imagem de recuperação do serviço foi criada.', 'Os backups automáticos do serviço foram ativados.', 'O plano atualizado foi aplicado ao serviço.', 'A restauração do serviço foi confirmada. Verifique ou redefina suas credenciais de acesso.'],
  ru: ['Операция облачного сервиса завершена', 'Провайдер подтвердил операцию, статус сервиса обновлён.', 'Создан образ восстановления сервиса.', 'Включено автоматическое резервное копирование сервиса.', 'К сервису применён обновлённый тариф.', 'Восстановление сервиса подтверждено. Проверьте или сбросьте данные для входа.'],
  uk: ['Операцію хмарного сервісу завершено', 'Провайдер підтвердив операцію, стан сервісу оновлено.', 'Створено образ відновлення сервісу.', 'Увімкнено автоматичне резервне копіювання сервісу.', 'До сервісу застосовано оновлений тариф.', 'Відновлення сервісу підтверджено. Перевірте або скиньте дані для входу.'],
  nl: ['Cloudservicebewerking voltooid', 'De provider heeft de bewerking bevestigd en de servicestatus is bijgewerkt.', 'Er is een herstelimage voor je service gemaakt.', 'Automatische back-ups van de service zijn ingeschakeld.', 'Het uitgebreidere abonnement is toegepast op de service.', 'Het herstel van de service is bevestigd. Controleer of herstel je inloggegevens voor toegang.'],
  sv: ['Åtgärden för molntjänsten är slutförd', 'Leverantören har bekräftat åtgärden och tjänstens status har uppdaterats.', 'En återställningsavbild har skapats för tjänsten.', 'Automatisk säkerhetskopiering av tjänsten har aktiverats.', 'Det uppgraderade abonnemanget har tillämpats på tjänsten.', 'Återställningen av tjänsten har bekräftats. Kontrollera eller återställ dina inloggningsuppgifter för åtkomst.'],
  pl: ['Operacja usługi chmurowej zakończona', 'Dostawca potwierdził operację, a stan usługi został zaktualizowany.', 'Utworzono obraz odzyskiwania usługi.', 'Włączono automatyczne kopie zapasowe usługi.', 'Zastosowano rozszerzony plan usługi.', 'Potwierdzono przywrócenie usługi. Sprawdź lub zresetuj dane logowania, aby uzyskać dostęp.'],
  hi: ['क्लाउड सेवा का कार्य पूरा हुआ', 'प्रदाता ने कार्य की पुष्टि की और सेवा की स्थिति अपडेट हो गई।', 'सेवा की रिकवरी इमेज बनाई गई।', 'सेवा का स्वचालित बैकअप चालू कर दिया गया।', 'अपग्रेड किया गया प्लान सेवा पर लागू हो गया।', 'सेवा की बहाली की पुष्टि हो गई। पहुँच के लिए अपने लॉगिन विवरण जाँचें या रीसेट करें।'],
  ur: ['کلاؤڈ سروس کی کارروائی مکمل ہو گئی', 'فراہم کنندہ نے کارروائی کی تصدیق کی اور سروس کی حالت تازہ کر دی گئی۔', 'سروس کے لیے بحالی کی امیج بنائی گئی۔', 'سروس کا خودکار بیک اپ فعال کر دیا گیا۔', 'اپ گریڈ شدہ پلان سروس پر لاگو ہو گیا۔', 'سروس کی بحالی کی تصدیق ہو گئی۔ رسائی کے لیے لاگ ان کی اسناد چیک کریں یا ری سیٹ کریں۔'],
  bn: ['ক্লাউড পরিষেবার কার্যক্রম সম্পন্ন হয়েছে', 'প্রদানকারী কার্যক্রমটি নিশ্চিত করেছে এবং পরিষেবার অবস্থা হালনাগাদ হয়েছে।', 'পরিষেবার জন্য একটি পুনরুদ্ধার ইমেজ তৈরি হয়েছে।', 'পরিষেবার স্বয়ংক্রিয় ব্যাকআপ চালু হয়েছে।', 'উন্নীত প্ল্যানটি পরিষেবায় প্রয়োগ করা হয়েছে।', 'পরিষেবার পুনরুদ্ধার নিশ্চিত হয়েছে। প্রবেশের জন্য লগইন তথ্য যাচাই বা রিসেট করুন।'],
  ja: ['クラウドサービスの操作が完了しました', 'プロバイダーが操作を確認し、サービスの状態が更新されました。', 'サービスの復旧イメージが作成されました。', 'サービスの自動バックアップが有効になりました。', 'アップグレードされたプランがサービスに適用されました。', 'サービスの復元が確認されました。アクセスするにはログイン情報を確認するかリセットしてください。'],
  ko: ['클라우드 서비스 작업이 완료되었습니다', '제공업체가 작업을 확인했으며 서비스 상태가 업데이트되었습니다.', '서비스 복구 이미지가 생성되었습니다.', '서비스의 자동 백업이 활성화되었습니다.', '업그레이드된 요금제가 서비스에 적용되었습니다.', '서비스 복원이 확인되었습니다. 접속하려면 로그인 정보를 확인하거나 재설정하세요.'],
  'zh-cn': ['云服务操作已完成', '服务提供商已确认操作，服务状态已更新。', '已为服务创建恢复镜像。', '已启用服务的自动备份。', '升级后的套餐已应用于服务。', '服务恢复已确认。请检查或重置登录凭据以访问服务。'],
  'zh-tw': ['雲端服務操作已完成', '服務供應商已確認操作，服務狀態已更新。', '已為服務建立復原映像。', '已啟用服務的自動備份。', '升級後的方案已套用至服務。', '服務復原已確認。請檢查或重設登入憑證以存取服務。'],
  az: ['Bulud xidməti əməliyyatı tamamlandı', 'Təchizatçı əməliyyatı təsdiqlədi və xidmətin vəziyyəti yeniləndi.', 'Xidmət üçün bərpa təsviri yaradıldı.', 'Xidmətin avtomatik ehtiyat nüsxəsi aktivləşdirildi.', 'Təkmilləşdirilmiş plan xidmətə tətbiq edildi.', 'Xidmətin bərpası təsdiqləndi. Giriş üçün məlumatlarınızı yoxlayın və ya sıfırlayın.'],
  id: ['Operasi layanan cloud selesai', 'Penyedia mengonfirmasi operasi dan status layanan telah diperbarui.', 'Citra pemulihan untuk layanan Anda telah dibuat.', 'Pencadangan otomatis layanan telah diaktifkan.', 'Paket yang ditingkatkan telah diterapkan pada layanan.', 'Pemulihan layanan telah dikonfirmasi. Periksa atau atur ulang kredensial masuk untuk mengakses layanan.'],
  he: ['פעולת שירות הענן הושלמה', 'הספק אישר את הפעולה ומצב השירות עודכן.', 'נוצרה תמונת שחזור עבור השירות.', 'הגיבוי האוטומטי של השירות הופעל.', 'התוכנית המשודרגת הוחלה על השירות.', 'שחזור השירות אושר. יש לבדוק או לאפס את פרטי הכניסה כדי לגשת לשירות.'],
  ckb: ['کرداری خزمەتگوزاری هەوری تەواو بوو', 'دابینکەر کردارەکەی پشتڕاست کردەوە و دۆخی خزمەتگوزاری نوێ کرایەوە.', 'وێنەیەکی گەڕاندنەوە بۆ خزمەتگوزارییەکە دروست کرا.', 'پاشەکەوتی خۆکار بۆ خزمەتگوزاری چالاک کرا.', 'پلانی بەرزکراوە لەسەر خزمەتگوزاری جێبەجێ کرا.', 'گەڕاندنەوەی خزمەتگوزاری پشتڕاست کرایەوە. بۆ دەستگەیشتن، زانیاری چوونەژوورەوە بپشکنە یان نوێی بکەوە.'],
  ps: ['د کلاوډ خدمت عملیات بشپړ شول', 'چمتو کوونکي عملیات تایید کړل او د خدمت حالت تازه شو.', 'د خدمت لپاره د بېرته راګرځولو انځور جوړ شو.', 'د خدمت اتومات بیک اپ فعال شو.', 'لوړه شوې طرحه پر خدمت پلي شوه.', 'د خدمت بېرته راګرځول تایید شول. د لاسرسي لپاره د ننوتلو معلومات وګورئ یا له سره تنظیم کړئ.'],
}

const servicePath = new RegExp(cloudResultNotice.pathPattern)

/** Match only fixed provider-result copy. Other Hosting notices keep their original text. */
export function cloudNoticeCopy(notice: { kind: string; href: string; titleFa: string; bodyFa: string }, locale: AdditionalLanguage) {
  if (notice.kind !== cloudResultNotice.kind || notice.titleFa !== cloudResultNotice.title ||
    servicePath.exec(notice.href)?.[0] !== notice.href) return undefined
  const index = cloudResultNotice.bodies.findIndex(body => body === notice.bodyFa)
  if (index < 0) return undefined
  const copy = copies[locale]
  return { title: copy[0], body: copy[index + 1], lang: languageTag(locale) }
}
