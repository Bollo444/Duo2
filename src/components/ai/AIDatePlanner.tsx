import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Calendar, DollarSign, MapPin, Compass, Heart, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';

interface DatePlanResult {
  title: string;
  theme: string;
  itinerary: string[];
  conversationStarters: string[];
  surpriseTwist: string;
}

export function AIDatePlanner({ onExit }: { onExit?: () => void }) {
  const [vibe, setVibe] = useState('romantic');
  const [budget, setBudget] = useState('$$');
  const [location, setLocation] = useState('outdoor');
  const [customPreferences, setCustomPreferences] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DatePlanResult | null>(null);

  const generatePlan = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/ai/date-planner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vibe, budget, location, customPreferences }),
      });

      if (!response.ok) throw new Error('Failed to generate date plan');
      const data = await response.json();
      setResult(data);
      toast.success('💕 Custom Date Plan Generated!');
    } catch (error) {
      toast.error('Could not generate plan. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const VIBES = [
    { id: 'romantic', label: 'Romantic', icon: '🌹' },
    { id: 'cozy', label: 'Cozy & Chill', icon: '☕' },
    { id: 'adventurous', label: 'Adventurous', icon: '🧗' },
    { id: 'silly', label: 'Fun & Playful', icon: '🎮' },
    { id: 'intellectual', label: 'Deep & Thoughtful', icon: '🎨' },
  ];

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-6 max-w-xl mx-auto w-full">
      <div className="flex flex-col items-center gap-2 text-center mb-4">
        <div className="h-14 w-14 rounded-full bg-pink-100 flex items-center justify-center text-pink-600">
          <Sparkles className="h-7 w-7 animate-pulse" />
        </div>
        <h2 className="text-2xl font-bold font-sans tracking-tight text-gray-900 dark:text-gray-100">AI Date Night Planner</h2>
        <p className="text-sm text-muted-foreground">Gemini crafts the perfect customized experience for you two</p>
      </div>

      <AnimatePresence mode="wait">
        {!result ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="space-y-6"
          >
            {/* Vibe selection */}
            <div className="space-y-2">
              <label className="text-sm font-semibold flex items-center gap-2 text-gray-700 dark:text-gray-300">
                <Compass className="h-4 w-4 text-pink-500" /> Choose the Vibe
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {VIBES.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => setVibe(v.id)}
                    className={`flex items-center gap-2 p-3 rounded-xl border text-sm font-medium transition-all ${
                      vibe === v.id
                        ? 'bg-pink-50 border-pink-300 text-pink-600 dark:bg-pink-950/20 dark:border-pink-800'
                        : 'bg-card hover:bg-secondary/40 border-border'
                    }`}
                  >
                    <span>{v.icon}</span>
                    <span>{v.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Budget & Location Row */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-semibold flex items-center gap-2 text-gray-700 dark:text-gray-300">
                  <DollarSign className="h-4 w-4 text-pink-500" /> Budget
                </label>
                <div className="flex gap-2">
                  {['$', '$$', '$$$'].map((b) => (
                    <button
                      key={b}
                      onClick={() => setBudget(b)}
                      className={`flex-1 py-2 rounded-xl border text-sm font-bold transition-all ${
                        budget === b
                          ? 'bg-pink-50 border-pink-300 text-pink-600 dark:bg-pink-950/20 dark:border-pink-800'
                          : 'bg-card hover:bg-secondary/40 border-border'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-semibold flex items-center gap-2 text-gray-700 dark:text-gray-300">
                  <MapPin className="h-4 w-4 text-pink-500" /> Location
                </label>
                <div className="flex gap-2">
                  {['home', 'outdoor', 'indoor'].map((l) => (
                    <button
                      key={l}
                      onClick={() => setLocation(l)}
                      className={`flex-1 py-2 rounded-xl border text-xs font-semibold capitalize transition-all ${
                        location === l
                          ? 'bg-pink-50 border-pink-300 text-pink-600 dark:bg-pink-950/20 dark:border-pink-800'
                          : 'bg-card hover:bg-secondary/40 border-border'
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Custom parameters */}
            <div className="space-y-2">
              <label className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                Any specific cravings, location details, or limits? (Optional)
              </label>
              <Textarea
                placeholder="e.g. 'We love Italian food', 'Must be at home after 8 PM', 'Keep it simple and cute'"
                value={customPreferences}
                onChange={(e) => setCustomPreferences(e.target.value)}
                className="rounded-xl border-border resize-none"
                rows={3}
              />
            </div>

            {/* Submit button */}
            <Button
              onClick={generatePlan}
              disabled={loading}
              className="w-full h-12 rounded-xl bg-pink-500 hover:bg-pink-600 text-white font-semibold transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Weaving your perfect plan...
                </>
              ) : (
                <>
                  <Calendar className="h-5 w-5" />
                  Generate Custom Date Plan
                </>
              )}
            </Button>
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="space-y-6"
          >
            {/* Result Header */}
            <Card className="border border-pink-200/50 dark:border-pink-900/30 overflow-hidden bg-gradient-to-br from-pink-50/10 via-background to-background">
              <CardContent className="p-6 space-y-4">
                <div className="flex justify-between items-start">
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-pink-500">Your Custom Date Night</span>
                    <h3 className="text-2xl font-bold text-gray-900 dark:text-gray-100">{result.title}</h3>
                  </div>
                  <Heart className="h-6 w-6 text-pink-500 fill-pink-500 animate-pulse-heart" />
                </div>
                <p className="text-sm italic text-muted-foreground">"{result.theme}"</p>

                {/* Itinerary */}
                <div className="space-y-4 mt-4 pt-4 border-t border-border">
                  <h4 className="text-xs uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-2">
                    <Compass className="h-3.5 w-3.5 text-pink-500" /> The Itinerary
                  </h4>
                  <div className="space-y-3">
                    {result.itinerary.map((step, idx) => (
                      <div key={idx} className="flex gap-3">
                        <div className="flex-shrink-0 h-6 w-6 rounded-full bg-pink-100 dark:bg-pink-950/40 text-pink-500 flex items-center justify-center text-xs font-bold">
                          {idx + 1}
                        </div>
                        <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">{step}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Conversation starters */}
                <div className="space-y-3 pt-4 border-t border-border">
                  <h4 className="text-xs uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-2">
                    💬 Connection Sparks
                  </h4>
                  <div className="grid gap-2">
                    {result.conversationStarters.map((starter, idx) => (
                      <div key={idx} className="p-3 rounded-xl bg-secondary/40 border border-border/30 text-xs text-gray-600 dark:text-gray-400">
                        "{starter}"
                      </div>
                    ))}
                  </div>
                </div>

                {/* Surprise challenge */}
                <div className="p-4 rounded-xl bg-pink-500/10 dark:bg-pink-950/20 border border-pink-200/50 dark:border-pink-900/30 space-y-2">
                  <h5 className="text-xs font-bold text-pink-600 dark:text-pink-400 uppercase tracking-wider flex items-center gap-2">
                    🎁 Secret Twist (Don't reveal yet!)
                  </h5>
                  <p className="text-sm text-gray-700 dark:text-gray-300 italic leading-relaxed">
                    {result.surpriseTwist}
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Back button */}
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setResult(null)}
                className="flex-1 h-11 rounded-xl gap-2 text-muted-foreground"
              >
                <RefreshCw className="h-4 w-4" /> Plan Another Date
              </Button>
              {onExit && (
                <Button
                  onClick={onExit}
                  className="flex-1 h-11 rounded-xl bg-pink-500 hover:bg-pink-600 text-white font-semibold"
                >
                  Back to Hub
                </Button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default AIDatePlanner;
