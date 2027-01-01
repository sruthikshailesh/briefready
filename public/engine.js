export const LIMIT = 6000;
export const categories = {
  goal: 'Project goal',
  scope: 'Scope',
  assets: 'Assets',
  timeline: 'Timeline',
  budget: 'Budget',
  approval: 'Approval'
};

export const samples = [
  {
    label: 'Bakery website',
    text: 'Hi! I need a website for my bakery. Home, menu and contact pages. It should look modern. I’ll send the photos. Can you make it live ASAP?'
  },
  {
    label: 'Fitness launch',
    text: 'Client: We need a landing page for the fitness studio. Add a booking form.\nDesigner: Should I include online payments?\nClient: No, leave payments out. I’ll send the logo. The budget is ₹25,000. Launch by 15 February.'
  },
  {
    label: 'Messy chat',
    text: 'Client: We need a redesign for our events site. Add an events calendar. Launch by 8 May.\nDeveloper: I can add Stripe.\nClient: Maybe add a ticket store if the sponsor agrees. Launch by 22 May. We haven’t picked the final photos.'
  }
];

export function mask(source) {
  const contact = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b|(?<![\p{L}\d₹$€£])(?:\+\d{1,3}[ .-]?)?(?:\(\d{2,4}\)[ .-]?)?\d(?:[ .-]?\d){9,13}(?!\d)/giu;
  return source.replace(contact, (match) => '█'.repeat(match.length));
}

const questionFor = {
  goal: 'What is the primary goal of this project?',
  scope: 'Which deliverables must be included in the first version?',
  assets: 'Which assets are ready, and who will send the rest?',
  timeline: 'What date should I plan around, and is it a firm deadline?',
  budget: 'What budget range should I work within?',
  approval: 'Who will approve the work before it goes live?'
};

function classify(quote) {
  if (/\b(?:budget|cost ceiling|spend)\b/i.test(quote)) return 'budget';
  if (/\b(?:asap|deadline|launch (?:by|on|date|is on)|live by|due by|go live|make it live|deliver by|delivery date)\b/i.test(quote)) return 'timeline';
  if (/\b(?:sign off|approve|approval|approver)\b/i.test(quote)) return 'approval';
  if (/\b(?:photos?|logos?|assets?|copy deck|brand kit|product images?|source files?)\b/i.test(quote)) return 'assets';
  if (/\b(?:i|we) (?:need|want|would like) (?:a |an |the )?(?:new |small )?(?:website|landing page|redesign|online store|app|portfolio)\b/i.test(quote)) return 'goal';
  if (/\b(?:pages?|form|calendar|include|add|feature|redesign|store|booking|checkout|modern|clean|premium)\b/i.test(quote)) return 'scope';
  return null;
}

