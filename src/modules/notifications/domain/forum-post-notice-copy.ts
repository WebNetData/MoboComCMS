import { languageTag } from '@/i18n/language-direction'
import type { TranslationLocale } from '@/i18n/publication-languages'

const id = '([1-9][0-9]{0,9})'
const recipient = '[1-9][0-9]{0,9}'
const actor = '(@[a-zA-Z0-9_.-]+)'
const topic = '(.+)'
const postPath = `^/forum/t/${id}\\?post=${id}$`
const topicPath = `^/forum/t/${id}$`
const groupPath = '^/forum/g/[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$'
const conversationPath = `^/forum/messages/${id}$`
const profilePath = '^/u/[a-zA-Z0-9_]{1,20}$'
const badgePath = '^/u/[a-zA-Z0-9_]{1,20}\\?tab=forum&f=badges$'
const trustBody = { prefix: 'به سطح اعتماد ', suffix: ' رسیدید و امکانات بیشتری در تالار دارید.' }
export const forumPostNotice = {
  trustBody,
  templates: [
    { kind: 'FORUM_REPLY', key: `^forum:${id}:${id}:reply$`, path: postPath, binding: 'post', title: `^${actor} به پیام شما پاسخ داد$` },
    { kind: 'FORUM_MENTION', key: `^forum:${id}:${id}:mention:${recipient}$`, path: postPath, binding: 'post', title: `^${actor} از شما نام برد$` },
    { kind: 'FORUM_POSTED', key: `^forum:${id}:${id}:watch:${recipient}$`, path: postPath, binding: 'post', title: `^پاسخ تازه در «${topic}»$` },
    { kind: 'FORUM_NEW_TOPIC', key: `^forum:${id}:new:${recipient}$`, path: postPath, binding: 'post', title: `^موضوع تازه: «${topic}»$` },
    // These keys identify the post itself. Only the moved notice identifies its destination topic.
    { kind: 'FORUM_REACTION', key: `^forum:react:${id}:${recipient}$`, path: postPath, binding: 'shape', title: `^${actor} به پیام شما واکنش نشان داد$` },
    { kind: 'FORUM_SOLVED', key: `^forum:solved:${id}$`, path: postPath, binding: 'shape', title: '^پاسخ شما به‌عنوان راه‌حل انتخاب شد ✅$' },
    { kind: 'FORUM_APPROVED', key: `^forum:approved:${id}$`, path: postPath, binding: 'shape', title: '^پیام شما تأیید و منتشر شد$' },
    { kind: 'FORUM_MOVED', key: `^forum:moved:${id}:${recipient}:[1-9][0-9]{0,15}$`, path: topicPath, binding: 'moved', title: '^پیام شما به موضوع دیگری منتقل شد$' },
    { kind: 'FORUM_REJECTED', key: `^forum:rejected:${id}$`, path: '^/forum$', binding: 'shape', title: '^پیام شما در تالار تأیید نشد$' },
    { kind: 'FORUM_HIDDEN', key: `^forum:hidden:${id}$`, path: topicPath, binding: 'shape', title: '^پیام شما با گزارش کاربران پنهان شد$' },
    { kind: 'FORUM_GROUP', key: `^forum:group:${id}:request:${recipient}$`, path: groupPath, binding: 'shape', title: `^درخواست عضویت در «${topic}»$` },
    { kind: 'FORUM_GROUP', key: `^forum:group:${id}:added:${recipient}$`, path: groupPath, binding: 'shape', title: `^به گروه «${topic}» اضافه شدید(?: (.*))?$` },
    { kind: 'FORUM_GROUP', key: `^forum:group:${id}:accepted:${recipient}$`, path: groupPath, binding: 'shape', title: `^عضویت شما در «${topic}» پذیرفته شد$` },
    { kind: 'FORUM_MESSAGE', key: `^forum:pm:${id}:1:${recipient}$`, path: conversationPath, binding: 'conversation', title: `^${actor} به شما پیام خصوصی داد$` },
    { kind: 'FORUM_MESSAGE', key: `^forum:pm:${id}:(?:[2-9]|[1-9][0-9]{1,9}):${recipient}$`, path: conversationPath, binding: 'conversation', title: `^پیام تازه از ${actor}$` },
    { kind: 'FORUM_MESSAGE', key: `^forum:pm:${id}:invite:${recipient}$`, path: conversationPath, binding: 'conversation', title: '^به یک گفت‌وگوی خصوصی دعوت شدید$' },
    { kind: 'FORUM_TRUST', key: `^trust:${id}:([1-4])$`, path: profilePath, binding: 'trust', title: '^سطح اعتماد شما بالا رفت$' },
    { kind: 'FORUM_BADGE', key: `^badge:${id}:${recipient}$`, path: badgePath, binding: 'shape', title: `^نشان «${topic}» را گرفتید(?: (.*))?$` },
  ],
} as const

