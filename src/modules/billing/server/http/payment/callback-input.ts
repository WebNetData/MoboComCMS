import { NextResponse } from 'next/server'
import { JsonBodyError, readBoundedBody } from '@/platform/http/read-json'

// These provider notifications carry fields and signatures without attachments.
const CALLBACK_BODY_LIMIT = 64 * 1024

export async function readCallbackBody(request: Request): Promise<Buffer | NextResponse> {
  try {
    return await readBoundedBody(request, CALLBACK_BODY_LIMIT, true)
  } catch (error) {
    if (error instanceof JsonBodyError && error.status === 413) {
      return NextResponse.json({ error: 'payload too large' }, { status: 413 })
    }
    return NextResponse.json({ error: 'unable to read payload' }, { status: 400 })
  }
}

/** Preserve parameters such as the multipart boundary while parsing the admitted bytes. */
export function callbackBodyForParsing(bytes: Buffer, contentType: string): Response {
  return new Response(new Uint8Array(bytes), { headers: { 'content-type': contentType } })
}
