export type Prompt = { kind: string; text: string };

/**
 * One card per closed day. Both phones must land on the same card, so the day's streak number
 * chooses it — never a random pick, which would hand the two of you different cards.
 *
 * Keep them short enough to read on a sealed card, doable the same evening, and free of anything
 * that assumes money, a car, children, or living in the same place. A card that cannot be done
 * tonight is a card that gets dismissed. Nothing here sends the two of you outdoors either: a
 * card that waits for good weather is a card that is skipped half the year.
 *
 * Plain words, ten per line at most, two short sentences at most. Written to be understood by
 * someone with basic English.
 */
export const PROMPTS: Prompt[] = [
  { kind: 'Tonight', text: 'One picks the film. The other makes the snacks.' },
  { kind: 'Ask', text: 'What did I do this week that you liked?' },
  { kind: 'Ten minutes', text: 'Ten minutes tonight. Both phones in another room.' },
  { kind: 'Remember', text: 'Tell each other about the day you met.' },
  { kind: 'Say it', text: 'Name one thing they are better at than they think.' },
  { kind: 'Small thing', text: 'Do one job that is usually theirs. Say nothing.' },
  { kind: 'Remember', text: 'What were you like at nineteen?' },
  { kind: 'Tonight', text: 'Cook one thing together. One pan, two cooks.' },
  { kind: 'Notice', text: 'Say the first thing you ever noticed about them.' },
  { kind: 'Ask', text: 'What do you want to try but keep putting off?' },
  { kind: 'Remember', text: 'Find your oldest photo. Look at it together.' },
  { kind: 'Say it', text: 'Thank them for something they always do.' },
  { kind: 'Tonight', text: 'Play each other one song from that year.' },
  { kind: 'Ask', text: 'What is a good normal Tuesday for you?' },
  { kind: 'Small thing', text: 'Make their drink the way they make it.' },
  { kind: 'Notice', text: 'Say one thing they did today that made you glad.' },
  { kind: 'Ask', text: 'What did you believe at twenty but not now?' },
  { kind: 'Ten minutes', text: 'Ten minutes. Only one of you talks. Then swap.' },
  { kind: 'Remember', text: 'What were you first afraid to tell them?' },
  { kind: 'Tonight', text: 'Eat with low lights and no music.' },
  { kind: 'Say it', text: 'Say out loud: the thing I would miss is...' },
  { kind: 'Ask', text: 'What makes you feel looked after?' },
  { kind: 'Small thing', text: 'Write one line. Leave it for them to find.' },
  { kind: 'Notice', text: 'Name a habit of theirs you now like.' },
  { kind: 'Ask', text: 'What part of this year do you want more of?' },
  { kind: 'Remember', text: 'When did you first know this was real?' },
  { kind: 'Say it', text: 'Say sorry for one small old thing.' },
  { kind: 'Ask', text: 'What do you need more of from me?' },
  { kind: 'Small thing', text: 'Put your phone down while they talk.' },
  { kind: 'Notice', text: 'Say how they look when they are thinking hard.' },
  { kind: 'Ask', text: 'What is the kindest thing anyone did for you?' },
  { kind: 'Tonight', text: 'Teach each other one small thing. Ten minutes each.' },
  { kind: 'Tonight', text: 'Make tea and sit together with no phones.' },
  { kind: 'Remember', text: 'What is the funniest fight you ever had?' },
  { kind: 'Ten minutes', text: 'Clean one shared space together for ten minutes.' },
  { kind: 'Say it', text: 'Tell them what you say about them to others.' },
  { kind: 'Ask', text: 'What are you looking forward to?' },
  { kind: 'Small thing', text: 'They choose everything tonight. You just say yes.' },
  { kind: 'Notice', text: 'Say one good way they have changed this year.' },
  { kind: 'Remember', text: 'What did home smell like when you were small?' },
  { kind: 'Tonight', text: 'Watch something that is new to both of you.' },
  { kind: 'Remember', text: 'Which day with them would you live again?' },
  { kind: 'Say it', text: 'Say one thing you are proud of this month.' },
  { kind: 'Ten minutes', text: 'Sit together. Each read your own book.' },
  { kind: 'Ask', text: 'What would a calm year together look like?' },
  { kind: 'Notice', text: 'Tell them which of their moods you can read.' },
  { kind: 'Ask', text: 'What family rule have you stopped following?' },
  { kind: 'Tonight', text: 'No screens after dinner. See what happens.' },
  { kind: 'Remember', text: 'What was the first meal you made each other?' },
  { kind: 'Say it', text: 'What do you hope they say about this year?' },
  { kind: 'Tonight', text: 'Have dinner on the floor, like a picnic.' },
  { kind: 'Remember', text: 'What was your favourite place as a child?' },
  { kind: 'Ten minutes', text: 'Ten minutes of quiet together. Just sit.' },
  { kind: 'Remember', text: 'What was your first trip together like?' },
  { kind: 'Say it', text: 'Say what you love about your life now.' },
  { kind: 'Small thing', text: 'Make the bed before they wake up.' },
  { kind: 'Remember', text: 'What job did you want when you were ten?' },
  { kind: 'Tonight', text: 'Watch the film they pick. No complaints.' },
  { kind: 'Notice', text: 'Tell them what they are good at without trying.' },
  { kind: 'Ask', text: 'What are you most proud of this year?' },
  { kind: 'Remember', text: 'Tell the story of your worst holiday.' },
  { kind: 'Say it', text: 'Tell them one thing you would do again.' },
  { kind: 'Ask', text: 'What makes a day feel good to you?' },
  { kind: 'Notice', text: 'Notice one thing they fixed and say thanks.' },
  { kind: 'Ask', text: 'What do you worry about and never say?' },
  { kind: 'Ten minutes', text: 'Ten minutes with the TV off. Just talk.' },
  { kind: 'Ten minutes', text: 'Stretch together for ten minutes. No talking.' },
  { kind: 'Remember', text: 'What made you laugh the most last year?' },
  { kind: 'Say it', text: 'Say thank you for something from last year.' },
  { kind: 'Ask', text: 'Where would you go with one free week?' },
  { kind: 'Small thing', text: 'Charge their phone for them tonight.' },
  { kind: 'Notice', text: 'Say which of their clothes you like most.' },
  { kind: 'Ask', text: 'What song always puts you in a good mood?' },
  { kind: 'Ten minutes', text: 'Ten minutes to tidy one drawer together.' },
  { kind: 'Tonight', text: 'Light one candle at dinner. That is all.' },
  { kind: 'Remember', text: 'Remember the first gift you gave each other.' },
  { kind: 'Say it', text: 'Tell them what makes you feel safe.' },
  { kind: 'Ask', text: 'What small thing always cheers you up?' },
  { kind: 'Small thing', text: 'Wash the dishes alone tonight. Say nothing.' },
  { kind: 'Notice', text: 'Tell them when they looked happiest this week.' },
  { kind: 'Ask', text: 'What did you learn from your parents?' },
  { kind: 'Tonight', text: 'Look at old photos on the sofa tonight.' },
  { kind: 'Remember', text: 'What was your first home together like?' },
  { kind: 'Ten minutes', text: 'Plan the weekend together in ten minutes.' },
  { kind: 'Say it', text: 'Say one thing you never want to change.' },
  { kind: 'Ask', text: 'What would you do with one extra hour?' },
  { kind: 'Small thing', text: 'Send them one kind message during the day.' },
  { kind: 'Notice', text: 'Name one thing they do for you every day.' },
  { kind: 'Ask', text: 'Who do you miss and have not called?' },
  { kind: 'Tonight', text: 'Go to bed at the same time tonight.' },
  { kind: 'Remember', text: 'Which old friend do you both miss?' },
  { kind: 'Say it', text: 'Tell them the best thing about today.' },
  { kind: 'Ask', text: 'What do you want us to do more often?' },
  { kind: 'Small thing', text: 'Leave their coffee ready in the morning.' },
  { kind: 'Notice', text: 'Tell them what made them smile today.' },
  { kind: 'Remember', text: 'What is the best gift you ever got?' },
  { kind: 'Tonight', text: 'Play one short game together after dinner.' },
  { kind: 'Remember', text: 'What were you doing five years ago today?' },
  { kind: 'Say it', text: 'Say what you look forward to together.' },
  { kind: 'Small thing', text: 'Refill their glass before they ask.' },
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
