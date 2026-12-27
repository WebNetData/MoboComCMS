import { Prisma } from '@prisma/client'
import { extensionById } from '@/extensions/generated/catalog'
import { notificationModule } from '@/modules/notifications/domain/event-modules'
import { JOURNAL_NOTICE_KINDS } from '@/modules/notifications/domain/policy'
import { supportAttention, supportReply } from '@/modules/notifications/domain/support-notice-copy'
import { cloudResultNotice } from '@/modules/notifications/domain/cloud-notice-copy'
import { cloudNameserverNotice, manualNameserverNotice } from '@/modules/notifications/domain/cloud-nameserver-notice-copy'
import { dnsRecordNotice } from '@/modules/notifications/domain/dns-record-notice-copy'
import { domainOrderNotice } from '@/modules/notifications/domain/domain-order-notice-copy'
import { domainRenewalNotice } from '@/modules/notifications/domain/domain-renewal-notice-copy'
import { domainTransferNotice } from '@/modules/notifications/domain/domain-transfer-notice-copy'
import { cloudResourceNotice } from '@/modules/notifications/domain/cloud-resource-notice-copy'
import { hostingRenewalDigits, hostingRenewalNotice } from '@/modules/notifications/domain/hosting-renewal-notice-copy'
import { domainLifecycleNotice } from '@/modules/notifications/domain/domain-lifecycle-notice-copy'
import { priceDropNotice, stockBackNotice } from '@/modules/notifications/domain/store-notice-copy'
import { shipmentNotice } from '@/modules/notifications/domain/shipment-notice-copy'
import { communityNotice } from '@/modules/notifications/domain/community-notice-copy'
import { journalNotice } from '@/modules/notifications/domain/journal-notice-copy'
import { followedNotice } from '@/modules/notifications/domain/followed-notice-copy'
import { formSubmissionNotice } from '@/modules/notifications/domain/form-submission-notice-copy'
import { forumPostNotice } from '@/modules/notifications/domain/forum-post-notice-copy'
import { reviewApprovalNotice } from '@/modules/notifications/domain/review-approval-notice-copy'
import { trashDecisionNotice } from '@/modules/notifications/domain/trash-decision-notice-copy'
import { entitlementNotice } from '@/modules/notifications/domain/entitlement-notice-copy'
import { storeOrderNumberDigits, storeTransactionTemplates } from '@/modules/notifications/domain/store-transaction-notice-copy'
import { storeStatusNoticeTemplates } from '@/modules/notifications/domain/store-status-notice-copy'
import { storeFulfillmentNoticeTemplates } from '@/modules/notifications/domain/store-fulfillment-notice-copy'
import { storeWorkflowNoticeTemplates } from '@/modules/notifications/domain/store-workflow-notice-copy'
import { refundNoticeTemplates } from '@/modules/notifications/domain/refund-notice-copy'
import { invoiceNoticeTemplates } from '@/modules/notifications/domain/invoice-notice-copy'
import { releaseNotice } from '@/modules/notifications/domain/release-notice-copy'
import { cartReminderNotice } from '@/modules/notifications/domain/cart-reminder-copy'
import type { NotificationCoverageModule, NotificationTranslationCoverage } from '@/modules/notifications/domain/translation-coverage'
import { db } from '@/platform/database/prisma'

const pageSize = 500
const intMax = 2_147_483_647
const whitespace = ' \t\r\n'
const followedSections = new Set(['cinema', 'music', 'games', 'studios', 'software'])
const followedTemplates = Prisma.join(followedNotice.templates.map(template =>
  Prisma.sql`(${template.module}::text, ${template.key}::text, ${template.path}::text, ${template.title}::text)`))
const trashTemplates = Prisma.join(trashDecisionNotice.templates.map(template =>
  Prisma.sql`(${template.module}::text, ${template.key}::text, ${template.path}::text, ${template.title}::text, ${template.body}::text, ${template.bindId}::boolean)`))
