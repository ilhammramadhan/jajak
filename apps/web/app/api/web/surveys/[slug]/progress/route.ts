import { answersSchema } from '@jajak/survey-schema';
import { z } from 'zod';
import { currentMember, saveProgress } from '@/lib/mock-bff';

const bodySchema = z.object({ answers: answersSchema });

export async function PUT(request: Request, { params }: RouteContext<'/api/web/surveys/[slug]/progress'>) {
  const member = await currentMember();
  if (!member) return Response.json({ code: 'UNAUTHENTICATED' }, { status: 401 });
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ code: 'BAD_REQUEST' }, { status: 400 });

  const result = saveProgress((await params).slug, member, body.data.answers);
  return result ? Response.json(result) : Response.json({ code: 'NOT_FOUND' }, { status: 404 });
}