type ForumLocale = Exclude<TranslationLocale, 'en'>
type DiscussionTitles = readonly [reply: string, mention: string, watched: string, topic: string]
const titles: Record<ForumLocale, DiscussionTitles> = {
  ar: ['ردّ {name} على مشاركتك', 'ذكرك {name}', 'ردّ جديد في «{name}»', 'موضوع جديد: «{name}»'],
  tr: ['{name} gönderinizi yanıtladı', '{name} sizden bahsetti', '“{name}” konusunda yeni yanıt', 'Yeni konu: “{name}”'],
  de: ['{name} hat auf deinen Beitrag geantwortet', '{name} hat dich erwähnt', 'Neue Antwort in „{name}“', 'Neues Thema: „{name}“'],
  fr: ['{name} a répondu à votre message', '{name} vous a mentionné', 'Nouvelle réponse dans « {name} »', 'Nouveau sujet : « {name} »'],
  es: ['{name} respondió a tu mensaje', '{name} te mencionó', 'Nueva respuesta en «{name}»', 'Nuevo tema: «{name}»'],
  it: ['{name} ha risposto al tuo messaggio', '{name} ti ha menzionato', 'Nuova risposta in «{name}»', 'Nuova discussione: «{name}»'],
  pt: ['{name} respondeu à sua mensagem', '{name} mencionou você', 'Nova resposta em «{name}»', 'Novo tópico: «{name}»'],
  ru: ['{name} ответил на ваше сообщение', '{name} упомянул вас', 'Новый ответ в теме «{name}»', 'Новая тема: «{name}»'],
  uk: ['{name} відповів на ваше повідомлення', '{name} згадав вас', 'Нова відповідь у темі «{name}»', 'Нова тема: «{name}»'],
  nl: ['{name} heeft op je bericht gereageerd', '{name} heeft je genoemd', 'Nieuw antwoord in ‘{name}’', 'Nieuw onderwerp: ‘{name}’'],
  sv: ['{name} svarade på ditt inlägg', '{name} nämnde dig', 'Nytt svar i ”{name}”', 'Nytt ämne: ”{name}”'],
  pl: ['{name} odpowiedział na Twój wpis', '{name} wspomniał o Tobie', 'Nowa odpowiedź w wątku „{name}”', 'Nowy wątek: „{name}”'],
  hi: ['{name} ने आपकी पोस्ट का जवाब दिया', '{name} ने आपका ज़िक्र किया', '“{name}” में नया जवाब', 'नया विषय: “{name}”'],
  ur: ['{name} نے آپ کی پوسٹ کا جواب دیا', '{name} نے آپ کا ذکر کیا', '”{name}“ میں نیا جواب', 'نیا موضوع: ”{name}“'],
  bn: ['{name} আপনার পোস্টের উত্তর দিয়েছেন', '{name} আপনাকে উল্লেখ করেছেন', '“{name}”-এ নতুন উত্তর', 'নতুন বিষয়: “{name}”'],
  ja: ['{name} があなたの投稿に返信しました', '{name} があなたにメンションしました', '「{name}」に新しい返信', '新しいトピック：「{name}」'],
  ko: ['{name} 님이 회원님의 게시물에 답글을 남겼습니다', '{name} 님이 회원님을 언급했습니다', '‘{name}’에 새 답글이 있습니다', '새 주제: ‘{name}’'],
  'zh-cn': ['{name} 回复了你的帖子', '{name} 提到了你', '“{name}”有新回复', '新主题：“{name}”'],
  'zh-tw': ['{name} 回覆了你的貼文', '{name} 提到了你', '「{name}」有新回覆', '新主題：「{name}」'],
  az: ['{name} paylaşımınıza cavab verdi', '{name} sizi qeyd etdi', '“{name}” mövzusunda yeni cavab', 'Yeni mövzu: “{name}”'],
  id: ['{name} membalas kiriman Anda', '{name} menyebut Anda', 'Balasan baru di “{name}”', 'Topik baru: “{name}”'],
  he: ['{name} הגיב לפוסט שלך', '{name} הזכיר אותך', 'תגובה חדשה ב־״{name}״', 'נושא חדש: ״{name}״'],
  ckb: ['{name} وەڵامی پۆستەکەی دایتەوە', '{name} ناوی تۆی هێنا', 'وەڵامی نوێ لە «{name}»', 'بابەتی نوێ: «{name}»'],
  ps: ['{name} ستاسې پوسټ ته ځواب درکړ', '{name} ستاسې نوم یاد کړ', 'په «{name}» کې نوی ځواب', 'نوې موضوع: «{name}»'],
}

