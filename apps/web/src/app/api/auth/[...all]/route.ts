import { toNextJsHandler } from 'better-auth/next-js';
import { getAuth } from '@/server/auth';

export const dynamic = 'force-dynamic';

export function GET(req: Request): Promise<Response> {
  return toNextJsHandler(getAuth()).GET(req);
}
export function POST(req: Request): Promise<Response> {
  return toNextJsHandler(getAuth()).POST(req);
}
