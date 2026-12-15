import type { Category, PromptEntry, PromptType } from './types';

export const BUILT_IN_PUNISHMENT_CATEGORIES: Category[] = [
  { id: 'icebreakers', name: 'Icebreakers', mode: 'punishment', isMature: false, isCustom: false, enabled: true },
  { id: 'wild-dares', name: 'Dares', mode: 'punishment', isMature: false, isCustom: false, enabled: true },
  { id: 'hot-seat', name: 'Questions', mode: 'punishment', isMature: false, isCustom: false, enabled: true },
  { id: 'after-dark', name: 'Mature (18+)', mode: 'punishment', isMature: true, isCustom: false, enabled: false },
];

const p = (
  id: string,
  categoryId: string,
  type: PromptType,
  text: string,
  drinkingPenalty: string,
  nonAlcoholicPenalty: string
): PromptEntry => ({
  id,
  categoryId,
  type,
  modes: ['punishment'],
  text,
  drinkingPenalty,
  nonAlcoholicPenalty,
  isCustom: false,
  enabled: true,
  createdAt: 0,
});

export const BUILT_IN_PUNISHMENT_ENTRIES: PromptEntry[] = [
  // --- ICEBREAKERS (SFW, 15 cards) ---
  p('p-ib-1', 'icebreakers', 'question', 'What is the most embarrassing song currently sitting in your playlist?', 'Take 2 sips', 'Lose 1 pt & hum 5 seconds of it'),
  p('p-ib-2', 'icebreakers', 'question', 'Who in this room would survive the longest in a zombie apocalypse, and who gets caught first?', 'Take 2 sips', 'Lose 1 pt'),
  p('p-ib-3', 'icebreakers', 'question', 'What is a completely harmless hill you are willing to die on?', 'Take 1 sip', 'Do 5 jumping jacks'),
  p('p-ib-4', 'icebreakers', 'question', 'What weird food combination do you genuinely enjoy that everyone else judges?', 'Take 1 sip', 'Lose 1 pt'),
  p('p-ib-5', 'icebreakers', 'question', 'If you had to delete every app on your phone except 3, which 3 survive?', 'Take 1 sip', 'Lose 1 pt'),
  p('p-ib-6', 'icebreakers', 'question', 'What is the worst purchase you have ever made on impulse?', 'Take 2 sips', 'Do 6 squats'),
  p('p-ib-7', 'icebreakers', 'question', 'Which fictional character or celebrity did you have your very first crush on?', 'Take 1 sip', 'Lose 1 pt'),
  p('p-ib-8', 'icebreakers', 'question', 'What is the pettiest minor inconvenience that instantly ruins your mood?', 'Take 1 sip', 'Do 5 jumping jacks'),
  p('p-ib-9', 'icebreakers', 'question', 'If your life had a clickbait headline right now, what would it say?', 'Take 2 sips', 'Lose 1 pt'),
  p('p-ib-10', 'icebreakers', 'question', 'What skill do you pretend to be decent at that you are actually terrible at?', 'Take 2 sips', 'Do 5 squats'),
  p('p-ib-11', 'icebreakers', 'question', 'What is the strangest rabbit hole you have fallen down online at 2 a.m.?', 'Take 1 sip', 'Lose 1 pt'),
  p('p-ib-12', 'icebreakers', 'question', 'If you could swap lives with anyone at this table for 24 hours, who would you pick and why?', 'Take 2 sips', 'Lose 1 pt'),
  p('p-ib-13', 'icebreakers', 'question', 'What trend did you proudly follow in the past that makes you cringe today?', 'Take 1 sip', 'Do 5 jumping jacks'),
  p('p-ib-14', 'icebreakers', 'question', 'What is the funniest wrong assumption a stranger has ever made about you?', 'Take 1 sip', 'Lose 1 pt'),
  p('p-ib-15', 'icebreakers', 'question', 'Which movie, show, or game does everyone love that you secretly think is overrated?', 'Take 2 sips', 'Do 6 squats'),

  // --- DARES (SFW, 15 cards) ---
  p('p-wd-1', 'wild-dares', 'dare', 'Speak in a dramatic movie-trailer voice until your next turn.', 'Take 2 sips', 'Do 10 squats'),
  p('p-wd-2', 'wild-dares', 'dare', 'Let the player to your left pick your phone lock-screen wallpaper for the next 10 minutes.', 'Take 3 sips', 'Lose 2 pts'),
  p('p-wd-3', 'wild-dares', 'dare', 'Do a 10-second impression of someone at this table until the group guesses who it is.', 'Take 2 sips', 'Do 8 squats'),
  p('p-wd-4', 'wild-dares', 'dare', 'Show the very last photo in your camera roll to the table.', 'Take 3 sips', 'Lose 2 pts'),
  p('p-wd-5', 'wild-dares', 'dare', 'Balance a small object on your head for 15 seconds while standing up.', 'Take 2 sips', 'Spin in place 5 times'),
  p('p-wd-6', 'wild-dares', 'dare', 'Deliver a passionate 15-second TED Talk defending socks with sandals.', 'Take 2 sips', 'Lose 1 pt'),
  p('p-wd-7', 'wild-dares', 'dare', 'Keep a completely straight face while the player across from you tries to make you laugh for 20 seconds.', 'Take 2 sips', 'Do 10 jumping jacks'),
  p('p-wd-8', 'wild-dares', 'dare', 'Swap seats with the player sitting farthest from you right now.', 'Take 1 sip', 'Do 5 squats'),
  p('p-wd-9', 'wild-dares', 'dare', 'Sing the chorus of the last song you listened to without looking up the lyrics.', 'Take 2 sips', 'Do 8 jumping jacks'),
  p('p-wd-10', 'wild-dares', 'dare', 'Read the last 3 searches in your browser or map history out loud.', 'Take 3 sips', 'Lose 2 pts'),
  p('p-wd-11', 'wild-dares', 'dare', 'Do not use the words "yes" or "no" in any reply until your next turn.', 'Take 2 sips', 'Lose 1 pt'),
  p('p-wd-12', 'wild-dares', 'dare', 'Let the group pose you like a statue and hold that pose for 20 seconds.', 'Take 2 sips', 'Hold a 15-second wall sit'),
  p('p-wd-13', 'wild-dares', 'dare', 'Give an overly sincere 15-second wedding toast to the player on your right.', 'Take 2 sips', 'Lose 1 pt'),
  p('p-wd-14', 'wild-dares', 'dare', 'Show your weekly screen-time breakdown to the table.', 'Take 2 sips', 'Lose 2 pts'),
  p('p-wd-15', 'wild-dares', 'dare', 'Invent a 3-second handshake with the player across from you and perform it twice without messing up.', 'Take 2 sips', 'Do 6 jumping jacks'),

  // --- QUESTIONS / HOT SEAT (SFW, 15 cards) ---
  p('p-hs-1', 'hot-seat', 'question', 'What is the pettiest reason you have ever stopped talking to someone?', 'Take 2 sips', 'Lose 1 pt'),
  p('p-hs-2', 'hot-seat', 'question', 'What is one lie you told as a kid that your family still believes?', 'Take 2 sips', 'Lose 1 pt'),
  p('p-hs-3', 'hot-seat', 'question', 'What is the biggest white lie you have told this month?', 'Take 2 sips', 'Lose 1 pt'),
  p('p-hs-4', 'hot-seat', 'question', 'Who at this table would you trust least to plan your surprise birthday party, and why?', 'Take 2 sips', 'Lose 1 pt'),
  p('p-hs-5', 'hot-seat', 'question', 'What is a toxic habit you know you have but still have not fixed?', 'Take 3 sips', 'Lose 2 pts'),
  p('p-hs-6', 'hot-seat', 'question', 'What is the most embarrassing thing you have ever done to impress a crush?', 'Take 2 sips', 'Lose 1 pt'),
  p('p-hs-7', 'hot-seat', 'question', 'If everyone in this room checked your saved posts or bookmarks, what would surprise them most?', 'Take 2 sips', 'Lose 2 pts'),
  p('p-hs-8', 'hot-seat', 'question', 'What is the worst advice you ever gave someone that they actually followed?', 'Take 2 sips', 'Lose 1 pt'),
  p('p-hs-9', 'hot-seat', 'question', 'Who here is most likely to ghost a group chat for three weeks and come back like nothing happened?', 'Take 1 sip', 'Do 5 squats'),
  p('p-hs-10', 'hot-seat', 'question', 'What is a secret talent or weird habit you only do when nobody is around?', 'Take 2 sips', 'Lose 1 pt'),
  p('p-hs-11', 'hot-seat', 'question', 'What is the most childish thing you still secretly do as an adult?', 'Take 1 sip', 'Lose 1 pt'),
  p('p-hs-12', 'hot-seat', 'question', 'Tell the story of your most awkward date in 30 seconds or less.', 'Take 2 sips', 'Lose 1 pt'),
  p('p-hs-13', 'hot-seat', 'question', 'What is one compliment you still remember years later because it hit so hard?', 'Take 1 sip', 'Lose 1 pt'),
  p('p-hs-14', 'hot-seat', 'question', 'What is the boldest excuse you ever used to bail on plans you simply did not feel like attending?', 'Take 2 sips', 'Do 6 jumping jacks'),
  p('p-hs-15', 'hot-seat', 'question', 'Which person at this table gave you the most inaccurate first impression, and what did you originally think?', 'Take 2 sips', 'Lose 2 pts'),

  // --- MATURE (18+, 15 cards) ---
  p('p-ad-1', 'after-dark', 'dare', 'Whisper the boldest line you would actually use to seduce a consenting player next to you without breaking eye contact.', 'Take 3 sips', 'Lose 2 pts'),
  p('p-ad-2', 'after-dark', 'question', 'Name a kink, fetish, or bedroom fantasy you are into—or genuinely curious to try—that nobody at this table knows about.', 'Take 3 sips', 'Lose 2 pts'),
  p('p-ad-3', 'after-dark', 'question', 'What controversial opinion about sex, dating, or relationships do you genuinely hold that would divide this room?', 'Take 3 sips', 'Lose 2 pts'),
  p('p-ad-4', 'after-dark', 'dare', 'Give a slow 15-second neck and shoulder massage to a consenting player at the table while keeping a completely serious face.', 'Take 3 sips', 'Do 12 squats'),
  p('p-ad-5', 'after-dark', 'question', 'Who in this room would you have the best—or most chaotic—one-night stand with, and why?', 'Take 3 sips', 'Lose 2 pts'),
  p('p-ad-6', 'after-dark', 'dare', 'Remove one piece of clothing or accessory (shoes and socks do not count) for the next 3 rounds.', 'Take 3 sips', 'Lose 2 pts'),
  p('p-ad-7', 'after-dark', 'question', 'Describe the most unexpected or risky place you have ever hooked up with someone.', 'Take 3 sips', 'Lose 2 pts'),
  p('p-ad-8', 'after-dark', 'dare', 'Demonstrate your go-to bedroom move or seduction pose using a pillow or chair for 5 full seconds.', 'Take 3 sips', 'Do 10 squats'),
  p('p-ad-9', 'after-dark', 'question', 'What is an instant bedroom turn-off that has completely ruined the mood for you in real life?', 'Take 2 sips', 'Lose 1 pt'),
  p('p-ad-10', 'after-dark', 'question', 'Have you ever stayed with someone mostly for the physical chemistry even though you knew they were bad for you? Tell the truth.', 'Take 3 sips', 'Lose 2 pts'),
  p('p-ad-11', 'after-dark', 'dare', 'Sit on a consenting player\'s lap or keep your hand resting on their knee until your next turn.', 'Take 3 sips', 'Lose 2 pts'),
  p('p-ad-12', 'after-dark', 'question', 'Where do you honestly draw the line on cheating—flirting, secret texting, emotional affairs, or only physical acts—and have you ever crossed your own line?', 'Take 3 sips', 'Lose 2 pts'),
  p('p-ad-13', 'after-dark', 'dare', 'Read aloud the spiciest or most unhinged message you have sent a crush or partner (keep names private).', 'Take 3 sips', 'Lose 2 pts'),
  p('p-ad-14', 'after-dark', 'question', 'Rate your own skills in bed from 1 to 10, then name one specific thing that justifies your score.', 'Take 2 sips', 'Lose 1 pt'),
  p('p-ad-15', 'after-dark', 'question', 'Would you ever agree to an open relationship or a threesome with a serious partner? Explain why or why not honestly.', 'Take 3 sips', 'Lose 2 pts'),
];