type ModerationTitles = readonly [reaction: string, solved: string, approved: string, moved: string, rejected: string, hidden: string]
const moderationTitles: Record<ForumLocale, ModerationTitles> = {
  ar: ['تفاعل {name} مع مشاركتك', 'تم اختيار ردّك كحلّ ✅', 'تمت الموافقة على مشاركتك ونشرها', 'نُقلت مشاركتك إلى موضوع آخر', 'لم تتم الموافقة على مشاركتك في المنتدى', 'أُخفيت مشاركتك بعد بلاغات الأعضاء'],
  tr: ['{name} gönderinize tepki verdi', 'Yanıtınız çözüm olarak işaretlendi ✅', 'Gönderiniz onaylandı ve yayımlandı', 'Gönderiniz başka bir konuya taşındı', 'Forum gönderiniz onaylanmadı', 'Üye bildirimlerinden sonra gönderiniz gizlendi'],
  de: ['{name} hat auf deinen Beitrag reagiert', 'Deine Antwort wurde als Lösung markiert ✅', 'Dein Beitrag wurde genehmigt und veröffentlicht', 'Dein Beitrag wurde in ein anderes Thema verschoben', 'Dein Forenbeitrag wurde abgelehnt', 'Dein Beitrag wurde nach Meldungen ausgeblendet'],
  fr: ['{name} a réagi à votre message', 'Votre réponse a été retenue comme solution ✅', 'Votre message a été approuvé et publié', 'Votre message a été déplacé vers un autre sujet', 'Votre message sur le forum n’a pas été approuvé', 'Votre message a été masqué à la suite de signalements'],
  es: ['{name} reaccionó a tu mensaje', 'Tu respuesta se marcó como solución ✅', 'Tu mensaje fue aprobado y publicado', 'Tu mensaje se movió a otro tema', 'Tu mensaje en el foro no fue aprobado', 'Tu mensaje se ocultó tras varios reportes'],
  it: ['{name} ha reagito al tuo messaggio', 'La tua risposta è stata contrassegnata come soluzione ✅', 'Il tuo messaggio è stato approvato e pubblicato', 'Il tuo messaggio è stato spostato in un’altra discussione', 'Il tuo messaggio sul forum non è stato approvato', 'Il tuo messaggio è stato nascosto dopo le segnalazioni'],
  pt: ['{name} reagiu à sua mensagem', 'Sua resposta foi marcada como solução ✅', 'Sua mensagem foi aprovada e publicada', 'Sua mensagem foi movida para outro tópico', 'Sua mensagem no fórum não foi aprovada', 'Sua mensagem foi ocultada após denúncias'],
  ru: ['{name} отреагировал на ваше сообщение', 'Ваш ответ отмечен как решение ✅', 'Ваше сообщение одобрено и опубликовано', 'Ваше сообщение перенесено в другую тему', 'Ваше сообщение на форуме не одобрено', 'Ваше сообщение скрыто после жалоб участников'],
  uk: ['{name} відреагував на ваше повідомлення', 'Вашу відповідь позначено як розв’язання ✅', 'Ваше повідомлення схвалено й опубліковано', 'Ваше повідомлення перенесено до іншої теми', 'Ваше повідомлення на форумі не схвалено', 'Ваше повідомлення приховано після скарг учасників'],
  nl: ['{name} heeft op je bericht gereageerd', 'Je antwoord is gemarkeerd als oplossing ✅', 'Je bericht is goedgekeurd en gepubliceerd', 'Je bericht is verplaatst naar een ander onderwerp', 'Je forumbericht is niet goedgekeurd', 'Je bericht is na meldingen verborgen'],
  sv: ['{name} reagerade på ditt inlägg', 'Ditt svar markerades som lösning ✅', 'Ditt inlägg godkändes och publicerades', 'Ditt inlägg flyttades till ett annat ämne', 'Ditt foruminlägg godkändes inte', 'Ditt inlägg doldes efter anmälningar'],
  pl: ['{name} zareagował na Twój wpis', 'Twoją odpowiedź oznaczono jako rozwiązanie ✅', 'Twój wpis został zatwierdzony i opublikowany', 'Twój wpis przeniesiono do innego wątku', 'Twój wpis na forum nie został zatwierdzony', 'Twój wpis ukryto po zgłoszeniach'],
  hi: ['{name} ने आपकी पोस्ट पर प्रतिक्रिया दी', 'आपके जवाब को समाधान चुना गया ✅', 'आपकी पोस्ट स्वीकृत और प्रकाशित हुई', 'आपकी पोस्ट दूसरे विषय में भेजी गई', 'आपकी फ़ोरम पोस्ट स्वीकृत नहीं हुई', 'सदस्यों की शिकायतों के बाद आपकी पोस्ट छिपा दी गई'],
  ur: ['{name} نے آپ کی پوسٹ پر ردعمل دیا', 'آپ کے جواب کو حل کے طور پر چنا گیا ✅', 'آپ کی پوسٹ منظور اور شائع ہوئی', 'آپ کی پوسٹ دوسرے موضوع میں منتقل ہوئی', 'آپ کی فورم پوسٹ منظور نہیں ہوئی', 'ارکان کی شکایات کے بعد آپ کی پوسٹ چھپا دی گئی'],
  bn: ['{name} আপনার পোস্টে প্রতিক্রিয়া দিয়েছেন', 'আপনার উত্তরটি সমাধান হিসেবে চিহ্নিত হয়েছে ✅', 'আপনার পোস্ট অনুমোদিত ও প্রকাশিত হয়েছে', 'আপনার পোস্ট অন্য বিষয়ে সরানো হয়েছে', 'আপনার ফোরাম পোস্ট অনুমোদিত হয়নি', 'সদস্যদের অভিযোগের পর আপনার পোস্ট লুকানো হয়েছে'],
  ja: ['{name} があなたの投稿にリアクションしました', 'あなたの返信が解決策に選ばれました ✅', 'あなたの投稿が承認され、公開されました', 'あなたの投稿が別のトピックに移動されました', 'あなたのフォーラム投稿は承認されませんでした', 'メンバーからの報告を受けて投稿が非表示になりました'],
  ko: ['{name} 님이 회원님의 게시물에 반응을 남겼습니다', '회원님의 답글이 해결책으로 채택되었습니다 ✅', '회원님의 게시물이 승인되어 공개되었습니다', '회원님의 게시물이 다른 주제로 이동되었습니다', '회원님의 포럼 게시물이 승인되지 않았습니다', '회원 신고로 게시물이 숨겨졌습니다'],
  'zh-cn': ['{name} 对你的帖子作出了回应', '你的回复被选为解决方案 ✅', '你的帖子已获批准并发布', '你的帖子已移至另一个主题', '你的论坛帖子未获批准', '你的帖子因成员举报而被隐藏'],
  'zh-tw': ['{name} 對你的貼文留下了表情回應', '你的回覆已被選為解決方案 ✅', '你的貼文已獲核准並發布', '你的貼文已移至另一個主題', '你的論壇貼文未獲核准', '你的貼文因成員檢舉而被隱藏'],
  az: ['{name} paylaşımınıza reaksiya verdi', 'Cavabınız həll kimi seçildi ✅', 'Paylaşımınız təsdiqləndi və dərc olundu', 'Paylaşımınız başqa mövzuya köçürüldü', 'Forum paylaşımınız təsdiqlənmədi', 'Üzvlərin şikayətlərindən sonra paylaşımınız gizlədildi'],
  id: ['{name} memberi reaksi pada kiriman Anda', 'Balasan Anda ditandai sebagai solusi ✅', 'Kiriman Anda disetujui dan diterbitkan', 'Kiriman Anda dipindahkan ke topik lain', 'Kiriman forum Anda tidak disetujui', 'Kiriman Anda disembunyikan setelah dilaporkan anggota'],
  he: ['{name} הוסיף תגובה לפוסט שלך', 'התשובה שלך סומנה כפתרון ✅', 'הפוסט שלך אושר ופורסם', 'הפוסט שלך הועבר לנושא אחר', 'הפוסט שלך בפורום לא אושר', 'הפוסט שלך הוסתר בעקבות דיווחים'],
  ckb: ['{name} کاردانەوەی بۆ پۆستەکەت نیشان دا', 'وەڵامەکەت وەک چارەسەر هەڵبژێردرا ✅', 'پۆستەکەت پەسەند کرا و بڵاو کرایەوە', 'پۆستەکەت بۆ بابەتێکی تر گوازرایەوە', 'پۆستەکەت لە مەکۆ پەسەند نەکرا', 'پۆستەکەت دوای ڕاپۆرتی ئەندامان شاردراوەتەوە'],
  ps: ['{name} ستاسې پوسټ ته غبرګون وښود', 'ستاسې ځواب د حل په توګه وټاکل شو ✅', 'ستاسې پوسټ ومنل شو او خپور شو', 'ستاسې پوسټ بلې موضوع ته ولېږدول شو', 'ستاسې د فورم پوسټ ونه منل شو', 'ستاسې پوسټ د غړو تر راپورونو وروسته پټ شو'],
}

