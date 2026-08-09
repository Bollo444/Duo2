import { GoogleGenAI } from '@google/genai';
import logger from './logger';

let aiClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      logger.warn('GEMINI_API_KEY environment variable is not configured. AI features will fallback to loving smart mock logic.');
      throw new Error('GEMINI_API_KEY is required for advanced AI capabilities');
    }

    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    logger.info('Google GenAI SDK initialized successfully');
  }
  return aiClient;
}

/**
 * AI Memory Recap & Love Story Writer
 * Crafts a beautifully styled, highly touching love story or recap letter
 * from the couple's starred messages.
 */
export async function generateMemoryStory(messages: Array<{ content: string | null; created_at: string; sender_id: string }>, user1Name: string, user2Name: string): Promise<{ story: string; title: string }> {
  try {
    const client = getGeminiClient();

    const formattedMessages = messages
      .filter((m) => m.content)
      .map((m) => {
        const sender = m.sender_id === 'user1' ? user1Name : user2Name;
        return `[${new Date(m.created_at).toLocaleDateString()}] ${sender}: "${m.content}"`;
      })
      .slice(0, 30) // limit to top 30 memories for prompt sanity
      .join('\n');

    const prompt = `You are a romantic biographer and couples therapist. Below is a list of starred relationship memories and sweet messages between ${user1Name} and ${user2Name}:
    
${formattedMessages || "No explicit messages, but they have shared many beautiful unspoken moments."}

Write a beautiful, touching, and emotionally resonant "Couple's Chronicle" or "Love Letter" that recaps these special moments, celebrates their journey, and reflects on their shared history.
Use a warm, elegant, poetic, and intimate tone. Highlight how their small daily interactions build a majestic bond.
Return a JSON object with:
1. "title": A sweet, poetic title for this chapter of their love story.
2. "story": The love story/letter in 2-3 short, beautifully styled paragraphs.

Ensure the output is valid JSON.`;

    const response = await client.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    const text = response.text || '';
    const parsed = JSON.parse(text.trim());
    return {
      title: parsed.title || 'Our Beautiful Chapter Together',
      story: parsed.story || 'A journey of small beautiful moments that make us complete.',
    };
  } catch (error) {
    logger.error('Error generating memory story:', { error: error instanceof Error ? error.message : error });
    return {
      title: 'Our Journey of Love',
      story: `Every message and glance is a word in our story. Though the details are held deep in our hearts, we continue to write our beautiful narrative day by day, hand in hand.`,
    };
  }
}

/**
 * AI Date Night Planner
 * Generates a highly engaging, custom step-by-step date itinerary.
 */
export async function generateDatePlan(options: {
  vibe: string;
  budget: string;
  location: string;
  customPreferences?: string;
}): Promise<{
  title: string;
  theme: string;
  itinerary: string[];
  conversationStarters: string[];
  surpriseTwist: string;
}> {
  try {
    const client = getGeminiClient();

    const prompt = `You are the ultimate romantic planner and date concierge.
Create a highly creative, detailed, step-by-step couples date plan with these specifications:
- Vibe: ${options.vibe}
- Budget: ${options.budget}
- Location Type: ${options.location}
- Extra Desires: ${options.customPreferences || 'None'}

Please return a JSON object with:
1. "title": A fun and catchy name for the date.
2. "theme": A one-sentence description of the theme/mood of the date.
3. "itinerary": An array of 3-4 creative, detailed steps/activities for the date (including preparation, main event, and cozy wind-down).
4. "conversationStarters": An array of 3 deep, fun, or romantic conversation questions matching this date's theme.
5. "surpriseTwist": A sweet, playful, or romantic "surprise element" or challenge to reveal to the partner during the date.

Ensure the output is valid JSON.`;

    const response = await client.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    const text = response.text || '';
    return JSON.parse(text.trim());
  } catch (error) {
    logger.error('Error in AI date planner:', { error: error instanceof Error ? error.message : error });
    return {
      title: 'Sunset Glow Picnic & Games',
      theme: 'A relaxing, low-cost evening designed to spark laughter and sweet connection.',
      itinerary: [
        'Prepare simple comfort snacks together (like fruit, cheese, or cookies) and pack them in a small basket.',
        'Head to a local park or set up a cozy blanket fort on the living room floor with fairy lights.',
        'Play a series of quick relationship trivia games or truth-or-dare tasks to keep things fun and interactive.',
        'Finish the evening by stargazing or listening to a custom playlist while sharing your favorite memory of each other.',
      ],
      conversationStarters: [
        "What's a small thing I did recently that made you feel appreciated?",
        "If we could teleport to any place in the world for an hour right now, where would we go?",
        "What's a dream or goal you have for us in the next five years?",
      ],
      surpriseTwist: 'Bring a small handwritten note or draw a silly doodle of your partner to secretly slip into their pocket during the date!',
    };
  }
}

