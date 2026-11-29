import Link from "@/components/AppLink";
import Icon from "@/components/site/Icon";
import type { PayAdminOverview } from "@/modules/billing/domain/pay";
import styles from "../WorkspaceContent.module.css";
import ActionAlerts from "./action-alerts";
import design from "./AdminWorkspace.module.css";

const root = "/admin/mobocom-pay";
const toolGroups = [
  { id: "payments", title: "پرداخت و تطبیق بانکی", tools: [
    { path: "payments", icon: "card", title: "پرداخت‌های درگاه", hint: "وضعیت، مبالغ و رسید هر پرداخت" },
    { path: "reconciliation", icon: "sliders", title: "میز مغایرت", hint: "تطبیق مدرک بانکی و ثبت تصمیم مالی" },
    { path: "bank-events", icon: "bank", title: "رویدادهای بانک", hint: "مدرک واریز و وضعیت تطبیق" },
  ] },
  { id: "merchants", title: "پذیرندگان و اتصال‌ها", tools: [
    { path: "merchants", icon: "users", title: "پذیرندگان و پایانه‌ها", hint: "دسترسی، کارمزد و کلیدهای پایانه" },
    { path: "webhooks", icon: "terminal", title: "عملیات وبهوک", hint: "وضعیت ارسال رویداد به پذیرندگان" },
  ] },
  { id: "operations", title: "پایش، گزارش و تنظیمات", tools: [
    { path: "operations", icon: "chart", title: "پایش بانکی", hint: "آمادگی منابع و ظرفیت مبلغ‌های یکتا" },
    { path: "?view=reports", icon: "chart", title: "گزارش مالی درگاه", hint: "تطبیق روزانه، وصول، کارمزد و تسویه" },
    { path: "settings", icon: "sliders", title: "تنظیمات درگاه", hint: "سیاست دریافت، کارمزد و مسیر تسویه" },
  ] },
] as const;

export default function AdminOverview({ data }: { data: PayAdminOverview }) {
  const { workQueue, permissions, settings } = data;
  const queue = [
    ...(permissions.manage ? [
      { href: "receipts", label: "رسید در انتظار بررسی", count: workQueue.pendingReceipts, icon: "receipt" },
      { href: "payments#pay-refunds", label: "درخواست بازگشت وجه", count: workQueue.openRefunds, icon: "wallet" },
      { href: "merchants", label: "پذیرنده در انتظار بررسی", count: workQueue.pendingMerchants, icon: "users" },
    ] : []),
    { href: "settlements", label: "درخواست تسویه", count: workQueue.requestedSettlements, icon: "wallet" },
    { href: "settlements", label: "تسویه آمادهٔ انتقال", count: workQueue.approvedSettlements, icon: "bank" },
  ].sort((a, b) => Number(b.count > 0) - Number(a.count > 0));
  return (
    <div className={`${styles.workspace} ${design.overview}`}>
      <section className={styles.panel} aria-labelledby="pay-queue-title">
        <div className={styles.sectionHead}>
          <div><h2 id="pay-queue-title">صف عملیات درگاه</h2><p>تعداد پرونده‌های باز در هر مرحله</p></div>
          {permissions.manage && <Link className={styles.guideLink} href={root + "/settings#pay-admin-guide"}><Icon name="book" size={18} /> راهنمای مدیریت</Link>}
        </div>
        <ul className={`${styles.queue} ${design.queue}`}>
          {queue.map(item => <li key={item.label} data-needs-action={item.count > 0 || undefined}>
            <Link href={root + "/" + item.href}>
              <span className={styles.tileIcon}><Icon name={item.icon} size={19} /></span>
              <span className={styles.queueMetric}><strong>{item.count.toLocaleString("fa-IR")}</strong><span>{item.label}</span></span>
              <Icon name="arrow" size={16} />
            </Link>
          </li>)}
        </ul>
      </section>
      {permissions.manage && <ActionAlerts />}
      {permissions.manage && <div className={`${styles.adminColumns} ${design.overviewColumns}`}>
        <section className={styles.panel} aria-labelledby="pay-tools-title">
          <div className={styles.sectionHead}><div><h2 id="pay-tools-title">ابزارهای مدیریت</h2></div></div>
          <div className={design.toolGroups}>
            {toolGroups.map(group => <section key={group.id} className={design.toolGroup} aria-labelledby={`pay-tools-${group.id}`}>
              <h3 id={`pay-tools-${group.id}`}>{group.title}</h3>
              <ul className={styles.linkGrid}>
                {group.tools.map(tool => <li key={tool.path}><Link href={root + (tool.path.startsWith("?") ? "" : "/") + tool.path}>
                  <span className={styles.tileIcon}><Icon name={tool.icon} size={18} /></span>
                  <span><strong>{tool.title}</strong><small>{tool.hint}</small></span>
                  <Icon name="arrow" size={15} />
                </Link></li>)}
              </ul>
            </section>)}
          </div>
        </section>
        <section className={styles.panel} aria-labelledby="pay-config-title">
          <div className={styles.sectionHead}><div><h2 id="pay-config-title">وضعیت پیکربندی</h2><p>آمادگی تنظیمات دریافت و تسویه</p></div></div>
          <dl className={`${styles.statusList} ${design.readiness}`}>
            <div><dt><Link href={root + "/settings#pay-receive-settings"}>دریافت درگاه</Link></dt><dd data-ready={settings.incomingEnabled}>{settings.incomingEnabled ? "فعال" : "غیرفعال"}</dd></div>
            <div><dt><Link href={root + "/settings#pay-sms-policy"}>تطبیق پیامک بانکی</Link></dt><dd data-ready={settings.bale.enabled}>{settings.bale.enabled ? "فعال" : "غیرفعال"}</dd></div>
            <div><dt>صورت‌حساب بانکی</dt><dd data-ready={data.readiness.bankFeedReady}>{data.readiness.bankFeedReady ? "پیکربندی شده" : "پیکربندی نشده"}</dd></div>
            <div><dt><Link href={root + "/settings#pay-settlement-settings"}>مسیرهای تسویهٔ فعال</Link></dt><dd>{settings.rails.filter(rail => rail.enabled).length.toLocaleString("fa-IR")}</dd></div>
          </dl>
          <Link className={styles.guideLink} href={root + "/operations"}>مشاهدهٔ وضعیت منابع <Icon name="arrow" size={16} /></Link>
        </section>
      </div>}
    </div>
  );
}
