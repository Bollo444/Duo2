import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Logo } from '@/components/ui/Logo';
import { TiltCard } from '@/components/ui/TiltCard';
import { Heart, Mail, Lock, User, Loader2, ArrowLeft, CheckCircle2, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { motion } from 'framer-motion';
import { Turnstile, type TurnstileHandle } from './Turnstile';

const signUpSchema = z.object({
  email: z.string().email('Please enter a valid email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  username: z.string().min(3, 'Username must be at least 3 characters').max(20, 'Username must be less than 20 characters'),
});

const signInSchema = z.object({
  email: z.string().email('Please enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

export function AuthForm() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { signUp, signIn, resetPassword } = useAuth();
  const navigate = useNavigate();
  const turnstileRef = useRef<TurnstileHandle>(null);
  const turnstileTokenRef = useRef<string>('');

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error('Please enter your account email address');
      return;
    }
    setLoading(true);
    try {
      const { error } = await resetPassword(email.trim());
      if (error) {
        toast.error(error.message);
      } else {
        setResetSent(true);
        toast.success('Password reset request recorded.');
      }
    } catch (err) {
      toast.error('Failed to submit password reset request.');
    } finally {
      setLoading(false);
    }
  };

  const turnstileAction = isSignUp ? 'signup' : 'login';

  const resetTurnstile = () => {
    turnstileTokenRef.current = '';
    turnstileRef.current?.reset();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (isSignUp) {
        const validation = signUpSchema.safeParse({ email, password, username });
        if (!validation.success) {
          toast.error(validation.error.errors[0].message);
          setLoading(false);
          return;
        }

        const { error } = await signUp(email, password, username, turnstileTokenRef.current);
        if (error) {
          resetTurnstile();
          if (error.message.includes('already registered')) {
            toast.error('This email is already registered. Please sign in.');
          } else {
            toast.error(error.message);
          }
        } else {
          toast.success('Account created! Please check your email to verify your account.');
        }
      } else {
        const validation = signInSchema.safeParse({ email, password });
        if (!validation.success) {
          toast.error(validation.error.errors[0].message);
          setLoading(false);
          return;
        }

        const { error } = await signIn(email, password, turnstileTokenRef.current);
        if (error) {
          resetTurnstile();
          if (error.message.includes('Invalid login')) {
            toast.error('Invalid email or password');
          } else {
            toast.error(error.message);
          }
        } else {
          navigate('/');
        }
      }
    } catch (err) {
      toast.error('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative">
      <div className="w-full max-w-md z-10 relative">
        <motion.div
          initial={{ opacity: 0, y: 28, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="preserve-3d"
        >
          <TiltCard maxTilt={6} className="glass-panel rounded-3xl p-8">
            <div className="flex justify-center mb-8">
              <Logo size="lg" />
            </div>

            <h2 className="text-2xl font-elegant font-semibold text-center text-foreground mb-2">
              {isForgotPassword
                ? 'Reset Your Password'
                : isSignUp
                ? 'Create Your Account'
                : 'Welcome Back'}
            </h2>
            <p className="text-center text-muted-foreground mb-8">
              {isForgotPassword
                ? 'Enter your account email to receive reset instructions'
                : isSignUp
                ? 'Start your private connection journey'
                : 'Sign in to reconnect with your partner'}
            </p>

            {isForgotPassword ? (
              resetSent ? (
                <div className="space-y-5 animate-scale-in">
                  <div className="bg-primary/10 border border-primary/20 rounded-xl p-4 text-center space-y-2">
                    <CheckCircle2 className="h-6 w-6 text-primary mx-auto" />
                    <p className="text-sm text-foreground font-medium">Reset request recorded</p>
                    <p className="text-xs text-muted-foreground">
                      For your protection, passwords are only reset by an account admin. Ask your partner (the
                      account admin) to set a new password from Settings &rarr; Admin &rarr; Set Password, then sign in
                      here with the new password.
                    </p>
                  </div>
                  <Button
                    type="button"
                    onClick={() => {
                      setIsForgotPassword(false);
                      setResetSent(false);
                    }}
                    className="w-full gradient-romantic text-primary-foreground h-12 text-lg font-medium shadow-romantic hover:shadow-glow transition-all duration-300"
                  >
                    Back to Sign In
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleResetPasswordSubmit} className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="email" className="text-foreground">Account Email</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="email"
                        type="email"
                        placeholder="Enter your email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        autoComplete="email"
                        required
                        className="pl-10 bg-background/50 border-border focus:ring-primary"
                      />
                    </div>
                  </div>

                                    <Turnstile
                    key={turnstileAction}
                    ref={turnstileRef}
                    action={turnstileAction}
                    onToken={(token) => { turnstileTokenRef.current = token; }}
                  />
<Button
                    type="submit"
                    disabled={loading || !email.trim()}
                    className="w-full gradient-romantic text-primary-foreground h-12 text-lg font-medium shadow-romantic hover:shadow-glow transition-all duration-300"
                  >
                    {loading ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      'Send Reset Instructions'
                    )}
                  </Button>

                  <button
                    type="button"
                    onClick={() => setIsForgotPassword(false)}
                    className="flex items-center justify-center gap-1.5 w-full text-muted-foreground hover:text-foreground text-xs pt-2"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Sign In
                  </button>
                </form>
              )
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {isSignUp && (
                  <div className="space-y-2">
                    <Label htmlFor="username" className="text-foreground">Username</Label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="username"
                        type="text"
                        placeholder="Choose a username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        autoComplete="username"
                        className="pl-10 bg-background/50 border-border focus:ring-primary"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="email" className="text-foreground">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="email"
                      type="email"
                      placeholder="Enter your email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      className="pl-10 bg-background/50 border-border focus:ring-primary"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password" className="text-foreground">Password</Label>
                    {!isSignUp && (
                      <button
                        type="button"
                        onClick={() => setIsForgotPassword(true)}
                        className="text-xs text-primary hover:underline transition-all"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete={isSignUp ? 'new-password' : 'current-password'}
                      className="pl-10 pr-10 bg-background/50 border-border focus:ring-primary"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full gradient-romantic text-primary-foreground h-12 text-lg font-medium shadow-romantic hover:shadow-glow transition-all duration-300 animate-shimmer"
                >
                  {loading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <>
                      <Heart className="mr-2 h-5 w-5" />
                      {isSignUp ? 'Create Account' : 'Sign In'}
                    </>
                  )}
                </Button>
              </form>
            )}

            <div className="mt-6 space-y-4 text-center">
              <button
                type="button"
                onClick={() => setIsSignUp(!isSignUp)}
                className="block w-full text-primary hover:text-accent transition-colors text-sm font-medium"
              >
                {isSignUp
                  ? 'Already have an account? Sign in'
                  : "Don't have an account? Create one"}
              </button>
            </div>
          </TiltCard>

          {/* Privacy reassurance */}
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground/80 mt-6"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-primary/70" />
            Your private space stays private — private key encryption (opt-in), app lock &amp; secure sign-in.
          </motion.p>
        </motion.div>
      </div>
    </div>
  );
}
