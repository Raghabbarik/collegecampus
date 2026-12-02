export interface DepartmentRef {
  id: string;
  name: string;
  code: string;
}

export interface SubjectRef {
  id: string;
  department_id: string;
  academic_year_id: string;
  semester_id: string;
  name: string;
  code: string;
}

export interface CategoryRef {
  id: string;
  name: string;
  slug: string;
}

export interface ParsedSearchQuery {
  raw: string;
  permanentId: string | null;
  examYear: number | null;
  semesterNumber: number | null;
  yearNumber: number | null;
  departmentIds: string[];
  subjectIds: string[];
  categoryIds: string[];
  keywords: string[];
}

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'for',
  'from',
  'in',
  'of',
  'on',
  'or',
  'pdf',
  'pdfs',
  'please',
  'send',
  'give',
  'me',
  'the',
  'to',
  'with',
  'sem',
  'semester',
  'year',
  'paper',
  'papers',
  'material',
  'materials',
  'study',
]);

const CATEGORY_SYNONYMS: Array<{ slug: string; phrases: string[] }> = [
  {
    slug: 'previous-year-questions',
    phrases: [
      'previous year questions',
      'previous year question',
      'question paper',
      'question papers',
      'past paper',
      'past papers',
      'exam paper',
      'exam papers',
      'previous year',
      'pyq',
      'pyqs',
      'qp',
    ],
  },
  {
    slug: 'important-questions',
    phrases: ['important questions', 'important question', 'imp questions', 'important', 'imp'],
  },
  {
    slug: 'lab-manuals',
    phrases: ['lab manuals', 'lab manual', 'practical manual', 'practicals', 'manual', 'lab'],
  },
  {
    slug: 'assignments',
    phrases: ['assignments', 'assignment', 'tutorial', 'tutorials'],
  },
  {
    slug: 'syllabus',
    phrases: ['syllabus', 'syllabi', 'curriculum'],
  },
  {
    slug: 'notes',
    phrases: ['lecture notes', 'handouts', 'handout', 'notes', 'note'],
  },
];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function parseStudentSearchQuery(
  rawInput: string,
  catalog: {
    departments: DepartmentRef[];
    subjects: SubjectRef[];
    categories: CategoryRef[];
  },
): ParsedSearchQuery {
  const raw = rawInput.trim();
  const permMatch = raw.match(/\b(DOC-[A-Z0-9]{6,16})\b/i);
  if (permMatch) {
    return {
      raw,
      permanentId: permMatch[1].toUpperCase(),
      examYear: null,
      semesterNumber: null,
      yearNumber: null,
      departmentIds: [],
      subjectIds: [],
      categoryIds: [],
      keywords: [],
    };
  }

  let working = raw.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

  // 1. Extract 4-digit exam year (1980-2100)
  let examYear: number | null = null;
  const yearMatch = working.match(/\b(19[89]\d|20\d{2}|2100)\b/);
  if (yearMatch) {
    examYear = Number(yearMatch[1]);
    working = working.replace(yearMatch[0], ' ').replace(/\s+/g, ' ').trim();
  }

  // 2. Extract semester number (e.g., "5th semester", "sem 3", "semester 5", "s5")
  let semesterNumber: number | null = null;
  const semPatterns = [
    /\b(\d{1,2})(?:st|nd|rd|th)?\s*(?:semester|sem)\b/,
    /\b(?:semester|sem)\s*(\d{1,2})\b/,
    /\bs(\d{1,2})\b/,
  ];
  for (const pattern of semPatterns) {
    const m = working.match(pattern);
    if (m) {
      const n = Number(m[1]);
      if (n >= 1 && n <= 16) {
        semesterNumber = n;
        working = working.replace(m[0], ' ').replace(/\s+/g, ' ').trim();
        break;
      }
    }
  }

  // 3. Extract academic year number (e.g., "2nd year", "year 3")
  let yearNumber: number | null = null;
  const acadYearMatch =
    working.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s*year\b/) ||
    working.match(/\byear\s*(\d{1,2})\b/);
  if (acadYearMatch) {
    const n = Number(acadYearMatch[1]);
    if (n >= 1 && n <= 10) {
      yearNumber = n;
      working = working.replace(acadYearMatch[0], ' ').replace(/\s+/g, ' ').trim();
    }
  }

  // 4. Match categories via synonyms + category names
  const categoryIds = new Set<string>();
  const slugToCategory = new Map(catalog.categories.map((c) => [c.slug.toLowerCase(), c.id]));

  for (const entry of CATEGORY_SYNONYMS) {
    const catId = slugToCategory.get(entry.slug);
    if (!catId) continue;
    for (const phrase of entry.phrases) {
      const rx = new RegExp(`\\b${escapeRegExp(phrase)}\\b`, 'i');
      if (rx.test(working)) {
        categoryIds.add(catId);
        working = working.replace(rx, ' ').replace(/\s+/g, ' ').trim();
      }
    }
  }
  for (const cat of catalog.categories) {
    const nameLower = cat.name.toLowerCase();
    const rx = new RegExp(`\\b${escapeRegExp(nameLower)}\\b`, 'i');
    if (rx.test(working)) {
      categoryIds.add(cat.id);
      working = working.replace(rx, ' ').replace(/\s+/g, ' ').trim();
    }
  }

  // 5. Match departments by code or meaningful name words
  const departmentIds = new Set<string>();
  const remainingTokens = working.split(' ').filter(Boolean);
  const consumedForDept = new Set<string>();

  for (const dept of catalog.departments) {
    const codeParts = dept.code
      .toLowerCase()
      .split(/[\s/_-]+/)
      .filter((p) => p.length >= 2);
    const nameWords = dept.name
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && w !== 'engineering' && w !== 'department');

    const matchedCodeParts = remainingTokens.filter(
      (t) => t === dept.code.toLowerCase() || codeParts.includes(t),
    );
    if (matchedCodeParts.length > 0) {
      departmentIds.add(dept.id);
      matchedCodeParts.forEach((p) => consumedForDept.add(p));
      continue;
    }

    for (const token of remainingTokens) {
      if (token.length >= 4 && nameWords.some((nw) => nw === token || nw.startsWith(token))) {
        departmentIds.add(dept.id);
        consumedForDept.add(token);
      }
    }
  }

  // 6. Match subjects by code or name tokens
  const tokensAfterDept = remainingTokens.filter((t) => !consumedForDept.has(t));
  const candidateSubjects =
    departmentIds.size > 0
      ? catalog.subjects.filter((s) => departmentIds.has(s.department_id))
      : catalog.subjects;

  const subjectIds = new Set<string>();
  const consumedForSubject = new Set<string>();

  for (const subj of candidateSubjects) {
    const codeLower = subj.code.toLowerCase();
    const codeParts = codeLower.split(/[\s/_-]+/).filter((p) => p.length >= 2);
    const matchedSubjCode = tokensAfterDept.filter(
      (t) => t === codeLower || codeParts.includes(t),
    );
    if (matchedSubjCode.length > 0) {
      subjectIds.add(subj.id);
      matchedSubjCode.forEach((p) => consumedForSubject.add(p));
      continue;
    }

    const subjWords = subj.name
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));

    const matchedWords = tokensAfterDept.filter((t) => subjWords.includes(t));
    if (
      matchedWords.length >= 2 ||
      (subjWords.length === 1 && matchedWords.length === 1) ||
      (matchedWords.length === 1 && matchedWords[0].length >= 5)
    ) {
      subjectIds.add(subj.id);
      matchedWords.forEach((w) => consumedForSubject.add(w));
    }
  }

  const keywords = tokensAfterDept.filter(
    (t) => !consumedForSubject.has(t) && !STOP_WORDS.has(t) && t.length >= 2,
  );

  return {
    raw,
    permanentId: null,
    examYear,
    semesterNumber,
    yearNumber,
    departmentIds: Array.from(departmentIds),
    subjectIds: Array.from(subjectIds),
    categoryIds: Array.from(categoryIds),
    keywords,
  };
}
