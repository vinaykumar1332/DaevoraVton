import { useState } from 'react';
import { Loader2, UserPlus } from 'lucide-react';
import { Button, Field, Modal } from '@/components/kit';
import { notify } from '@/lib/notify.js';
import { adminApi } from '../api.js';
import { EMPTY_CLIENT, MAX_CREDIT_CHANGE } from '../constants.js';

/** "New client" dialog: creates an active account with optional starting credits. */
export default function CreateClientModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState(EMPTY_CLIENT);
  const [busy, setBusy] = useState(false);
  const field = (key) => ({ value: form[key], onChange: (e) => setForm((p) => ({ ...p, [key]: e.target.value })) });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await adminApi.createClient({ ...form, credits: Number.parseInt(form.credits || '0', 10) || 0 });
      notify({ severity: res?.warning ? 'warn' : 'success', summary: 'Client created', detail: res?.warning || `@${form.username} can sign in now.` });
      setForm(EMPTY_CLIENT);
      onClose();
      onCreated?.();
    } catch (err) {
      notify({ severity: 'error', summary: 'Create failed', detail: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} busy={busy} icon={<UserPlus />} title="New client" description="Creates an active account that can sign in right away.">
      <form className="adm-form" onSubmit={submit}>
        <Field label="Full name" required maxLength={80} autoFocus placeholder="Jane Doe" autoComplete="off" {...field('name')} />
        <Field label="Username" required pattern="[a-zA-Z0-9_.\-]{3,30}" title="3–30 letters, numbers, _ . -" placeholder="janedoe" autoComplete="off" {...field('username')} />
        <Field label="Email" className="adm-span" type="email" required maxLength={254} placeholder="jane@brand.com" autoComplete="off" {...field('email')} />
        <Field label="Temporary password" type="password" required minLength={8} maxLength={128} placeholder="At least 8 characters" autoComplete="new-password" {...field('password')} />
        <Field label="Starting credits" type="number" min="0" max={MAX_CREDIT_CHANGE} inputMode="numeric" {...field('credits')} />
        <div className="ui-actions adm-span">
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant="solid" disabled={busy}>
            {busy ? <Loader2 className="ui-spin" /> : <UserPlus />} Create client
          </Button>
        </div>
      </form>
    </Modal>
  );
}
