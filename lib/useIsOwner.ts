"use client";

import { useEffect, useState } from 'react';
import { supabase } from './supabaseClient';
import { isOwner } from './owner';

/** true na conta principal (mostra no menu o que só ela usa, como a aba Páginas). */
export function useIsOwner() {
  const [owner, setOwner] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setOwner(isOwner(session?.user?.email)));
  }, []);
  return owner;
}