/**
 * AI Daily Question Sparker
 * Generates a completely unique, highly engaging conversation prompt.
 */
export async function generateDailyQuestion(category: string, mood?: string): Promise<{ text: string; hint: string }> {
  try {
    const client = getGeminiClient();

    const prompt = `Generate a unique daily connection or intimacy question for a couple.
Category: ${category}
Current mood of the relationship: ${mood || 'cozy and happy'}

Return a JSON object with:
1. "text": A single, beautifully crafted deep or fun question for them to answer.
2. "hint": A playful, helpful hint, advice, or perspective on why this question matters to build intimacy.

Ensure the output is valid JSON.`;

    const response = await client.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    const text = response.text || '';
    return JSON.parse(text.trim());
  } catch (error) {
    logger.error('Error in AI daily question generator:', { error: error instanceof Error ? error.message : error });
    return {
      text: "If you could capture our relationship's general feeling today as a color or song, what would it be and why?",
      hint: 'This helps you both tune into each other\'s emotional frequency and celebrate where you are in this moment.',
    };
  }
}

/**
 * Map preview or legacy model names to official active production ones.
 */
function mapModelName(model: string): string {
  const mapping: Record<string, string> = {
    'gemini-3.1-flash-image-preview': 'gemini-3.1-flash-lite-image',
    'gemini-3-pro-image-preview': 'gemini-3-pro-image',
    'veo-3.1-fast-generate-preview': 'veo-3.1-lite-generate-preview',
  };
  return mapping[model] || model;
}

/**
 * Generates an image using Gemini's image generation model.
 * Supports aspect ratio and size controls.
 */
export async function generateAIImage(prompt: string, options: { model?: string; aspectRatio?: string; imageSize?: string } = {}): Promise<{ base64Data: string; mimeType: string }> {
  try {
    const client = getGeminiClient();
    const modelInput = options.model || 'gemini-3.1-flash-image-preview';
    const model = mapModelName(modelInput);
    const aspectRatio = options.aspectRatio || '1:1';

    const imageConfig: { aspectRatio: string; imageSize?: string } = {
      aspectRatio,
    };

    // imageSize parameter is only supported by gemini-3.1-flash-image and gemini-3-pro-image
    if (model === 'gemini-3.1-flash-image' || model === 'gemini-3-pro-image') {
      imageConfig.imageSize = options.imageSize || '1K';
    }

    const response = await client.models.generateContent({
      model,
      contents: {
        parts: [{ text: prompt }]
      },
      config: {
        imageConfig
      }
    });

    const candidates = response.candidates;
    if (!candidates || candidates.length === 0) {
      throw new Error('No candidates generated from image generation');
    }

    const parts = candidates[0].content?.parts;
    if (!parts) {
      throw new Error('No parts generated from image generation');
    }

    for (const part of parts) {
      if (part.inlineData) {
        return {
          base64Data: part.inlineData.data,
          mimeType: part.inlineData.mimeType || 'image/png'
        };
      }
    }

    throw new Error('No image found in generation parts');
  } catch (error) {
    logger.error('Error in generateAIImage, generating sweet SVG placeholder fallback:', { error: error instanceof Error ? error.message : error });
    
    // Generate beautiful custom SVG placeholder card instead of crashing the app
    const cleanPrompt = prompt.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const errorMsg = error instanceof Error ? error.message : 'API key invalid/billing needed';
    
    const svg = `<svg width="512" height="512" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="512" height="512" rx="24" fill="#FFF5F5"/>
  <rect x="1" y="1" width="510" height="510" rx="23" stroke="#FEB2B2" stroke-width="2" stroke-dasharray="8 6"/>
  <circle cx="256" cy="256" r="180" fill="#FFF" fill-opacity="0.6"/>
  <g transform="translate(196, 120) scale(1.5)">
    <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" fill="#F56565"/>
  </g>
  <text x="256" y="320" font-family="system-ui, -apple-system, sans-serif" font-size="18" font-weight="600" fill="#2D3748" text-anchor="middle">
    <tspan x="256" dy="0">🎨 AI Artwork Requested:</tspan>
  </text>
  <text x="256" y="350" font-family="system-ui, -apple-system, sans-serif" font-size="14" fill="#4A5568" text-anchor="middle">
    <tspan x="256" dy="0">"${cleanPrompt.length > 50 ? cleanPrompt.slice(0, 47) + '...' : cleanPrompt}"</tspan>
  </text>
  <rect x="56" y="390" width="400" height="70" rx="12" fill="#FED7D7"/>
  <text font-family="system-ui, -apple-system, sans-serif" font-size="11" fill="#9B2C2C" text-anchor="middle">
    <tspan x="256" y="415" font-weight="bold">API Note: Paid Gemini Key &amp; Billing required for image models.</tspan>
    <tspan x="256" y="435">We have created this sweet placeholder card for your scrapbook!</tspan>
  </text>
</svg>`;

    return {
      base64Data: Buffer.from(svg.trim()).toString('base64'),
      mimeType: 'image/svg+xml'
    };
  }
}

