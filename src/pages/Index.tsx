import { useAuth } from '@/hooks/useAuth';
import { AuthForm } from '@/components/auth/AuthForm';
import { PairingFlow } from '@/components/pairing/PairingFlow';
import { Dashboard } from '@/components/dashboard/Dashboard';
import { OnboardingFlow } from '@/components/onboarding/OnboardingFlow';
import { Loader2, Heart } from 'lucide-react';

const Index = () => {
  const { user, profile, couple, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen gradient-soft flex flex-col items-center justify-center">
        <Heart className="h-16 w-16 text-primary animate-pulse-heart mb-4" />
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  // Not logged in
  if (!user) {
    return <AuthForm />;
  }

  // Check if user has completed onboarding
  if (profile && !profile.onboarding_completed) {
    return <OnboardingFlow />;
  }

  // Logged in but not paired (check both profile flag AND couple existence)
  const skipPairing = localStorage.getItem('skip_pairing') === 'true';
  if (profile && (!profile.is_paired || !couple) && !skipPairing) {
    return <PairingFlow />;
  }

  // Logged in and paired (or skipped pairing)
  return <Dashboard />;
};

export default Index;
