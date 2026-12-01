import { useEffect, useRef } from "react";

export function Dialog(p: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={p.onClose}
      onClick={(e) => {
        if (e.target === ref.current) ref.current?.close(); // backdrop click
      }}
    >
      <div className="dialog-body">
        <header>
          <h2>{p.title}</h2>
          <button className="icon-btn" aria-label="Close" onClick={() => ref.current?.close()}>
            ×
          </button>
        </header>
        {p.children}
      </div>
    </dialog>
  );
}
