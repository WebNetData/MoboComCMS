import type { AiEvaluation } from '@/modules/ai/server/evaluation'
import styles from './page.module.css'

const count = new Intl.NumberFormat('fa-IR')
const usd = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 4 })
const transport: Record<string, string> = { api: 'API', personal: 'حساب شخصی', cache: 'حافظهٔ موقت' }
const purpose: Record<string, string> = { support: 'پشتیبانی', operations: 'عملیات', production: 'تولید انبوه متن', prompts: 'پرامپت‌مستر' }

export default function EvaluationPanel({ report }: { report: AiEvaluation }) {
  return <section className={`sa-card ${styles.evaluation}`} aria-labelledby="ai-evaluation-title">
    <header>
      <h2 id="ai-evaluation-title">ارزیابی پاسخ‌ها و هزینهٔ ثبت‌شده</h2>
      <p>پایش، ارجاع پشتیبانی، قالب پاسخ عملیات و تولید انبوه متن، و حداقل کامل‌بودن متن پرامپت را نشان می‌دهد. درستی محتوا به بازبینی انسانی نیاز دارد.</p>
    </header>
    {report.models.length === 0 ? <p>در این بازه پاسخی برای ارزیابی ثبت نشده است.</p> : <ul className={styles.evaluationRows}>
      {report.models.map(row => <li key={JSON.stringify([row.purpose, row.provider, row.model, row.transport])}>
        <div className={styles.evaluationHeading}>
          <strong><bdi>{row.provider} · {row.model}</bdi></strong>
          <span>{purpose[row.purpose]} · <bdi>{transport[row.transport]}</bdi></span>
        </div>
        <dl className={styles.details}>
          <div><dt>پاسخ‌های ارزیابی‌شده</dt><dd>{count.format(row.evaluated)} از {count.format(row.completed)}</dd></div>
          <div><dt>{row.purpose === 'support' ? 'دارای ارجاع' : 'قالب معتبر'}</dt><dd>{count.format(row.accepted)}</dd></div>
          {row.purpose === 'support' && <div><dt>نیاز به توضیح</dt><dd>{count.format(row.clarify)}</dd></div>}
          <div><dt>قالب ردشده</dt><dd>{count.format(row.rejected)}</dd></div>
          <div><dt>کنارگذاشته‌شده</dt><dd>{count.format(row.excluded)}</dd></div>
          <div><dt>نتیجهٔ ثبت‌نشده</dt><dd>{count.format(row.unobserved)}</dd></div>
          <div><dt>برآورد هزینهٔ پاسخ‌ها</dt><dd>{row.cost.usd === null ? 'نامشخص' : <>{usd.format(row.cost.usd)} دلار{row.cost.approximate && ' (تقریبی)'}</>}</dd>
            {row.cost.usd !== null && <small>{row.transport === 'cache' ? 'پاسخ بدون فراخوانی سرویس' : `مصرف و تعرفه برای ${count.format(row.cost.covered)} از ${count.format(row.completed)} پاسخ`}</small>}</div>
        </dl>
        {row.feedback && <p className={styles.feedbackSummary}>
          <strong>بازخورد مدیران</strong>{' '}
          {count.format(row.feedback.useful)} مفید، {count.format(row.feedback.needsChanges)} نیازمند اصلاح
        </p>}
      </li>)}
    </ul>}
    {report.truncated && <p>۲۵ گروه با بیشترین پاسخ نمایش داده می‌شوند. برای مرور دقیق‌تر کاربرد یا بازه را تغییر دهید.</p>}
  </section>
}
