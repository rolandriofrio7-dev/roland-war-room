'use client';

import { useState, useEffect, useCallback } from 'react';
import type { Client, ClientStatus, ClientNote, Priority } from './types';

const KEY = 'war-room-clients-v1';

const now = new Date().toISOString();

export const defaultClients: Client[] = [
  {
    id: 'client-acme',
    name: 'Alex',
    brand: 'Acme',
    clientTypes: ['SMS / Email', 'Meta Ads'],
    goal: 'Grow SMS subscriber list via Postscript. Convert subscribers to buyers.',
    offer: '10% off via Postscript SMS signup popup (3-second trigger)',
    platforms: ['Meta', 'Instagram', 'Postscript', 'Shopify'],
    status: 'Active',
    lastRecommendation: 'Scale 15% every 24hrs if CPL stays $2–4. Pause any creative above $4. Keep same destination URL so creatives compete cleanly.',
    nextAction: 'Pull 24hr metrics. Scale or cut decision.',
    nextCheckIn: '2026-06-09',
    notes: 'Fixed site, lead event firing, popup, embed form, automations. CPL $3.30, 23 signups, $76 spend since June 5. Previous Engagement objective only got 2 signups from 85 clicks — switched to Traffic/Lead.',
    priority: 'high',
    targetCustomer: 'Streetwear shoppers, fashion-forward audience, 18–35, likely Instagram/TikTok users',
    funnelStage: 'Top of funnel (TOFU) — SMS list building before purchase conversion',
    whatIsWorking: 'CPL is in $2–4 target range after fixing objective mismatch. 23 signups from $76 spend. Postscript automations live.',
    whatIsBroken: 'Previous Engagement objective generated clicks but not signups. Popup and embed form had setup issues (now fixed).',
    whatIsMissing: 'Revenue data — not tracking post-signup purchases yet. Need to know if SMS subscribers are converting.',
    recommendedMove: 'Scale 15% if CPL holds. Add a second creative variant. Start tracking Postscript revenue attribution. Test a discount-forward SMS welcome flow.',
    clientMessageDraft: 'Hey Alex — CPL is sitting at $3.30, which is right in the target range. I\'m going to scale budget by 15% today. Once we hit ~50-100 subscribers, we should look at the welcome flow revenue to see if the list is converting.',
    activityNotes: [
      { id: 'note-1', text: 'Fixed Engagement → Traffic/Lead objective mismatch. Campaign was getting clicks but not signups.', createdAt: '2026-06-05T06:00:00.000Z', important: true },
      { id: 'note-2', text: 'Fixed site, lead event firing, Postscript popup, embed form, and automations in one session.', createdAt: '2026-06-05T08:00:00.000Z', important: false },
      { id: 'note-3', text: 'Results after fix: 23 SMS signups / $76 spend / CPL $3.30 — in target range.', createdAt: '2026-06-08T03:00:00.000Z', important: true },
    ],
    createdAt: now,
    updatedAt: now,
  },
];

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

// Migrate old client data to include new fields
function migrateClient(c: Partial<Client> & { id: string }): Client {
  return {
    targetCustomer: '', funnelStage: '', whatIsWorking: '', whatIsBroken: '',
    whatIsMissing: '', recommendedMove: '', clientMessageDraft: '', activityNotes: [],
    ...c,
  } as Client;
}

export function useClients() {
  const [clients, setClients] = useState<Client[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(KEY);
      const raw = stored ? JSON.parse(stored) : defaultClients;
      setClients(Array.isArray(raw) ? raw.map(migrateClient) : defaultClients);
    } catch {
      setClients(defaultClients);
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(KEY, JSON.stringify(clients));
  }, [clients, loaded]);

  const addClient = useCallback((data: Omit<Client, 'id' | 'createdAt' | 'updatedAt'>) => {
    const client: Client = { ...data, id: uid(), activityNotes: data.activityNotes ?? [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    setClients((prev) => [client, ...prev]);
    return client;
  }, []);

  const updateClient = useCallback((id: string, data: Partial<Omit<Client, 'id' | 'createdAt'>>) => {
    setClients((prev) => prev.map((c) => c.id === id ? { ...c, ...data, updatedAt: new Date().toISOString() } : c));
  }, []);

  const deleteClient = useCallback((id: string) => {
    setClients((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const setStatus = useCallback((id: string, status: ClientStatus) => {
    setClients((prev) => prev.map((c) => c.id === id ? { ...c, status, updatedAt: new Date().toISOString() } : c));
  }, []);

  const setPriority = useCallback((id: string, priority: Priority) => {
    setClients((prev) => prev.map((c) => c.id === id ? { ...c, priority, updatedAt: new Date().toISOString() } : c));
  }, []);

  // Activity notes
  const addNote = useCallback((clientId: string, text: string) => {
    const note: ClientNote = { id: uid(), text, createdAt: new Date().toISOString(), important: false };
    setClients((prev) => prev.map((c) => c.id === clientId
      ? { ...c, activityNotes: [note, ...(c.activityNotes ?? [])], updatedAt: new Date().toISOString() }
      : c
    ));
  }, []);

  const editNote = useCallback((clientId: string, noteId: string, text: string) => {
    setClients((prev) => prev.map((c) => c.id === clientId
      ? { ...c, activityNotes: (c.activityNotes ?? []).map((n) => n.id === noteId ? { ...n, text } : n) }
      : c
    ));
  }, []);

  const toggleNoteImportant = useCallback((clientId: string, noteId: string) => {
    setClients((prev) => prev.map((c) => c.id === clientId
      ? { ...c, activityNotes: (c.activityNotes ?? []).map((n) => n.id === noteId ? { ...n, important: !n.important } : n) }
      : c
    ));
  }, []);

  const deleteNote = useCallback((clientId: string, noteId: string) => {
    setClients((prev) => prev.map((c) => c.id === clientId
      ? { ...c, activityNotes: (c.activityNotes ?? []).filter((n) => n.id !== noteId) }
      : c
    ));
  }, []);

  const reset = useCallback(() => setClients(defaultClients), []);

  return {
    clients, loaded, addClient, updateClient, deleteClient, setStatus, setPriority,
    addNote, editNote, toggleNoteImportant, deleteNote, reset,
  };
}
