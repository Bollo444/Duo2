import { useAuth } from '@/hooks/useAuth';
import { AuthForm } from '@/components/auth/AuthForm';
import { PairingFlow } from '@/components/pairing/PairingFlow';
import { Dashboard } from '@/components/dashboard/Dashboard';
import { OnboardingFlow } from '@/components/onboarding/OnboardingFlow';
import { Hero3D } from '@/components/ui/Hero3D';
import { Loader2 } from 'lucide-react';

const Index = () => {
  const { user, profile, couple, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center">
        <Hero3D compact className="mb-6" />
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  // Not logged in
  if (!user) {
    return <AuthForm />;
  }

  // Onboarding is only for accounts that are still unpaired. A paired account
  // with a stale onboarding flag belongs in the app, not the wizard.
  if (profile && !profile.onboarding_completed && !couple) {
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
