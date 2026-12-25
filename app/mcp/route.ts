// The MATTER connector over HTTP, at /mcp of the running site. Same tools as mcp/server.mjs.
// One endpoint, JSON answers, no sessions. The logic (including the Origin check) lives in lib/connector.mjs.
import { createConnector } from '../../lib/connector.mjs';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const connector = createConnector({ root: process.cwd() });

export async function POST(request: Request): Promise<Response> {
  return connector.handleHttp(request);
}

// No stream and no sessions: everything that is not POST gets the same plain answer (405 and Allow: POST).
const refuse = () => connector.handleHttp(new Request('http://localhost/mcp', { method: 'GET' }));
export const GET = refuse;
export const DELETE = refuse;
export const PUT = refuse;
export const PATCH = refuse;
export const HEAD = refuse;