const inboxTemplates = Prisma.join([...entitlementNotice.templates, ...storeTransactionTemplates, ...storeStatusNoticeTemplates, ...storeFulfillmentNoticeTemplates, ...storeWorkflowNoticeTemplates].map(template =>
  Prisma.sql`(${template.kind}::text, ${template.key}::text, ${template.path}::text, ${template.title}::text, ${template.body}::text,
    ${'binding' in template ? template.binding : null}::text)`))
const refundTemplates = Prisma.join(refundNoticeTemplates.map(template =>
  Prisma.sql`(${template.owner}::text, ${template.key}::text, ${template.path}::text, ${template.title}::text,
    ${template.body}::text, ${template.bindOrder}::boolean, ${template.variant}::text)`))
const invoiceTemplates = Prisma.join(invoiceNoticeTemplates.map(template =>
  Prisma.sql`(${'kind' in template ? template.kind : 'INVOICE'}::text, ${template.type}::text, ${template.key}::text, ${template.path}::text, ${template.title}::text, ${template.body}::text)`))
const { automatic, manual } = hostingRenewalNotice
const { reminder: domainReminder, expiry: domainExpiry, path: domainPath } = domainLifecycleNotice
const { received: domainReceived, active: domainActive, cancelled: domainCancelled } = domainOrderNotice
const { pending: domainRenewalPending, confirmed: domainRenewalConfirmed, failed: domainRenewalFailed } = domainRenewalNotice
const cloudResourceTemplates = Prisma.join(cloudResourceNotice.templates.map(template =>
  Prisma.sql`(${template.key}::text, ${template.title}::text, ${template.body}::text)`))
const forumTemplates = Prisma.join(forumPostNotice.templates.map(template =>
  Prisma.sql`(${template.kind}::text, ${template.key}::text, ${template.path}::text, ${template.title}::text, ${template.binding}::text)`))

export function readNotificationCoverageCursor(search: URLSearchParams) {
  const read = (raw: string) => /^\d{1,10}$/.test(raw) && Number(raw) <= intMax ? Number(raw) : undefined
  const upper = search.get('until')
  const after = read(search.get('after') ?? '0')
  const until = upper === null ? null : read(upper)
  if (after === undefined || until === undefined || (until === null ? after !== 0 : after > until)) return null
  return { after, until }
}

