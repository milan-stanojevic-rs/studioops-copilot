import { useRef } from 'react';
import { useNavigate } from 'react-router';
import { useResetDemo } from '../api/hooks';
import { useToast } from './toast';
import { Button } from './ui';

export function ResetDemo({ onReset }: { onReset: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const reset = useResetDemo();
  const navigate = useNavigate();
  const notify = useToast();

  function confirm() {
    reset.mutate(undefined, {
      onSuccess: ({ titles }) => {
        onReset();
        navigate('/');
        notify(`Demo reset. ${titles} sample titles loaded`);
      },
      onError: (err) => notify(err.message, true),
      onSettled: () => dialog.current?.close(),
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="min-h-9 rounded border border-petrol-line px-3 text-sm font-medium hover:bg-petrol-line"
      >
        Reset demo
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="reset-title"
        className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-lg p-6 text-ink backdrop:bg-petrol/60"
      >
        <h2 id="reset-title" className="text-lg font-semibold">Reset the demo?</h2>
        <p className="mt-2 text-sm text-soft">
          This deletes every title, brief and audit entry for everyone using this demo, then loads the 10 sample titles again.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button autoFocus onClick={() => dialog.current?.close()}>Cancel</Button>
          <Button variant="danger" disabled={reset.isPending} onClick={confirm}>
            {reset.isPending ? 'Resetting…' : 'Reset demo'}
          </Button>
        </div>
      </dialog>
    </>
  );
}
