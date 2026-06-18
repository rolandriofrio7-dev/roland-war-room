'use client';

import { useState, useEffect, useCallback } from 'react';
import type { JobApplication, JobStatus, Priority, JobManualStats } from './types';

const KEY = 'war-room-jobs-v1';
const STATS_KEY = 'war-room-jobs-stats-v1';

const now = new Date().toISOString();

export const defaultJobs: JobApplication[] = [
  { id: 'job-inovi', role: 'Patient Service Coordinator', company: 'Sample Health Clinic', status: 'Follow-up needed', priority: 'high', dateApplied: '2026-06-01', nextFollowUp: '2026-06-08', notes: 'Messaged asking for updated resume and context. Invited follow-up email. HOTTEST LEAD.', isHotLead: true, createdAt: now, updatedAt: now },
  { id: 'job-receptionist-1', role: 'Front Office Medical Receptionist', company: '—', status: 'Waiting', priority: 'medium', dateApplied: '2026-05-28', nextFollowUp: '', notes: '', isHotLead: false, createdAt: now, updatedAt: now },
  { id: 'job-pfac', role: 'Patient Financial Advocacy Coordinator', company: '—', status: 'Waiting', priority: 'medium', dateApplied: '2026-05-28', nextFollowUp: '', notes: '', isHotLead: false, createdAt: now, updatedAt: now },
  { id: 'job-bhl', role: 'Behavioral Health Liaison', company: '—', status: 'Waiting', priority: 'high', dateApplied: '2026-05-29', nextFollowUp: '', notes: 'Strong fit — aligns with clinical internship background.', isHotLead: false, createdAt: now, updatedAt: now },
  { id: 'job-bilingual-sched', role: 'Bilingual Clinical Scheduling Assistant', company: '—', status: 'Waiting', priority: 'high', dateApplied: '2026-05-29', nextFollowUp: '', notes: '', isHotLead: false, createdAt: now, updatedAt: now },
  { id: 'job-elig', role: 'Eligibility Specialist Bilingual', company: '—', status: 'Waiting', priority: 'medium', dateApplied: '2026-05-30', nextFollowUp: '', notes: '', isHotLead: false, createdAt: now, updatedAt: now },
  { id: 'job-receptionist-2', role: 'Medical Receptionist Full-Time Bilingual', company: '—', status: 'Waiting', priority: 'medium', dateApplied: '2026-05-30', nextFollowUp: '', notes: '', isHotLead: false, createdAt: now, updatedAt: now },
  { id: 'job-bilingual-support', role: 'Bilingual Patient Support Representative', company: '—', status: 'Waiting', priority: 'medium', dateApplied: '2026-05-31', nextFollowUp: '', notes: '', isHotLead: false, createdAt: now, updatedAt: now },
  { id: 'job-verification', role: 'Patient Verification Specialist', company: '—', status: 'Waiting', priority: 'medium', dateApplied: '2026-05-31', nextFollowUp: '', notes: '', isHotLead: false, createdAt: now, updatedAt: now },
  { id: 'job-sched-coord', role: 'Scheduling Coordinator', company: '—', status: 'Waiting', priority: 'high', dateApplied: '2026-06-01', nextFollowUp: '', notes: 'Strong fit — scheduling aligns with clinical admin background.', isHotLead: false, createdAt: now, updatedAt: now },
  { id: 'job-lymph', role: 'Prior Auth / Insurance Verification', company: 'Lymphedema Therapy Specialists', status: 'Waiting', priority: 'low', dateApplied: '2026-06-02', nextFollowUp: '', notes: 'Lower fit — leans into insurance/auth.', isHotLead: false, createdAt: now, updatedAt: now },
];

export const defaultManualStats: JobManualStats = {
  totalApplications: 28,
  confirmedInterviews: 0,
  hotLeadsOverride: 0,
  followUpsPending: 0,
};

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function useJobs() {
  const [jobs, setJobs] = useState<JobApplication[]>([]);
  const [manualStats, setManualStats] = useState<JobManualStats>(defaultManualStats);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(KEY);
      setJobs(stored ? JSON.parse(stored) : defaultJobs);
      const storedStats = localStorage.getItem(STATS_KEY);
      setManualStats(storedStats ? JSON.parse(storedStats) : defaultManualStats);
    } catch {
      setJobs(defaultJobs);
      setManualStats(defaultManualStats);
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) {
      localStorage.setItem(KEY, JSON.stringify(jobs));
      localStorage.setItem(STATS_KEY, JSON.stringify(manualStats));
    }
  }, [jobs, manualStats, loaded]);

  const updateManualStats = useCallback((updates: Partial<JobManualStats>) => {
    setManualStats((prev) => ({ ...prev, ...updates }));
  }, []);

  const addJob = useCallback((data: Omit<JobApplication, 'id' | 'createdAt' | 'updatedAt'>) => {
    const job: JobApplication = { ...data, id: uid(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    setJobs((prev) => [job, ...prev]);
    return job;
  }, []);

  const updateJob = useCallback((id: string, data: Partial<Omit<JobApplication, 'id' | 'createdAt'>>) => {
    setJobs((prev) => prev.map((j) => j.id === id ? { ...j, ...data, updatedAt: new Date().toISOString() } : j));
  }, []);

  const deleteJob = useCallback((id: string) => {
    setJobs((prev) => prev.filter((j) => j.id !== id));
  }, []);

  const setStatus = useCallback((id: string, status: JobStatus) => {
    setJobs((prev) => prev.map((j) => j.id === id ? { ...j, status, updatedAt: new Date().toISOString() } : j));
  }, []);

  const toggleHotLead = useCallback((id: string) => {
    setJobs((prev) => prev.map((j) => j.id === id ? { ...j, isHotLead: !j.isHotLead, updatedAt: new Date().toISOString() } : j));
  }, []);

  const setPriority = useCallback((id: string, priority: Priority) => {
    setJobs((prev) => prev.map((j) => j.id === id ? { ...j, priority, updatedAt: new Date().toISOString() } : j));
  }, []);

  const reset = useCallback(() => {
    setJobs(defaultJobs);
    setManualStats(defaultManualStats);
  }, []);

  // Computed (from tracked jobs)
  const trackedCount = jobs.length;
  const trackedInterviews = jobs.filter((j) => j.status === 'Interview scheduled').length;
  const trackedHotLeads = jobs.filter((j) => j.isHotLead).length;
  const trackedFollowUps = jobs.filter((j) => j.status === 'Follow-up needed').length;

  return {
    jobs, manualStats, loaded, trackedCount, trackedInterviews, trackedHotLeads, trackedFollowUps,
    updateManualStats, addJob, updateJob, deleteJob, setStatus, toggleHotLead, setPriority, reset,
  };
}
