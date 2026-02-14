import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCollege } from '@/contexts/CollegeContext';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ArrowLeft, Mail, KeyRound } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';

const BLOCKED_DOMAINS = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'aol.com'];

const ForgotPin = () => {
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { college } = useCollege();
  const navigate = useNavigate();
  const { toast } = useToast();

  if (!college) {
    navigate('/');
    return null;
  }

  const validateEmail = (e: string): string | null => {
    const domain = e.split('@')[1]?.toLowerCase();
    if (!domain) return 'Please enter a valid email address';
    if (BLOCKED_DOMAINS.includes(domain)) return 'Use your college email.';
    if (domain === 'technician.local') return null;
    if (domain !== college.emailDomain) return `Email must be from @${college.emailDomain}`;
    return null;
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const err = validateEmail(email);
    if (err) {
      setError(err);
      toast({ title: 'Validation Error', description: err, variant: 'destructive' });
      return;
    }
    setLoading(true);
    try {
      await api.forgotPin(email, college._id);
      toast({ title: 'OTP sent', description: 'Check your email (and server console in dev).' });
      setStep('otp');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to send OTP.';
      setError(msg);
      toast({ title: 'Error', description: msg, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const handleResetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (otp.length !== 6) {
      setError('Enter the 6-digit OTP.');
      return;
    }
    if (newPin.length < 4) {
      setError('PIN must be at least 4 characters.');
      return;
    }
    if (newPin !== confirmPin) {
      setError('PIN and confirmation do not match.');
      return;
    }
    setLoading(true);
    try {
      await api.resetPin(email, college._id, otp, newPin);
      toast({ title: 'PIN reset', description: 'You can sign in with your new PIN.' });
      navigate('/login');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to reset PIN.';
      setError(msg);
      toast({ title: 'Error', description: msg, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-sidebar" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,hsl(234_85%_55%/0.1),transparent_70%)]" />

      <Card className="relative w-full max-w-md">
        <CardHeader className="space-y-1">
          <Button variant="ghost" size="sm" className="w-fit -ml-2 mb-2" onClick={() => step === 'email' ? navigate('/login') : setStep('email')}>
            <ArrowLeft className="h-4 w-4 mr-1" /> Back
          </Button>
          <CardTitle className="text-2xl font-display">
            {step === 'email' ? 'Forgot PIN' : 'Reset PIN'}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {step === 'email'
              ? `Enter your college email to receive an OTP`
              : `Enter the OTP sent to ${email} and choose a new PIN`}
          </p>
        </CardHeader>
        <CardContent>
          {step === 'email' ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">College Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={`you@${college.emailDomain}`}
                    className="pl-10"
                    required
                  />
                </div>
              </div>
              {error && (
                <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20">
                  <p className="text-sm text-destructive font-medium">{error}</p>
                </div>
              )}
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? 'Sending OTP...' : 'Send OTP to email'}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleResetPin} className="space-y-4">
              <div className="space-y-2">
                <Label>OTP (6 digits)</Label>
                <div className="flex justify-center">
                  <InputOTP maxLength={6} value={otp} onChange={(v) => setOtp(v)}>
                    <InputOTPGroup className="gap-2">
                      {[0, 1, 2, 3, 4, 5].map((i) => (
                        <InputOTPSlot key={i} index={i} />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="newPin">New PIN</Label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="newPin"
                    type="password"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    placeholder="At least 4 characters"
                    className="pl-10"
                    minLength={4}
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPin">Confirm PIN</Label>
                <Input
                  id="confirmPin"
                  type="password"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  placeholder="Re-enter new PIN"
                  minLength={4}
                  required
                />
              </div>
              {error && (
                <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20">
                  <p className="text-sm text-destructive font-medium">{error}</p>
                </div>
              )}
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? 'Resetting...' : 'Reset PIN'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default ForgotPin;
