import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { getChatById, updateChat, deleteChat } from '@/lib/data';
import { readJsonBody, safeErrorMessage } from '@/lib/server/http';
import { asTrimmedString } from '@/lib/server/validate';
import {
  CHAT_HISTORY_MAX_BODY,
  sanitizeChatMessages,
  sanitizeChatMeta,
} from '@/lib/ai/chatHistory';

export async function GET(_request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const chat = await getChatById(user.id, params.id);
  if (!chat) return NextResponse.json({ error: 'Chat not found' }, { status: 404 });
  return NextResponse.json({ chat });
}

export async function PATCH(request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const existing = await getChatById(user.id, params.id);
    if (!existing) return NextResponse.json({ error: 'Chat not found' }, { status: 404 });
    const body = await readJsonBody(request, { maxBytes: CHAT_HISTORY_MAX_BODY });
    const patch = {};

    if (body.messages !== undefined) {
      const messages = sanitizeChatMessages(body.messages);
      if (messages.length === 0) return NextResponse.json({ error: 'A chat must contain at least one message.' }, { status: 400 });
      patch.messages = messages;
    }
    if (body.title !== undefined) {
      const title = asTrimmedString(body.title, { max: 100, allowEmpty: false });
      if (title) patch.title = title;
    }
    const meta = sanitizeChatMeta(body, { provider: existing.provider, task: existing.task });
    if (body.provider !== undefined) patch.provider = meta.provider;
    if (body.modelId !== undefined || body.model !== undefined) patch.model = meta.model;
    if (body.task !== undefined) patch.task = meta.task;
    if (body.selectedPetId !== undefined) patch.selectedPetId = meta.selectedPetId;

    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: 'No valid fields to update.' }, { status: 400 });
    }
    const chat = await updateChat(user.id, params.id, patch);
    if (!chat) return NextResponse.json({ error: 'Chat not found' }, { status: 404 });
    return NextResponse.json({ chat });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err, 'Failed to update chat.') }, { status: err?.status || 500 });
  }
}

export async function DELETE(_request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const ok = await deleteChat(user.id, params.id);
  if (!ok) return NextResponse.json({ error: 'Chat not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