type MemberTitles = readonly [request: string, added: string, accepted: string, sent: string, replied: string, invited: string]
const memberTitles: Record<ForumLocale, MemberTitles> = {
  ar: ['طلب الانضمام إلى «{name}»', 'تمت إضافتك إلى «{name}»', 'تمت الموافقة على طلب انضمامك إلى «{name}»', 'أرسل إليك {name} رسالة خاصة', 'رسالة جديدة من {name}', 'دُعيت إلى محادثة خاصة'],
  tr: ['“{name}” grubuna katılma isteği', '“{name}” grubuna eklendiniz', '“{name}” grubuna katılma isteğiniz onaylandı', '{name} size özel mesaj gönderdi', '{name} kullanıcısından yeni mesaj', 'Özel bir sohbete davet edildiniz'],
  de: ['Beitrittsanfrage für „{name}“', 'Du wurdest zu „{name}“ hinzugefügt', 'Deine Beitrittsanfrage für „{name}“ wurde angenommen', '{name} hat dir eine private Nachricht gesendet', 'Neue Nachricht von {name}', 'Du wurdest zu einer privaten Unterhaltung eingeladen'],
  fr: ['Demande pour rejoindre « {name} »', 'Vous avez été ajouté au groupe « {name} »', 'Votre demande pour rejoindre « {name} » a été acceptée', '{name} vous a envoyé un message privé', 'Nouveau message de {name}', 'Vous avez été invité à une conversation privée'],
  es: ['Solicitud para unirse a «{name}»', 'Se te añadió al grupo «{name}»', 'Se aprobó tu solicitud para unirte a «{name}»', '{name} te envió un mensaje privado', 'Nuevo mensaje de {name}', 'Te invitaron a una conversación privada'],
  it: ['Richiesta di iscrizione a «{name}»', 'Sei stato aggiunto al gruppo «{name}»', 'La tua richiesta di iscrizione a «{name}» è stata approvata', '{name} ti ha inviato un messaggio privato', 'Nuovo messaggio da {name}', 'Hai ricevuto un invito a una conversazione privata'],
  pt: ['Pedido para entrar em «{name}»', 'Você foi adicionado ao grupo «{name}»', 'Seu pedido para entrar em «{name}» foi aprovado', '{name} enviou uma mensagem privada para você', 'Nova mensagem de {name}', 'Você recebeu um convite para uma conversa privada'],
  ru: ['Запрос на вступление в группу «{name}»', 'Вас добавили в группу «{name}»', 'Ваш запрос на вступление в группу «{name}» одобрен', '{name} отправил вам личное сообщение', 'Новое сообщение от {name}', 'Вас пригласили в личную беседу'],
  uk: ['Запит на вступ до групи «{name}»', 'Вас додали до групи «{name}»', 'Ваш запит на вступ до групи «{name}» схвалено', '{name} надіслав вам приватне повідомлення', 'Нове повідомлення від {name}', 'Вас запросили до приватної розмови'],
  nl: ['Verzoek om lid te worden van ‘{name}’', 'Je bent toegevoegd aan ‘{name}’', 'Je verzoek om lid te worden van ‘{name}’ is goedgekeurd', '{name} heeft je een privébericht gestuurd', 'Nieuw bericht van {name}', 'Je bent uitgenodigd voor een privégesprek'],
  sv: ['Begäran om att gå med i ”{name}”', 'Du har lagts till i ”{name}”', 'Din begäran om att gå med i ”{name}” har godkänts', '{name} skickade ett privat meddelande till dig', 'Nytt meddelande från {name}', 'Du har bjudits in till en privat konversation'],
  pl: ['Prośba o dołączenie do grupy „{name}”', 'Dodano Cię do grupy „{name}”', 'Twoja prośba o dołączenie do grupy „{name}” została zaakceptowana', '{name} wysłał Ci prywatną wiadomość', 'Nowa wiadomość od {name}', 'Zaproszono Cię do prywatnej rozmowy'],
  hi: ['“{name}” में शामिल होने का अनुरोध', 'आपको “{name}” समूह में जोड़ा गया', '“{name}” में शामिल होने का आपका अनुरोध मंज़ूर हुआ', '{name} ने आपको निजी संदेश भेजा', '{name} से नया संदेश', 'आपको एक निजी बातचीत में आमंत्रित किया गया'],
  ur: ['”{name}“ میں شامل ہونے کی درخواست', 'آپ کو گروپ ”{name}“ میں شامل کیا گیا', '”{name}“ میں شامل ہونے کی آپ کی درخواست منظور ہوئی', '{name} نے آپ کو نجی پیغام بھیجا', '{name} کی جانب سے نیا پیغام', 'آپ کو نجی گفتگو میں مدعو کیا گیا'],
  bn: ['“{name}” দলে যোগ দেওয়ার অনুরোধ', 'আপনাকে “{name}” দলে যোগ করা হয়েছে', '“{name}” দলে যোগ দেওয়ার অনুরোধটি অনুমোদিত হয়েছে', '{name} আপনাকে একটি ব্যক্তিগত বার্তা পাঠিয়েছেন', '{name}-এর কাছ থেকে নতুন বার্তা', 'আপনি একটি ব্যক্তিগত কথোপকথনের আমন্ত্রণ পেয়েছেন'],
  ja: ['「{name}」への参加申請', '「{name}」グループに追加されました', '「{name}」への参加申請が承認されました', '{name} からプライベートメッセージが届きました', '{name} から新しいメッセージ', 'プライベートの会話に招待されました'],
  ko: ['‘{name}’ 그룹 가입 요청', '‘{name}’ 그룹에 추가되었습니다', '‘{name}’ 그룹 가입 요청이 승인되었습니다', '{name} 님이 비공개 메시지를 보냈습니다', '{name} 님의 새 메시지', '비공개 대화에 초대되었습니다'],
  'zh-cn': ['申请加入“{name}”', '你已被加入“{name}”群组', '你加入“{name}”的申请已获批准', '{name} 给你发了一条私信', '来自 {name} 的新消息', '你受邀加入私人对话'],
  'zh-tw': ['申請加入「{name}」', '你已被加入「{name}」群組', '你加入「{name}」的申請已獲核准', '{name} 傳送了一則私人訊息給你', '來自 {name} 的新訊息', '你受邀加入私人對話'],
  az: ['“{name}” qrupuna qoşulmaq istəyi', '“{name}” qrupuna əlavə edildiniz', '“{name}” qrupuna qoşulmaq istəyiniz təsdiqləndi', '{name} sizə şəxsi mesaj göndərdi', '{name} istifadəçisindən yeni mesaj', 'Şəxsi söhbətə dəvət edildiniz'],
  id: ['Permintaan bergabung dengan “{name}”', 'Anda ditambahkan ke grup “{name}”', 'Permintaan Anda untuk bergabung dengan “{name}” disetujui', '{name} mengirim pesan pribadi kepada Anda', 'Pesan baru dari {name}', 'Anda diundang ke percakapan pribadi'],
  he: ['בקשה להצטרף לקבוצה ״{name}״', 'צורפת לקבוצה ״{name}״', 'בקשתך להצטרף לקבוצה ״{name}״ אושרה', '{name} שלח לך הודעה פרטית', 'הודעה חדשה מאת {name}', 'הוזמנת לשיחה פרטית'],
  ckb: ['داواکاری بەشداریکردن لە «{name}»', 'زیاد کرایت بۆ گرووپی «{name}»', 'داواکارییەکەت بۆ بەشداریکردن لە «{name}» پەسەند کرا', '{name} پەیامێکی تایبەتی بۆ ناردیت', 'پەیامێکی نوێ لە {name}', 'بانگهێشتی گفتوگۆیەکی تایبەت کرایت'],
  ps: ['د «{name}» ډلې د غړیتوب غوښتنه', 'تاسې د «{name}» ډلې ته ورزیات شوئ', 'د «{name}» ډلې د غړیتوب غوښتنه مو ومنل شوه', '{name} تاسې ته شخصي پیغام واستاوه', 'د {name} نوی پیغام', 'تاسې شخصي خبرو ته وبلل شوئ'],
}

