import { createFromReadableStream, getClientEntryUrl } from '@vitejs/plugin-rsc/ssr'
import React from 'react'
import type { ReactFormState } from 'react-dom/client'
import { renderToReadableStream } from 'react-dom/server.edge'
import { injectRSCPayload } from 'rsc-html-stream/server'
import type { RscPayload } from './entry.rsc'

export async function renderHTML(
  rscStream: ReadableStream<Uint8Array>,
  options: { formState?: ReactFormState; nonce?: string },
): Promise<{ stream: ReadableStream<Uint8Array>; status?: number }> {
  // one stream for SSR, the other is inlined into the HTML for hydration
  const [rscStream1, rscStream2] = rscStream.tee()

  let payload: Promise<RscPayload> | undefined
  function SsrRoot() {
    payload ??= createFromReadableStream<RscPayload>(rscStream1)
    return React.use(payload).root
  }

  const bootstrapScriptContent = `import(${JSON.stringify(getClientEntryUrl())})`
  let htmlStream: ReadableStream<Uint8Array>
  let status: number | undefined
  try {
    htmlStream = await renderToReadableStream(<SsrRoot />, {
      bootstrapScriptContent,
      nonce: options?.nonce,
      formState: options?.formState,
    })
  } catch {
    status = 500
    htmlStream = await renderToReadableStream(
      <html>
        <body>
          <noscript>Internal Server Error: SSR failed</noscript>
        </body>
      </html>,
      { bootstrapScriptContent: `self.__NO_HYDRATE=1;` + bootstrapScriptContent, nonce: options?.nonce },
    )
  }

  const responseStream = htmlStream.pipeThrough(injectRSCPayload(rscStream2, { nonce: options?.nonce }))
  return { stream: responseStream, status }
}
