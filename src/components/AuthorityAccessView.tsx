import React, { useState } from 'react';
import { CheckCircle2, Lock, Shield, UserCheck, Users } from 'lucide-react';
import { TOLL_GATES } from '../lib/karnatakaRto';

export type AppRole = 'CITIZEN' | 'TOLL_POLICE' | 'HQ_ADMIN';

export interface UserRoleProfile {
  uid: string;
  email: string;
  displayName: string;
  role: AppRole;
  badgeNumber: string;
  assignedTollGate: string;
  updatedAtMs: number;
}

interface AuthorityAccessViewProps {
  currentRole: AppRole;
  isCloudMode: boolean;
  currentUserEmail: string | null;
  currentUserUid: string | null;
  managedUsers: UserRoleProfile[];
  onSwitchSandboxRole: (role: AppRole) => void;
  onAssignUserRole: (
    targetUid: string,
    role: AppRole,
    badgeNumber: string,
    assignedTollGate: string
  ) => Promise<void>;
}

const ROLE_MATRIX: Array<{
  role: AppRole;
  title: string;
  subtitle: string;
  permissions: string[];
  restrictions: string[];
}> = [
  {
    role: 'CITIZEN',
    title: 'Citizen / Vehicle Owner',
    subtitle: 'Public missing-vehicle reporting & clearance check',
    permissions: [
      'Register and track their own Missing Vehicle complaint (KA-01 to KA-71)',
      'Check if a Karnataka registration plate has an active complaint',
      'Update or close their own missing vehicle report once recovered',
    ],
    restrictions: [
      'Cannot view or access Police HQ Seizure Dispatches or crime FIR records',
      'Cannot file Crime-Escaped police records or mark vehicles as Seized',
    ],
  },
  {
    role: 'TOLL_POLICE',
    title: 'Toll-Gate Officer / Traffic Police',
    subtitle: 'Highway toll CCTV capture & vehicle interception',
    permissions: [
      'Operate Toll-Gate AI CCTV, live camera, and batch lane ANPR scanning',
      'Match scanned plates across all Karnataka crime & missing vehicle records',
      'Dispatch real-time HQ Alerts and mark vehicles Intercepted at toll gates',
    ],
    restrictions: [
      'Cannot finalize HQ Seized lock status or delete immutable scan audit logs',
      'Cannot grant or revoke police officer roles',
    ],
  },
  {
    role: 'HQ_ADMIN',
    title: 'Police Headquarters Command (Admin)',
    subtitle: 'Statewide command authority & officer access governance',
    permissions: [
      'Confirm final Vehicle Seizure (SEIZED) and close active crime cases',
      'Audit all toll-gate scan logs across Karnataka RTOs',
      'Assign and manage Citizen, Toll Police, and HQ Admin roles',
    ],
    restrictions: ['All role assignments and closures are recorded with verified identity'],
  },
];

