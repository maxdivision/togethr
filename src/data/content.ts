export type Prompt = { kind: string; text: string };

/**
 * One card per closed day. Both phones must land on the same card, so the day's streak number
 * chooses it — never a random pick, which would hand the two of you different cards.
 *
 * Keep them short enough to read on a sealed card, doable the same evening, and free of anything
 * that assumes money, a car, children, or living in the same place. A card that cannot be done
 * tonight is a card that gets dismissed.
 */
export const PROMPTS: Prompt[] = [
  { kind: 'Tonight', text: 'One of you picks the film. The other makes the snacks.' },
  { kind: 'Ask', text: 'What did I do this week that you liked and never said?' },
  { kind: 'Ten minutes', text: 'Ten minutes tonight with both phones in another room.' },
  { kind: 'Remember', text: 'Tell each other about the day you met.' },
  { kind: 'Go out', text: 'Pick a street neither of you has walked. Go before dark.' },
  { kind: 'Say it', text: 'Name one thing the other is better at than they think.' },
  { kind: 'Small thing', text: 'Do one chore that is usually the other person’s. Do not announce it.' },
  { kind: 'Ask', text: 'What were you like at nineteen?' },
  { kind: 'Tonight', text: 'Cook one thing together. One pan, two pairs of hands.' },
  { kind: 'Notice', text: 'Say the first thing you noticed about them. The real one.' },
  { kind: 'Ten minutes', text: 'Sit outside together for ten minutes. No plan, no phones.' },
  { kind: 'Ask', text: 'What is something you want to try but keep putting off?' },
  { kind: 'Remember', text: 'Find the oldest photo of the two of you. Look at it together.' },
  { kind: 'Say it', text: 'Thank them for something they do so often you stopped seeing it.' },
  { kind: 'Go out', text: 'Walk somewhere with no destination. Turn back when one of you says so.' },
  { kind: 'Tonight', text: 'Play each other one song that meant something that year.' },
  { kind: 'Ask', text: 'What would a good ordinary Tuesday look like for you?' },
  { kind: 'Small thing', text: 'Make them the drink they make themselves, the way they make it.' },
  { kind: 'Notice', text: 'Tell them one thing they did today that you were quietly glad about.' },
  { kind: 'Ask', text: 'What is a thing you believed at twenty that you no longer believe?' },
  { kind: 'Ten minutes', text: 'Ten minutes where only one of you talks. Then swap.' },
  { kind: 'Remember', text: 'What was the first thing you were ever nervous to tell them?' },
  { kind: 'Tonight', text: 'Eat with the lights low and nothing playing. Just the two of you.' },
  { kind: 'Say it', text: 'Finish out loud: the thing I would miss most is…' },
  { kind: 'Go out', text: 'Go back to a place from early on. Stay fifteen minutes.' },
  { kind: 'Ask', text: 'What does being looked after look like to you?' },
  { kind: 'Small thing', text: 'Write one line and leave it where they will find it tomorrow.' },
  { kind: 'Notice', text: 'Name a habit of theirs you used to find odd and now like.' },
  { kind: 'Ask', text: 'Which part of this year do you want more of?' },
  { kind: 'Ten minutes', text: 'Plan nothing together for ten minutes. Talk about anything else.' },
  { kind: 'Tonight', text: 'Each of you make one half of dinner without telling the other what.' },
  { kind: 'Remember', text: 'Describe the first time you knew this was going somewhere.' },
  { kind: 'Say it', text: 'Apologise for one small thing you never properly apologised for.' },
  { kind: 'Go out', text: 'Take the long way home together, even if it is cold.' },
  { kind: 'Ask', text: 'What do you need more of from me that you have not asked for?' },
  { kind: 'Small thing', text: 'Put your phone face down the whole time they are telling you something.' },
  { kind: 'Notice', text: 'Say what they look like to you when they are concentrating.' },
  { kind: 'Ask', text: 'What is the kindest thing anyone has done for you?' },
  { kind: 'Tonight', text: 'Teach each other something small. Ten minutes each, anything at all.' },
  { kind: 'Remember', text: 'What is the funniest argument you have ever had?' },
  { kind: 'Ten minutes', text: 'Tidy one shared surface together. Stop when the timer goes.' },
  { kind: 'Say it', text: 'Tell them the thing you tell other people about them.' },
  { kind: 'Go out', text: 'Buy each other something under the price of a coffee. Same shop.' },
  { kind: 'Ask', text: 'What is something you are looking forward to that I do not know about?' },
  { kind: 'Small thing', text: 'Let them choose everything tonight. Do not weigh in once.' },
  { kind: 'Notice', text: 'Name one way the other has changed this year, kindly.' },
  { kind: 'Ask', text: 'What did home smell like when you were a child?' },
  { kind: 'Tonight', text: 'Look at something neither of you has seen before. Decide together what.' },
  { kind: 'Remember', text: 'What is a day with them you would live again exactly as it was?' },
  { kind: 'Say it', text: 'Say one thing you are proud of them for, from this month.' },
  { kind: 'Ten minutes', text: 'Sit together and each read your own thing. Nothing else.' },
  { kind: 'Go out', text: 'Go somewhere you can hear water, or wind, or nothing.' },
  { kind: 'Ask', text: 'What would you want a quiet year together to look like?' },
  { kind: 'Small thing', text: 'Handle one thing they have been dreading. Tell them it is done.' },
  { kind: 'Notice', text: 'Tell them which of their moods you have learned to read.' },
  { kind: 'Ask', text: 'What is a rule you grew up with that you have since dropped?' },
  { kind: 'Tonight', text: 'No screens after the plates are cleared. See what happens.' },
  { kind: 'Remember', text: 'What is the first meal you ever made for each other?' },
  { kind: 'Say it', text: 'Tell them what you hope they say about this year, later.' },
  { kind: 'Go out', text: 'Walk until you find something worth stopping for. Then stop.' },
];

/** Both phones land on the same card, because the shared streak picks it. */
export function promptForDay(day: number): Prompt {
  const n = PROMPTS.length;
  const i = ((Math.trunc(day) - 1) % n + n) % n;
  return PROMPTS[i];
}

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