/** Count retained inbox copies without reading a recipient or message into the application. */
export async function notificationTranslationCoverage(after: number, ceiling: number | null, now = new Date()): Promise<NotificationTranslationCoverage> {
  const until = ceiling ?? (await db.userNotification.findFirst({ orderBy: { id: 'desc' }, select: { id: true } }))?.id ?? 0
  const rows = await db.$queryRaw<{ kind: string; section: string | null; last: number; total: number; english: number; localized_support: number; localized: number }[]>`
    WITH page AS (
      SELECT id, kind, "expiresAt", CASE WHEN kind = ${followedNotice.kind}
        THEN COALESCE(followed.owner, split_part(href, '/', 2))
        WHEN kind = ${trashDecisionNotice.kind} THEN trash.owner
        WHEN kind = 'ORDER_REFUND' THEN refund.owner
        WHEN kind = ${releaseNotice.kind} AND href = ${releaseNotice.path} AND "dedupeKey" ~ ${releaseNotice.key}
          AND "titleFa" = ${releaseNotice.titlePrefix} || substring("dedupeKey" FROM ${releaseNotice.key}) || ${releaseNotice.titleSuffix}
          AND "bodyFa" = ${releaseNotice.body} THEN 'updater' END AS section,
        TRIM(${whitespace} FROM "titleFa") AS title_fa, TRIM(${whitespace} FROM "titleEn") AS title_en,
        TRIM(${whitespace} FROM "bodyFa") AS body_fa, TRIM(${whitespace} FROM "bodyEn") AS body_en,
        (kind = ${cartReminderNotice.kind} AND href = ${cartReminderNotice.href} AND "titleFa" = ${cartReminderNotice.title}) AS cart_reminder,
        CASE
          WHEN kind = ${supportReply.kind} AND "titleFa" = ${supportReply.title}
            THEN "bodyFa" = (${supportReply.bodyPrefix} || substring(href FROM ${supportReply.pathPattern}) || ${supportReply.bodySuffix})
          WHEN kind = ${supportAttention.kind}
            THEN "titleFa" IN (${supportAttention.due}, ${supportAttention.overdue}) AND "bodyFa" = '' AND "bodyEn" = ''
          ELSE false
        END AS localized_support,
        (kind = ${cloudResultNotice.kind} AND "titleFa" = ${cloudResultNotice.title}
          AND href ~ ${cloudResultNotice.pathPattern}
          AND "bodyFa" IN (${cloudResultNotice.bodies[0]}, ${cloudResultNotice.bodies[1]}, ${cloudResultNotice.bodies[2]},
            ${cloudResultNotice.bodies[3]}, ${cloudResultNotice.bodies[4]}))
        OR (kind = ${cloudNameserverNotice.kind} AND "titleFa" = ${cloudNameserverNotice.title}
          AND "dedupeKey" ~ ${cloudNameserverNotice.key} AND href ~ ${cloudNameserverNotice.path}
          AND "bodyFa" ~ ${cloudNameserverNotice.body}) AS localized_cloud,
        kind = ${manualNameserverNotice.kind} AND "titleFa" = ${manualNameserverNotice.title}
          AND "dedupeKey" ~ ${manualNameserverNotice.key} AND href = ${manualNameserverNotice.path} || split_part("dedupeKey", ':', 2)
          AND "bodyFa" ~ ${manualNameserverNotice.body} AS localized_nameserver_manual,
        kind = ${dnsRecordNotice.kind} AND "dedupeKey" ~ ${dnsRecordNotice.key} AND href = ${dnsRecordNotice.path} || split_part("dedupeKey", ':', 2)
          AND (("titleFa" = ${dnsRecordNotice.applied} AND "bodyFa" ~ ${dnsRecordNotice.body})
            OR ("titleFa" = ${dnsRecordNotice.rejected} AND "bodyFa" ~ ${dnsRecordNotice.bodyWithNote})) AS localized_dns_record,
        kind = ${domainOrderNotice.kind} AND href = ${domainOrderNotice.path} || split_part("dedupeKey", ':', 2)
          AND CASE "titleFa"
            WHEN ${domainReceived.title} THEN "dedupeKey" ~ ${domainReceived.key} AND "bodyFa" ~ ${domainReceived.body}
            WHEN ${domainActive.title} THEN "dedupeKey" ~ ${domainActive.key}
              AND substring("bodyFa" FROM ${domainActive.body}) = substring("bodyEn" FROM ${domainActive.english})
            WHEN ${domainCancelled.title} THEN "dedupeKey" ~ ${domainCancelled.key} AND "bodyFa" ~ ${domainCancelled.body}
            ELSE false END AS localized_domain_order,
        kind = ${domainTransferNotice.kind} AND "dedupeKey" ~ ${domainTransferNotice.key}
          AND href = ${domainTransferNotice.path} || split_part("dedupeKey", ':', 2)
          AND CASE "titleFa"
            WHEN ${domainTransferNotice.title} THEN "bodyFa" ~ ${domainTransferNotice.body}
            WHEN ${domainTransferNotice.legacyTitle} THEN "bodyFa" ~ ${domainTransferNotice.legacyBody}
            ELSE false END AS localized_domain_transfer,
        kind = ${cloudResourceNotice.kind} AND href = ${cloudResourceNotice.servicePath} || split_part("dedupeKey", ':', 3)
          AND EXISTS (SELECT 1 FROM (VALUES ${cloudResourceTemplates}) AS resource(dedupe_pattern, title, body_pattern)
            WHERE "dedupeKey" ~ resource.dedupe_pattern AND "titleFa" = resource.title AND "bodyFa" ~ resource.body_pattern) AS localized_resources,
        CASE WHEN kind = ${hostingRenewalNotice.kind} THEN CASE "titleFa"
          WHEN ${automatic.title} THEN "dedupeKey" ~ ${automatic.key} AND "bodyFa" ~ ${automatic.body}
            AND href = ${automatic.path} || split_part("dedupeKey", ':', 2)
            AND translate(substring("bodyFa" FROM ${automatic.body}), ${hostingRenewalDigits}, '0123456789') = split_part("dedupeKey", ':', 4)
          WHEN ${manual.title} THEN "dedupeKey" ~ ${manual.key} AND "bodyFa" ~ ${manual.body}
            AND href = ${manual.path} || split_part("dedupeKey", ':', 2)
          WHEN ${domainReminder.title} THEN "dedupeKey" ~ ${domainReminder.key} AND "bodyFa" ~ ${domainReminder.body}
            AND href = ${domainPath} || split_part("dedupeKey", ':', 2)
            AND translate(substring("bodyFa" FROM ${domainReminder.body}), ${hostingRenewalDigits}, '0123456789') = split_part("dedupeKey", ':', 4)
          WHEN ${domainExpiry.title} THEN "dedupeKey" ~ ${domainExpiry.key} AND "bodyFa" ~ ${domainExpiry.body}
            AND href = ${domainPath} || split_part("dedupeKey", ':', 2)
          WHEN ${domainRenewalPending.title} THEN "dedupeKey" ~ ${domainRenewalPending.key}
            AND href = ${domainRenewalNotice.path} || split_part("dedupeKey", ':', 2)
            AND substring("bodyFa" FROM ${domainRenewalPending.body}) = substring("bodyEn" FROM ${domainRenewalPending.english})
          WHEN ${domainRenewalConfirmed.title} THEN "dedupeKey" ~ ${domainRenewalConfirmed.key} AND "bodyFa" ~ ${domainRenewalConfirmed.body}
            AND href = ${domainRenewalNotice.path} || split_part("dedupeKey", ':', 2)
          WHEN ${domainRenewalFailed.title} THEN "dedupeKey" ~ ${domainRenewalFailed.key} AND "bodyFa" ~ ${domainRenewalFailed.body}
            AND href = ${domainRenewalNotice.path} || split_part("dedupeKey", ':', 2)
          ELSE false END ELSE false END AS localized_renewal,
        CASE
          WHEN kind = ${stockBackNotice.kind} THEN href ~ ${stockBackNotice.pathPattern} AND "titleFa" ~ ${stockBackNotice.titlePattern}
            AND "bodyFa" = ${stockBackNotice.body}
          WHEN kind = ${priceDropNotice.kind} THEN href ~ ${priceDropNotice.pathPattern} AND "titleFa" ~ ${priceDropNotice.titlePattern}
            AND "bodyFa" !~ ${priceDropNotice.lineBreakPattern}
            AND starts_with("bodyFa", ${priceDropNotice.bodyPrefix} || substring("titleFa" FROM ${priceDropNotice.titlePattern}) || ${priceDropNotice.bodyMiddle})
            AND right("bodyFa", char_length(${priceDropNotice.bodySuffix})) = ${priceDropNotice.bodySuffix}
            AND char_length("bodyFa") > char_length(${priceDropNotice.bodyPrefix} || substring("titleFa" FROM ${priceDropNotice.titlePattern}) || ${priceDropNotice.bodyMiddle} || ${priceDropNotice.bodySuffix})
          WHEN kind = ${cartReminderNotice.kind} THEN href = ${cartReminderNotice.href} AND "titleFa" = ${cartReminderNotice.title}
            AND "bodyFa" ~ ${cartReminderNotice.bodyPattern}
          WHEN kind = ${shipmentNotice.kind} THEN href ~ ${shipmentNotice.pathPattern} AND (
            ("titleFa" = ${shipmentNotice.shared[0]} AND "bodyFa" = ${shipmentNotice.shared[1]})
            OR ("titleFa" = ${shipmentNotice.declined[0]} AND "bodyFa" = ${shipmentNotice.declined[1]})
            OR ("titleFa" = ${shipmentNotice.ready[0]} AND "bodyFa" = ${shipmentNotice.ready[1]})
            OR ("titleFa" = ${shipmentNotice.updated[0]} AND "bodyFa" = ${shipmentNotice.updated[1]})
            OR ("titleFa" IN (${shipmentNotice.failed[0]}, ${shipmentNotice.redelivery[0]}) AND "bodyFa" = ${shipmentNotice.failed[1]})
          )
          ELSE false
        END AS localized_store,
        (href ~ ${communityNotice.pathPattern} AND (
          (kind = ${communityNotice.templates[0].kind} AND "titleFa" ~ ${communityNotice.templates[0].titlePattern})
          OR (kind = ${communityNotice.templates[1].kind} AND "titleFa" ~ ${communityNotice.templates[1].titlePattern})
          OR (kind = ${communityNotice.templates[2].kind} AND ("titleFa" ~ ${communityNotice.templates[2].titlePattern} OR "titleFa" ~ ${communityNotice.templates[3].titlePattern}))
        )) AS localized_community,
        CASE
          WHEN kind = ${journalNotice.reviewKind} THEN href ~ ${journalNotice.reviewPath}
            AND "titleFa" IN (${journalNotice.reviewTitles[0]}, ${journalNotice.reviewTitles[1]}, ${journalNotice.reviewTitles[2]}, ${journalNotice.reviewTitles[3]})
          WHEN kind = ${journalNotice.approvalKind} THEN href ~ ${journalNotice.commentPath} AND "titleFa" = ${journalNotice.approvalTitle}
          WHEN kind = ${journalNotice.replyKind} THEN href ~ ${journalNotice.commentPath} AND "titleFa" ~ ${journalNotice.replyTitle}
          ELSE false
        END AS localized_journal,
        followed.owner IS NOT NULL AS localized_followed,
        (kind = ${formSubmissionNotice.kind} AND "dedupeKey" ~ ${formSubmissionNotice.key}
          AND href ~ ${formSubmissionNotice.path} AND "titleFa" ~ ${formSubmissionNotice.title}) AS localized_form,
        (kind = ${reviewApprovalNotice.kind} AND "dedupeKey" ~ ${reviewApprovalNotice.key}
          AND href ~ ${reviewApprovalNotice.path} AND "titleFa" = ${reviewApprovalNotice.title}
          AND "bodyFa" ~ ${reviewApprovalNotice.body}) AS localized_review,
        trash.owner IS NOT NULL AS localized_trash,
        (inbox_template.notice_kind IS NOT NULL OR refund.owner IS NOT NULL OR invoice_template.variant IS NOT NULL) AS localized_template,
        forum.notice_kind IS NOT NULL AS localized_forum
      FROM "UserNotification"
      LEFT JOIN (VALUES ${followedTemplates}) AS followed(owner, dedupe_pattern, path_pattern, title_pattern)
        ON kind = ${followedNotice.kind} AND "dedupeKey" ~ followed.dedupe_pattern
        AND href ~ followed.path_pattern AND "titleFa" ~ followed.title_pattern
      LEFT JOIN (VALUES ${trashTemplates}) AS trash(owner, dedupe_pattern, path_pattern, title, body_pattern, bind_id)
        ON kind = ${trashDecisionNotice.kind} AND "dedupeKey" ~ trash.dedupe_pattern
        AND href ~ trash.path_pattern AND "titleFa" = trash.title AND "bodyFa" ~ trash.body_pattern
        AND (NOT trash.bind_id OR href = '/admin/prompts?edit=' || split_part("dedupeKey", ':', 3))
      LEFT JOIN (VALUES ${inboxTemplates}) AS inbox_template(notice_kind, dedupe_pattern, path_pattern, title_pattern, body_pattern, binding)
        ON kind = inbox_template.notice_kind AND "dedupeKey" ~ inbox_template.dedupe_pattern
        AND href ~ inbox_template.path_pattern AND "titleFa" ~ inbox_template.title_pattern AND "bodyFa" ~ inbox_template.body_pattern
        AND (kind <> 'LOYALTY' OR substring("bodyFa" FROM inbox_template.body_pattern) = split_part("dedupeKey", ':', 3))
        AND (inbox_template.binding IS NULL OR inbox_template.binding IN ('last-key-and-dashboard-path', 'first-key-and-admin-path', 'first-key-and-dashboard-path') OR translate(substring("titleFa" FROM inbox_template.title_pattern),
          ${storeOrderNumberDigits}, '0123456789') = split_part("dedupeKey", ':', 2))
        AND (inbox_template.binding IS DISTINCT FROM 'order-title-and-path' OR href = '/admin/store/orders/' || split_part("dedupeKey", ':', 2))
        AND (inbox_template.binding IS DISTINCT FROM 'order-title-and-dashboard-path' OR href = '/dashboard/orders/' || split_part("dedupeKey", ':', 2))
        AND (inbox_template.binding IS DISTINCT FROM 'last-key-and-dashboard-path' OR href = '/dashboard/orders/' || split_part("dedupeKey", ':', -1))
        AND (inbox_template.binding IS DISTINCT FROM 'first-key-and-admin-path' OR href = '/admin/store/orders/' || split_part("dedupeKey", ':', 2))
        AND (inbox_template.binding IS DISTINCT FROM 'first-key-and-dashboard-path' OR href = '/dashboard/orders/' || split_part("dedupeKey", ':', 2))
      LEFT JOIN (VALUES ${refundTemplates}) AS refund(owner, dedupe_pattern, path_pattern, title_pattern, body_pattern, bind_order, variant)
        ON kind = 'ORDER_REFUND' AND "dedupeKey" ~ refund.dedupe_pattern AND href ~ refund.path_pattern
        AND "titleFa" ~ refund.title_pattern AND "bodyFa" ~ refund.body_pattern
        AND (NOT refund.bind_order OR href = '/dashboard/orders/' || split_part("dedupeKey", ':', 2))
        AND (refund.variant IN ('invoice', 'express') OR
          substring("titleFa" FROM 'RMA-([0-9]{6,10})') =
            lpad(split_part("dedupeKey", ':', 2), GREATEST(6, LENGTH(split_part("dedupeKey", ':', 2))), '0')
        )
        AND (refund.variant <> 'store-return' OR href = '/dashboard/orders/' ||
          translate(substring("bodyFa" FROM 'بابت سفارش ([۰-۹٬]{1,20}) به'), '۰۱۲۳۴۵۶۷۸۹٬', '0123456789'))
        AND (refund.variant NOT IN ('return-approved', 'return-rejected') OR
          COALESCE(LENGTH(substring("bodyFa" FROM refund.body_pattern)), 0) <= 1000)
      LEFT JOIN (VALUES ${invoiceTemplates}) AS invoice_template(notice_kind, variant, dedupe_pattern, path_pattern, title_pattern, body_pattern)
        ON kind = invoice_template.notice_kind AND "dedupeKey" ~ invoice_template.dedupe_pattern AND href ~ invoice_template.path_pattern
        AND "titleFa" ~ invoice_template.title_pattern AND "bodyFa" ~ invoice_template.body_pattern
        AND (invoice_template.variant <> 'issued' OR
          (regexp_match("bodyFa", invoice_template.body_pattern))[2] = substring(href FROM invoice_template.path_pattern))
        AND (invoice_template.variant <> 'delayed' OR
          substring("bodyFa" FROM invoice_template.body_pattern) = substring(href FROM invoice_template.path_pattern))
      LEFT JOIN (VALUES ${forumTemplates}) AS forum(notice_kind, dedupe_pattern, path_pattern, title_pattern, binding)
        ON kind = forum.notice_kind AND "titleFa" ~ forum.title_pattern AND "dedupeKey" ~ forum.dedupe_pattern
        AND href ~ forum.path_pattern
        AND CASE forum.binding
          WHEN 'post' THEN href = '/forum/t/' || split_part("dedupeKey", ':', 2) || '?post=' ||
            CASE WHEN split_part("dedupeKey", ':', 3) = 'new' THEN '1' ELSE split_part("dedupeKey", ':', 3) END
          WHEN 'moved' THEN href = '/forum/t/' || split_part("dedupeKey", ':', 3)
          WHEN 'conversation' THEN href = '/forum/messages/' || split_part("dedupeKey", ':', 3)
          WHEN 'trust' THEN "bodyFa" = ${forumPostNotice.trustBody.prefix} ||
            translate(split_part("dedupeKey", ':', 3), '1234', '۱۲۳۴') || ${forumPostNotice.trustBody.suffix}
          ELSE true
        END
      WHERE id > ${after} AND id <= ${until}
      ORDER BY id
      LIMIT ${pageSize}
    ), report AS (
      SELECT *, ("expiresAt" IS NULL OR "expiresAt" > ${now}) AS retained FROM page
    )
    SELECT kind, section, MAX(id) AS last,
      CAST(SUM(CASE WHEN retained THEN 1 ELSE 0 END) AS INT) AS total,
      CAST(SUM(CASE WHEN retained AND (section = 'updater' OR localized_community OR localized_template OR localized_renewal OR localized_nameserver_manual OR localized_dns_record OR localized_domain_order OR localized_domain_transfer OR (cart_reminder AND localized_store) OR (NOT cart_reminder AND title_en <> '' AND title_en <> title_fa AND (
        (body_en = '' AND body_fa = '') OR (body_en <> '' AND body_en <> body_fa)
      ))) THEN 1 ELSE 0 END) AS INT) AS english,
      CAST(SUM(CASE WHEN retained AND localized_support THEN 1 ELSE 0 END) AS INT) AS localized_support,
      CAST(SUM(CASE WHEN retained AND (section = 'updater' OR localized_support OR localized_cloud OR localized_nameserver_manual OR localized_dns_record OR localized_domain_order OR localized_domain_transfer OR localized_resources OR localized_renewal OR localized_store OR localized_community OR localized_journal OR localized_followed OR localized_form OR localized_forum OR localized_review OR localized_trash OR localized_template) THEN 1 ELSE 0 END) AS INT) AS localized
    FROM report GROUP BY kind, section`

  let last = after, total = 0, english = 0, localizedSupport = 0, localized = 0
  const modules = new Map<string, NotificationCoverageModule>()
  for (const row of rows) {
    last = Math.max(last, row.last)
    if (!row.total) continue
    const owner = notificationModule(row.kind) ?? (row.kind === supportReply.kind || row.kind === supportAttention.kind ? 'support'
      : JOURNAL_NOTICE_KINDS.includes(row.kind) ? 'journal'
      : row.kind === reviewApprovalNotice.kind ? 'reviews'
      : row.kind === trashDecisionNotice.kind ? row.section
      : row.kind === 'ORDER_REFUND' ? row.section
      : row.kind === 'INVOICE' ? 'billing'
      : row.kind === releaseNotice.kind && row.section === 'updater' ? 'updater'
      : row.section && followedSections.has(row.section) ? row.section : null)
    const id = owner ?? 'other'
    const label = id === 'studios' ? 'استودیوهای سازنده' : id === 'billing' ? 'امور مالی' : id === 'updater' ? 'به‌روزرسانی سایت' : owner ? extensionById.get(owner)?.name ?? owner : 'سایر اعلان‌ها'
    const entry = modules.get(id) ?? { id, label, total: 0, english: 0, localizedSupport: 0, localized: 0 }
    entry.total += row.total
    entry.english += row.english
    entry.localizedSupport += row.localized_support
    entry.localized += row.localized
    modules.set(id, entry)
    total += row.total
    english += row.english
    localizedSupport += row.localized_support
    localized += row.localized
  }
  return { total, english, localizedSupport, localized, modules: [...modules.values()], until, nextAfter: last > after && last < until ? last : null }
}
