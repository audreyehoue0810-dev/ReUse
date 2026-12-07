import { useState } from 'react';
import { Flag, X } from 'lucide-react';
import { reportService } from '../../services/reportService';
import Button from './Button';

const REASONS = [
  'Contenu inapproprié ou frauduleux',
  'Article interdit ou dangereux',
  'Prix ou description trompeuse',
  'Comportement suspect / Arnaque',
  'Autre motif',
];

export default function ReportModal({ isOpen, onClose, targetType, targetId, targetLabel }) {
  const [reason, setReason] = useState(REASONS[0]);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback({ type: '', text: '' });

    try {
      const res = await reportService.createReport({
        target_type: targetType,
        target_id: targetId,
        reason,
        details,
      });
      setFeedback({ type: 'success', text: res.message });
      setDetails('');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Erreur lors du signalement.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-reuse-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl border border-reuse-border shadow-xl max-w-md w-full p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flag className="w-5 h-5 text-red-600" />
            <h2 className="font-display font-bold text-lg">
              Signaler {targetType === 'item' ? 'cette annonce' : 'cet utilisateur'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-reuse-surface"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {targetLabel && (
          <p className="text-xs text-reuse-gray">
            Cible : <strong className="text-reuse-black">{targetLabel}</strong>
          </p>
        )}

        {feedback.text && (
          <div
            className={`p-3 rounded-2xl text-xs font-medium border ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-reuse-black">Motif</label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="rounded-xl border border-reuse-border bg-white px-3 py-2 text-sm"
            >
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-reuse-black">
              Précisions (optionnel)
            </label>
            <textarea
              rows={3}
              placeholder="Explique brièvement le problème..."
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              className="rounded-xl border border-reuse-border bg-white px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Fermer
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={submitting}>
              {submitting ? 'Envoi...' : 'Envoyer le signalement'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
