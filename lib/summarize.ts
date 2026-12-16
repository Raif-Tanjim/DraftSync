export interface DocumentBrief {
  tldr: string[];
  actionItems: string[];
  headings: string[];
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

const ACTION_VERBS =
  /\b(should|must|need to|needs to|target|verify|update|evaluate|roll out|benchmark|export|test|review|confirm|complete|implement|sign|schedule|owner:)\b/i;

export function extractDocumentBrief(title: string, html: string): DocumentBrief {
  const headings: string[] = [];
  const headingMatches = html.matchAll(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/gi);
  for (const match of headingMatches) {
    const clean = stripTags(match[1]);
    if (clean) headings.push(clean);
  }

  const listItems: string[] = [];
  const liMatches = html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi);
  for (const match of liMatches) {
    const clean = stripTags(match[1]);
    if (clean && clean.length > 4) listItems.push(clean);
  }

  // Extract body text without headings for sentence-level TL;DR
  const bodyWithoutHeadings = html.replace(/<h[12][^>]*>[\s\S]*?<\/h[12]>/gi, ' ');
  const plainBody = stripTags(
    bodyWithoutHeadings.replace(/<\/(p|li|div|blockquote)>/gi, '. ')
  );

  const rawSentences = plainBody
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim().replace(/^\.+|\.+$/g, '').trim())
    .filter((s) => s.length >= 18);

  const uniqueSentences: string[] = [];
  const seen = new Set<string>();
  for (const sentence of rawSentences) {
    const key = sentence.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      uniqueSentences.push(sentence.endsWith('.') ? sentence : `${sentence}.`);
    }
  }

  const tldr = uniqueSentences.slice(0, 3);
  if (tldr.length === 0) {
    tldr.push(`Document "${title}" currently has minimal body text.`);
  }

  // Detect action items from list items first, then action-oriented sentences
  const actionItems: string[] = [];
  const seenActions = new Set<string>();

  for (const item of listItems) {
    if (ACTION_VERBS.test(item) || listItems.length <= 5) {
      const normalized = item.toLowerCase();
      if (!seenActions.has(normalized)) {
        seenActions.add(normalized);
        actionItems.push(item);
      }
    }
    if (actionItems.length >= 5) break;
  }

  if (actionItems.length < 3) {
    for (const sentence of uniqueSentences) {
      if (ACTION_VERBS.test(sentence)) {
        const normalized = sentence.toLowerCase();
        if (!seenActions.has(normalized)) {
          seenActions.add(normalized);
          actionItems.push(sentence);
        }
      }
      if (actionItems.length >= 5) break;
    }
  }

  return {
    tldr,
    actionItems,
    headings,
  };
}
