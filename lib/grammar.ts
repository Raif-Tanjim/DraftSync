const TYPO_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bteh\b/gi, 'the'],
  [/\brecieve\b/gi, 'receive'],
  [/\bseperate\b/gi, 'separate'],
  [/\boccured\b/gi, 'occurred'],
  [/\bdefinately\b/gi, 'definitely'],
  [/\buntill\b/gi, 'until'],
  [/\bwich\b/gi, 'which'],
  [/\bbecuase\b/gi, 'because'],
  [/\balot\b/gi, 'a lot'],
  [/\bits a\b/gi, "it's a"],
  [/\bdont\b/gi, "don't"],
  [/\bcant\b/gi, "can't"],
  [/\bwont\b/gi, "won't"],
  [/\bshould of\b/gi, 'should have'],
  [/\bcould of\b/gi, 'could have'],
  [/\bwould of\b/gi, 'would have'],
  [/\bim\b/gi, "I'm"],
  [/\bi\b/g, 'I'],
];

function preserveCaseMatch(original: string, replacement: string): string {
  if (original === original.toUpperCase() && original.length > 1) {
    return replacement.toUpperCase();
  }
  if (original[0] === original[0].toUpperCase() && replacement[0] !== replacement[0].toUpperCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

export function fixGrammarAndPunctuation(input: string): string {
  const lines = input.replace(/\r\n/g, '\n').split('\n');

  const fixedLines = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return '';

    let text = trimmed;

    // Collapse multiple spaces
    text = text.replace(/[ \t]{2,}/g, ' ');

    // Ensure space after commas and periods followed by letters (ignoring decimals/URLs)
    text = text.replace(/,([A-Za-z])/g, ', $1');
    text = text.replace(/([a-z])\.([A-Z])/g, '$1. $2');

    // Apply common spelling & grammar fixes
    for (const [pattern, replacement] of TYPO_REPLACEMENTS) {
      text = text.replace(pattern, (match) => preserveCaseMatch(match, replacement));
    }

    // Capitalize first letter of the line and after sentence-ending punctuation
    text = text.replace(/^([a-z])/, (_m, ch: string) => ch.toUpperCase());
    text = text.replace(/([.!?]\s+)([a-z])/g, (_m, sep: string, ch: string) => {
      return `${sep}${ch.toUpperCase()}`;
    });

    // Add terminal period if line ends with an alphanumeric character and looks like a sentence
    if (/[a-zA-Z0-9)]$/.test(text) && text.split(/\s+/).length >= 3) {
      text = `${text}.`;
    }

    return text;
  });

  return fixedLines.join('\n').trim();
}

export function makeTextConcise(input: string): string {
  let text = fixGrammarAndPunctuation(input);
  const fillerPatterns: Array<[RegExp, string]> = [
    [/\bin order to\b/gi, 'to'],
    [/\bdue to the fact that\b/gi, 'because'],
    [/\bat this point in time\b/gi, 'now'],
    [/\bit is important to note that\s+/gi, ''],
    [/\bbasically,\s+/gi, ''],
    [/\bactually,\s+/gi, ''],
    [/\bin my opinion,\s+/gi, ''],
  ];

  for (const [pattern, replacement] of fillerPatterns) {
    text = text.replace(pattern, replacement);
  }

  // Re-capitalize sentence starts after removing leading fillers
  text = text.replace(/^([a-z])/, (_m, ch: string) => ch.toUpperCase());
  text = text.replace(/([.!?]\s+)([a-z])/g, (_m, sep: string, ch: string) => {
    return `${sep}${ch.toUpperCase()}`;
  });
  return text.replace(/[ \t]{2,}/g, ' ').trim();
}

export function convertToChecklistHtml(input: string): string {
  const items = input
    .replace(/\r\n/g, '\n')
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((s) => s.length > 0);

  if (items.length === 0) {
    return '<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>New task</p></li></ul>';
  }

  const escaped = items.map((item) =>
    item
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
  );

  return `<ul data-type="taskList">${escaped
    .map(
      (item) =>
        `<li data-type="taskItem" data-checked="false"><p>${item}</p></li>`
    )
    .join('')}</ul>`;
}
