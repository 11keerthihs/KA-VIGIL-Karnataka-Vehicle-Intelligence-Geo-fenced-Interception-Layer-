import React, { useMemo, useState } from 'react';
import { Database, Plus, Search, Trash2 } from 'lucide-react';
import { getDistrictMeta, parseKarnatakaPlate } from '../lib/karnatakaRto';
import {
  type CaseType,
  type ScanLogRecord,
  type VehicleRecord,
  type VehicleStatus,
} from '../lib/anprMatcher';
import { type AppRole } from './AuthorityAccessView';
import { PlateBadge } from './PlateBadge';

interface VehicleRegistryViewProps {
  vehicles: VehicleRecord[];
  scanLogs: ScanLogRecord[];
  isAuthenticated: boolean;
  userRole: AppRole;
  onRegisterVehicle: (input: {
    plate: string;
    caseType: CaseType;
    firNumber: string;
    offenseSummary: string;
    vehicleModel: string;
    vehicleColor: string;
    policeStation: string;
    severity: 'CRITICAL' | 'HIGH';
  }) => Promise<void>;
  onUpdateVehicleStatus: (vehicleId: string, nextStatus: VehicleStatus) => Promise<void>;
  onDeleteVehicle: (vehicleId: string) => Promise<void>;
  onSeedSampleData: () => Promise<void>;
  isSeeding: boolean;
  showRegisterForm: boolean;
  setShowRegisterForm: (open: boolean) => void;
}

