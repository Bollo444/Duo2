// File created: 2026-02-19T04:49:04-05:00 (EST)
// Author: Antigravity Agent – DuoConnect Workspace
// Purpose: Premium Upsell & Management Portal.

import { useState } from 'react';
import { Crown, Check, Star, Loader2, CreditCard, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';

export function PremiumPortal() {
      const { couple } = useAuth();
      const [loading, setLoading] = useState(false);

      const handleUpgrade = async () => {
            setLoading(true);
            try {
                  const { data, error } = await supabase.functions.invoke('stripe-checkout');
                  if (error) throw error;
                  if (data?.url) {
                        window.location.href = data.url;
                  }
            } catch (err) {
                  toast.error('Failed to start checkout. Check your internet connection.');
                  console.error(err);
            } finally {
                  setLoading(false);
            }
      };

      const isPremium = couple?.is_premium;

      if (isPremium) {
            return (
                  <Card className="bg-gradient-to-br from-amber-50 to-orange-50 border-amber-200 overflow-hidden relative">
                        <div className="absolute top-0 right-0 p-4 opacity-10">
                              <Crown className="h-24 w-24 text-amber-500" />
                        </div>
                        <CardContent className="p-6">
                              <div className="flex items-center gap-2 text-amber-700 font-bold mb-2">
                                    <Crown className="h-5 w-5" />
                                    <span>Premium Active</span>
                              </div>
                              <p className="text-sm text-amber-800/80 mb-4">
                                    Your couple has full access to all DuoConnect features.
                                    Enjoy your private, ad-free space!
                              </p>
                              <Button variant="outline" className="text-amber-700 border-amber-200 hover:bg-amber-100" disabled>
                                    Manage Subscription
                              </Button>
                        </CardContent>
                  </Card>
            );
      }

      return (
            <div className="space-y-6">
                  <div className="text-center space-y-2 py-4">
                        <div className="inline-flex p-3 rounded-full bg-amber-100 text-amber-600 mb-2">
                              <Sparkles className="h-6 w-6" />
                        </div>
                        <h2 className="text-2xl font-bold font-elegant">DuoConnect Premium</h2>
                        <p className="text-muted-foreground">Unlock the best experience for both of you.</p>
                  </div>

                  <div className="grid gap-4">
                        <Card className="border-2 border-amber-200 shadow-amber-100 shadow-lg scale-105 my-2">
                              <CardContent className="p-6">
                                    <div className="flex justify-between items-start mb-4">
                                          <div>
                                                <h3 className="text-xl font-bold">Premium Plan</h3>
                                                <p className="text-3xl font-bold mt-2">$4.99<span className="text-sm font-normal text-muted-foreground">/mo</span></p>
                                          </div>
                                          <Crown className="h-8 w-8 text-amber-500" />
                                    </div>

                                    <ul className="space-y-3 mb-8">
                                          {[
                                                "Unlimited Media Storage",
                                                "HD Video Calling (Early Access)",
                                                "Full Theme Customization",
                                                "Advanced Game Packs",
                                                "Priority Support",
                                                "No Ads (Future proofing!)"
                                          ].map((feature, i) => (
                                                <li key={i} className="flex items-center gap-2 text-sm">
                                                      <Check className="h-4 w-4 text-green-500" />
                                                      <span>{feature}</span>
                                                </li>
                                          ))}
                                    </ul>

                                    <Button
                                          className="w-full h-12 text-lg bg-amber-500 hover:bg-amber-600 text-white font-bold"
                                          onClick={handleUpgrade}
                                          disabled={loading}
                                    >
                                          {loading ? (
                                                <Loader2 className="h-5 w-5 animate-spin" />
                                          ) : (
                                                <>
                                                      <CreditCard className="mr-2 h-5 w-5" />
                                                      Upgrade Couple
                                                </>
                                          )}
                                    </Button>
                                    <p className="text-[10px] text-center text-muted-foreground mt-4 uppercase font-bold tracking-widest">
                                          Secured by Stripe
                                    </p>
                              </CardContent>
                        </Card>
                  </div>
            </div>
      );
}
