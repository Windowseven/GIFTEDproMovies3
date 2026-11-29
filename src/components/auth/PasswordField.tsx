'use client';

import React, { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';

interface PasswordFieldProps {
  id?: string;
  name?: string;
  label?: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  required?: boolean;
  autoComplete?: string;
  error?: string;
  invalid?: boolean;
  ariaDescribedBy?: string;
  disabled?: boolean;
}

export function PasswordField({
  id = 'password',
  name = 'password',
  label = 'Password',
  value,
  onChange,
  placeholder = '••••••••••••',
  required = true,
  autoComplete = 'current-password',
  error,
  invalid = false,
  ariaDescribedBy,
  disabled = false,
}: PasswordFieldProps) {
  const [showPassword, setShowPassword] = useState(false);
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [ariaDescribedBy, errorId].filter(Boolean).join(' ') || undefined;
  const isInvalid = Boolean(error) || invalid;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-xs font-semibold text-gray-200">
          {label}
        </label>
      </div>

      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#A6A8B0]">
          <Lock className="w-4 h-4" aria-hidden="true" />
        </div>

        <input
          id={id}
          name={name}
          type={showPassword ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          required={required}
          autoComplete={autoComplete}
          disabled={disabled}
          aria-invalid={isInvalid || undefined}
          aria-describedby={describedBy}
          placeholder={placeholder}
          className={`w-full min-h-11 pl-10 pr-12 py-2.5 bg-[#111318] border rounded-xl text-sm text-white placeholder-[#8A8E99] focus:ring-1 transition-all ${
            isInvalid
              ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/30'
              : 'border-[#262932] focus:border-[#E50914] focus:ring-[#E50914]/30 hover:border-gray-500'
          }`}
        />

        <button
          type="button"
          onClick={() => setShowPassword((prev) => !prev)}
          aria-pressed={showPassword}
          className="absolute inset-y-0 right-0 min-w-11 px-3 flex items-center justify-center text-[#B8BCC6] hover:text-white transition-colors rounded-r-xl cursor-pointer"
          aria-label={showPassword ? 'Hide password' : 'Show password'}
        >
          {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
        </button>
      </div>

      {error && (
        <p id={errorId} role="alert" className="text-xs text-rose-300 font-medium pt-0.5 animate-fadeIn">
          {error}
        </p>
      )}
    </div>
  );
}