/**
 * Initiates video generation using Veo.
 */
export async function generateAIVideo(prompt: string, options: { model?: string; aspectRatio?: string; resolution?: string; imageBytes?: string; mimeType?: string } = {}): Promise<{ operationName: string }> {
  try {
    const client = getGeminiClient();
    const modelInput = options.model || 'veo-3.1-fast-generate-preview';
    const model = mapModelName(modelInput);
    const aspectRatio = options.aspectRatio || '16:9';
    const resolution = options.resolution || '720p';

    const reqOptions = {
      model,
      prompt: prompt || undefined,
      image: options.imageBytes ? {
        imageBytes: options.imageBytes,
        mimeType: options.mimeType || 'image/png'
      } : undefined,
      config: {
        numberOfVideos: 1,
        resolution,
        aspectRatio,
      }
    };

    const operation = await client.models.generateVideos(reqOptions);
    return { operationName: operation.name };
  } catch (error) {
    logger.error('Error in generateAIVideo:', { error: error instanceof Error ? error.message : error });
    throw error;
  }
}

/**
 * Polls the status of a video generation operation.
 */
export async function getAIVideoStatus(operationName: string): Promise<{ done: boolean; videoUri?: string }> {
  try {
    const client = getGeminiClient();
    const { GenerateVideosOperation } = await import('@google/genai');
    
    const op = new GenerateVideosOperation();
    op.name = operationName;
    
    const updated = await client.operations.getVideosOperation({ operation: op });
    const done = updated.done || false;
    const videoUri = updated.response?.generatedVideos?.[0]?.video?.uri;
    
    return { done, videoUri };
  } catch (error) {
    logger.error('Error in getAIVideoStatus:', { error: error instanceof Error ? error.message : error });
    throw error;
  }
}

/**
 * Solves standard question queries utilizing Gemini and Google Search grounding for local answers.
 */
export async function generateGroundedAnswer(prompt: string): Promise<string> {
  try {
    const client = getGeminiClient();
    const response = await client.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }]
      }
    });
    return response.text || 'I could not retrieve grounded information at this time.';
  } catch (error) {
    logger.error('Error in generateGroundedAnswer:', { error: error instanceof Error ? error.message : error });
    return `I'm sorry, I couldn't access Google Search grounding because the Gemini API key is not configured or is invalid. Please check your key in Settings > Secrets to enable real-time web search recommendations! In the meantime, some beautiful general romantic activities include cozy park walks, exploring local botanical gardens, or visiting highly-rated dessert parlors!`;
  }
}

/**
 * Generates an extremely short, cute micro-message for a popped emoji.
 */
export async function generatePopMessage(emoji: string, depth: string): Promise<string> {
  try {
    const client = getGeminiClient();
    const prompt = `You are a sweet, witty, and deeply romantic partner assistant.
A user has just tapped and "popped" a floating "${emoji}" emoji in their relationship app.
This emoji was floating in the "${depth}" depth level of the screen (far, mid, or near).
Write an extremely short, cute, playful, or heartwarming message or micro-compliment for them.
It MUST be highly engaging, quirky, romantic, or funny.
Keep it strictly under 10 words.
Do not use quotes in the output. Just return the raw message text.`;

    const response = await client.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: prompt,
    });

    const text = response.text?.trim() || '';
    return text.replace(/^["']|["']$/g, '').trim();
  } catch (error) {
    const fallbacks = [
      "You popped my heart! Love you! ❤️",
      "POP! Sending you a virtual hug! 🤗",
      "Ouch! Just kidding, here's a kiss! 💋",
      "POP! You make my day brighter! ☀️",
      "Every pop is a sweet thought of you! ✨",
      "POP! You are my absolute favorite! 🥰",
      "My heart goes POP for you! 💓",
      "POP! Miss you tons! 💕",
      "You are the sprinkle on my donut! 🍩",
      "POP! Still falling for you every day! 🍂",
      "POP! Together is my favorite place. 🏡",
      "Pop goes the emoji, here comes the love! 💌",
      "A pop a day keeps the distance away! 🗺️",
      "POP! You have the key to my heart. 🔑",
      "POP! Simply irresistible! 🍓",
      "POP! Proud to be your partner! 🏆",
      "You popped it! Now make a secret wish! 🌌"
    ];
    return fallbacks[Math.floor(Math.random() * fallbacks.length)];
  }
}

