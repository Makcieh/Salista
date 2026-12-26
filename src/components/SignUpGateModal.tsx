import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Lock, X } from 'lucide-react';
import { useSalista } from '../store/SalistaContext';

export function SignUpGateModal() {
  const { guestGateFeature, closeGuestGate } = useSalista();
  const modal = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = modal.current;
    if (!dialog || !guestGateFeature) return;
    dialog.showModal();
    return () => dialog.close();
  }, [guestGateFeature]);

  if (!guestGateFeature) return null;

  return (
    <dialog
      ref={modal}
      aria-label="Sign up required"
      aria-describedby="guest-action"
      onCancel={closeGuestGate}
      onClick={(event) => {
        if (event.target === event.currentTarget) closeGuestGate();
      }}
      className="add-menu animate-sheet-up text-center"
    >
      <div className="relative px-2 pt-4">
        <button type="button" onClick={closeGuestGate} aria-label="Close" className="ui-icon absolute right-0 top-0">
          <X size={20} />
        </button>
        <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-accent/10 text-accent">
          <Lock size={22} />
        </div>
        <h2 className="ui-heading mt-4">Save it to your diary</h2>
        <p id="guest-action" className="mt-2 text-[15px] leading-relaxed text-muted">
          Sign in or create a free account to {guestGateFeature}.
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <Link to="/signup" onClick={closeGuestGate} className="ui-button ui-primary">Create free account</Link>
          <Link to="/signin" onClick={closeGuestGate} className="ui-button">Sign in</Link>
          <button type="button" onClick={closeGuestGate} className="ui-link justify-center">
            Keep browsing
          </button>
        </div>
      </div>
    </dialog>
  );
}
