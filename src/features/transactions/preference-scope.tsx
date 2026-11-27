'use client';

import { createContext, useContext, type ReactNode } from 'react';
const UserContext = createContext('');

export function TransactionPreferenceScope({ userId, children }: { userId: string; children: ReactNode }) {
  return <UserContext value={userId}>{children}</UserContext>;
}

export function useTransactionPreferenceUser() { return useContext(UserContext); }
