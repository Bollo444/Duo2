// Question bank for daily questions
// "tell" = Both answer about themselves, revealed when both answer
// "quiz" = Guess what your partner would say

export interface Question {
  id: number;
  type: 'tell' | 'quiz';
  text: string;
  category: 'favorites' | 'dreams' | 'memories' | 'deep' | 'fun' | 'relationship';
}

export const QUESTION_BANK: Question[] = [
  // Favorites (Tell)
  { id: 1, type: 'tell', text: "What's one thing that made you smile today?", category: 'favorites' },
  { id: 2, type: 'tell', text: "What song is stuck in your head right now?", category: 'favorites' },
  { id: 3, type: 'tell', text: "What's your comfort food when you're feeling down?", category: 'favorites' },
  { id: 4, type: 'tell', text: "What show are you currently binge-watching?", category: 'favorites' },
  { id: 5, type: 'tell', text: "What's the best thing you ate this week?", category: 'favorites' },
  
  // Dreams (Tell)
  { id: 6, type: 'tell', text: "If you could travel anywhere tomorrow, where would you go?", category: 'dreams' },
  { id: 7, type: 'tell', text: "What's one goal you want to achieve this year?", category: 'dreams' },
  { id: 8, type: 'tell', text: "What's something new you want to try together?", category: 'dreams' },
  { id: 9, type: 'tell', text: "Describe your perfect lazy Sunday with me.", category: 'dreams' },
  { id: 10, type: 'tell', text: "What's on your bucket list that we could do together?", category: 'dreams' },
  
  // Memories (Tell)
  { id: 11, type: 'tell', text: "What's your favorite memory of us?", category: 'memories' },
  { id: 12, type: 'tell', text: "What moment made you realize you loved me?", category: 'memories' },
  { id: 13, type: 'tell', text: "What's the funniest thing that happened to us?", category: 'memories' },
  { id: 14, type: 'tell', text: "What's a small moment with me you'll never forget?", category: 'memories' },
  { id: 15, type: 'tell', text: "What was your first impression of me?", category: 'memories' },
  
  // Deep (Tell)
  { id: 16, type: 'tell', text: "What's something you're grateful for today?", category: 'deep' },
  { id: 17, type: 'tell', text: "What's been on your mind lately?", category: 'deep' },
  { id: 18, type: 'tell', text: "What's one thing I do that makes you feel loved?", category: 'deep' },
  { id: 19, type: 'tell', text: "What's something you want me to know but haven't said?", category: 'deep' },
  { id: 20, type: 'tell', text: "How can I better support you right now?", category: 'deep' },
  
  // Fun (Tell)
  { id: 21, type: 'tell', text: "What emoji best describes your mood today?", category: 'fun' },
  { id: 22, type: 'tell', text: "If you were a pizza topping, what would you be?", category: 'fun' },
  { id: 23, type: 'tell', text: "What superpower would you want and why?", category: 'fun' },
  { id: 24, type: 'tell', text: "What's your guilty pleasure song?", category: 'fun' },
  { id: 25, type: 'tell', text: "If we had a couples band name, what would it be?", category: 'fun' },
  
  // Quiz - Guess your partner's answer
  { id: 26, type: 'quiz', text: "What's your partner's favorite comfort food?", category: 'favorites' },
  { id: 27, type: 'quiz', text: "What song reminds your partner of you?", category: 'favorites' },
  { id: 28, type: 'quiz', text: "What's your partner's biggest pet peeve?", category: 'favorites' },
  { id: 29, type: 'quiz', text: "What's your partner's dream vacation destination?", category: 'dreams' },
  { id: 30, type: 'quiz', text: "What's your partner's love language?", category: 'relationship' },
  { id: 31, type: 'quiz', text: "What makes your partner feel most appreciated?", category: 'relationship' },
  { id: 32, type: 'quiz', text: "What's your partner's biggest fear?", category: 'deep' },
  { id: 33, type: 'quiz', text: "What's your partner's proudest achievement?", category: 'deep' },
  { id: 34, type: 'quiz', text: "What would your partner's perfect date night be?", category: 'relationship' },
  { id: 35, type: 'quiz', text: "What's your partner's go-to order at a coffee shop?", category: 'favorites' },
  
  // Relationship (Tell)
  { id: 36, type: 'tell', text: "What's one thing you appreciate about our relationship?", category: 'relationship' },
  { id: 37, type: 'tell', text: "What's something we should do more often?", category: 'relationship' },
  { id: 38, type: 'tell', text: "Rate your day 1-10 and tell me why.", category: 'fun' },
  { id: 39, type: 'tell', text: "What's the sweetest thing I've done for you recently?", category: 'relationship' },
  { id: 40, type: 'tell', text: "If you could relive one day with me, which would it be?", category: 'memories' },
  
  // More variety
  { id: 41, type: 'tell', text: "What's making you stressed right now?", category: 'deep' },
  { id: 42, type: 'tell', text: "What are you looking forward to this week?", category: 'fun' },
  { id: 43, type: 'quiz', text: "What's your partner's favorite way to unwind?", category: 'favorites' },
  { id: 44, type: 'quiz', text: "What movie can your partner watch over and over?", category: 'favorites' },
  { id: 45, type: 'tell', text: "Send me a song that describes how you feel about us.", category: 'relationship' },
  { id: 46, type: 'tell', text: "What's a little thing I do that you find adorable?", category: 'relationship' },
  { id: 47, type: 'quiz', text: "What would your partner choose: beach or mountains?", category: 'fun' },
  { id: 48, type: 'quiz', text: "What's your partner's midnight snack of choice?", category: 'favorites' },
  { id: 49, type: 'tell', text: "What's one thing you wish we had more time for?", category: 'dreams' },
  { id: 50, type: 'tell', text: "Complete this: 'I love you because...'", category: 'relationship' },
];

// Get today's questions based on date and couple ID (returns 3 questions per day)
export function getTodaysQuestions(coupleId: string): Question[] {
  // Create a deterministic but varied selection based on date
  const today = new Date();
  const dayOfYear = Math.floor(
    (today.getTime() - new Date(today.getFullYear(), 0, 0).getTime()) / 86400000
  );
  
  // Use couple ID hash + day to get unique questions per couple per day
  const coupleHash = coupleId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  
  // Get 3 different questions by using different offsets
  const questions: Question[] = [];
  for (let i = 0; i < 3; i++) {
    const questionIndex = (dayOfYear + coupleHash + i * 17) % QUESTION_BANK.length;
    questions.push(QUESTION_BANK[questionIndex]);
  }
  
  return questions;
}

// Legacy function for backwards compatibility - returns first question
export function getTodaysQuestion(coupleId: string): Question {
  return getTodaysQuestions(coupleId)[0];
}
