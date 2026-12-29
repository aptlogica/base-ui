// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import React, { useCallback, useEffect, useRef, useState } from 'react';

// The name of the new table in the Split and Merge dialogs. The server suggests it and checks it (a preview with
// `name_only`); the dialog only shows what the server says.

/** The limit of Create Table */
export const NEW_TABLE_NAME_MAX = 50;
const NAME_EMPTY = 'Enter a name for the new table.';
const CHECK_DELAY_MS = 350;

/** Problems with the new table's name are shown under the name field, everything else at the bottom of the dialog */
export const isNameProblem = (e: string) => /^(A table with this name|Enter a name for the new table|The name of the new table)/.test(e);

export interface NameAnswer {
  title: string;
  errors: string[];
}

interface NewTableNameArgs {
  isOpen: boolean;
  tableId: string;
  /** Asks the server for a name (called without one) or whether a name can be used */
  ask: (title?: string) => Promise<NameAnswer>;
}

export const useNewTableName = ({ isOpen, tableId, ask }: NewTableNameArgs) => {
  const [title, setTitleState] = useState('');
  const [suggested, setSuggested] = useState('');
  const [problem, setProblem] = useState('');
  const [pending, setPending] = useState(false);
  const askRef = useRef(ask);
  askRef.current = ask;
  // Every opening and every change of the name gets a number, so a late answer to an older one is dropped
  const requestId = useRef(0);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!isOpen || !tableId) return;
    const id = ++requestId.current;
    setTitleState('');
    setSuggested('');
    setProblem('');
    setPending(true);
    askRef.current()
      .then((answer) => {
        if (id !== requestId.current) return;
        setSuggested(answer.title);
        setTitleState(answer.title);
      })
      .catch(() => {
        // No suggestion: the user types a name
      })
      .finally(() => {
        if (id === requestId.current) setPending(false);
      });
    return () => {
      requestId.current++;
      window.clearTimeout(timer.current);
    };
  }, [isOpen, tableId]);

  const setTitle = useCallback((value: string) => {
    const id = ++requestId.current;
    window.clearTimeout(timer.current);
    setTitleState(value);
    setProblem('');
    const name = value.trim();
    // An empty name is wrong and the suggested one was given by the server: nothing to ask
    if (!name || name === suggested) {
      setPending(false);
      return;
    }
    setPending(true);
    timer.current = window.setTimeout(() => {
      askRef.current(name)
        .then((answer) => {
          if (id === requestId.current) setProblem(answer.errors.find(isNameProblem) ?? '');
        })
        .catch(() => {
          // The name could not be checked now; it is checked again when the table is made
        })
        .finally(() => {
          if (id === requestId.current) setPending(false);
        });
    }, CHECK_DELAY_MS);
  }, [suggested]);

  const name = title.trim();
  const error = problem || (!pending && !name ? NAME_EMPTY : '');
  return {
    title,
    setTitle,
    setProblem,
    error,
    ready: !pending && !error,
    /** What is sent: nothing for the suggested name, so the server uses the next free one if it was taken meanwhile */
    titleToSend: name === suggested ? '' : name,
  };
};

export const NewTableNameField: React.FC<Readonly<{ value: string; error?: string; onChange: (v: string) => void }>> = ({ value, error, onChange }) => (
  <>
    <input
      type="text"
      value={value}
      maxLength={NEW_TABLE_NAME_MAX}
      onChange={(e) => onChange(e.target.value)}
      aria-label="New table name"
      aria-invalid={Boolean(error)}
      className={`min-w-0 w-full rounded-xl border bg-background px-3 py-1.5 text-sm text-primary placeholder-gray-400 focus:border-brand-600 focus:outline-none${error ? ' border-red-500' : ''}`}
    />
    {error && <p className="mt-1 text-xs text-red-600" role="alert">{error}</p>}
    <p className="mt-1 text-xs text-gray-500">{value.length}/{NEW_TABLE_NAME_MAX} characters</p>
  </>
);