type ProfileTitles = readonly [trust: string, badge: string, trustBody: string]
const profileTitles: Record<ForumLocale, ProfileTitles> = {
  ar: ['ارتفع مستوى ثقتك في المنتدى', 'حصلت على شارة «{name}»', 'وصلت إلى مستوى الثقة {level} ويمكنك الآن استخدام مزيد من مزايا المنتدى.'],
  tr: ['Forum güven düzeyiniz yükseldi', '“{name}” rozetini kazandınız', '{level}. güven düzeyine ulaştınız ve artık daha fazla forum özelliğini kullanabilirsiniz.'],
  de: ['Deine Vertrauensstufe im Forum ist gestiegen', 'Du hast das Abzeichen „{name}“ erhalten', 'Du hast Vertrauensstufe {level} erreicht und kannst jetzt weitere Forenfunktionen nutzen.'],
  fr: ['Votre niveau de confiance sur le forum a augmenté', 'Vous avez obtenu le badge « {name} »', 'Vous avez atteint le niveau de confiance {level} et pouvez désormais utiliser davantage de fonctionnalités du forum.'],
  es: ['Tu nivel de confianza en el foro ha aumentado', 'Has obtenido la insignia «{name}»', 'Has alcanzado el nivel de confianza {level} y ya puedes usar más funciones del foro.'],
  it: ['Il tuo livello di fiducia nel forum è aumentato', 'Hai ottenuto il distintivo «{name}»', 'Hai raggiunto il livello di fiducia {level} e ora puoi usare più funzionalità del forum.'],
  pt: ['Seu nível de confiança no fórum aumentou', 'Você ganhou a insígnia «{name}»', 'Você alcançou o nível de confiança {level} e já pode usar mais recursos do fórum.'],
  ru: ['Ваш уровень доверия на форуме повысился', 'Вы получили значок «{name}»', 'Вы достигли уровня доверия {level}, и теперь вам доступны дополнительные функции форума.'],
  uk: ['Ваш рівень довіри на форумі підвищився', 'Ви отримали відзнаку «{name}»', 'Ви досягли рівня довіри {level} і тепер можете користуватися додатковими можливостями форуму.'],
  nl: ['Je vertrouwensniveau op het forum is gestegen', 'Je hebt de badge ‘{name}’ verdiend', 'Je hebt vertrouwensniveau {level} bereikt en kunt nu meer forumfuncties gebruiken.'],
  sv: ['Din förtroendenivå på forumet har höjts', 'Du har fått utmärkelsen ”{name}”', 'Du har nått förtroendenivå {level} och kan nu använda fler funktioner på forumet.'],
  pl: ['Twój poziom zaufania na forum wzrósł', 'Zdobywasz odznakę „{name}”', 'Osiągasz poziom zaufania {level} i możesz teraz korzystać z większej liczby funkcji forum.'],
  hi: ['फ़ोरम में आपका विश्वास स्तर बढ़ गया', 'आपको “{name}” बैज मिला', 'आपने विश्वास स्तर {level} हासिल किया और अब फ़ोरम की ज़्यादा सुविधाओं का उपयोग कर सकते हैं।'],
  ur: ['فورم میں آپ کا اعتماد کا درجہ بڑھ گیا', 'آپ کو ”{name}“ بیج ملا', 'آپ اعتماد کے درجے {level} تک پہنچ گئے ہیں اور اب فورم کی مزید سہولیات استعمال کر سکتے ہیں۔'],
  bn: ['ফোরামে আপনার আস্থার স্তর বেড়েছে', 'আপনি “{name}” ব্যাজ পেয়েছেন', 'আপনি আস্থার স্তর {level}-এ পৌঁছেছেন এবং এখন ফোরামের আরও সুবিধা ব্যবহার করতে পারেন।'],
  ja: ['フォーラムの信頼レベルが上がりました', '「{name}」バッジを獲得しました', '信頼レベル {level} に到達し、フォーラムの機能をさらに利用できるようになりました。'],
  ko: ['포럼 신뢰 레벨이 올랐습니다', '‘{name}’ 배지를 획득했습니다', '신뢰 레벨 {level}에 도달하여 더 많은 포럼 기능을 사용할 수 있습니다.'],
  'zh-cn': ['你的论坛信任等级已提升', '你获得了“{name}”徽章', '你的信任等级已达到 {level}，现在可以使用更多论坛功能。'],
  'zh-tw': ['你的論壇信任等級已提升', '你獲得了「{name}」徽章', '你的信任等級已達到 {level}，現在可以使用更多論壇功能。'],
  az: ['Forumda etibar səviyyəniz yüksəldi', '“{name}” nişanını qazandınız', '{level} etibar səviyyəsinə çatdınız və indi forumun daha çox funksiyasından istifadə edə bilərsiniz.'],
  id: ['Tingkat kepercayaan Anda di forum meningkat', 'Anda mendapatkan lencana “{name}”', 'Anda mencapai tingkat kepercayaan {level} dan kini dapat menggunakan lebih banyak fitur forum.'],
  he: ['רמת האמון שלך בפורום עלתה', 'קיבלת את העיטור ״{name}״', 'הגעת לרמת אמון {level} ועכשיו אפשר להשתמש בתכונות נוספות של הפורום.'],
  ckb: ['ئاستی متمانەت لە مەکۆ بەرز بووەوە', 'نیشانی «{name}»ت بەدەست هێنا', 'گەیشتیتە ئاستی متمانەی {level} و ئێستا دەتوانیت تایبەتمەندی زیاتر لە مەکۆ بەکاربهێنیت.'],
  ps: ['په فورم کې مو د باور کچه لوړه شوه', 'تاسې د «{name}» نښان ترلاسه کړ', 'تاسې د باور {level} کچې ته ورسېدئ او اوس د فورم نورې اسانتیاوې کارولی شئ.'],
}

