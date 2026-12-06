import { PackageError, type PackageDesign, type PackageManifest } from '@/modules/packages/domain/format'
import type { ThemeManifest } from '@/modules/site/config/types'

export function themeDesign(manifest: PackageManifest, design: Extract<PackageDesign, { colors: unknown }>): ThemeManifest {
  return {
    id: manifest.id,
    name: manifest.name.slice(0, 80),
    description: (manifest.description || '').slice(0, 300),
    version: manifest.version.slice(0, 30),
    radius: design.radius,
    colors: design.colors,
    ...(design.lightColors ? { lightColors: design.lightColors } : {}),
  }
}

export function assertThemeScopeUnchanged(previous: PackageManifest, next: PackageManifest) {
  if (previous.design?.sectionTarget !== next.design?.sectionTarget || previous.design?.distribution !== next.design?.distribution
      || previous.design?.sectionParent !== next.design?.sectionParent) {
    throw new PackageError('دامنه و بخش مقصد قالب نصب‌شده قابل تغییر نیست؛ برای قالب جدید شناسهٔ دیگری انتخاب کنید.')
  }
}
