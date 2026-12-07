import { useState } from 'react';
import { Loader2, Minus, Plus } from 'lucide-react';
import { Button, Segmented } from '@/components/kit';
import { notify } from '@/lib/notify.js';
import { MAX_CREDIT_CHANGE, PRESETS } from '../constants.js';

const OPS = [
  { value: 'add', label: 'Add', icon: <Plus /> },
  { value: 'sub', label: 'Deduct', icon: <Minus /> },
];

/** Quick presets plus a custom add/deduct form. Green for +, red for −. */
export default function CreditControls({ client, busy, onAllocate }) {
  const [op, setOp] = useState('add');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  async function submit(e) {
    e.preventDefault();
    const parsed = Number.parseInt(amount, 10);
    if (!Number.isInteger(parsed) || parsed <= 0 || parsed > MAX_CREDIT_CHANGE) {
      notify({ severity: 'warn', summary: 'Invalid amount', detail: `Enter a whole number from 1 to ${MAX_CREDIT_CHANGE.toLocaleString()}.` });
      return;
    }
    if (await onAllocate(client.id, op === 'sub' ? -parsed : parsed, note)) {
      setAmount('');
      setNote('');
    }
  }

  return (
    <div className="adm-credit ui-well">
      <div className="adm-presets">
        {PRESETS.map((p) => (
          <button key={p} type="button" className="ui-pill adm-chip" data-tone="ok" disabled={busy} onClick={() => onAllocate(client.id, p)}>
            +{p}
          </button>
        ))}
        <button type="button" className="ui-pill adm-chip" data-tone="danger" disabled={busy || client.credits < 10} onClick={() => onAllocate(client.id, -10)}>
          −10
        </button>
      </div>
      <form className="adm-credit-form" data-op={op} onSubmit={submit}>
        <Segmented role="radiogroup" label="Operation" value={op} onChange={setOp} options={OPS} />
        <input
          className="ui-input"
          type="number"
          min="1"
          max={MAX_CREDIT_CHANGE}
          inputMode="numeric"
          placeholder="Amount"
          aria-label="Credit amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <Button type="submit" variant={op === 'sub' ? 'danger' : 'ok'} disabled={busy || !amount}>
          {busy ? <Loader2 className="ui-spin" /> : op === 'sub' ? 'Deduct' : 'Add'}
        </Button>
        <input
          className="ui-input adm-span"
          maxLength={200}
          placeholder="Note for the ledger (optional)"
          aria-label="Ledger note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </form>
    </div>
  );
}
