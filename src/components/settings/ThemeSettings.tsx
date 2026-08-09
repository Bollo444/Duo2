import { useState } from 'react';
import { useTheme } from '@/hooks/useTheme';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';
import { Sun, Moon, Monitor, Check, Palette } from 'lucide-react';
import { motion } from 'framer-motion';

// Preset color themes
const COLOR_PRESETS = [
  { name: 'Rose', user: '#F43F5E', partner: '#6366F1', bg: '#FDF8F6', primary: '350 89% 60%' },
  { name: 'Ocean', user: '#0EA5E9', partner: '#8B5CF6', bg: '#F0F9FF', primary: '199 89% 48%' },
  { name: 'Forest', user: '#10B981', partner: '#F59E0B', bg: '#F0FDF4', primary: '160 84% 39%' },
  { name: 'Sunset', user: '#F97316', partner: '#EC4899', bg: '#FFF7ED', primary: '25 95% 53%' },
  { name: 'Lavender', user: '#A855F7', partner: '#14B8A6', bg: '#FAF5FF', primary: '271 91% 65%' },
  { name: 'Midnight', user: '#6366F1', partner: '#F43F5E', bg: '#EEF2FF', primary: '239 84% 67%' },
];

// Individual colors for custom picking
const BUBBLE_COLORS = [
  '#F43F5E', // Rose
  '#EC4899', // Pink
  '#A855F7', // Purple
  '#6366F1', // Indigo
  '#3B82F6', // Blue
  '#0EA5E9', // Sky
  '#14B8A6', // Teal
  '#10B981', // Emerald
  '#22C55E', // Green
  '#84CC16', // Lime
  '#EAB308', // Yellow
  '#F59E0B', // Amber
  '#F97316', // Orange
  '#EF4444', // Red
];

const BACKGROUND_COLORS = [
  // Light backgrounds
  '#FFFFFF', // Pure white
  '#FDF8F6', // Warm white
  '#FFFBEB', // Cream
  '#FEF3C7', // Light yellow
  '#FFF7ED', // Peach
  '#FDF2F8', // Light pink
  '#FAF5FF', // Lavender
  '#EEF2FF', // Light indigo
  '#F0F9FF', // Light blue
  '#F0FDF4', // Light green
  // Medium tones
  '#FECDD3', // Rose 200
  '#FBCFE8', // Pink 200
  '#DDD6FE', // Violet 200
  '#C7D2FE', // Indigo 200
  '#BAE6FD', // Sky 200
  '#A7F3D0', // Emerald 200
  '#FDE68A', // Amber 200
  '#FED7AA', // Orange 200
  // Dark backgrounds (for dark mode)
  '#1E1E2E', // Dark purple
  '#1A1A2E', // Dark navy
  '#0F172A', // Slate 900
  '#18181B', // Zinc 900
  '#171717', // Neutral 900
  '#1C1917', // Stone 900
  '#1E293B', // Slate 800
  '#27272A', // Zinc 800
  '#292524', // Stone 800
  '#0C0A09', // Stone 950
];

