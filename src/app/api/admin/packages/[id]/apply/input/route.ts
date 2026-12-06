import { NextResponse, type NextRequest } from 'next/server'
import { requirePerm } from '@/modules/identity/server/access'
import { PackageError } from '@/modules/packages/domain/format'
import { exportCodeBuildInput } from '@/modules/packages/server/code-apply/build-input'
import { isPackageEditToken, PackageAuthorityError, PackageEditConflict } from '@/modules/packages/server/store'
import { err } from '@/platform/http/response'

export const dynamic = 'force-dynamic'

function privateDownload(response: NextResponse) {
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requirePerm(req, 'extensions.code')
    if (!actor) return privateDownload(err('دریافت ورودی ساخت به مجوز ویرایش کد نیاز دارد.', 403))

    const [reviewed, ...duplicates] = req.nextUrl.searchParams.getAll('reviewed')
    if (!isPackageEditToken(reviewed) || duplicates.length) {
      return privateDownload(err('شناسهٔ بازبینی بسته معتبر نیست.'))
    }

    const { filename, data, descriptor } = await exportCodeBuildInput((await params).id, reviewed, { req, actor })
    if (!/^[a-zA-Z0-9._+-]{1,160}\.zip$/.test(filename)) throw new Error('Invalid attachment filename')
    return privateDownload(new NextResponse(new Uint8Array(data), {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'X-Content-Type-Options': 'nosniff',
        'X-MoboCom-Build-Input': Buffer.from(JSON.stringify(descriptor), 'utf8').toString('base64url'),
      },
    }))
  } catch (error) {
    if (error instanceof PackageAuthorityError) return privateDownload(err('دسترسی به ورودی ساخت مجاز نیست.', 403))
    if (error instanceof PackageEditConflict) return privateDownload(err(error.message, 409))
    if (error instanceof PackageError) return privateDownload(err('ورودی ساخت برای این بسته در دسترس نیست.'))
    console.error('[packages] build input download failed')
    return privateDownload(err('دریافت ورودی ساخت انجام نشد.', 500))
  }
}
