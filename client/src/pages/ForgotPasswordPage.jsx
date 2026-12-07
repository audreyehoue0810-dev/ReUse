import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Mail, Lock, ArrowLeft, KeyRound } from 'lucide-react';
import { authService } from '../services/authService';
import Card from '../components/ui/Card';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';

export default function ForgotPasswordPage() {
  const [searchParams] = useSearchParams();
  const tokenFromUrl = searchParams.get('token') || '';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [status, setStatus] = useState({ type: '', message: '', devResetUrl: '' });
  const [submitting, setSubmitting] = useState(false);

  async function handleRequestReset(e) {
    e.preventDefault();
    setStatus({ type: '', message: '', devResetUrl: '' });
    setSubmitting(true);

    try {
      const data = await authService.forgotPassword(email);
      setStatus({
        type: 'success',
        message: data.message,
        devResetUrl: data.devResetUrl || '',
      });
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.response?.data?.message || 'Erreur lors de la demande.',
        devResetUrl: '',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmReset(e) {
    e.preventDefault();
    if (password.length < 8) {
      return setStatus({
        type: 'error',
        message: 'Le mot de passe doit contenir au moins 8 caractères.',
        devResetUrl: '',
      });
    }
    if (password !== confirmPassword) {
      return setStatus({
        type: 'error',
        message: 'Les mots de passe ne correspondent pas.',
        devResetUrl: '',
      });
    }

    setSubmitting(true);
    try {
      const data = await authService.resetPassword({ token: tokenFromUrl, password });
      setStatus({ type: 'success', message: data.message, devResetUrl: '' });
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.response?.data?.message || 'Jeton invalide ou expiré.',
        devResetUrl: '',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <Card className="p-8 space-y-6">
        <div className="space-y-2 text-center">
          <div className="w-11 h-11 rounded-2xl bg-reuse-lime mx-auto flex items-center justify-center">
            <KeyRound className="w-5 h-5 text-reuse-black" />
          </div>
          <Badge variant="neutral">Sécurité du compte</Badge>
          <h1 className="font-display text-2xl font-extrabold text-reuse-black">
            {tokenFromUrl ? 'Nouveau mot de passe' : 'Mot de passe oublié'}
          </h1>
          <p className="text-sm text-reuse-gray">
            {tokenFromUrl
              ? 'Choisis un nouveau mot de passe sécurisé.'
              : 'Saisis ton email pour générer une procédure de récupération.'}
          </p>
        </div>

        {status.message && (
          <div
            className={`p-4 rounded-2xl text-xs space-y-2 border ${
              status.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            <p className="font-medium">{status.message}</p>
            {status.devResetUrl && (
              <div className="pt-1">
                <p className="text-[11px] text-emerald-700 mb-1">
                  Mode développement (sans serveur mail SMTP) :
                </p>
                <Link
                  to={status.devResetUrl.replace(/^https?:\/\/[^/]+/, '')}
                  className="inline-block font-semibold underline break-all"
                >
                  Ouvrir le lien de réinitialisation →
                </Link>
              </div>
            )}
          </div>
        )}

        {tokenFromUrl ? (
          <form onSubmit={handleConfirmReset} className="space-y-4">
            <Input
              label="Nouveau mot de passe"
              type="password"
              icon={Lock}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <Input
              label="Confirmer le mot de passe"
              type="password"
              icon={Lock}
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
            <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
              {submitting ? 'Mise à jour...' : 'Réinitialiser le mot de passe'}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleRequestReset} className="space-y-4">
            <Input
              label="Adresse email"
              type="email"
              icon={Mail}
              placeholder="awa@exemple.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
              {submitting ? 'Génération...' : 'Envoyer le lien de récupération'}
            </Button>
          </form>
        )}

        <div className="text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-reuse-gray hover:text-reuse-black"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Retour à la connexion
          </Link>
        </div>
      </Card>
    </div>
  );
}
