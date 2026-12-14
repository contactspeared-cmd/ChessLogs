import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChessKnight as ChessKnightIcon } from 'lucide-react';
import { checkPassword } from '../lib/passwordRules';
import { inputClass } from './staff/ui';

export const authInput = `${inputClass} py-2.5 text-base`;

export default function AuthShell({ children }) {
  return (
    <div className="flex min-h-screen flex-col bg-board-ground font-staff text-board-ink">
      <header className="px-5 py-5 sm:px-8">
        <Link to="/" className="inline-flex items-center gap-2.5 rounded text-xl font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-board-buff">
          <ChessKnightIcon className="h-7 w-7 text-board-green" />
          ChessLogs
        </Link>
      </header>
      <div className="mx-auto w-full max-w-[460px] flex-1 px-5 pb-16 pt-6 sm:pt-12">{children}</div>
    </div>
  );
}

export function PasswordInput({ ...props }) {
  const [shown, setShown] = useState(false);
  return (
    <span className="relative block">
      <input {...props} type={shown ? 'text' : 'password'} className={`${authInput} pr-16`} />
      <button
        type="button"
        onClick={() => setShown(!shown)}
        aria-label={shown ? 'Hide password' : 'Show password'}
        className="absolute inset-y-0 right-0 rounded px-3 text-sm text-board-soft hover:text-board-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-board-buff"
      >
        {shown ? 'Hide' : 'Show'}
      </button>
    </span>
  );
}

/** Ticks off each password requirement as it is met. */
export function PasswordChecklist({ password, personal, className = '' }) {
  return (
    <ul aria-label="Password requirements" className={`space-y-1 text-sm ${className}`}>
      {checkPassword(password, personal).map((rule) => (
        <li key={rule.label} className={`flex items-center gap-2 ${rule.met ? 'text-board-ink' : 'text-board-faint'}`}>
          <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] ${rule.met ? 'bg-board-green text-[#12170d]' : 'border border-board-line'}`}>
            {rule.met && <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />}
          </span>
          {rule.label}
          <span className="sr-only">{rule.met ? ', done' : ', still needed'}</span>
        </li>
      ))}
    </ul>
  );
}
