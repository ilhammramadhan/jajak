import { answersSchema, LOCALES } from '@jajak/survey-schema';
import { z } from 'zod';
import { currentMember, submit } from '@/lib/mock-bff';

const bodySchema = z.object({ answers: answersSchema, locale: z.enum(LOCALES) });

export async function POST(request: Request, { params }: RouteContext<'/api/web/surveys/[slug]/submit'>) {
  const member = await currentMember();
  if (!member) return Response.json({ code: 'UNAUTHENTICATED' }, { status: 401 });
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ code: 'BAD_REQUEST' }, { status: 400 });

  const result = submit((await params).slug, member, body.data.answers, body.data.locale);
  if (!result) return Response.json({ code: 'NOT_FOUND' }, { status: 404 });
  if ('state' in result) return Response.json(result);
  return Response.json(result, { status: result.code === 'ALREADY_RESPONDED' ? 409 : 422 });
}
