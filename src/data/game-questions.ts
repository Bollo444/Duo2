// File created: 2026-02-19T04:34:12-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: Static question banks for couple games.

export interface GameQuestion {
      id: string;
      question: string;
      category: string;
}

export const WOULD_YOU_RATHER: GameQuestion[] = [
      { id: 'wyr-1', question: 'Would you rather always have to sing instead of speaking or dance instead of walking?', category: 'funny' },
      { id: 'wyr-2', question: 'Would you rather only be able to whisper or only be able to shout?', category: 'funny' },
      { id: 'wyr-3', question: 'Would you rather live in a house that is always freezing or always hot?', category: 'lifestyle' },
      { id: 'wyr-4', question: 'Would you rather have 10 children or no children at all?', category: 'future' },
      { id: 'wyr-5', question: 'Would you rather travel the world for a year or stay home and buy your dream house?', category: 'lifestyle' },
      { id: 'wyr-6', question: 'Would you rather always know when someone is lying or always know what they are thinking?', category: 'deep' },
      { id: 'wyr-7', question: 'Would you rather be able to talk to animals or speak every human language?', category: 'funny' },
      { id: 'wyr-8', question: 'Would you rather never have to sleep again or never have to eat again?', category: 'lifestyle' },
];

export const TRUTH_OR_DARE: { truth: GameQuestion[]; dare: GameQuestion[] } = {
      truth: [
            { id: 't-1', question: 'What was your first impression of me?', category: 'romance' },
            { id: 't-2', question: 'What is one thing you have never told anyone else?', category: 'deep' },
            { id: 't-3', question: 'What is your biggest fear about our relationship?', category: 'deep' },
            { id: 't-4', question: 'If you could change one thing about me, what would it be?', category: 'tricky' },
            { id: 't-5', question: 'What is the most embarrassing thing that happened to you in front of me?', category: 'funny' },
      ],
      dare: [
            { id: 'd-1', question: 'Send a funny selfie of you right now.', category: 'funny' },
            { id: 'd-2', question: 'Text me a secret you have been holding back.', category: 'deep' },
            { id: 'd-3', question: 'Sing a one-minute love song to me on voice message.', category: 'romance' },
            { id: 'd-4', question: 'Post a photo of us on your social media (if you have one).', category: 'social' },
            { id: 'd-5', question: 'Do 10 push-ups and send a video (or just tell me you did it!).', category: 'action' },
      ],
};

export const TRIVIA_QUESTIONS: GameQuestion[] = [
      { id: 'tr-1', question: 'What is my favorite color?', category: 'basics' },
      { id: 'tr-2', question: 'Where did we meet for our first date?', category: 'memories' },
      { id: 'tr-3', question: 'What is my favorite food?', category: 'basics' },
      { id: 'tr-4', question: 'What is my biggest dream for the future?', category: 'deep' },
      { id: 'tr-5', question: "What is my mother's maiden name?", category: 'basics' },
      { id: 'tr-6', question: 'What was the first movie we watched together?', category: 'memories' },
      { id: 'tr-7', question: 'What is my favorite animal?', category: 'basics' },
      { id: 'tr-8', question: 'What is my love language?', category: 'romance' },
];
