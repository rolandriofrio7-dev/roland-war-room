'use client';

import { useState } from 'react';
import { useClients } from '@/lib/clientsStore';
import type { Client, ClientStatus, Priority } from '@/lib/types';
import Modal from '@/components/Modal';
import ClientForm from '@/components/ClientForm';
import ClientDetail from '@/components/ClientDetail';
import ErrorBoundary from '@/components/ErrorBoundary';

const STATUS_BADGE: Record<ClientStatus, string> = {
  Lead: 'badge badge-waiting',
  Active: 'badge badge-active',
  'Waiting on client': 'badge badge-stalled',
  Paused: 'badge badge-paused',
  Completed: 'badge bg-blue-500/10 text-blue-400 border border-blue-500/20',
};

const PRIORITY_COLOR: Record<Priority, string> = {
  high: 'text-red-400',
  medium: 'text-yellow-400',
  low: 'text-slate-500',
};

const STATUS_OPTIONS: ClientStatus[] = ['Lead', 'Active', 'Waiting on client', 'Paused', 'Completed'];

export default function ClientsPage() {
  const { clients, loaded, addClient, updateClient, deleteClient, setStatus, addNote, editNote, toggleNoteImportant, deleteNote } = useClients();
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [detail, setDetail] = useState<Client | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  if (!loaded) return <div className="p-8 text-slate-600 text-sm font-mono">Loading...</div>;

  // Keep detail in sync with live data
  const liveDetail = detail ? clients.find((c) => c.id === detail.id) ?? null : null;

  const activeCount = clients.filter((c) => c.status === 'Active').length;

  return (
    <ErrorBoundary section="Clients">
    <div className="p-8 space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="card-label">Client Work</div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Client CRM</h1>
          <p className="text-xs text-slate-500 mt-1">
            {clients.length} client{clients.length !== 1 ? 's' : ''} · {activeCount} active
          </p>
        </div>
        <button onClick={() => setShowAdd(true)} className="btn-primary">+ Add Client</button>
      </div>

      {/* Empty state */}
      {clients.length === 0 && (
        <div className="card text-center py-12">
          <p className="text-slate-500 text-sm mb-3">No clients yet.</p>
          <button onClick={() => setShowAdd(true)} className="btn-primary btn-sm">+ Add your first client</button>
        </div>
      )}

      {/* Client cards */}
      {clients.map((client) => {
        const isConfirmingDelete = confirmDelete === client.id;
        const noteCount = (client.activityNotes ?? []).length;
        const importantNotes = (client.activityNotes ?? []).filter((n) => n.important).length;

        return (
          <div key={client.id} className="bg-[#0d1320] border border-cyan-900/20 rounded-xl p-5 hover:border-slate-700/50 transition-all">
            {/* Card header row */}
            <div className="flex items-start gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 flex-wrap mb-1">
                  <h2 className="text-lg font-bold text-white">{client.brand}</h2>
                  <span className={STATUS_BADGE[client.status]}>{client.status}</span>
                  <span className={`text-[10px] font-mono uppercase tracking-wider ${PRIORITY_COLOR[client.priority]}`}>{client.priority}</span>
                </div>
                <p className="text-slate-500 text-sm">
                  {client.name}
                  {client.clientTypes.length > 0 && <span className="text-slate-600"> · {client.clientTypes.join(', ')}</span>}
                </p>
                {client.goal && <p className="text-xs text-slate-400 mt-1 line-clamp-1">{client.goal}</p>}
              </div>

              {/* Status change */}
              <select
                value={client.status}
                onChange={(e) => setStatus(client.id, e.target.value as ClientStatus)}
                className="bg-[#0a1018] border border-slate-700/40 text-xs text-slate-400 rounded-lg px-2 py-1.5 outline-none hover:border-slate-600 cursor-pointer flex-shrink-0"
              >
                {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>

            {/* Quick info row */}
            <div className="flex items-center gap-6 mt-3 pt-3 border-t border-slate-800/50 flex-wrap">
              {client.nextAction && (
                <div>
                  <div className="text-[10px] font-mono text-slate-600 uppercase tracking-wider mb-0.5">Next Action</div>
                  <p className="text-xs text-cyan-400">{client.nextAction}</p>
                </div>
              )}
              {client.nextCheckIn && (
                <div>
                  <div className="text-[10px] font-mono text-slate-600 uppercase tracking-wider mb-0.5">Check-in</div>
                  <p className="text-xs text-slate-300 font-mono">{client.nextCheckIn}</p>
                </div>
              )}
              {client.platforms.length > 0 && (
                <div>
                  <div className="text-[10px] font-mono text-slate-600 uppercase tracking-wider mb-0.5">Platforms</div>
                  <p className="text-xs text-slate-400">{client.platforms.join(' · ')}</p>
                </div>
              )}
              {noteCount > 0 && (
                <div>
                  <div className="text-[10px] font-mono text-slate-600 uppercase tracking-wider mb-0.5">Notes</div>
                  <p className="text-xs text-slate-400">
                    {noteCount} note{noteCount !== 1 ? 's' : ''}
                    {importantNotes > 0 && <span className="text-yellow-400 ml-1">({importantNotes} ★)</span>}
                  </p>
                </div>
              )}
            </div>

            {/* Footer actions */}
            <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-800/50">
              <button
                onClick={() => setDetail(client)}
                className="btn-primary btn-sm"
              >
                View / Analyze →
              </button>
              <button onClick={() => setEditing(client)} className="btn-ghost btn-sm">Edit</button>
              {!isConfirmingDelete ? (
                <button onClick={() => setConfirmDelete(client.id)}
                  className="text-xs text-slate-600 hover:text-red-400 border border-transparent hover:border-red-900/30 rounded-lg px-2.5 py-1 transition-all ml-auto">
                  Delete
                </button>
              ) : (
                <div className="flex items-center gap-2 ml-auto">
                  <span className="text-xs text-red-400">Confirm delete?</span>
                  <button onClick={() => { deleteClient(client.id); setConfirmDelete(null); setDetail(null); }} className="btn-danger btn-sm">Yes</button>
                  <button onClick={() => setConfirmDelete(null)} className="btn-ghost btn-sm">No</button>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* Add modal */}
      {showAdd && (
        <Modal title="Add Client" onClose={() => setShowAdd(false)} wide>
          <ClientForm onSave={(data) => { addClient(data); setShowAdd(false); }} onCancel={() => setShowAdd(false)} />
        </Modal>
      )}

      {/* Edit modal */}
      {editing && (
        <Modal title={`Edit — ${editing.brand}`} onClose={() => setEditing(null)} wide>
          <ClientForm initial={editing} onSave={(data) => { updateClient(editing.id, data); setEditing(null); }} onCancel={() => setEditing(null)} />
        </Modal>
      )}

      {/* Client detail drawer */}
      {liveDetail && (
        <ClientDetail
          client={liveDetail}
          onUpdate={updateClient}
          onAddNote={addNote}
          onEditNote={editNote}
          onToggleNoteImportant={toggleNoteImportant}
          onDeleteNote={deleteNote}
          onClose={() => setDetail(null)}
        />
      )}
    </div>
    </ErrorBoundary>
  );
}
