import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { useAuth } from './useAuth';

export interface ThemeSettings {
  themeMode: 'light' | 'dark' | 'system';
  chatBubbleUser: string;
  chatBubblePartner: string;
  backgroundColor: string;
  primaryColor: string;
  secondaryColor: string;
  fontChoice: 'default' | 'elegant' | 'playful' | 'modern' | 'cozy';
}

interface ThemeContextType {
  theme: ThemeSettings;
  isDark: boolean;
  updateTheme: (settings: Partial<ThemeSettings>) => Promise<void>;
  loading: boolean;
}

const defaultTheme: ThemeSettings = {
  themeMode: 'dark',
  chatBubbleUser: '#F43F5E',
  chatBubblePartner: '#6366F1',
  backgroundColor: '#FDF8F6',
  primaryColor: '350 89% 60%',
  secondaryColor: '350 60% 95%',
  fontChoice: 'default',
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [theme, setTheme] = useState<ThemeSettings>(defaultTheme);
  const [loading, setLoading] = useState(false);
  const [isDark, setIsDark] = useState(false);

  // Load theme from localStorage when user changes
  useEffect(() => {
    if (!user) return;
    const storedTheme = localStorage.getItem(`duo_theme_${user.id}`);
    if (storedTheme) {
      try {
        const parsed = JSON.parse(storedTheme);
        setTheme({ ...defaultTheme, ...parsed });
      } catch (e) {
        console.error('Failed to parse stored theme', e);
      }
    }
  }, [user]);

  // Determine if dark mode should be active
  useEffect(() => {
    const updateDarkMode = () => {
      let shouldBeDark = false;
      
      if (theme.themeMode === 'dark') {
        shouldBeDark = true;
      } else if (theme.themeMode === 'light') {
        shouldBeDark = false;
      } else {
        // System preference
        shouldBeDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      }
      
      setIsDark(shouldBeDark);
      
      // Apply to document
      if (shouldBeDark) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    };

    updateDarkMode();

    // Listen for system preference changes
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    mediaQuery.addEventListener('change', updateDarkMode);
    
    return () => mediaQuery.removeEventListener('change', updateDarkMode);
  }, [theme.themeMode]);

  // Apply custom CSS variables
  useEffect(() => {
    const root = document.documentElement;
    
    // Set custom properties for chat bubbles
    root.style.setProperty('--chat-bubble-user', theme.chatBubbleUser);
    root.style.setProperty('--chat-bubble-partner', theme.chatBubblePartner);
    
    // Convert hex to HSL for background if needed
    if (theme.backgroundColor.startsWith('#')) {
      root.style.setProperty('--custom-background', theme.backgroundColor);
    }
    
    // Apply primary color
    if (theme.primaryColor) {
      root.style.setProperty('--primary', theme.primaryColor);
    }
    
    // Apply secondary color
    if (theme.secondaryColor) {
      root.style.setProperty('--secondary', theme.secondaryColor);
    }

    // Apply font choice to body
    const fontMap: Record<string, string> = {
      default: "'Inter', system-ui, sans-serif",
      elegant: "'Playfair Display', Georgia, serif",
      playful: "'Dancing Script', cursive",
      modern: "'Quicksand', sans-serif",
      cozy: "'Cormorant Garamond', serif",
    };
    document.body.style.fontFamily = fontMap[theme.fontChoice] || fontMap.default;
  }, [theme]);

  const updateTheme = async (settings: Partial<ThemeSettings>) => {
    if (!user) return;
    setLoading(true);
    const newTheme = { ...theme, ...settings };
    setTheme(newTheme);
    localStorage.setItem(`duo_theme_${user.id}`, JSON.stringify(newTheme));
    setLoading(false);
  };

  return (
    <ThemeContext.Provider value={{ theme, isDark, updateTheme, loading }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
