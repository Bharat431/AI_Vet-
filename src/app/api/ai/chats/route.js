import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { listChatsByOwner, createChat } from '@/lib/data';
import { readJsonBody, safeErrorMessage } from '@/lib/server/http';
import { asTrimmedString } from '@/lib/server/validate';
import {
  CHAT_HISTORY_MAX_BODY,
  deriveChatTitle,
  sanitizeChatMessages,
  sanitizeChatMeta,
} from '@/lib/ai/chatHistory';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const chats = await listChatsByOwner(user.id);
  return NextResponse.json({ chats });
}

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const body = await readJsonBody(request, { maxBytes: CHAT_HISTORY_MAX_BODY });
    const messages = sanitizeChatMessages(body.messages);
    if (messages.length === 0) {
      return NextResponse.json({ error: 'At least one message is required to save a chat.' }, { status: 400 });
    }
    const chat = await createChat(user.id, {
      title: asTrimmedString(body.title, { max: 100, allowEmpty: true }) || deriveChatTitle(messages),
      messages,
      ...sanitizeChatMeta(body),
    });
    return NextResponse.json({ chat }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err, 'Failed to save chat.') }, { status: err?.status || 500 });
  }
}
