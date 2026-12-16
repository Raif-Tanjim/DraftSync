import { NextResponse } from 'next/server';
import { getActiveUser } from '@/lib/auth';
import {
  convertToChecklistHtml,
  fixGrammarAndPunctuation,
  makeTextConcise,
} from '@/lib/grammar';
import { aiAssistSchema } from '@/lib/validation';

export async function POST(request: Request) {
  try {
    await getActiveUser();
    const body = await request.json().catch(() => null);
    const parsed = aiAssistSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid AI assist payload' },
        { status: 400 }
      );
    }

    const { text, mode } = parsed.data;

    // Optional OpenAI enhancement when OPENAI_API_KEY is configured
    const openAiKey = process.env.OPENAI_API_KEY;
    if (openAiKey && mode !== 'checklist') {
      try {
        const prompt =
          mode === 'grammar'
            ? 'Fix all grammar, spelling, capitalization, and punctuation errors in the following text. Return only the corrected text without quotes or commentary.'
            : 'Make the following text more concise and clear while preserving its meaning. Return only the revised text without quotes or commentary.';

        const res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${openAiKey}`,
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            temperature: 0.1,
            messages: [
              { role: 'system', content: prompt },
              { role: 'user', content: text },
            ],
          }),
        });

        if (res.ok) {
          const data = await res.json();
          const result = data.choices?.[0]?.message?.content?.trim();
          if (result) {
            return NextResponse.json({ result, engine: 'openai' });
          }
        }
      } catch {
        // Fall through to deterministic engine
      }
    }

    if (mode === 'checklist') {
      return NextResponse.json({
        result: convertToChecklistHtml(text),
        isHtml: true,
        engine: 'deterministic',
      });
    }

    const result =
      mode === 'concise' ? makeTextConcise(text) : fixGrammarAndPunctuation(text);

    return NextResponse.json({
      result,
      isHtml: false,
      engine: 'deterministic',
    });
  } catch (error) {
    console.error('POST /api/ai/assist error:', error);
    return NextResponse.json({ error: 'Failed to process writing assist' }, { status: 500 });
  }
}
