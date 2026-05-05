'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Check } from 'lucide-react';
import clsx from 'clsx';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
}

interface GlassSelectProps<T extends string = string> {
  value: T;
  onChange: (v: T) => void;
  options: SelectOption<T>[];
  label?: string;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export function GlassSelect<T extends string = string>({
  value,
  onChange,
  options,
  label,
  placeholder = 'Select…',
  className,
  disabled,
}: GlassSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    if (open) document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [open]);

  const selected = options.find((o) => o.value === value);

  return (
    <div className={clsx('relative', className)} ref={ref}>
      {label && (
        <span className="block font-mono text-[10px] tracking-[0.15em] text-white/50 uppercase mb-2">
          {label}
        </span>
      )}
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[10px] text-left"
        style={{
          background: 'rgba(255,255,255,0.03)',
          border: `1px solid ${open ? 'rgba(167,139,250,0.4)' : 'rgba(255,255,255,0.1)'}`,
          boxShadow: open
            ? 'inset 0 1px 0 rgba(255,255,255,0.08), 0 0 20px rgba(167,139,250,0.18)'
            : 'inset 0 1px 0 rgba(255,255,255,0.06)',
          transition: 'all 0.2s',
          backdropFilter: 'blur(20px)',
        }}
      >
        <span className={clsx('text-[13px]', selected ? 'text-white' : 'text-white/40')}>
          {selected ? selected.label : placeholder}
        </span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.2 }}>
          <ChevronDown size={14} className="text-white/50" />
        </motion.span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 4, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="absolute left-0 right-0 top-full mt-2 z-50 rounded-xl overflow-hidden"
            style={{
              background: 'rgba(15, 15, 34, 0.92)',
              backdropFilter: 'blur(32px) saturate(200%)',
              border: '1px solid rgba(255,255,255,0.1)',
              boxShadow: '0 30px 60px -20px rgba(0,0,0,0.8), inset 0 1px 0 rgba(255,255,255,0.08)',
            }}
          >
            <ul className="py-1 max-h-60 overflow-y-auto">
              {options.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <li key={opt.value}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-3 px-3.5 py-2 text-left hover:bg-white/5 transition-colors"
                    >
                      <div className="flex flex-col min-w-0">
                        <span
                          className={clsx(
                            'text-[13px] truncate',
                            isSelected ? 'text-[#a78bfa]' : 'text-white/90',
                          )}
                        >
                          {opt.label}
                        </span>
                        {opt.description && (
                          <span className="text-[11px] text-white/40 truncate">
                            {opt.description}
                          </span>
                        )}
                      </div>
                      {isSelected && <Check size={13} className="text-[#a78bfa] shrink-0" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
