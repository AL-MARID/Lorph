export interface ExtractedRelatedQuestionsResult {
  cleanContent: string;
  relatedQuestions: string[];
}

export function sanitizeRelatedQuestion(raw: string): string {
  return String(raw || '')
    .replace(/<<|>>/g, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`]*`/g, '')
    .replace(
      /^(?:[^\p{L}\p{N}]+|(?:return\s+\d+|std::\w+|import\s+\w+|const\s+\w+|def\s+\w+|console\.\w+)[^\p{L}\p{N}]*)+/giu,
      ''
    )
    .replace(/[;\}{><~`'"\\]+/g, (m) => (m === "'" ? "'" : ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

export function isConversationalFillerQuestion(q: string): boolean {
  const lower = q.toLowerCase().trim();
  if (
    lower.includes('هل يمكنني مساعدتك') ||
    lower.includes('هل ترغب في معرفة المزيد') ||
    lower.includes('هل تريد معرفة المزيد') ||
    lower.includes('هل تود معرفة') ||
    lower.includes('هل لديك أي استفسار') ||
    lower.includes('هل لديك اسئلة اخرى') ||
    lower.includes('هل لديك أسئلة أخرى') ||
    lower.includes('هل تحتاج الى مساعدة') ||
    lower.includes('هل تحتاج إلى مساعدة') ||
    lower.includes('كيف يمكنني مساعدتك') ||
    lower.includes('بماذا أستطيع مساعدتك') ||
    lower.includes('would you like to know more') ||
    lower.includes('can i help you with anything else') ||
    lower.includes('do you have any questions') ||
    lower.includes('how can i assist you further') ||
    lower.includes('how can i help you further')
  ) {
    return true;
  }
  // Reject passive readiness claims AND model-to-user offers ("Would you like me to...", "هل تود أن...", "هل تحب...", "أقترح أن...")
  // Follow-up chips are sent FROM the user TO the model, so they must be written strictly in the user's voice.
  return (
    /^(?:تفضل[،,]?\s*(?:أنا\s*)?(?:مستعد|جاهز)|(?:أنا|انا)\s+(?:مستعد|جاهز)\s+(?:للمساعدة|للبدء)|كيف\s+يمكنني\s+مساعدت|بماذا\s+أستطيع\s+مساعدت|هل\s+(?:لديك|توجد)\s+(?:أي\s+)?(?:أسئلة|استفسارات)\s+أخرى|هل\s+تحتاج\s+(?:إلى|الى)\s+مساعدة|هل\s+(?:تريد|تود|تحب|ترغب)\s+(?:أن|مني|منا|في\s+(?:أن|الاطلاع|معرفة|مناقشة|فحص|تجربة|متابعة))|هل\s+(?:تحب|تود|تريد)\b|[أا]يمكنني\s+(?:أن\s+)?(?:أساعد|أشرح|أفحص|أبدأ|أقدم|أقترح|مساعد)|هل\s+[أا]ستطيع\s+(?:أن\s+)?(?:أساعد|أشرح|أفحص|مساعد)|[أا]قترح\s+(?:أن|عليك)|يمكننا\s+(?:أن|الآن)|هل\s+ننتقل\s+(?:إلى|الى)|هل\s+(?:أشرح|أفحص|أبدأ|نستعرض|نحلل|نقوم\s+ب|أساعدك|أكمل|نكمل)|أخبرني\s+إذا\s+(?:كنت|أردت))(?=$|[\s.،,!؟\u0600-\u06FF]*$|\s)/i.test(
      lower
    ) ||
    /^(?:how can i\s+(?:help|assist)|let me know if you\s+(?:need|have|want)|i am ready to\s+(?:help|assist)|feel free to ask|anything else you\s+(?:need|want)|want me to\b|do you want\s+(?:me\s+to|to\s+(?:continue|check|see|explore))|would you\s+(?:like|prefer|care)\s+(?:me\s+to|to\s+(?:know|explore|review|check|see|try|dive))|can\s+(?:i|we)\s+(?:help|explain|assist|walk|check|move\s+on|explore|dive|start|try)|could\s+(?:i|we)\s+(?:help|assist|move\s+on)|let'?s\s+(?:explore|check|look|dive|move|review|start)|how about\s+(?:i|we)\s+|shall\s+(?:i|we)\s+|should\s+(?:i|we)\s+)\b/i.test(
      lower
    )
  );
}

export function isPlaceholderQuestionEcho(q: string): boolean {
  const trimmed = q.trim();
  return (
    /^multi-dimensional investigative question\s*\d*$/i.test(trimmed) ||
    /^investigative question\s*\d*$/i.test(trimmed) ||
    /^follow-up question\s*\d*$/i.test(trimmed) ||
    /^question\s*\d*(?:\s*here)?$/i.test(trimmed) ||
    /^q\s*\d+$/i.test(trimmed) ||
    /^(?:ال)?سؤال\s*(?:تحقيقي|متابعة|مقترح)?\s*(?:\d+|الأول|الثاني|الثالث|الرابع|الخامس)?$/i.test(
      trimmed
    ) ||
    /^write\s+specific\s+follow-?up/i.test(trimmed)
  );
}

export function isInternalMarkerJunk(q: string): boolean {
  const trimmed = q.trim();
  if (!trimmed) return true;
  return (
    /(?:RELATED_QUESTIONS|FOLLOW_UP_QUESTIONS|RELATED_FOLLOW)/i.test(trimmed) ||
    /---+|===+/.test(trimmed) ||
    /^[\d.\-_*#<>:•\s]+$/.test(trimmed) ||
    isPlaceholderQuestionEcho(trimmed)
  );
}

export function isValidRelatedQuestion(q: string): boolean {
  return (
    q.length >= 6 &&
    /[\p{L}]/u.test(q) &&
    !isConversationalFillerQuestion(q) &&
    !isInternalMarkerJunk(q)
  );
}

const RELATED_MARKER_RE =
  /(?:(?:^|\n)[ \t]*(?:---|===|\*\*)?[ \t]*|(?:---|===)[ \t]*)(?:RELATED_QUESTIONS|FOLLOW_UP_QUESTIONS)[ \t]*(?:---|===|\*\*)?[ \t]*(?:\n|$)/i;

const ANGLE_QUESTION_LINE_RE =
  /(?:^|\n)[ \t]*(?:[-*•]\s*)?<<[^\n<>]{6,180}>>[ \t]*(?=\n|$)/;

/**
 * Finds the earliest index where a RELATED_QUESTIONS delimiter or a standalone `<<...>>`
 * follow-up block begins so streaming output can stop flushing before raw markers leak.
 */
export function findRelatedQuestionMarkerIndex(text: string): number {
  if (!text) return -1;
  const markerMatch = text.match(RELATED_MARKER_RE);
  const angleMatch = text.match(ANGLE_QUESTION_LINE_RE);
  const candidates = [markerMatch?.index, angleMatch?.index].filter(
    (idx): idx is number => typeof idx === 'number' && idx >= 0
  );
  if (candidates.length === 0) return -1;
  return Math.min(...candidates);
}

/**
 * Computes a conservative stream flush cutoff so partial trailing delimiter prefixes
 * like `\n---RELATED` or `\n<<What should` are held back until disambiguated.
 */
export function computeSafeStreamHoldbackIndex(text: string): number {
  if (!text) return 0;

  let limit = text.length;

  // Guard against incomplete trailing `<<...` line
  const lastAngle = text.lastIndexOf('<<');
  if (lastAngle >= 0 && !text.slice(lastAngle).includes('\n') && !text.slice(lastAngle).includes('>>')) {
    limit = Math.min(limit, lastAngle);
  }

  // Guard against incomplete trailing `---RELATED_QUESTIONS---` / `---FOLLOW_UP_QUESTIONS---` prefix
  const lastNl = text.lastIndexOf('\n');
  const lineStart = lastNl === -1 ? 0 : lastNl + 1;
  const tailRaw = text.slice(lineStart);
  const tailUpper = tailRaw.trim().toUpperCase();

  if (tailUpper.length > 0 && tailUpper.length <= 36) {
    const strippedTail = tailUpper.replace(/^[-=\s*]+/, '');
    const startsDashRun = tailUpper === '-' || tailUpper === '--' || (tailUpper.startsWith('---') && tailUpper.length <= 6);
    const matchesMarkerPrefix =
      strippedTail.length >= 1 &&
      ('RELATED_QUESTIONS---'.startsWith(strippedTail) ||
        'FOLLOW_UP_QUESTIONS---'.startsWith(strippedTail));

    if ((tailUpper.startsWith('---') && tailUpper.length <= 6) || (tailRaw.trimStart().startsWith('-') && startsDashRun) || matchesMarkerPrefix) {
      limit = Math.min(limit, lastNl === -1 ? 0 : lastNl);
    }
  }

  return Math.max(0, limit);
}

export function extractRelatedQuestionsFromOutput(rawText: string): ExtractedRelatedQuestionsResult {
  if (!rawText || typeof rawText !== 'string') {
    return { cleanContent: '', relatedQuestions: [] };
  }

  const trimmedInput = rawText.trimEnd();
  if (!trimmedInput) {
    return { cleanContent: '', relatedQuestions: [] };
  }

  const angleMatches = Array.from(trimmedInput.matchAll(/<<([^\n<>]{3,180})>>/g));
  let questions = angleMatches
    .map((m) => sanitizeRelatedQuestion(m[1]))
    .filter(isValidRelatedQuestion)
    .slice(0, 5);

  let mainBody = trimmedInput;
  const markerExec = trimmedInput.match(RELATED_MARKER_RE);

  if (markerExec && markerExec.index !== undefined) {
    mainBody = trimmedInput.substring(0, markerExec.index).trimEnd();
    if (questions.length === 0) {
      const afterMarker = trimmedInput.substring(markerExec.index + markerExec[0].length);
      const parsedLines: string[] = [];
      for (const line of afterMarker.split('\n')) {
        const cleanLine = sanitizeRelatedQuestion(
          line.replace(/^(?:\d+[\.\)]|[-*•]|<<|>>|\*\*|\bQ\d+:\s*)+/gi, '')
        );
        if (isValidRelatedQuestion(cleanLine)) {
          parsedLines.push(cleanLine);
        }
      }
      questions = parsedLines.slice(0, 5);
    }
  } else {
    const standaloneAngleIdx = trimmedInput.search(ANGLE_QUESTION_LINE_RE);
    if (standaloneAngleIdx >= 0) {
      mainBody = trimmedInput.substring(0, standaloneAngleIdx).trimEnd();
    }
  }

  // Strip any lingering partial markers or inline marker lines from cleanContent
  mainBody = mainBody
    .replace(
      /(?:^|\n)[ \t]*(?:---|===|\*\*)?[ \t]*(?:RELATED_QUESTIONS|FOLLOW_UP_QUESTIONS)[ \t]*(?:---|===|\*\*)?[ \t]*(?=\n|$)/gi,
      ''
    )
    .replace(/(?:---|===)[ \t]*(?:RELATED_QUESTIONS|FOLLOW_UP_QUESTIONS)[ \t]*(?:---|===)?/gi, '')
    .trimEnd();

  const deduped: string[] = [];
  const seen = new Set<string>();
  for (const q of questions) {
    const key = q.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(q);
    }
  }

  return {
    cleanContent: mainBody,
    relatedQuestions: deduped.slice(0, 4),
  };
}
