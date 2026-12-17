import React, { useState } from 'react';
import { CheckCircle2, Radio, ShieldAlert } from 'lucide-react';
import { type HqAlertRecord, type SeizureStatus } from '../lib/anprMatcher';
import { type AppRole } from './AuthorityAccessView';
import { PlateBadge } from './PlateBadge';

interface HqAlertsViewProps {
  alerts: HqAlertRecord[];
  userRole: AppRole;
  onUpdateAlertStatus: (
    alertId: string,
    nextStatus: SeizureStatus,
    notes: string
  ) => Promise<void>;
}

export const HqAlertsView: React.FC<HqAlertsViewProps> = ({
  alerts,
  userRole,
  onUpdateAlertStatus,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | SeizureStatus>('ALL');
  const [editingNotes, setEditingNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = alerts.filter((a) =>
    statusFilter === 'ALL' ? true : a.seizureStatus === statusFilter
  );

  async function handleTransition(alert: HqAlertRecord, nextStatus: SeizureStatus) {
    setBusyId(alert.id);
    try {
      const notes =
        editingNotes[alert.id] !== undefined
          ? editingNotes[alert.id]
          : alert.officerNotes;
      await onUpdateAlertStatus(alert.id, nextStatus, notes);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Police Headquarters Real-Time Seizure Dispatch
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Immediate toll-gate interception alerts triggered by Karnataka ANPR crime and missing vehicle matches
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['ALL', 'DISPATCHED', 'INTERCEPTED', 'SEIZED'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab === 'ALL'
                ? `All Alerts (${alerts.length})`
                : tab === 'DISPATCHED'
                ? 'Dispatched'
                : tab === 'INTERCEPTED'
                ? 'Intercepted'
                : 'Seized'}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-14 text-center space-y-2">
          <Radio className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-900">
            No HQ Seizure Alerts in This Queue
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            When a toll-gate CCTV or ANPR scan matches an active Karnataka crime or missing vehicle record, an immediate seizure alert appears here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
          {filtered.map((alert) => {
            const noteVal =
              editingNotes[alert.id] !== undefined
                ? editingNotes[alert.id]
                : alert.officerNotes;
            const isTerminal = alert.seizureStatus === 'SEIZED';

            return (
              <div key={alert.id} className="p-4 space-y-3 hover:bg-slate-50/60 transition-colors">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-3">
                      <PlateBadge plate={alert.plateFormatted} size="sm" />
                      <span
                        className={`text-xs font-semibold inline-flex items-center gap-1.5 ${
                          alert.seizureStatus === 'SEIZED'
                            ? 'text-emerald-700'
                            : alert.seizureStatus === 'INTERCEPTED'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {alert.seizureStatus === 'SEIZED' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <ShieldAlert className="w-3.5 h-3.5" />
                        )}
                        {alert.seizureStatus === 'SEIZED'
                          ? 'Vehicle Seized & Impounded'
                          : alert.seizureStatus === 'INTERCEPTED'
                          ? 'Toll Unit Intercepted'
                          : 'Urgent HQ Dispatch Active'}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-medium text-slate-900">{alert.tollGateName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{alert.districtUid}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{alert.vehicleRecordUid}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{alert.firNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {alert.caseType === 'CRIME_ESCAPED'
                          ? 'Crime / Escaped'
                          : 'Missing Vehicle'}
                      </span>
                    </div>
                  </div>

                  <div className="text-right text-xs text-slate-500 font-mono">
                    <div>{alert.alertUid}</div>
                    <div className="mt-0.5">
                      {new Date(alert.createdAtMs).toLocaleString()} · {alert.confidence}% OCR
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-1">
                  <input
                    type="text"
                    disabled={isTerminal}
                    value={noteVal}
                    onChange={(e) =>
                      setEditingNotes((prev) => ({
                        ...prev,
                        [alert.id]: e.target.value,
                      }))
                    }
                    placeholder="Add interception unit or seizure yard notes..."
                    maxLength={240}
                    className="flex-1 h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />

                  <div className="flex items-center gap-2 shrink-0">
                    {alert.seizureStatus === 'DISPATCHED' && (
                      <button
                        type="button"
                        disabled={busyId === alert.id}
                        onClick={() => handleTransition(alert, 'INTERCEPTED')}
                        className="h-9 px-3 text-xs font-medium bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                      >
                        Mark Intercepted
                      </button>
                    )}

                    {alert.seizureStatus !== 'SEIZED' && userRole === 'HQ_ADMIN' && (
                      <button
                        type="button"
                        disabled={busyId === alert.id}
                        onClick={() => handleTransition(alert, 'SEIZED')}
                        className="h-9 px-3 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                      >
                        Confirm Seizure
                      </button>
                    )}

                    {alert.seizureStatus !== 'SEIZED' && userRole !== 'HQ_ADMIN' && (
                      <span className="text-[11px] text-slate-500 whitespace-nowrap">
                        HQ Admin required for final seizure lock
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
