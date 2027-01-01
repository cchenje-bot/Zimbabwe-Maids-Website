import {useEffect, useState, type FormEvent} from 'react';
import {AlertCircle, CheckCircle2, Lock, X} from 'lucide-react';
import {addDoc, collection, serverTimestamp} from 'firebase/firestore';
import {db, formatCode, handleFirestoreError, OperationType} from '../lib/firebase';
import {useAuth} from '../context/AuthContext';
import {formatMoney} from '../lib/constants';
import type {GatewayStatus, PaymentCategory, PaymentGateway} from '../types/zmc';

interface PaymentModalProps {
  open: boolean;
  category: PaymentCategory;
  amount: number;
  description: string;
  relatedEntityId?: string;
  onClose: () => void;
  onSubmitted?: (txCode: string) => void;
}

export function PaymentModal({
  open,
  category,
  amount,
  description,
  relatedEntityId = '',
  onClose,
  onSubmitted,
}: PaymentModalProps) {
  const {firebaseUser, profile, settings} = useAuth();
  const [gateways, setGateways] = useState<GatewayStatus[]>([]);
  const [selectedGateway, setSelectedGateway] = useState<PaymentGateway>('EcoCash');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedCode, setSubmittedCode] = useState('');
  const [gatewayNotice, setGatewayNotice] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setSubmittedCode('');
    setGatewayNotice('');
    fetch('/api/payments/gateways')
      .then((res) => res.json())
      .then((data) => setGateways(data.gateways || []))
      .catch(() => setGateways([]));
  }, [open]);

  if (!open) return null;

  const handlePaynowLaunch = async () => {
    setError('');
    setGatewayNotice('');
    setSubmitting(true);
    const txRef = formatCode('ZMC-PAY');
    try {
      const res = await fetch('/api/payments/initiate', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          gateway: 'paynow',
          amount,
          reference: txRef,
          email: firebaseUser?.email || '',
          description,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setGatewayNotice(
          data.error ||
            'Paynow credentials are not active on this server yet. Submit a payment reference below for Finance verification.',
        );
      } else if (data.browserUrl) {
        window.location.assign(data.browserUrl);
      }
    } catch {
      setGatewayNotice('Unable to reach payment gateway right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReference = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) {
      setError('Please sign in to submit a payment.');
      return;
    }
    if (reference.trim().length < 4) {
      setError('Enter the valid EcoCash, InnBucks, Bank, or receipt reference number.');
      return;
    }

    setSubmitting(true);
    setError('');
    const txCode = formatCode('TX');
    try {
      await addDoc(collection(db, 'transactions'), {
        txCode,
        ownerUid: firebaseUser.uid,
        customerName: profile.displayName,
        customerId: profile.accountCode || firebaseUser.uid.slice(0, 10),
        category,
        amount: Number(amount),
        currency: settings.currency || 'USD',
        gateway: selectedGateway,
        reference: reference.trim().slice(0, 120),
        status: 'pending',
        relatedEntityId: relatedEntityId.slice(0, 128),
        receiptNumber: '',
        recordedBy: profile.email,
        notes: (notes || description).slice(0, 400),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSubmittedCode(txCode);
      onSubmitted?.(txCode);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'transactions');
    } finally {
      setSubmitting(false);
    }
  };

  const paynowStatus = gateways.find((g) => g.id === 'paynow');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-zmc-line bg-zmc-surface p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-zmc-ink">
              Complete Payment
            </h2>
            <p className="mt-1 text-sm text-zmc-ink-muted">{description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment modal"
            className="rounded-lg p-2 text-zmc-ink-muted hover:bg-zmc-canvas cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between rounded-lg border border-zmc-line bg-zmc-canvas px-4 py-3">
          <div>
            <div className="text-xs text-zmc-ink-muted">{category}</div>
            <div className="font-mono text-2xl font-semibold text-zmc-ink tabular-nums">
              {formatMoney(amount, settings.currency)}
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-zmc-green">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Server-verified
          </div>
        </div>

        {submittedCode ? (
          <div className="mt-5 rounded-lg border border-zmc-green/30 bg-zmc-green-soft p-5">
            <div className="flex items-center gap-2 font-semibold text-zmc-green">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              Payment reference recorded ({submittedCode})
            </div>
            <p className="mt-2 text-sm text-zmc-ink-secondary leading-relaxed">
              Your transaction is saved as <strong>pending verification</strong>. Our Finance
              team will verify the gateway reference and activate your access promptly. Subscriptions
              are never activated without verified payment confirmation.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 w-full rounded-lg bg-zmc-ink px-4 py-2.5 text-sm font-medium text-white hover:opacity-90 cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            <div className="rounded-lg border border-zmc-line p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-zmc-ink">Paynow Zimbabwe</span>
                <span
                  className={`text-xs font-medium ${
                    paynowStatus?.configured ? 'text-zmc-green' : 'text-zmc-ink-muted'
                  }`}
                >
                  {paynowStatus?.configured ? 'Live' : 'Awaiting merchant keys'}
                </span>
              </div>
              <p className="mt-1 text-xs text-zmc-ink-muted">
                EcoCash, OneMoney, InnBucks &amp; Visa/Mastercard via server-signed Paynow checkout.
              </p>
              <button
                type="button"
                disabled={submitting}
                onClick={handlePaynowLaunch}
                className="mt-3 w-full rounded-lg border border-zmc-orange bg-zmc-orange-soft px-4 py-2 text-sm font-semibold text-zmc-orange transition-colors hover:bg-zmc-orange hover:text-white cursor-pointer"
              >
                {paynowStatus?.configured ? 'Pay via Paynow' : 'Check Paynow Gateway Status'}
              </button>
              {gatewayNotice && (
                <div className="mt-3 flex items-start gap-2 rounded-md bg-zmc-canvas p-3 text-xs text-zmc-ink-secondary">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-zmc-orange" />
                  <span>{gatewayNotice}</span>
                </div>
              )}
            </div>

            <form onSubmit={handleSubmitReference} className="space-y-3 border-t border-zmc-line pt-4">
              <h3 className="text-sm font-semibold text-zmc-ink">
                Submit payment reference for verification
              </h3>
              <div>
                <label htmlFor="pay-gateway" className="block text-xs font-medium text-zmc-ink-secondary">
                  Payment Method
                </label>
                <select
                  id="pay-gateway"
                  value={selectedGateway}
                  onChange={(e) => setSelectedGateway(e.target.value as PaymentGateway)}
                  className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
                >
                  <option value="EcoCash">EcoCash</option>
                  <option value="InnBucks">InnBucks</option>
                  <option value="Paynow Zimbabwe">Paynow Zimbabwe</option>
                  <option value="Payoneer">Payoneer</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cash / Office">Cash / Office</option>
                </select>
              </div>
              <div>
                <label htmlFor="pay-ref" className="block text-xs font-medium text-zmc-ink-secondary">
                  Transaction / Approval Reference
                </label>
                <input
                  id="pay-ref"
                  type="text"
                  required
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="e.g. MP270101.0842.H49281"
                  className="mt-1 w-full rounded-lg border border-zmc-line px-3 py-2 font-mono text-sm text-zmc-ink"
                />
              </div>
              <div>
                <label htmlFor="pay-notes" className="block text-xs font-medium text-zmc-ink-secondary">
                  Notes (optional)
                </label>
                <input
                  id="pay-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Sender phone or receipt note"
                  className="mt-1 w-full rounded-lg border border-zmc-line px-3 py-2 text-sm text-zmc-ink"
                />
              </div>

              {error && <p className="text-xs text-red-600">{error}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-11 w-full items-center justify-center rounded-lg bg-zmc-orange px-4 py-2.5 text-sm font-semibold text-white hover:bg-zmc-orange-hover disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Recording...' : 'Submit Reference as Pending'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
