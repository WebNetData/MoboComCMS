export type NotificationCoverageModule = { id: string; label: string; total: number; english: number; localizedSupport: number; localized: number }

export type NotificationTranslationCoverage = {
  total: number; english: number; localizedSupport: number; localized: number; modules: NotificationCoverageModule[]; until: number; nextAfter: number | null
}