const templates = forumPostNotice.templates.map(({ kind, key, path, title, binding }) => ({
  kind, key: new RegExp(key), path: new RegExp(path), title: new RegExp(title, 's'), binding,
}))
const localizedTitles = new Map(Object.entries(titles).map(([code, discussion]) => {
  const locale = code as ForumLocale
  const [trust, badge] = profileTitles[locale]
  return [locale, [...discussion, ...moderationTitles[locale], ...memberTitles[locale], trust, badge]] as const
}))

export function forumPostNoticeCopy(
  notice: { kind: string; dedupeKey?: string; href: string; titleFa: string; bodyFa: string },
  locale: ForumLocale,
) {
  if (!notice.dedupeKey) return undefined
  for (const [index, template] of templates.entries()) {
    if (template.kind !== notice.kind) continue
    const key = template.key.exec(notice.dedupeKey)
    const href = template.path.exec(notice.href)
    if (key?.[0] !== notice.dedupeKey || href?.[0] !== notice.href) continue
    if (template.binding === 'post' && (key[1] !== href[1] || (key[2] ?? '1') !== href[2])) continue
    if ((template.binding === 'moved' || template.binding === 'conversation') && key[1] !== href[1]) continue
    const title = template.title.exec(notice.titleFa)
    if (title?.[0] !== notice.titleFa) continue
    const level = Number(key[2])
    if (template.binding === 'trust' && notice.bodyFa !==
      trustBody.prefix + new Intl.NumberFormat('fa-IR').format(level) + trustBody.suffix) continue
    const translated = localizedTitles.get(locale)?.[index]?.replace('{name}', () => title[1] ?? '')
    if (!translated) return undefined
    const lang = languageTag(locale)
    if (template.binding === 'trust') {
      const body = profileTitles[locale][2].replace('{level}', new Intl.NumberFormat(lang).format(level))
      return { title: translated, body, lang, bodyLang: lang }
    }
    return { title: title[2] ? `${translated} ${title[2]}` : translated, body: notice.bodyFa, lang, bodyLang: 'fa' }
  }
  return undefined
}