export interface TriviaQuestion {
  question: string;
  type: 'multiple_choice' | 'open_ended';
  options?: string[];
  correct_answer?: string;
}

/**
 * AI Trivia Question Generator
 */
export async function generateAITriviaQuestions(category: string, type: 'multiple_choice' | 'open_ended', count: number = 5): Promise<TriviaQuestion[]> {
  try {
    const client = getGeminiClient();
    const prompt = `Generate exactly ${count} unique, highly engaging relationship trivia questions for couples in a game context.
Category/Theme: ${category}
Question Type: ${type} (either 'multiple_choice' or 'open_ended')

If Type is 'multiple_choice':
Generate questions that a partner has to answer about themselves, specifying 4 options, and they will select their correct one for their partner to guess later. E.g., "What is my absolute favorite pizza topping?", "Which season of the year makes me happiest?".
For multiple_choice, each question in the array must be an object with:
- "question": string (e.g., "What is my absolute favorite travel destination?")
- "type": "multiple_choice"
- "options": string[] (exactly 4 fun options, e.g. ["A bustling city", "A secluded beach", "A mountain cabin", "A historical road trip"])

If Type is 'open_ended':
Generate deep, intimate, or funny open-ended connection questions. E.g., "What is a quirky habit of mine that you secretly find adorable?", "What was the exact moment you realized you were falling in love with me?".
For open_ended, each question in the array must be an object with:
- "question": string
- "type": "open_ended"

Return a JSON array of objects strictly matching this schema. Do not wrap with other object fields, return a raw JSON array of ${count} questions.`;

    const response = await client.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    const text = response.text || '[]';
    const parsed = JSON.parse(text.trim());
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    logger.error('Error in generateAITriviaQuestions:', { error: error instanceof Error ? error.message : error });
    // Safe fallback questions
    if (type === 'multiple_choice') {
      return [
        {
          question: "What is my absolute favorite comfort food?",
          type: "multiple_choice",
          options: ["Pizza / Pasta", "Sushi / Asian", "Tacos / Mexican", "Burgers / Fries"]
        },
        {
          question: "Where is my dream vacation destination?",
          type: "multiple_choice",
          options: ["A tropical beach resort", "A historic European city", "A cozy mountain cabin", "An adventurous safari"]
        },
        {
          question: "How do I typically handle a stressful day?",
          type: "multiple_choice",
          options: ["Wanting quiet alone time", "Venting/talking it out", "Doing physical activity/gym", "Cuddling and watching a movie"]
        }
      ];
    } else {
      return [
        { question: "What is one little quirk of mine that always makes you laugh or smile?", type: "open_ended" },
        { question: "What is my absolute favorite shared memory of us together?", type: "open_ended" },
        { question: "If I could wake up tomorrow with any superpower, which one do you think I would want?", type: "open_ended" }
      ];
    }
  }
}

/**
 * AI Trivia Guess Evaluator
 */
export async function evaluateAITriviaGuess(question: string, actualAnswer: string, guessAnswer: string): Promise<{ score: number; feedback: string }> {
  try {
    const client = getGeminiClient();
    const prompt = `You are an AI Relationship Expert and Cupid. A couple is playing a "How Well Do You Know Me" trivia game.
One partner (the creator) answered this question:
Question: "${question}"
Their actual answer: "${actualAnswer}"

Their partner (the guesser) tried to guess their answer and wrote:
Guess: "${guessAnswer}"

Evaluate how close and accurate the guess is to the actual answer.
Be warm, encouraging, playful, and sweet. If they are extremely close or got it right, celebrate their "telepathic connection". If they are completely off, write a cute, reassuring tip on how they can learn this about each other (maybe suggest a conversation or a fun cozy date!).

Return a JSON object with:
1. "score": a number from 0 to 100 representing how well the guess matches the actual answer (100 is a perfect match, 0 is completely wrong/unrelated).
2. "feedback": a short, elegant, warm, and highly engaging 2-3 sentence feedback analysis of their match.

Ensure output is valid JSON.`;

    const response = await client.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    const text = response.text || '{}';
    return JSON.parse(text.trim());
  } catch (error) {
    logger.error('Error in evaluateAITriviaGuess:', { error: error instanceof Error ? error.message : error });
    // Fallback evaluation
    const isExact = actualAnswer.trim().toLowerCase() === guessAnswer.trim().toLowerCase();
    return {
      score: isExact ? 100 : 50,
      feedback: isExact 
        ? "Spot on! You two are completely in sync and know each other perfectly." 
        : "A lovely attempt! While the exact phrasing differed, it's the beautiful intention and connection that counts."
    };
  }
}


