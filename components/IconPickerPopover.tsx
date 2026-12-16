'use client';

import { useEffect, useRef, useState } from 'react';

const DOC_ICONS = ['📄', '🚀', '🛡️', '🤖', '📝', '📋', '💡', '⚙️', '📊', '🔍', '✅', '📌'];

interface IconPickerPopoverProps {
  icon: string;
  disabled?: boolean;
  onSelect: (nextIcon: string) => void;
}

export function IconPickerPopover({ icon, disabled = false, onSelect }: IconPickerPopoverProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  if (disabled) {
    return (
      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-zinc-100 text-sm">
        {icon}
      </span>
    );
  }

  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        title="Change document icon"
        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-transparent bg-zinc-100 text-sm hover:border-zinc-300 hover:bg-zinc-200/70 transition-colors"
      >
        {icon}
      </button>

      {open && (
        <div
          className="absolute left-0 top-8 z-50 grid w-44 grid-cols-4 gap-1 rounded-lg border border-zinc-200 bg-white p-2 shadow-lg"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          {DOC_ICONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                onSelect(emoji);
                setOpen(false);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded text-base hover:bg-zinc-100 ${
                emoji === icon ? 'bg-zinc-100 ring-1 ring-zinc-300' : ''
              }`}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
