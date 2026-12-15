import type { Category, PromptEntry } from './types';

export const BUILT_IN_CATEGORIES: Category[] = [
  { id: 'icebreakers', name: 'Icebreakers', isMature: false, isCustom: false, enabled: true },
  { id: 'wild-dares', name: 'Dares', isMature: false, isCustom: false, enabled: true },
  { id: 'chaos-rules', name: 'Group Challenges', isMature: false, isCustom: false, enabled: true },
  { id: 'hot-seat', name: 'Questions', isMature: false, isCustom: false, enabled: true },
  { id: 'after-dark', name: 'Mature (18+)', isMature: true, isCustom: false, enabled: false },
  { id: 'spicy-confessions', name: 'Confessions (18+)', isMature: true, isCustom: false, enabled: false },
];

const e = (
  id: string,
  categoryId: string,
  type: PromptEntry['type'],
  modes: PromptEntry['modes'],
  text: string,
  drinkingPenalty?: string,
  nonAlcoholicPenalty?: string
): PromptEntry => ({
  id,
  categoryId,
  type,
  modes,
  text,
  drinkingPenalty,
  nonAlcoholicPenalty,
  isCustom: false,
  enabled: true,
  createdAt: 0,
});

export const BUILT_IN_ENTRIES: PromptEntry[] = [
  // --- ICEBREAKERS ---
  e('ib-1', 'icebreakers', 'question', ['punishment'], 'What is the most embarrassing song currently in your playlist?', 'Take 2 sips', 'Lose 1 pt & hum 5 seconds of it'),
  e('ib-2', 'icebreakers', 'question', ['punishment'], 'Who in this room would survive the longest in a zombie apocalypse, and who goes first?', 'Take 2 sips', 'Lose 1 pt'),
  e('ib-3', 'icebreakers', 'question', ['punishment'], 'What is a completely harmless hill you are willing to die on?', 'Take 1 sip', 'Do 5 jumping jacks'),
  e('ib-4', 'icebreakers', 'question', ['relation'], 'Never have I ever pretended to know someone whose name I completely forgot.', 'Take 1 sip if you have', 'Take 1 penalty if you have'),
  e('ib-5', 'icebreakers', 'question', ['relation'], 'Drink if you currently have more than 20 unread text messages.', 'Take 2 sips if guilty', 'Take 1 penalty if guilty'),
  e('ib-6', 'icebreakers', 'question', ['relation'], 'Never have I ever rehearsed an argument in the shower and still lost it in real life.', 'Take 1 sip if you have', 'Take 1 penalty if you have'),
  e('ib-7', 'icebreakers', 'instruction', ['punishment', 'relation'], 'Everyone with a phone battery under 40% takes a penalty.', 'Take 2 sips', 'Take 1 penalty'),
  e('ib-8', 'icebreakers', 'question', ['relation'], 'Drink if you have ever waved back at someone who was waving at the person behind you.', 'Take 1 sip if guilty', 'Take 1 penalty if guilty'),

  // --- WILD DARES ---
  e('wd-1', 'wild-dares', 'dare', ['punishment'], 'Speak in a dramatic movie-trailer voice until your next turn.', 'Take 2 sips', 'Do 10 squats'),
  e('wd-2', 'wild-dares', 'dare', ['punishment'], 'Let the player to your left choose your lock-screen wallpaper for the next 10 minutes.', 'Take 3 sips', 'Lose 2 pts'),
  e('wd-3', 'wild-dares', 'dare', ['punishment'], 'Do your best 10-second impression of someone at this table. The table must guess who.', 'Take 2 sips', 'Do 8 push-ups or squats'),
  e('wd-4', 'wild-dares', 'dare', ['punishment'], 'Show the last photo in your camera roll (no skipping!).', 'Take 3 sips', 'Lose 2 pts'),
  e('wd-5', 'wild-dares', 'dare', ['punishment'], 'Balance any small object on your head for 15 seconds while standing up.', 'Take 2 sips', 'Spin in place 5 times'),
  e('wd-6', 'wild-dares', 'dare', ['punishment'], 'Give a 15-second TED Talk on why socks with sandals are peak fashion.', 'Take 2 sips', 'Lose 1 pt'),
  e('wd-7', 'wild-dares', 'dare', ['punishment'], 'Text "We need to talk about the ducks" to the 3rd person in your recent chats (or show proof).', 'Take 3 sips', 'Lose 2 pts'),
  e('wd-8', 'wild-dares', 'dare', ['punishment'], 'Keep a straight face while the person across from you tries to make you laugh for 20 seconds.', 'Take 2 sips', 'Do 10 jumping jacks'),

  // --- TABLE CHAOS ---
  e('tc-1', 'chaos-rules', 'instruction', ['punishment', 'relation'], 'Waterfall! Or if non-alcoholic: last person to touch the floor takes a penalty.', 'Waterfall — start with the active player!', 'Last to touch the floor takes 1 penalty'),
  e('tc-2', 'chaos-rules', 'instruction', ['punishment', 'relation'], 'Point at the person most likely to forget their own birthday on the count of 3. Most votes takes a penalty!', 'Most votes takes 2 sips', 'Most votes takes 1 penalty'),
  e('tc-3', 'chaos-rules', 'instruction', ['punishment'], 'Invent a mini-rule (e.g., no saying "yes" or drink with your left hand) active for the next 3 turns.', 'Take 2 sips if you pass', 'Lose 1 pt if you pass'),
  e('tc-4', 'chaos-rules', 'instruction', ['relation'], 'Anyone wearing black right now takes a penalty.', 'Take 1 sip', 'Take 1 penalty'),
  e('tc-5', 'chaos-rules', 'instruction', ['punishment', 'relation'], 'Category Blitz: Name brands of cereal going clockwise. First to hesitate or repeat loses!', 'Loser takes 2 sips', 'Loser takes 1 penalty'),
  e('tc-6', 'chaos-rules', 'instruction', ['relation'], 'The tallest and shortest players at the table both take a penalty.', 'Take 1 sip each', 'Take 1 penalty each'),
  e('tc-7', 'chaos-rules', 'instruction', ['punishment'], 'Swap seats with the player sitting farthest from you right now.', 'Take 2 sips', 'Do 5 squats'),

  // --- HOT SEAT ---
  e('hs-1', 'hot-seat', 'question', ['punishment'], 'What is the pettiest reason you have ever stopped talking to someone?', 'Take 2 sips', 'Lose 1 pt'),
  e('hs-2', 'hot-seat', 'question', ['punishment'], 'Read the last search in your browser or map history out loud.', 'Take 3 sips', 'Lose 2 pts'),
  e('hs-3', 'hot-seat', 'question', ['punishment'], 'What is one lie you told as a kid that your family still believes?', 'Take 2 sips', 'Lose 1 pt'),
  e('hs-4', 'hot-seat', 'question', ['relation'], 'Never have I ever stalked an ex or crush on social media and accidentally liked an old post.', 'Take 2 sips if you have', 'Take 1 penalty if you have'),
  e('hs-5', 'hot-seat', 'question', ['relation'], 'Drink if you have ever blamed a weird smell or noise on a pet or someone else.', 'Take 1 sip if guilty', 'Take 1 penalty if guilty'),
  e('hs-6', 'hot-seat', 'question', ['relation'], 'Never have I ever called in sick to work or school just to stay in bed.', 'Take 1 sip if you have', 'Take 1 penalty if you have'),
  e('hs-7', 'hot-seat', 'question', ['punishment'], 'If you had to delete every app on your phone except 3, which 3 survive?', 'Take 1 sip', 'Lose 1 pt'),

  // --- AFTER DARK (18+) ---
  e('ad-1', 'after-dark', 'question', ['punishment'], 'What is the wildest impulse decision you made after midnight?', 'Take 2 sips', 'Lose 1 pt'),
  e('ad-2', 'after-dark', 'dare', ['punishment'], 'Show the most chaotic late-night text you have ever sent (names can be covered).', 'Take 3 sips', 'Lose 2 pts'),
  e('ad-3', 'after-dark', 'question', ['punishment'], 'Rate your own flirting skills from 1 to 10 — and let the table vote if they agree.', 'Take 2 sips if overruled', 'Lose 1 pt if overruled'),
  e('ad-4', 'after-dark', 'instruction', ['relation'], 'Drink if you have ever sent a risky text and immediately put your phone face-down in panic.', 'Take 2 sips if guilty', 'Take 1 penalty if guilty'),
  e('ad-5', 'after-dark', 'dare', ['punishment'], 'Send a single fire emoji to a friend of the table’s choice — or take the penalty.', 'Take 3 sips', 'Lose 2 pts'),
  e('ad-6', 'after-dark', 'question', ['relation'], 'Never have I ever regretted a haircut or outfit the second I walked into a party.', 'Take 1 sip if you have', 'Take 1 penalty if you have'),

  // --- SPICY CONFESSIONS (18+) ---
  e('sc-1', 'spicy-confessions', 'question', ['relation'], 'Never have I ever kissed someone I met the exact same night.', 'Take 2 sips if you have', 'Take 1 penalty if you have'),
  e('sc-2', 'spicy-confessions', 'question', ['relation'], 'Drink if you have ever ghosted someone and later bumped into them in public.', 'Take 2 sips if guilty', 'Take 1 penalty if guilty'),
  e('sc-3', 'spicy-confessions', 'question', ['punishment'], 'What is the biggest red flag you knowingly ignored because the person was attractive?', 'Take 2 sips', 'Lose 1 pt'),
  e('sc-4', 'spicy-confessions', 'question', ['punishment'], 'Tell the story of your worst date in 30 seconds or less.', 'Take 2 sips', 'Lose 1 pt'),
  e('sc-5', 'spicy-confessions', 'question', ['relation'], 'Never have I ever snuck out of somewhere without saying goodbye to anyone.', 'Take 1 sip if you have', 'Take 1 penalty if you have'),
  e('sc-6', 'spicy-confessions', 'instruction', ['punishment', 'relation'], 'Everyone who has ever been on a dating app takes a penalty.', 'Take 1 sip', 'Take 1 penalty'),
];