export const VehicleRegistryView: React.FC<VehicleRegistryViewProps> = ({
  vehicles,
  scanLogs,
  isAuthenticated,
  userRole,
  onRegisterVehicle,
  onUpdateVehicleStatus,
  onDeleteVehicle,
  onSeedSampleData,
  isSeeding,
  showRegisterForm,
  setShowRegisterForm,
}) => {
  const isPoliceOrHq = userRole === 'TOLL_POLICE' || userRole === 'HQ_ADMIN';
  const [searchTerm, setSearchTerm] = useState('');
  const [caseFilter, setCaseFilter] = useState<'ALL' | CaseType>('ALL');
  const [plate, setPlate] = useState('');
  const [caseType, setCaseType] = useState<CaseType>('MISSING');
  const [firNumber, setFirNumber] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [vehicleColor, setVehicleColor] = useState('');
  const [policeStation, setPoliceStation] = useState('');
  const [offenseSummary, setOffenseSummary] = useState('');
  const [severity, setSeverity] = useState<'CRITICAL' | 'HIGH'>('CRITICAL');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const liveParse = useMemo(() => {
    if (!plate.trim()) return null;
    return parseKarnatakaPlate(plate);
  }, [plate]);

  const filteredVehicles = vehicles.filter((v) => {
    if (caseFilter !== 'ALL' && v.caseType !== caseFilter) return false;
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      v.plateFormatted.toLowerCase().includes(q) ||
      v.plateNormalized.toLowerCase().includes(q) ||
      v.recordUid.toLowerCase().includes(q) ||
      v.districtUid.toLowerCase().includes(q) ||
      v.firNumber.toLowerCase().includes(q) ||
      v.districtName.toLowerCase().includes(q)
    );
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = parseKarnatakaPlate(plate);
    if (!parsed.isKarnataka || !parsed.valid) {
      setFormError(
        parsed.errorReason || 'Only valid Karnataka plates (KA-01 to KA-71) can be registered.'
      );
      return;
    }

    if (!firNumber.trim() || !vehicleModel.trim() || !policeStation.trim() || !offenseSummary.trim()) {
      setFormError('Please fill in FIR number, vehicle model, police station, and case summary.');
      return;
    }

    setSubmitting(true);
    try {
      await onRegisterVehicle({
        plate: parsed.formatted,
        caseType,
        firNumber: firNumber.trim(),
        offenseSummary: offenseSummary.trim(),
        vehicleModel: vehicleModel.trim(),
        vehicleColor: vehicleColor.trim() || 'Unspecified',
        policeStation: policeStation.trim(),
        severity,
      });
      setPlate('');
      setFirNumber('');
      setVehicleModel('');
      setVehicleColor('');
      setPoliceStation('');
      setOffenseSummary('');
      setShowRegisterForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to register vehicle.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {showRegisterForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Register Karnataka Crime or Missing Vehicle
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Assigns a unique District Partition ID (KA-DST-XX) and Record UID for O(n log n) toll-gate matching
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRegisterForm(false)}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Cancel
            </button>
          </div>

          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Karnataka Number Plate
              </label>
              <input
                type="text"
                value={plate}
                onChange={(e) => setPlate(e.target.value.toUpperCase())}
                placeholder="KA-04-MN-8192"
                className="w-full h-9 px-3 font-mono text-sm uppercase border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
              {liveParse && (
                <div
                  className={`text-[11px] mt-1 font-mono ${
                    liveParse.valid && liveParse.isKarnataka
                      ? 'text-emerald-700'
                      : 'text-red-600'
                  }`}
                >
                  {liveParse.valid && liveParse.isKarnataka
                    ? `${liveParse.parentDistrictName} · ${liveParse.districtUid} · Alpha '${liveParse.seriesFirstLetter}'`
                    : liveParse.errorReason}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Complaint Classification
              </label>
              <select
                value={isPoliceOrHq ? caseType : 'MISSING'}
                disabled={!isPoliceOrHq}
                onChange={(e) => setCaseType(e.target.value as CaseType)}
                className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg disabled:bg-slate-100 disabled:text-slate-600 focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                <option value="MISSING">Missing / Stolen from Owner</option>
                {isPoliceOrHq && (
                  <option value="CRIME_ESCAPED">Crime Involved / Escaped</option>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Alert Severity
              </label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as 'CRITICAL' | 'HIGH')}
                className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                <option value="CRITICAL">Critical (Immediate Seizure)</option>
                <option value="HIGH">High Priority Lookout</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                FIR / Crime Reference Number
              </label>
              <input
                type="text"
                value={firNumber}
                onChange={(e) => setFirNumber(e.target.value.toUpperCase())}
                placeholder="FIR-BLR-2026-0711"
                className="w-full h-9 px-3 font-mono text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Vehicle Make & Model
              </label>
              <input
                type="text"
                value={vehicleModel}
                onChange={(e) => setVehicleModel(e.target.value)}
                placeholder="Toyota Fortuner"
                className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Vehicle Color
              </label>
              <input
                type="text"
                value={vehicleColor}
                onChange={(e) => setVehicleColor(e.target.value)}
                placeholder="White"
                className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div className="md:col-span-1">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Reporting Police Station
              </label>
              <input
                type="text"
                value={policeStation}
                onChange={(e) => setPoliceStation(e.target.value)}
                placeholder="Yeshwanthpur PS, Bengaluru"
                className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Incident & Escape Summary
              </label>
              <input
                type="text"
                value={offenseSummary}
                onChange={(e) => setOffenseSummary(e.target.value)}
                placeholder="Suspect vehicle fled scene along Outer Ring Road toward Tumakuru highway."
                maxLength={300}
                className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Saving Record...' : 'Save to Crime Database'}
            </button>
          </div>
        </form>
      )}

      {/* Registered Vehicles Table */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Karnataka Crime & Missing Vehicle Database
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {vehicles.length} registered vehicle record(s) indexed across Karnataka RTO districts
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search plate, FIR, UID..."
                className="h-9 w-52 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['ALL', 'CRIME_ESCAPED', 'MISSING'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setCaseFilter(tab)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    caseFilter === tab
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab === 'ALL' ? 'All' : tab === 'CRIME_ESCAPED' ? 'Crime' : 'Missing'}
                </button>
              ))}
            </div>

            {isAuthenticated && vehicles.length === 0 && (
              <button
                type="button"
                disabled={isSeeding}
                onClick={onSeedSampleData}
                className="h-9 px-3 text-xs font-medium bg-slate-100 text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-200 disabled:opacity-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Database className="w-3.5 h-3.5" />
                {isSeeding ? 'Loading Records...' : 'Load Sample Registry'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowRegisterForm(!showRegisterForm)}
              className="h-9 px-3.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Register Vehicle
            </button>
          </div>
        </div>

        {filteredVehicles.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <Database className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-900">
              No Matching Vehicle Records Found
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Register a Karnataka crime or missing vehicle, or load the 10 sample Karnataka cases to test toll-gate ANPR interception.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3">Number Plate</th>
                  <th className="py-2.5 px-3">District UID & RTO</th>
                  <th className="py-2.5 px-3">Record UID & FIR</th>
                  <th className="py-2.5 px-3">Vehicle & Station</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredVehicles.map((veh) => {
                  const meta = getDistrictMeta(veh.districtCode);
                  const alphaLetter = veh.plateFormatted.split('-')[2]?.charAt(0) || '-';
                  return (
                  <tr key={veh.id} className="hover:bg-slate-50">
                    <td className="py-3 px-3">
                      <PlateBadge plate={veh.plateFormatted} size="sm" />
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-mono font-semibold text-slate-900">
                        {veh.districtUid} · Alpha &apos;{alphaLetter}&apos;
                      </div>
                      <div className="text-slate-600 mt-0.5">
                        {meta.parentDistrictName} ({veh.districtName})
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-mono text-slate-900">{veh.recordUid}</div>
                      <div className="font-mono text-slate-500 mt-0.5">{veh.firNumber}</div>
                    </td>
                    <td className="py-3 px-3 max-w-xs">
                      <div className="font-medium text-slate-900 truncate">
                        {veh.vehicleModel} ({veh.vehicleColor})
                      </div>
                      <div className="text-slate-500 truncate mt-0.5">
                        {veh.caseType === 'CRIME_ESCAPED' ? 'Crime Escaped' : 'Missing'} ·{' '}
                        {veh.policeStation}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-medium">
                      <span
                        className={
                          veh.status === 'ACTIVE'
                            ? 'text-red-700'
                            : veh.status === 'SEIZED'
                            ? 'text-amber-700'
                            : 'text-slate-500'
                        }
                      >
                        {veh.status === 'ACTIVE'
                          ? 'Active Lookout'
                          : veh.status === 'SEIZED'
                          ? 'Seized'
                          : 'Closed'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {veh.status === 'ACTIVE' && isPoliceOrHq && (
                          <button
                            type="button"
                            onClick={() => onUpdateVehicleStatus(veh.id, 'SEIZED')}
                            className="text-xs font-medium text-slate-900 underline underline-offset-2 hover:text-slate-600"
                          >
                            Mark Seized
                          </button>
                        )}
                        {veh.status !== 'CLOSED' && (
                          <button
                            type="button"
                            onClick={() => onUpdateVehicleStatus(veh.id, 'CLOSED')}
                            className="text-xs font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900"
                          >
                            Close
                          </button>
                        )}
                        {(userRole === 'HQ_ADMIN' || veh.caseType === 'MISSING') && (
                          <button
                            type="button"
                            onClick={() => onDeleteVehicle(veh.id)}
                            aria-label={`Delete ${veh.plateFormatted}`}
                            className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Immutable Toll Scan Audit Trail */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Recent Toll-Gate ANPR Scan Audit Log
          </h3>
          <p className="text-xs text-slate-500">
            Every scanned plate verified against the Karnataka district index
          </p>
        </div>

        {scanLogs.length === 0 ? (
          <div className="py-6 text-xs text-slate-500">
            No scans recorded yet. Run a scan in the Toll Scanner tab.
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <th className="py-2 px-3">Timestamp</th>
                  <th className="py-2 px-3">Plate</th>
                  <th className="py-2 px-3">District UID</th>
                  <th className="py-2 px-3">Toll Gate</th>
                  <th className="py-2 px-3">Verdict</th>
                  <th className="py-2 px-3 text-right">Probes / Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {scanLogs.slice(0, 25).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-mono text-slate-500 whitespace-nowrap">
                      {new Date(log.createdAtMs).toLocaleTimeString()}
                    </td>
                    <td className="py-2 px-3 font-mono font-semibold text-slate-900">
                      {log.plateFormatted}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-600">{log.districtUid}</td>
                    <td className="py-2 px-3 text-slate-700">{log.tollGateName}</td>
                    <td className="py-2 px-3 font-medium">
                      <span
                        className={
                          log.verdict === 'SEIZE_VEHICLE'
                            ? 'text-red-700'
                            : log.verdict === 'NO_COMPLAINT_REGISTERED'
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }
                      >
                        {log.verdict === 'SEIZE_VEHICLE'
                          ? `SEIZE VEHICLE (${log.matchedRecordUid})`
                          : log.verdict === 'NO_COMPLAINT_REGISTERED'
                          ? 'No Complaint Registered'
                          : 'Out of Jurisdiction'}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-slate-600 tabular-nums">
                      {log.comparisons} cmp · {log.durationMs} ms
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
