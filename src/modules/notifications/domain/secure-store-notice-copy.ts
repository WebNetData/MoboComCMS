import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'

type Message = readonly [title: string, body: string]
type SecureOrderCopy = readonly [ready: Message, request: Message, answer: Message, submitted: Message, correction: Message]

const translations: Record<TranslationLocale, SecureOrderCopy> = {
  en: [
    ['A buyer is available to respond', 'Open the order conversation to see the current status.'],
    ['The specialist needs information for your order', 'Open your order to provide the requested information securely.'],
    ['The customer responded to your secure request', 'Open the assigned order to use the response.'],
    ['A requested document is ready for review', 'Open the secure requests section of the order.'],
    ['The specialist requested a corrected document', 'See the reason in the secure requests section of your order.'],
  ],
  ar: [
    ['المشتري مستعد للرد', 'افتح محادثة الطلب لمعرفة الحالة الحالية.'],
    ['يحتاج المختص إلى معلومات لمواصلة معالجة طلبك', 'افتح طلبك لتقديم المعلومات المطلوبة بأمان.'],
    ['رد العميل على طلبك الآمن', 'افتح الطلب المسند إليك للاطلاع على الرد.'],
    ['المستند المطلوب جاهز للمراجعة', 'افتح قسم الطلبات الآمنة في الطلب.'],
    ['طلب المختص نسخة مصححة من المستند', 'اطلع على السبب في قسم الطلبات الآمنة في طلبك.'],
  ],
  tr: [
    ['Alıcı yanıt vermeye hazır', 'Güncel durumu görmek için sipariş görüşmesini açın.'],
    ['Uzmanın siparişiniz için bilgiye ihtiyacı var', 'İstenen bilgileri güvenli şekilde vermek için siparişinizi açın.'],
    ['Müşteri güvenli talebinize yanıt verdi', 'Yanıtı görmek için size atanan siparişi açın.'],
    ['İstenen belge incelemeye hazır', 'Siparişin güvenli talepler bölümünü açın.'],
    ['Uzman düzeltilmiş bir belge istedi', 'Nedenini siparişinizin güvenli talepler bölümünden öğrenin.'],
  ],
  de: [
    ['Ein Käufer ist bereit zu antworten', 'Öffnen Sie das Gespräch zur Bestellung, um den aktuellen Stand zu sehen.'],
    ['Die Fachkraft benötigt Angaben zu Ihrer Bestellung', 'Öffnen Sie Ihre Bestellung, um die benötigten Angaben sicher zu übermitteln.'],
    ['Der Kunde hat auf Ihre sichere Anfrage geantwortet', 'Öffnen Sie die zugewiesene Bestellung, um die Antwort zu lesen.'],
    ['Das angeforderte Dokument kann geprüft werden', 'Öffnen Sie den Bereich für sichere Anfragen in der Bestellung.'],
    ['Die Fachkraft hat um ein korrigiertes Dokument gebeten', 'Den Grund finden Sie bei den sicheren Anfragen in Ihrer Bestellung.'],
  ],
  fr: [
    ['Un acheteur peut répondre', 'Ouvrez la conversation de la commande pour voir son état actuel.'],
    ['Le spécialiste a besoin de renseignements pour votre commande', 'Ouvrez votre commande pour transmettre les renseignements demandés de manière sécurisée.'],
    ['Le client a répondu à votre demande sécurisée', 'Ouvrez la commande qui vous est attribuée pour consulter la réponse.'],
    ['Un document demandé est prêt à être examiné', 'Ouvrez la section des demandes sécurisées de la commande.'],
    ['Le spécialiste a demandé un document corrigé', 'Consultez le motif dans la section des demandes sécurisées de votre commande.'],
  ],
  es: [
    ['Un comprador está disponible para responder', 'Abre la conversación del pedido para consultar su estado actual.'],
    ['El especialista necesita información para tu pedido', 'Abre tu pedido para proporcionar la información solicitada de forma segura.'],
    ['El cliente respondió a tu solicitud segura', 'Abre el pedido asignado para consultar la respuesta.'],
    ['Un documento solicitado está listo para revisión', 'Abre la sección de solicitudes seguras del pedido.'],
    ['El especialista solicitó un documento corregido', 'Consulta el motivo en la sección de solicitudes seguras de tu pedido.'],
  ],
  it: [
    ['Un acquirente è disponibile a rispondere', 'Apri la conversazione dell’ordine per vedere lo stato attuale.'],
    ['Lo specialista ha bisogno di informazioni per il tuo ordine', 'Apri il tuo ordine per fornire i dati richiesti in modo sicuro.'],
    ['Il cliente ha risposto alla tua richiesta sicura', 'Apri l’ordine assegnato per consultare la risposta.'],
    ['Un documento richiesto è pronto per la verifica', 'Apri la sezione delle richieste sicure dell’ordine.'],
    ['Lo specialista ha richiesto un documento corretto', 'Consulta il motivo nella sezione delle richieste sicure del tuo ordine.'],
  ],
  pt: [
    ['Um comprador está disponível para responder', 'Abra a conversa da encomenda para consultar o estado atual.'],
    ['O especialista precisa de informações sobre a sua encomenda', 'Abra a encomenda para fornecer os dados pedidos de forma segura.'],
    ['O cliente respondeu ao seu pedido seguro', 'Abra a encomenda que lhe foi atribuída para consultar a resposta.'],
    ['Um documento solicitado está pronto para análise', 'Abra a secção de pedidos seguros da encomenda.'],
    ['O especialista solicitou um documento corrigido', 'Consulte o motivo na secção de pedidos seguros da sua encomenda.'],
  ],
  ru: [
    ['Покупатель готов ответить', 'Откройте переписку по заказу, чтобы проверить текущий статус.'],
    ['Специалисту нужны сведения по вашему заказу', 'Откройте заказ, чтобы безопасно передать запрошенные сведения.'],
    ['Клиент ответил на ваш защищённый запрос', 'Откройте назначенный вам заказ, чтобы прочитать ответ.'],
    ['Запрошенный документ готов к проверке', 'Откройте раздел защищённых запросов в заказе.'],
    ['Специалист запросил исправленный документ', 'Причину можно узнать в разделе защищённых запросов вашего заказа.'],
  ],
  uk: [
    ['Покупець готовий відповісти', 'Відкрийте розмову щодо замовлення, щоб переглянути поточний стан.'],
    ['Фахівцеві потрібні відомості про ваше замовлення', 'Відкрийте замовлення, щоб безпечно надати запитані відомості.'],
    ['Клієнт відповів на ваш захищений запит', 'Відкрийте призначене вам замовлення, щоб прочитати відповідь.'],
    ['Запитаний документ готовий до перевірки', 'Відкрийте розділ захищених запитів у замовленні.'],
    ['Фахівець попросив виправлений документ', 'Причину можна знайти в розділі захищених запитів вашого замовлення.'],
  ],
  nl: [
    ['Een koper kan reageren', 'Open het bestelgesprek om de huidige status te bekijken.'],
    ['De specialist heeft gegevens nodig voor je bestelling', 'Open je bestelling om de gevraagde gegevens veilig door te geven.'],
    ['De klant heeft op je beveiligde verzoek gereageerd', 'Open de toegewezen bestelling om de reactie te bekijken.'],
    ['Een opgevraagd document is klaar voor beoordeling', 'Open de beveiligde verzoeken van de bestelling.'],
    ['De specialist heeft om een verbeterd document gevraagd', 'Bekijk de reden bij de beveiligde verzoeken van je bestelling.'],
  ],
  sv: [
    ['En köpare är tillgänglig för att svara', 'Öppna beställningens konversation för att se aktuell status.'],
    ['Specialisten behöver uppgifter för din beställning', 'Öppna din beställning för att lämna de begärda uppgifterna på ett säkert sätt.'],
    ['Kunden har svarat på din säkra begäran', 'Öppna den tilldelade beställningen för att läsa svaret.'],
    ['Ett begärt dokument är klart för granskning', 'Öppna avsnittet för säkra förfrågningar i beställningen.'],
    ['Specialisten har begärt ett korrigerat dokument', 'Se anledningen i avsnittet för säkra förfrågningar i din beställning.'],
  ],
  pl: [
    ['Kupujący jest gotowy odpowiedzieć', 'Otwórz rozmowę dotyczącą zamówienia, aby sprawdzić aktualny stan.'],
    ['Specjalista potrzebuje informacji do Twojego zamówienia', 'Otwórz zamówienie, aby bezpiecznie przekazać potrzebne dane.'],
    ['Klient odpowiedział na Twoją bezpieczną prośbę', 'Otwórz przypisane zamówienie, aby przeczytać odpowiedź.'],
    ['Zamówiony dokument jest gotowy do sprawdzenia', 'Otwórz sekcję bezpiecznych próśb w zamówieniu.'],
    ['Specjalista poprosił o poprawiony dokument', 'Powód znajdziesz w sekcji bezpiecznych próśb w swoim zamówieniu.'],
  ],
  hi: [
    ['खरीदार जवाब देने के लिए उपलब्ध है', 'मौजूदा स्थिति देखने के लिए ऑर्डर की बातचीत खोलें।'],
    ['विशेषज्ञ को आपके ऑर्डर के लिए जानकारी चाहिए', 'माँगी गई जानकारी सुरक्षित तरीके से देने के लिए अपना ऑर्डर खोलें।'],
    ['ग्राहक ने आपके सुरक्षित अनुरोध का जवाब दिया', 'जवाब देखने के लिए आपको सौंपा गया ऑर्डर खोलें।'],
    ['माँगा गया दस्तावेज़ समीक्षा के लिए तैयार है', 'ऑर्डर में सुरक्षित अनुरोधों वाला भाग खोलें।'],
    ['विशेषज्ञ ने सुधारा हुआ दस्तावेज़ माँगा है', 'कारण अपने ऑर्डर के सुरक्षित अनुरोधों वाले भाग में देखें।'],
  ],
  ur: [
    ['خریدار جواب دینے کے لیے دستیاب ہے', 'موجودہ صورتِ حال دیکھنے کے لیے آرڈر کی گفتگو کھولیں۔'],
    ['ماہر کو آپ کے آرڈر کے لیے معلومات درکار ہیں', 'مطلوبہ معلومات محفوظ طریقے سے دینے کے لیے اپنا آرڈر کھولیں۔'],
    ['صارف نے آپ کی محفوظ درخواست کا جواب دے دیا', 'جواب دیکھنے کے لیے اپنے سپرد کیا گیا آرڈر کھولیں۔'],
    ['درخواست کردہ دستاویز جائزے کے لیے تیار ہے', 'آرڈر میں محفوظ درخواستوں کا حصہ کھولیں۔'],
    ['ماہر نے درست شدہ دستاویز مانگی ہے', 'وجہ اپنے آرڈر میں محفوظ درخواستوں کے حصے میں دیکھیں۔'],
  ],
  bn: [
    ['একজন ক্রেতা উত্তর দিতে প্রস্তুত', 'বর্তমান অবস্থা দেখতে অর্ডারের কথোপকথন খুলুন।'],
    ['বিশেষজ্ঞের আপনার অর্ডার সম্পর্কে তথ্য দরকার', 'নিরাপদে চাওয়া তথ্য দিতে আপনার অর্ডারটি খুলুন।'],
    ['গ্রাহক আপনার সুরক্ষিত অনুরোধের উত্তর দিয়েছেন', 'উত্তর দেখতে আপনাকে দেওয়া অর্ডারটি খুলুন।'],
    ['চাওয়া নথিটি পর্যালোচনার জন্য প্রস্তুত', 'অর্ডারের সুরক্ষিত অনুরোধের অংশটি খুলুন।'],
    ['বিশেষজ্ঞ একটি সংশোধিত নথি চেয়েছেন', 'কারণটি আপনার অর্ডারের সুরক্ষিত অনুরোধের অংশে দেখুন।'],
  ],
  ja: [
    ['購入者が返信できる状態です', '現在の状況は注文のやり取りで確認できます。'],
    ['注文の処理に必要な情報を担当者から求められています', '注文詳細を開き、求められている情報を安全に送信してください。'],
    ['お客様が安全な情報リクエストに回答しました', '担当している注文を開いて回答を確認してください。'],
    ['確認が必要な書類が提出されました', '注文の安全な情報リクエスト欄を開いてください。'],
    ['担当者が書類の修正を求めています', '注文の安全な情報リクエスト欄で理由を確認できます。'],
  ],
  ko: [
    ['구매자가 답변할 수 있습니다', '주문 대화를 열어 현재 상태를 확인하세요.'],
    ['담당자가 주문 처리에 필요한 정보를 요청했습니다', '주문을 열어 요청받은 정보를 안전하게 제출하세요.'],
    ['고객이 보안 요청에 답변했습니다', '할당된 주문을 열어 답변을 확인하세요.'],
    ['요청한 문서를 검토할 수 있습니다', '주문의 보안 요청 항목을 열어 주세요.'],
    ['담당자가 수정된 문서를 요청했습니다', '주문의 보안 요청 항목에서 이유를 확인하세요.'],
  ],
  'zh-cn': [
    ['买家可以回复了', '打开订单对话查看当前状态。'],
    ['专员需要您提供订单相关信息', '请打开订单，安全地提交所需信息。'],
    ['客户已回复您的安全请求', '打开分配给您的订单查看回复。'],
    ['所请求的文件已提交，可供审核', '请打开订单的安全请求部分。'],
    ['专员要求提供更正后的文件', '请在订单的安全请求部分查看原因。'],
  ],
  'zh-tw': [
    ['買家可以回覆了', '開啟訂單對話以查看目前狀態。'],
    ['專員需要您提供訂單相關資訊', '請開啟訂單，安全地提交所需資訊。'],
    ['客戶已回覆您的安全請求', '開啟分配給您的訂單以查看回覆。'],
    ['所要求的文件已提交，可供審查', '請開啟訂單的安全請求區段。'],
    ['專員要求提供更正後的文件', '請在訂單的安全請求區段查看原因。'],
  ],
  az: [
    ['Alıcı cavab verməyə hazırdır', 'Cari vəziyyəti görmək üçün sifariş söhbətini açın.'],
    ['Mütəxəssisə sifarişiniz üçün məlumat lazımdır', 'Tələb olunan məlumatı təhlükəsiz təqdim etmək üçün sifarişinizi açın.'],
    ['Müştəri təhlükəsiz sorğunuza cavab verdi', 'Cavabı görmək üçün sizə həvalə edilmiş sifarişi açın.'],
    ['Tələb olunan sənəd yoxlamaya hazırdır', 'Sifarişdə təhlükəsiz sorğular bölməsini açın.'],
    ['Mütəxəssis düzəldilmiş sənəd istəyib', 'Səbəbə sifarişinizin təhlükəsiz sorğular bölməsində baxın.'],
  ],
  id: [
    ['Pembeli siap membalas', 'Buka percakapan pesanan untuk melihat status terkini.'],
    ['Petugas membutuhkan informasi untuk pesanan Anda', 'Buka pesanan untuk memberikan informasi yang diminta dengan aman.'],
    ['Pelanggan telah membalas permintaan aman Anda', 'Buka pesanan yang ditugaskan kepada Anda untuk melihat balasannya.'],
    ['Dokumen yang diminta siap ditinjau', 'Buka bagian permintaan aman pada pesanan.'],
    ['Petugas meminta dokumen yang telah diperbaiki', 'Lihat alasannya di bagian permintaan aman pada pesanan Anda.'],
  ],
  he: [
    ['קונה זמין להשיב', 'אפשר לפתוח את השיחה על ההזמנה כדי לראות את המצב הנוכחי.'],
    ['למומחה דרוש מידע כדי לטפל בהזמנה שלך', 'יש לפתוח את ההזמנה כדי למסור את המידע המבוקש בצורה מאובטחת.'],
    ['הלקוח השיב לבקשה המאובטחת שלך', 'יש לפתוח את ההזמנה שהוקצתה לך כדי לראות את התשובה.'],
    ['המסמך המבוקש מוכן לבדיקה', 'יש לפתוח את אזור הבקשות המאובטחות בהזמנה.'],
    ['המומחה ביקש מסמך מתוקן', 'אפשר לראות את הסיבה באזור הבקשות המאובטחות בהזמנה שלך.'],
  ],
  ckb: [
    ['کڕیار ئامادەیە وەڵام بداتەوە', 'بۆ بینینی دۆخی ئێستا، گفتوگۆی داواکارییەکە بکەرەوە.'],
    ['پسپۆڕ پێویستی بە زانیارییە بۆ داواکارییەکەت', 'داواکارییەکەت بکەرەوە بۆ ئەوەی زانیاریی داواکراو بە شێوەیەکی پارێزراو بنێریت.'],
    ['کڕیار وەڵامی داوای پارێزراوەکەت داوەتەوە', 'داواکاریی سپێردراو بە تۆ بکەرەوە بۆ بینینی وەڵامەکە.'],
    ['بەڵگەنامەی داواکراو بۆ پێداچوونەوە ئامادەیە', 'بەشی داوا پارێزراوەکانی داواکارییەکە بکەرەوە.'],
    ['پسپۆڕ بەڵگەنامەیەکی ڕاستکراوەی داوا کردووە', 'هۆکارەکە لە بەشی داوا پارێزراوەکانی داواکارییەکەت ببینە.'],
  ],
  ps: [
    ['پېرودونکی ځواب ورکولو ته چمتو دی', 'د اوسني حالت لیدلو لپاره د فرمایش خبرې پرانیزئ.'],
    ['متخصص ستاسو د فرمایش لپاره معلوماتو ته اړتیا لري', 'د غوښتل شويو معلوماتو د خوندي ورکولو لپاره خپل فرمایش پرانیزئ.'],
    ['پېرودونکي ستاسو خوندي غوښتنې ته ځواب ورکړی', 'د ځواب لیدلو لپاره درسپارل شوی فرمایش پرانیزئ.'],
    ['غوښتل شوی سند کتنې ته چمتو دی', 'د فرمایش د خوندي غوښتنو برخه پرانیزئ.'],
    ['متخصص د سم شوي سند غوښتنه کړې', 'لامل د خپل فرمایش د خوندي غوښتنو په برخه کې وګورئ.'],
  ],
}

