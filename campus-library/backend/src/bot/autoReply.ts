export type AutoReplyIntent =
  | { kind: 'greeting'; text: string }
  | { kind: 'tools'; text: string }
  | { kind: 'upload_guide'; text: string }
  | { kind: 'help_guide'; text: string }
  | { kind: 'direct_request'; text: string; messageType: 'request' | 'help' }
  | { kind: 'search' };

const GREETING_PATTERNS = [
  /^(hi+|hey+|hello+|hlo+|hola|namaste|good\s*(morning|afternoon|evening|night)|start|menu)$/i,
  /^(hi+|hey+|hello+)\s+(there|bot|campus\s*library|sir|madam|admin)!*$/i,
];

const TOOLS_PATTERNS = [
  /\b(convert|converter|conversion|smoothconvert|word\s*to\s*pdf|pdf\s*to\s*word|image\s*to\s*pdf|jpg\s*to\s*pdf|png\s*to\s*pdf|ppt\s*to\s*pdf|excel\s*to\s*pdf|compress\s*pdf|merge\s*pdf|split\s*pdf|pdf\s*tools?)\b/i,
];

const UPLOAD_GUIDE_PATTERNS = [
  /\b(how\s*(to|can\s*i)\s*(upload|submit|share|send)\s*(a\s*)?(pdf|file|notes?|paper|document|material)s?|contribute|want\s*to\s*(upload|share|send)\s*(notes?|pdf|paper))\b/i,
];

const HELP_PATTERNS = [
  /^(help|menu|commands|\?)$/i,
  /\b(how\s*(to|do\s*i)\s*(use|search|download|find)|what\s*can\s*(you|this\s*bot)\s*do|guide)\b/i,
];

const EXPLICIT_ADMIN_REQUEST_PATTERNS = [
  /\b(please\s+add|kindly\s+add|add\s+this|add\s+new|missing|not\s+available|not\s+found|upload\s+this|upload\s+please|need\s+help|issue|problem|error|cannot\s+download|can't\s+download|unable\s+to\s+download|contact\s+admin|message\s+admin|tell\s+admin)\b/i,
];

export function detectAutoReplyIntent(rawText: string, smoothConvertUrl: string): AutoReplyIntent {
  const cleaned = rawText.trim();
  const normalized = cleaned.toLowerCase().replace(/[!?.]+$/g, '').trim();

  if (GREETING_PATTERNS.some((rx) => rx.test(normalized))) {
    return {
      kind: 'greeting',
      text: [
        '👋 Hello! Welcome to *Campus Library*!',
        '',
        'You can browse by department, type a search like `CSE 5th semester TOC 2024`, request missing materials, or open our file conversion tools below.',
      ].join('\n'),
    };
  }

  if (TOOLS_PATTERNS.some((rx) => rx.test(cleaned))) {
    return {
      kind: 'tools',
      text: [
        '🛠 *File & PDF Conversion Tools (SmoothConvert)*',
        '',
        'You can convert Images, Word, PPT, Excel, or compress/merge/split PDFs using SmoothConvert:',
        smoothConvertUrl,
        '',
        'Once your PDF is ready, you can send it right here to submit it to the admin!',
      ].join('\n'),
    };
  }

  if (UPLOAD_GUIDE_PATTERNS.some((rx) => rx.test(cleaned))) {
    return {
      kind: 'upload_guide',
      text: [
        '📤 *How to Submit Notes or Question Papers:*',
        '',
        '1. Just send your *PDF file* (or photo) directly in this chat with a short caption (e.g. Department, Semester, Subject, Year).',
        '2. It will appear immediately in the *Admin Message Box* for review and publishing.',
        '3. Need to convert images or Word docs to PDF first? Tap *SmoothConvert Tools* below!',
      ].join('\n'),
    };
  }

  if (HELP_PATTERNS.some((rx) => rx.test(normalized))) {
    return {
      kind: 'help_guide',
      text: [
        '📖 *How to Use Campus Library Bot:*',
        '',
        '• Tap *Browse Materials* to pick Department → Year → Semester → Subject → Type.',
        '• Or type what you want directly, e.g. `CSE 5th semester TOC 2024` or `ECE notes`.',
        '• Need a missing paper or help? Tap *Request / Message Admin* or type `/request`.',
      ].join('\n'),
    };
  }

  if (EXPLICIT_ADMIN_REQUEST_PATTERNS.some((rx) => rx.test(cleaned))) {
    const isHelp = /\b(issue|problem|error|cannot\s+download|can't\s+download|unable\s+to\s+download|need\s+help|contact\s+admin)\b/i.test(
      cleaned,
    );
    return {
      kind: 'direct_request',
      messageType: isHelp ? 'help' : 'request',
      text: buildRequestAcknowledgement(cleaned, isHelp),
    };
  }

  return { kind: 'search' };
}

export function buildRequestAcknowledgement(messageText: string, isHelp = false): string {
  const yearMatch = messageText.match(/\b(19[89]\d|20\d{2})\b/);
  const semMatch = messageText.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s*(?:sem|semester)\b/i);

  const detectedParts = [
    yearMatch ? `Year ${yearMatch[1]}` : null,
    semMatch ? `Semester ${semMatch[1]}` : null,
  ].filter(Boolean);

  if (isHelp) {
    return [
      '✅ We received your help message and forwarded it to the *Admin Message Box*.',
      '',
      'Our administrator will review your issue and reply to you right here on Telegram shortly.',
    ].join('\n');
  }

  const contextNote =
    detectedParts.length > 0 ? ` (${detectedParts.join(', ')})` : '';

  return [
    `✅ Your document request${contextNote} has been forwarded to the *Admin Message Box*!`,
    '',
    'Once the administrator uploads or replies to your request, you will receive a message right here.',
  ].join('\n');
}

export function buildSuggestedAdminReply(params: {
  messageType: 'request' | 'help' | 'document_submission';
  messageText: string;
  fileName?: string | null;
}): string {
  if (params.messageType === 'document_submission') {
    const fileLabel = params.fileName ? `"${params.fileName}"` : 'your document';
    return `Thank you for submitting ${fileLabel}! Our admin has reviewed it and uploaded it to Campus Library so all students can access it.`;
  }

  if (params.messageType === 'help') {
    if (/\b(download|open|pdf)\b/i.test(params.messageText)) {
      return 'Hi! Please tap the document button (📥) in @CampusLibraryStudyBot and wait a moment for Telegram to deliver the PDF, then tap the file to open or save it. Let us know if you still face any issue!';
    }
    return 'Hi! Thanks for reaching out to Campus Library. We have checked your inquiry—you can browse all published PDFs via /start or search directly by department, semester, and subject.';
  }

  const yearMatch = params.messageText.match(/\b(19[89]\d|20\d{2})\b/);
  const topicSnippet = params.messageText.replace(/\b(please\s+add|kindly\s+add|add|upload|need|want|requested\s+material:)\b/gi, '').trim().slice(0, 80);
  const label = topicSnippet || (yearMatch ? `${yearMatch[1]} study material` : 'your requested material');
  return `Hi! Good news — we have uploaded "${label}" to Campus Library. Open @CampusLibraryStudyBot and search or browse by department & semester to download the PDF!`;
}
