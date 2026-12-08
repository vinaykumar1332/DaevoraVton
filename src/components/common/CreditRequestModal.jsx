import { useState } from 'react';
import { Coins, Loader2, Send, X } from 'lucide-react';
import { USER_CREDITS } from '@/api/endpoints.js';
import { Button } from '@/components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.jsx';
import { Input } from '@/components/ui/input.jsx';
import { Label } from '@/components/ui/label.jsx';
import { notify } from '@/lib/notify.js';

export default function CreditRequestModal({ open, onClose, onSubmitted, pendingRequest }) {
  const [amount, setAmount] = useState('50');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  if (!open) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    const n = Number.parseInt(amount, 10);
    if (!Number.isInteger(n) || n < 1 || n > 10000) {
      notify({ severity: 'warn', summary: 'Invalid amount', detail: 'Enter between 1 and 10,000 credits.' });
      return;
    }
    setSending(true);
    try {
      const res = await fetch(USER_CREDITS, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: n, note }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || 'Could not send credit request.');
      notify({ severity: 'success', summary: 'Request sent', detail: `Requested ${n} credits from the admin.` });
      setNote('');
      onSubmitted?.();
      onClose();
    } catch (err) {
      notify({ severity: 'error', summary: 'Request failed', detail: err.message });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="flex flex-row items-start justify-between pb-3">
          <div className="flex items-center gap-2.5">
            <div className="grid size-9 place-items-center rounded-md bg-primary text-primary-foreground">
              <Coins className="size-4" />
            </div>
            <div>
              <CardTitle className="text-base">Request Credits</CardTitle>
              <CardDescription>Send a top-up request to your administrator</CardDescription>
            </div>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close">
            <X className="size-4" />
          </Button>
        </CardHeader>

        <CardContent>
          {pendingRequest ? (
            <div className="space-y-3 text-sm">
              <div className="rounded-md border bg-amber-500/10 p-3 text-amber-800">
                You already have a pending request for <b>{pendingRequest.requested_amount} credits</b> awaiting admin approval.
              </div>
              <Button variant="outline" className="w-full" onClick={onClose}>
                Close
              </Button>
            </div>
          ) : (
            <form className="space-y-4" onSubmit={handleSubmit}>
              <div className="space-y-1.5">
                <Label htmlFor="req-amount">Credits needed</Label>
                <div className="flex gap-1.5 pb-1">
                  {['25', '50', '100', '250'].map((preset) => (
                    <Button
                      key={preset}
                      type="button"
                      size="xs"
                      variant={amount === preset ? 'default' : 'outline'}
                      onClick={() => setAmount(preset)}
                    >
                      +{preset}
                    </Button>
                  ))}
                </div>
                <Input
                  id="req-amount"
                  type="number"
                  min="1"
                  max="10000"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="req-note">Note (optional)</Label>
                <Input
                  id="req-note"
                  placeholder="e.g. New lookbook batch"
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={onClose} disabled={sending}>
                  Cancel
                </Button>
                <Button type="submit" disabled={sending}>
                  {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                  Send Request
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