const id = '[1-9][0-9]{0,9}'
const uuid = '[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}'
const customerOrder = '^/dashboard/orders/' + id + '$'
const staffOrder = '^/admin/store/orders/' + id + '$'
const fixed = (text: string) => '^' + text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'

export const secureStoreNoticeTemplates = [
  { index: 0, kind: 'STORE_INPUT_READY', key: '^store:input-ready:' + uuid + '$', path: staffOrder,
    title: fixed('خریدار آمادهٔ پاسخ است'), body: fixed('برای دیدن وضعیت فعلی، گفت‌وگوی سفارش را باز کنید.') },
  { index: 1, kind: 'STORE_ACTION_REQUIRED', key: '^store-secure(?:-document)?:' + id + ':request$', path: customerOrder,
    title: fixed('کارشناس برای ادامهٔ سفارش به پاسخ شما نیاز دارد'), body: fixed('برای ثبت امن پاسخ، جزئیات سفارش را باز کنید.') },
  { index: 2, kind: 'STORE_CUSTOMER_REPLY', key: '^store-secure:' + id + ':answer$', path: staffOrder,
    title: fixed('مشتری به درخواست امن شما پاسخ داد'), body: fixed('برای دریافت پاسخ امن، سفارش واگذارشده را باز کنید.') },
  { index: 3, kind: 'STORE_CUSTOMER_REPLY', key: '^store-secure-document:' + id + ':submitted$', path: staffOrder,
    title: fixed('مدرک درخواستی سفارش آمادهٔ بررسی است'), body: fixed('بخش درخواست امن سفارش را باز کنید.') },
  { index: 4, kind: 'STORE_ACTION_REQUIRED', key: '^store-secure-document:' + id + ':correction$', path: customerOrder,
    title: fixed('کارشناس نسخهٔ اصلاح‌شدهٔ مدرک را درخواست کرد'), body: fixed('دلیل اصلاح را در بخش درخواست امن سفارش ببینید.') },
] as const

const patterns = secureStoreNoticeTemplates.map(template => ({
  ...template,
  key: new RegExp(template.key), path: new RegExp(template.path),
  title: new RegExp(template.title), body: new RegExp(template.body),
}))

function whole(pattern: RegExp, value: string) {
  return pattern.exec(value)?.[0] === value
}

export function secureStoreNoticeCopy(
  notice: { kind: string; dedupeKey?: string; titleFa: string; bodyFa: string; href: string },
  locale: TranslationLocale,
) {
  const key = notice.dedupeKey
  if (!key) return undefined
  const template = patterns.find(candidate => notice.kind === candidate.kind && whole(candidate.key, key)
    && whole(candidate.path, notice.href) && whole(candidate.title, notice.titleFa) && whole(candidate.body, notice.bodyFa))
  if (!template) return undefined
  const [title, body] = translations[locale][template.index]
  const lang = languageTag(locale)
  return { title, body, lang, bodyLang: lang }
}