export function ThemeSettings() {
  const { theme, isDark, updateTheme, loading } = useTheme();
  const [activeTab, setActiveTab] = useState<'presets' | 'custom'>('presets');

  const handleThemeModeChange = (value: 'light' | 'dark' | 'system') => {
    updateTheme({ themeMode: value });
    toast.success(`Theme set to ${value}`);
  };

  const handlePresetSelect = (preset: typeof COLOR_PRESETS[0]) => {
    updateTheme({
      chatBubbleUser: preset.user,
      chatBubblePartner: preset.partner,
      backgroundColor: preset.bg,
      primaryColor: preset.primary,
    });
    toast.success(`Applied ${preset.name} theme`);
  };

  const handleColorChange = (type: 'user' | 'partner' | 'bg', color: string) => {
    if (type === 'user') {
      updateTheme({ chatBubbleUser: color });
    } else if (type === 'partner') {
      updateTheme({ chatBubblePartner: color });
    } else {
      updateTheme({ backgroundColor: color });
    }
  };

  return (
    <div className="space-y-6">
      {/* Theme Mode Selection */}
      <div className="space-y-3">
        <Label className="text-base font-medium">Appearance</Label>
        <RadioGroup
          value={theme.themeMode}
          onValueChange={handleThemeModeChange}
          className="grid grid-cols-3 gap-3"
        >
          <Label
            htmlFor="light"
            className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 cursor-pointer transition-all ${
              theme.themeMode === 'light'
                ? 'border-primary bg-primary/10'
                : 'border-border hover:border-primary/50'
            }`}
          >
            <RadioGroupItem value="light" id="light" className="sr-only" />
            <Sun className="h-6 w-6" />
            <span className="text-sm font-medium">Light</span>
          </Label>
          
          <Label
            htmlFor="dark"
            className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 cursor-pointer transition-all ${
              theme.themeMode === 'dark'
                ? 'border-primary bg-primary/10'
                : 'border-border hover:border-primary/50'
            }`}
          >
            <RadioGroupItem value="dark" id="dark" className="sr-only" />
            <Moon className="h-6 w-6" />
            <span className="text-sm font-medium">Dark</span>
          </Label>
          
          <Label
            htmlFor="system"
            className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 cursor-pointer transition-all ${
              theme.themeMode === 'system'
                ? 'border-primary bg-primary/10'
                : 'border-border hover:border-primary/50'
            }`}
          >
            <RadioGroupItem value="system" id="system" className="sr-only" />
            <Monitor className="h-6 w-6" />
            <span className="text-sm font-medium">System</span>
          </Label>
        </RadioGroup>
      </div>

      {/* Color Theme Tabs */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Palette className="h-5 w-5 text-primary" />
          <Label className="text-base font-medium">Colors</Label>
        </div>
        
        <div className="flex gap-2 mb-4">
          <Button
            variant={activeTab === 'presets' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setActiveTab('presets')}
          >
            Presets
          </Button>
          <Button
            variant={activeTab === 'custom' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setActiveTab('custom')}
          >
            Custom
          </Button>
        </div>

        {activeTab === 'presets' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {COLOR_PRESETS.map((preset) => (
              <motion.button
                key={preset.name}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => handlePresetSelect(preset)}
                className={`relative p-4 rounded-xl border-2 transition-all ${
                  theme.chatBubbleUser === preset.user && theme.chatBubblePartner === preset.partner
                    ? 'border-primary shadow-md'
                    : 'border-border hover:border-primary/50'
                }`}
                style={{ backgroundColor: preset.bg }}
              >
                {theme.chatBubbleUser === preset.user && theme.chatBubblePartner === preset.partner && (
                  <div className="absolute top-2 right-2 h-5 w-5 bg-primary rounded-full flex items-center justify-center">
                    <Check className="h-3 w-3 text-white" />
                  </div>
                )}
                <div className="flex gap-2 mb-2">
                  <div 
                    className="h-6 w-6 rounded-full" 
                    style={{ backgroundColor: preset.user }}
                  />
                  <div 
                    className="h-6 w-6 rounded-full" 
                    style={{ backgroundColor: preset.partner }}
                  />
                </div>
                <span className="text-sm font-medium text-gray-700">{preset.name}</span>
              </motion.button>
            ))}
          </div>
        ) : (
          <div className="space-y-5">
            {/* Your Bubble Color */}
            <div className="space-y-2">
              <Label className="text-sm text-muted-foreground">Your Chat Bubble</Label>
              <div className="flex flex-wrap gap-2">
                {BUBBLE_COLORS.map((color) => (
                  <button
                    key={`user-${color}`}
                    onClick={() => handleColorChange('user', color)}
                    className={`h-8 w-8 rounded-full transition-all hover:scale-110 ${
                      theme.chatBubbleUser === color
                        ? 'ring-2 ring-offset-2 ring-primary'
                        : ''
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            {/* Partner Bubble Color */}
            <div className="space-y-2">
              <Label className="text-sm text-muted-foreground">Partner's Chat Bubble</Label>
              <div className="flex flex-wrap gap-2">
                {BUBBLE_COLORS.map((color) => (
                  <button
                    key={`partner-${color}`}
                    onClick={() => handleColorChange('partner', color)}
                    className={`h-8 w-8 rounded-full transition-all hover:scale-110 ${
                      theme.chatBubblePartner === color
                        ? 'ring-2 ring-offset-2 ring-primary'
                        : ''
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            {/* Background Color */}
            <div className="space-y-2">
              <Label className="text-sm text-muted-foreground">Background Color</Label>
              <div className="flex flex-wrap gap-2">
                {BACKGROUND_COLORS.map((color) => (
                  <button
                    key={`bg-${color}`}
                    onClick={() => handleColorChange('bg', color)}
                    className={`h-8 w-8 rounded-full border transition-all hover:scale-110 ${
                      theme.backgroundColor === color
                        ? 'ring-2 ring-offset-2 ring-primary'
                        : 'border-gray-300'
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Preview */}
      <div className="space-y-2">
        <Label className="text-sm text-muted-foreground">Preview</Label>
        <Card 
          className="p-4 rounded-xl"
          style={{ backgroundColor: isDark ? '#1a1a1a' : theme.backgroundColor }}
        >
          <div className="space-y-3">
            {/* Partner message */}
            <div className="flex justify-start">
              <div 
                className="px-4 py-2 rounded-2xl rounded-bl-md max-w-[70%] text-white text-sm"
                style={{ backgroundColor: theme.chatBubblePartner }}
              >
                Hey! How's your day going? 💕
              </div>
            </div>
            {/* User message */}
            <div className="flex justify-end">
              <div 
                className="px-4 py-2 rounded-2xl rounded-br-md max-w-[70%] text-white text-sm"
                style={{ backgroundColor: theme.chatBubbleUser }}
              >
                Great! Missing you though 🥰
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
