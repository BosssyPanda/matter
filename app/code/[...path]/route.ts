// Plain downloads of finished code, at /code/ of the running site: the other half of the handover that lib/connector.mjs describes in its answers.
//   /code/part/<part>/<html|react|add-html|add-nextjs|add-vite-react>/<file>?s=<settings as json>
//   /code/website/<finished website or packed website text>/<file>
// Answers are text/plain with nosniff and Content-Disposition: attachment, so nothing ever runs on our own address. The checks live in lib/connector.mjs.
import { createConnector } from '../../../lib/connector.mjs';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const connector = createConnector({ root: process.cwd() });

export async function GET(request: Request): Promise<Response> {
  return connector.handleDownload(request);
}

export async function HEAD(request: Request): Promise<Response> {
  return connector.handleDownload(request);
}

// HEAD is answered by the same code (headers only). Everything else gets the same plain refusal.
const refuse = (request: Request) => connector.handleDownload(new Request(request.url, { method: 'POST' }));
export const POST = refuse;
export const PUT = refuse;
export const PATCH = refuse;
export const DELETE = refuse;
