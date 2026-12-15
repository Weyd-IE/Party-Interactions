import type { Category, PromptEntry, PromptType } from './types';

export const BUILT_IN_RELATION_CATEGORIES: Category[] = [
  { id: 'rel-nhie', name: 'Never Have I Ever', mode: 'relation', isMature: false, isCustom: false, enabled: true },
  { id: 'chaos-rules', name: 'Group Challenges', mode: 'relation', isMature: false, isCustom: false, enabled: true },
  { id: 'rel-guilty', name: 'Guilty If...', mode: 'relation', isMature: false, isCustom: false, enabled: true },
  { id: 'spicy-confessions', name: 'Confessions (18+)', mode: 'relation', isMature: true, isCustom: false, enabled: false },
];

const r = (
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
  modes: ['relation'],
  text,
  drinkingPenalty,
  nonAlcoholicPenalty,
  isCustom: false,
  enabled: true,
  createdAt: 0,
});

export const BUILT_IN_RELATION_ENTRIES: PromptEntry[] = [
  // --- NEVER HAVE I EVER (SFW, 15 cards) ---
  r('r-nhie-1', 'rel-nhie', 'question', 'Never have I ever pretended to recognize someone whose name I completely forgot.', 'Take 1 sip if you have', 'Take 1 penalty if you have'),
  r('r-nhie-2', 'rel-nhie', 'question', 'Never have I ever rehearsed an argument in the shower and still lost it in real life.', 'Take 1 sip if you have', 'Take 1 penalty if you have'),
  r('r-nhie-3', 'rel-nhie', 'question', 'Never have I ever waved back at someone who was waving at the person behind me.', 'Take 1 sip if you have', 'Take 1 penalty if you have'),
  r('r-nhie-4', 'rel-nhie', 'question', 'Never have I ever called in sick to work or school just to stay in bed.', 'Take 1 sip if you have', 'Take 1 penalty if you have'),
  r('r-nhie-5', 'rel-nhie', 'question', 'Never have I ever stalked an ex or crush on social media and accidentally liked an old post.', 'Take 2 sips if you have', 'Take 1 penalty if you have'),
  r('r-nhie-6', 'rel-nhie', 'question', 'Never have I ever sent a screenshot of a chat back to the exact person in the screenshot.', 'Take 2 sips if you have', 'Take 1 penalty if you have'),
  r('r-nhie-7', 'rel-nhie', 'question', 'Never have I ever blamed a weird smell or noise on a pet or someone else.', 'Take 1 sip if you have', 'Take 1 penalty if you have'),
  r('r-nhie-8', 'rel-nhie', 'question', 'Never have I ever laughed along when I had zero idea what the other person actually said.', 'Take 1 sip if you have', 'Take 1 penalty if you have'),
  r('r-nhie-9', 'rel-nhie', 'question', 'Never have I ever left a party without telling anyone goodbye.', 'Take 1 sip if you have', 'Take 1 penalty if you have'),
  r('r-nhie-10', 'rel-nhie', 'question', 'Never have I ever said "on my way" while still getting dressed at home.', 'Take 1 sip if you have', 'Take 1 penalty if you have'),
  r('r-nhie-11', 'rel-nhie', 'question', 'Never have I ever dropped my phone directly onto my own face while lying in bed.', 'Take 1 sip if you have', 'Take 1 penalty if you have'),
  r('r-nhie-12', 'rel-nhie', 'question', 'Never have I ever pretended to be on a phone call to avoid talking to someone.', 'Take 1 sip if you have', 'Take 1 penalty if you have'),
  r('r-nhie-13', 'rel-nhie', 'question', 'Never have I ever eaten food off the floor and silently invoked the five-second rule.', 'Take 1 sip if you have', 'Take 1 penalty if you have'),
  r('r-nhie-14', 'rel-nhie', 'question', 'Never have I ever re-gifted a present I did not want.', 'Take 2 sips if you have', 'Take 1 penalty if you have'),
  r('r-nhie-15', 'rel-nhie', 'question', 'Never have I ever muted a group chat for months and still claimed I never got the message.', 'Take 1 sip if you have', 'Take 1 penalty if you have'),

  // --- GROUP CHALLENGES (SFW, 15 cards) ---
  r('r-tc-1', 'chaos-rules', 'instruction', 'Last person to touch the floor with one hand loses!', 'Last player takes 2 sips', 'Last player takes 1 penalty'),
  r('r-tc-2', 'chaos-rules', 'instruction', 'On 3, point at the person most likely to forget their own birthday.', 'Most votes takes 2 sips', 'Most votes takes 1 penalty'),
  r('r-tc-3', 'chaos-rules', 'instruction', 'Category Blitz: Name breakfast cereals going clockwise. First to hesitate or repeat loses!', 'Loser takes 2 sips', 'Loser takes 1 penalty'),
  r('r-tc-4', 'chaos-rules', 'instruction', 'Everyone wearing black right now is caught.', 'Take 1 sip if wearing black', 'Take 1 penalty if wearing black'),
  r('r-tc-5', 'chaos-rules', 'instruction', 'The tallest and shortest players at the table share this round.', 'Take 1 sip each', 'Take 1 penalty each'),
  r('r-tc-6', 'chaos-rules', 'instruction', 'On 3, point at the person most likely to survive on a deserted island—and the person least likely.', 'Least likely takes 2 sips', 'Least likely takes 1 penalty'),
  r('r-tc-7', 'chaos-rules', 'instruction', 'Last person to put both hands on their head loses!', 'Last player takes 2 sips', 'Last player takes 1 penalty'),
  r('r-tc-8', 'chaos-rules', 'instruction', 'Category Blitz: Name countries in Europe going clockwise. First to hesitate or repeat loses!', 'Loser takes 2 sips', 'Loser takes 1 penalty'),
  r('r-tc-9', 'chaos-rules', 'instruction', 'Everyone with a phone battery currently under 40% is caught.', 'Take 2 sips if under 40%', 'Take 1 penalty if under 40%'),
  r('r-tc-10', 'chaos-rules', 'instruction', 'On 3, point at the person most likely to accidentally go viral online.', 'Most votes takes 2 sips', 'Most votes takes 1 penalty'),
  r('r-tc-11', 'chaos-rules', 'instruction', 'Freeze! First person to move, blink noticeably, or laugh loses.', 'First to break takes 2 sips', 'First to break takes 1 penalty'),
  r('r-tc-12', 'chaos-rules', 'instruction', 'Everyone who checked their phone in the last 5 minutes is caught.', 'Take 1 sip if guilty', 'Take 1 penalty if guilty'),
  r('r-tc-13', 'chaos-rules', 'instruction', 'On 3, point at the biggest drama magnet at this table.', 'Most votes takes 2 sips', 'Most votes takes 1 penalty'),
  r('r-tc-14', 'chaos-rules', 'instruction', 'Category Blitz: Name fast-food chains going clockwise. First to hesitate or repeat loses!', 'Loser takes 2 sips', 'Loser takes 1 penalty'),
  r('r-tc-15', 'chaos-rules', 'instruction', 'Whoever has the most browser tabs open on their phone right now takes the hit.', 'Most tabs takes 2 sips', 'Most tabs takes 1 penalty'),

  // --- GUILTY IF... (SFW, 15 cards) ---
  r('r-gl-1', 'rel-guilty', 'question', 'Anyone who currently has more than 20 unread text messages.', 'Take 2 sips if guilty', 'Take 1 penalty if guilty'),
  r('r-gl-2', 'rel-guilty', 'question', 'Anyone who has ever ghosted someone and later bumped into them in public.', 'Take 2 sips if guilty', 'Take 1 penalty if guilty'),
  r('r-gl-3', 'rel-guilty', 'question', 'Anyone who has regretted a haircut or outfit the second they walked into a party.', 'Take 1 sip if guilty', 'Take 1 penalty if guilty'),
  r('r-gl-4', 'rel-guilty', 'question', 'Anyone who has sent a risky text and immediately put their phone face-down in panic.', 'Take 2 sips if guilty', 'Take 1 penalty if guilty'),
  r('r-gl-5', 'rel-guilty', 'question', 'Anyone who sets more than 3 alarms every morning and still snoozes them all.', 'Take 1 sip if guilty', 'Take 1 penalty if guilty'),
  r('r-gl-6', 'rel-guilty', 'question', 'Anyone who has ever been on a dating app.', 'Take 1 sip if guilty', 'Take 1 penalty if guilty'),
  r('r-gl-7', 'rel-guilty', 'question', 'Anyone who has looked up someone\'s social media profile before meeting them for the first time.', 'Take 1 sip if guilty', 'Take 1 penalty if guilty'),
  r('r-gl-8', 'rel-guilty', 'question', 'Anyone who has ever cried over a movie, show, or video game ending.', 'Take 1 sip if guilty', 'Take 1 penalty if guilty'),
  r('r-gl-9', 'rel-guilty', 'question', 'Anyone who has ignored a red flag purely because the person was attractive.', 'Take 2 sips if guilty', 'Take 1 penalty if guilty'),
  r('r-gl-10', 'rel-guilty', 'question', 'Anyone who has bought groceries and still ordered delivery the exact same night.', 'Take 1 sip if guilty', 'Take 1 penalty if guilty'),
  r('r-gl-11', 'rel-guilty', 'question', 'Anyone who currently has a "finishing it later" project sitting untouched at home.', 'Take 1 sip if guilty', 'Take 1 penalty if guilty'),
  r('r-gl-12', 'rel-guilty', 'question', 'Anyone who has practiced what to say before ordering food or making a phone call.', 'Take 1 sip if guilty', 'Take 1 penalty if guilty'),
  r('r-gl-13', 'rel-guilty', 'question', 'Anyone who has told a story and exaggerated the details to make it sound way cooler.', 'Take 2 sips if guilty', 'Take 1 penalty if guilty'),
  r('r-gl-14', 'rel-guilty', 'question', 'Anyone who has ever walked into a room and completely forgotten why they went in there today.', 'Take 1 sip if guilty', 'Take 1 penalty if guilty'),
  r('r-gl-15', 'rel-guilty', 'question', 'Anyone who has stayed awake way past midnight scrolling even though they had an early morning.', 'Take 1 sip if guilty', 'Take 1 penalty if guilty'),

  // --- CONFESSIONS (18+, 15 cards) ---
  r('r-sc-1', 'spicy-confessions', 'question', 'Never have I ever hooked up with someone whose name I did not know—or forgot by morning.', 'Take 2 sips if you have', 'Take 1 penalty if you have'),
  r('r-sc-2', 'spicy-confessions', 'question', 'Anyone who has a kink or fetish they have never admitted out loud to a partner.', 'Take 2 sips if guilty', 'Take 1 penalty if guilty'),
  r('r-sc-3', 'spicy-confessions', 'question', 'Never have I ever been walked in on—or walked in on someone else—in the middle of hooking up.', 'Take 2 sips if you have', 'Take 1 penalty if you have'),
  r('r-sc-4', 'spicy-confessions', 'question', 'Anyone who has sent or received explicit photos while at work, school, or a family event.', 'Take 2 sips if guilty', 'Take 1 penalty if guilty'),
  r('r-sc-5', 'spicy-confessions', 'question', 'Never have I ever faked it in bed just to wrap things up faster.', 'Take 2 sips if you have', 'Take 1 penalty if you have'),
  r('r-sc-6', 'spicy-confessions', 'question', 'Anyone who has hooked up with a friend\'s ex, a coworker, or someone strictly off-limits.', 'Take 3 sips if guilty', 'Take 2 penalties if guilty'),
  r('r-sc-7', 'spicy-confessions', 'question', 'Never have I ever gone on a date or stayed over purely for the hookup with zero intention of a relationship.', 'Take 2 sips if you have', 'Take 1 penalty if you have'),
  r('r-sc-8', 'spicy-confessions', 'question', 'Anyone who has ever snooped through a partner\'s phone, messages, or browser history behind their back.', 'Take 2 sips if guilty', 'Take 1 penalty if guilty'),
  r('r-sc-9', 'spicy-confessions', 'question', 'Never have I ever hooked up with someone in a car, a public restroom, or outdoors.', 'Take 2 sips if you have', 'Take 1 penalty if you have'),
  r('r-sc-10', 'spicy-confessions', 'question', 'Anyone who has fantasized about someone else while being intimate with their partner.', 'Take 2 sips if guilty', 'Take 1 penalty if guilty'),
  r('r-sc-11', 'spicy-confessions', 'question', 'Never have I ever bought or used handcuffs, a blindfold, or an adult toy with a partner.', 'Take 2 sips if you have', 'Take 1 penalty if you have'),
  r('r-sc-12', 'spicy-confessions', 'question', 'Anyone who genuinely believes most people would cheat if they were guaranteed never to get caught.', 'Take 2 sips if you agree', 'Take 1 penalty if you agree'),
  r('r-sc-13', 'spicy-confessions', 'question', 'Never have I ever gone back to an ex strictly for a late-night hookup after swearing I was done with them.', 'Take 2 sips if you have', 'Take 1 penalty if you have'),
  r('r-sc-14', 'spicy-confessions', 'question', 'Anyone who has lied about their body count—either higher or lower—to impress or reassure someone.', 'Take 2 sips if guilty', 'Take 1 penalty if guilty'),
  r('r-sc-15', 'spicy-confessions', 'question', 'Never have I ever had a crush on—or hooked up with—someone significantly older or younger than me.', 'Take 2 sips if you have', 'Take 1 penalty if you have'),
];
