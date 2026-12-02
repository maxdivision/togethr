export type Prompt = { kind: string; text: string };

/** Shown by the card every third day of a streak. One small thing to do or ask. */
export const PROMPTS: Prompt[] = [
  { kind: 'Tonight', text: 'One of you picks the film. The other makes the snacks.' },
  { kind: 'Ask', text: 'What did I do this week that you liked and never said?' },
  { kind: 'Ten minutes', text: 'Ten minutes tonight with both phones in another room.' },
  { kind: 'Remember', text: 'Tell each other about the day you met.' },
  { kind: 'Go out', text: 'Pick a street neither of you has walked. Go before dark.' },
];

export const SUGGESTED_HABITS = [
  'Morning Run',
  'Hydration',
  'Read',
  'Lights Out',
  'Meditate',
  'Stretch',
  'Walk',
  'No Sugar',
];