export const AuthorityAccessView: React.FC<AuthorityAccessViewProps> = ({
  currentRole,
  isCloudMode,
  currentUserEmail,
  currentUserUid,
  managedUsers,
  onSwitchSandboxRole,
  onAssignUserRole,
}) => {
  const [editingRoles, setEditingRoles] = useState<
    Record<string, { role: AppRole; badgeNumber: string; assignedTollGate: string }>
  >({});
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  async function handleSaveRole(profile: UserRoleProfile) {
    const draft = editingRoles[profile.uid] || {
      role: profile.role,
      badgeNumber: profile.badgeNumber,
      assignedTollGate: profile.assignedTollGate,
    };
    setSavingUid(profile.uid);
    setStatusMessage(null);
    try {
      await onAssignUserRole(
        profile.uid,
        draft.role,
        draft.badgeNumber,
        draft.assignedTollGate
      );
      setStatusMessage(`Updated authority for ${profile.email} to ${draft.role}.`);
    } finally {
      setSavingUid(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Active Identity & Role Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Shield className="w-4 h-4 text-slate-700" />
            <span>
              Active Authority:{' '}
              {currentRole === 'HQ_ADMIN'
                ? 'Police Headquarters Command (HQ Admin)'
                : currentRole === 'TOLL_POLICE'
                ? 'Toll-Gate Officer (Toll Police)'
                : 'Citizen (Vehicle Owner)'}
            </span>
          </div>
          <p className="text-xs text-slate-600">
            {isCloudMode
              ? `Signed in as ${currentUserEmail} (UID: ${currentUserUid}) · Enforced by Firestore Security Rules`
              : 'Local Sandbox Mode · Switch preview roles on the right to test User vs Toll Police vs Police HQ permissions'}
          </p>
        </div>

        {!isCloudMode && (
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
            {(
              [
                { id: 'CITIZEN', label: 'User / Owner' },
                { id: 'TOLL_POLICE', label: 'Toll Police' },
                { id: 'HQ_ADMIN', label: 'Police HQ' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSwitchSandboxRole(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  currentRole === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 3-Tier Authority Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {ROLE_MATRIX.map((tier) => {
          const isCurrent = currentRole === tier.role;
          return (
            <div
              key={tier.role}
              className={`bg-white rounded-xl p-5 space-y-4 border ${
                isCurrent ? 'border-slate-900' : 'border-slate-200'
              }`}
            >
              <div className="border-b border-slate-200 pb-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">{tier.title}</h3>
                  {isCurrent && (
                    <span className="text-xs font-mono font-semibold text-emerald-700">
                      ACTIVE
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">{tier.subtitle}</p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-800">Authorized Actions</div>
                <ul className="space-y-1.5 text-xs text-slate-600">
                  {tier.permissions.map((perm) => (
                    <li key={perm} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{perm}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="text-xs font-semibold text-slate-800">Boundary Restrictions</div>
                <ul className="space-y-1.5 text-xs text-slate-500">
                  {tier.restrictions.map((rest) => (
                    <li key={rest} className="flex items-start gap-2">
                      <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>{rest}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          );
        })}
      </div>

      {/* HQ Admin Officer Role Assignment Console */}
      {isCloudMode && currentRole === 'HQ_ADMIN' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="flex items-center gap-2.5">
              <Users className="w-4 h-4 text-slate-700" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Police HQ Authority & Officer Role Management
                </h3>
                <p className="text-xs text-slate-500">
                  Promote verified accounts to Toll-Gate Police or Police HQ Command and assign toll-gate posts
                </p>
              </div>
            </div>
          </div>

          {statusMessage && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
              {statusMessage}
            </div>
          )}

          {managedUsers.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No additional user accounts registered yet. Users appear here once they sign in with Google.
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3">Account & Email</th>
                    <th className="py-2.5 px-3">Authority Role</th>
                    <th className="py-2.5 px-3">Badge / ID</th>
                    <th className="py-2.5 px-3">Assigned Toll Gate</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {managedUsers.map((profile) => {
                    const draft = editingRoles[profile.uid] || {
                      role: profile.role,
                      badgeNumber: profile.badgeNumber,
                      assignedTollGate: profile.assignedTollGate,
                    };
                    return (
                      <tr key={profile.uid} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-slate-900">
                            {profile.displayName}
                          </div>
                          <div className="text-slate-500 font-mono">{profile.email}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={draft.role}
                            onChange={(e) =>
                              setEditingRoles((prev) => ({
                                ...prev,
                                [profile.uid]: {
                                  ...draft,
                                  role: e.target.value as AppRole,
                                },
                              }))
                            }
                            className="h-8 px-2 text-xs bg-white border border-slate-300 rounded-md"
                          >
                            <option value="CITIZEN">Citizen (User)</option>
                            <option value="TOLL_POLICE">Toll Police</option>
                            <option value="HQ_ADMIN">HQ Admin</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={draft.badgeNumber}
                            onChange={(e) =>
                              setEditingRoles((prev) => ({
                                ...prev,
                                [profile.uid]: {
                                  ...draft,
                                  badgeNumber: e.target.value.toUpperCase(),
                                },
                              }))
                            }
                            placeholder="KA-POL-104"
                            maxLength={32}
                            className="h-8 w-32 px-2 font-mono text-xs bg-white border border-slate-300 rounded-md"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={draft.assignedTollGate}
                            onChange={(e) =>
                              setEditingRoles((prev) => ({
                                ...prev,
                                [profile.uid]: {
                                  ...draft,
                                  assignedTollGate: e.target.value,
                                },
                              }))
                            }
                            className="h-8 px-2 text-xs bg-white border border-slate-300 rounded-md max-w-[210px]"
                          >
                            <option value="">Unassigned / HQ</option>
                            {TOLL_GATES.map((g) => (
                              <option key={g.id} value={g.name}>
                                {g.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            disabled={savingUid === profile.uid}
                            onClick={() => handleSaveRole(profile)}
                            className="h-8 px-3 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-1.5"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            {savingUid === profile.uid ? 'Saving...' : 'Save Role'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