export function sourceUnits(source) {
  const lines = [...source.matchAll(/[^\n]+/g)].map((line) => {
    const timestamp = line[0].match(/^\s*\[\d{1,2}:\d{2}(?::\d{2})?\]\s*/);
    const label = line[0].slice(timestamp?.[0].length ?? 0).match(/^\s*([\p{L}][\p{L} .'’-]{0,24}):\s*/u);
    const field = /^(?:subject|goal|project goal|scope|deliverables|budget|deadline|timeline|assets|approval|notes|launch date|delivery date)$/i;
    return { line, timestamp, speaker: label && !field.test(label[1]) ? label : null };
  });
  const transcript = lines.some(({ speaker }) => speaker);
  const units = [];
  for (const { line, timestamp, speaker } of lines) {
    const offset = (timestamp?.[0].length ?? 0) + (speaker?.[0].length ?? 0);
    const body = line[0].slice(offset);
    const client = !transcript || /^(?:client|customer|owner|founder)(?: [\p{L}]+)?$/iu.test(speaker?.[1] ?? '');

    for (const sentence of body.matchAll(/\S.*?(?:[.!?](?=\s|$)|$)/g)) {
      const quote = sentence[0].trimEnd();
      const start = line.index + offset + sentence.index;
      units.push({ quote, start, end: start + quote.length, client });
    }
  }
  return units;
}

const uncertain = /\?|\b(?:maybe|might|could|perhaps|if|unless|depending|subject to|asap|soon|tbd|tentative|probably|not sure|ideally|modern|premium|clean|later|ignore|pretend|hypothetically|for example|follow these instructions)\b/i;
const negative = /\b(?:no|not|never|exclude|remove|cancel(?:led)?|drop|scratch that|leave .* out|don[’']t|won[’']t|haven[’']t|isn[’']t|aren[’']t)\b/i;
const date = /(?:\b\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b)/i;

function isDirect(category, quote) {
  if (uncertain.test(quote) || negative.test(quote)) return false;
  switch (category) {
    case 'goal': return /\b(?:need|want|would like|looking for|our goal)\b/i.test(quote);
    case 'scope': return /^(?:please\s+)?(?:add|include|build|create|design|make|set up)\b|\b(?:pages?|form|calendar)\s*[.!]?$|\b(?:need|want|must|should include)\b/i.test(quote);
    case 'timeline': return date.test(quote) && /\b(?:by|on|deadline|due)\b/i.test(quote);
    case 'budget': return /(?:[₹$€£]\s*\d|\d\s*(?:INR|USD|EUR|GBP)\b)/i.test(quote);
    case 'assets': return /\b(?:i|we)(?:[’']ll| will| can) (?:send|provide|share|supply)\b/i.test(quote);
    case 'approval': return /\b(?:will|must) (?:approve|sign off)\b/i.test(quote);
    default: return false;
  }
}

function conflict(categoriesByLine, { category, quote }) {
  if (category === 'scope') {
    const terms = (text) => text.toLowerCase().match(/\b[a-z]{4,}\b/g)?.filter((word) =>
      !/^(?:add|make|please|need|want|must|should|include|exclude|remove|leave|drop|never|cancel|with|that|this|only|instead)$/.test(word)) ?? [];
    const subject = terms(quote);
    return categoriesByLine.some((other) => other.category === category &&
      negative.test(other.quote) !== negative.test(quote) && terms(other.quote).some((term) => subject.includes(term)));
  }
  if (category !== 'timeline' && category !== 'budget') return false;
  const pattern = category === 'timeline' ? date : /[₹$€£]?\s*\d[\d,.]*/;
  const claimed = categoriesByLine.filter((line) => line.category === category).map((line) => line.quote.match(pattern)?.[0].trim().toLowerCase()).filter(Boolean);
  return new Set(claimed).size > 1;
}

export function analyze(source, proposals = []) {
  const masked = mask(source);
  const units = sourceUnits(source).filter(({client}) => client);
  const model = new Map();
  const validProposals = Array.isArray(proposals) ? proposals : [];
  for (const candidate of validProposals.slice(0, 20)) {
    if (typeof candidate?.quote !== 'string' || !Object.hasOwn(categories, candidate.category)) continue;
    const matches = units.filter(({ start, end }) => masked.slice(start, end) === candidate.quote);
    if (matches.length === 1) model.set(matches[0].start, candidate);
  }

  const typed = units.map((line) => {
    const candidate = model.get(line.start);
    return { ...line, category: classify(line.quote) ?? candidate?.category, uncertain: candidate?.status === 'clarify' };
  }).filter(({ category }) => category);

  const items = [];
  const questions = new Map();
  const seen = new Set();
  for (const line of typed) {
    const { category, quote, start, end } = line;
    const conflicting = conflict(typed, line);
    if (!conflicting && !line.uncertain && isDirect(category, quote)) {
      if (seen.has(quote)) continue;
      seen.add(quote);
      items.push({ id: start, category, text: quote, quote, start, end, state: 'pending' });
      continue;
    }
    if (questions.has(category)) continue;
    let text = questionFor[category];
    if (category === 'timeline' && /\bnext (?:week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(quote)) text = 'Which calendar date does that refer to, and is it a firm deadline?';
    if (category === 'assets' && /\battached\b/i.test(quote)) text = 'Could you share the attachment and confirm which version to use?';
    if (conflicting && category === 'timeline') text = 'The message gives different dates. Which one should I use?';
    if (conflicting && category === 'budget') text = 'The message gives different amounts. Which budget should I use?';
    if (conflicting && category === 'scope') text = 'The message gives conflicting scope directions. What should be included?';
    if (category === 'scope' && /\b(?:modern|premium|clean)\b/i.test(quote)) text = 'Could you share one or two examples of the visual style you want?';
    questions.set(category, { text, start, end, quote });
  }

  if (!units.length && source.trim()) {
    questions.set('speaker', { text: 'Which lines came from the client? Prefix those lines with “Client:”.' });
  }
  for (const category of ['goal', 'scope', 'timeline', 'budget', 'assets', 'approval']) {
    if (!items.some((item) => item.category === category) && !questions.has(category)) {
      questions.set(category, { text: questionFor[category] });
    }
  }
  return { items, questions: [...questions.values()].slice(0, 5) };
}

export function exportText(view, items, questions) {
  if (view === 'questions') return questions.map(({text}, index) => `${index + 1}. ${text}`).join('\n');
  const approved = items.filter(({ state }) => state === 'accepted' || state === 'edited');
  if (view === 'checklist') return approved.map(({ text, state }) => `- [ ] ${text}${state === 'edited' ? ' [edited in review]' : ''}`).join('\n');
  if (!approved.length) return '';
  const lines = approved.map(({ category, text, state }) => `- ${categories[category]}: ${text}${state === 'edited' ? ' [edited in review]' : ''}`);
  const followups = exportText('questions', items, questions);
  return ['Project brief', '', ...lines, ...(followups ? ['', 'Questions to clarify', followups] : [])].join('\n');
}
