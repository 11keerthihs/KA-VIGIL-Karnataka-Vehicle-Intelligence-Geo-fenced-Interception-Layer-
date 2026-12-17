import React, { useMemo, useState } from 'react';
import { Binary, CheckCircle2, Database, Play, RefreshCw, Search } from 'lucide-react';
import { KARNATAKA_DISTRICT_LIST } from '../lib/karnatakaRto';
import {
  runTrainingBenchmark,
  type DistrictGroupSummary,
  type DistrictPartition,
  type TrainingBenchmarkReport,
  type VehicleRecord,
} from '../lib/anprMatcher';

interface DistrictIndexViewProps {
  vehicles: VehicleRecord[];
  partitions: DistrictPartition[];
  partitionsByUid: Map<string, DistrictPartition>;
  districtGroups: DistrictGroupSummary[];
  totalSortComparisons: number;
  totalSortDurationMs: number;
  totalIndexedCount: number;
  onRebuildIndex: () => void;
  onQuickLookupPlate: (plate: string) => void;
}

export const DistrictIndexView: React.FC<DistrictIndexViewProps> = ({
  vehicles,
  partitions,
  partitionsByUid,
  districtGroups,
  totalSortComparisons,
  totalSortDurationMs,
  totalIndexedCount,
  onRebuildIndex,
  onQuickLookupPlate,
}) => {
  const [rtoQuery, setRtoQuery] = useState('');
  const [groupMode, setGroupMode] = useState<'rto' | 'district'>('rto');
  const [selectedPartitionUid, setSelectedPartitionUid] = useState<string>(
    partitions[0]?.districtUid || ''
  );
  const [selectedAlphaLetter, setSelectedAlphaLetter] = useState<string>('ALL');
  const [benchmarkReport, setBenchmarkReport] = useState<TrainingBenchmarkReport | null>(null);

  const activePartition = useMemo(
    () =>
      partitions.find((p) => p.districtUid === selectedPartitionUid) ||
      partitions[0] ||
      null,
    [partitions, selectedPartitionUid]
  );

  const displayedRecords = useMemo(() => {
    if (!activePartition) return [];
    if (selectedAlphaLetter === 'ALL') return activePartition.sortedRecords;
    return (
      activePartition.alphabetBucketsByLetter.get(selectedAlphaLetter)?.sortedRecords ||
      []
    );
  }, [activePartition, selectedAlphaLetter]);

  const filteredRtos = KARNATAKA_DISTRICT_LIST.filter((d) => {
    const q = rtoQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      d.code.toLowerCase().includes(q) ||
      d.uid.toLowerCase().includes(q) ||
      d.name.toLowerCase().includes(q) ||
      d.parentDistrictName.toLowerCase().includes(q) ||
      d.region.toLowerCase().includes(q)
    );
  });

  function handleRunBenchmark() {
    const report = runTrainingBenchmark(vehicles, partitionsByUid, totalIndexedCount);
    setBenchmarkReport(report);
  }

  return (
    <div className="space-y-6">
      {/* O(n log n) 3-Stage Segregation Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              3-Stage RTO Segregation: RTO Code → Alphabet Series → Complete Number
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Segregates directly by RTO number (KA-01 to KA-71, e.g. KA-06 Tumakuru and KA-44 Tiptur), then by series alphabet, then O(log n) Binary Search
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setGroupMode('rto')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  groupMode === 'rto'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                By RTO Code
              </button>
              <button
                type="button"
                onClick={() => setGroupMode('district')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  groupMode === 'district'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                By District
              </button>
            </div>
            <button
              type="button"
              onClick={handleRunBenchmark}
              className="px-3.5 py-2 text-xs font-medium bg-white text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              Run Training Evaluation
            </button>
            <button
              type="button"
              onClick={onRebuildIndex}
              className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Rebuild O(n log n) Index
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="text-xs text-slate-500">Indexed Active Vehicles</div>
            <div className="text-xl font-semibold font-mono text-slate-900 mt-1 tabular-nums">
              {totalIndexedCount}
            </div>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="text-xs text-slate-500">Districts / RTO Partitions</div>
            <div className="text-xl font-semibold font-mono text-slate-900 mt-1 tabular-nums">
              {districtGroups.length} / {partitions.length}
            </div>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="text-xs text-slate-500">Merge Sort Comparisons</div>
            <div className="text-xl font-semibold font-mono text-slate-900 mt-1 tabular-nums">
              {totalSortComparisons}
            </div>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="text-xs text-slate-500">Index Build Latency</div>
            <div className="text-xl font-semibold font-mono text-slate-900 mt-1 tabular-nums">
              {totalSortDurationMs} ms
            </div>
          </div>
        </div>

        {benchmarkReport && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-950">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>
                  Training Dataset Evaluation: {benchmarkReport.accuracyPercent}% Verified Accuracy ({benchmarkReport.totalTested} plates tested in {benchmarkReport.totalDurationMs} ms)
                </span>
              </div>
              <span className="text-xs font-mono text-emerald-900">
                Total Binary Search Probes: {benchmarkReport.totalComparisons}
              </span>
            </div>
            <div className="text-xs text-emerald-900 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                Registered Seizure Matches: {benchmarkReport.crimeMatchesPassed}/{benchmarkReport.crimeMatchesExpected}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Clean KA Clearances: {benchmarkReport.cleanPlatesPassed}/{benchmarkReport.cleanPlatesExpected}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Non-KA Rejections: {benchmarkReport.outOfStatePassed}/{benchmarkReport.outOfStateExpected}
              </span>
            </div>
          </div>
        )}

        {/* Unified District Groups -> RTO Partitions -> Alphabet Series Explorer */}
        {districtGroups.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            No active Karnataka records indexed yet. Register or load sample records in the Crime Registry tab.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Primary RTO Partitions (or grouped by District) */}
            <div className="lg:col-span-5 border border-slate-200 rounded-lg divide-y divide-slate-200 max-h-[460px] overflow-y-auto">
              {groupMode === 'rto'
                ? partitions.map((partition) => {
                    const isSelected =
                      activePartition?.districtUid === partition.districtUid;
                    return (
                      <button
                        key={partition.districtUid}
                        type="button"
                        onClick={() => {
                          setSelectedPartitionUid(partition.districtUid);
                          setSelectedAlphaLetter('ALL');
                        }}
                        className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                          isSelected
                            ? 'bg-slate-900 text-white'
                            : 'bg-white hover:bg-slate-50 text-slate-900'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-mono font-semibold">
                            {partition.districtCode} · {partition.districtUid}
                          </div>
                          <div
                            className={`text-xs truncate mt-0.5 ${
                              isSelected ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {partition.districtName} · {partition.parentDistrictName}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-mono font-semibold tabular-nums">
                            {partition.sortedRecords.length} plate
                            {partition.sortedRecords.length === 1 ? '' : 's'}
                          </div>
                          <div
                            className={`text-[11px] font-mono tabular-nums ${
                              isSelected ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {partition.alphabetBuckets.length} alpha bucket
                            {partition.alphabetBuckets.length === 1 ? '' : 's'}
                          </div>
                        </div>
                      </button>
                    );
                  })
                : districtGroups.map((group) => (
                    <div key={group.parentDistrictId} className="bg-white">
                      <div className="px-3.5 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-slate-900">
                          {group.parentDistrictName}
                        </div>
                        <div className="text-[11px] font-mono text-slate-600">
                          RTOs: {group.allDistrictRtoCodes.join(', ')}
                        </div>
                      </div>
                      <div className="divide-y divide-slate-200">
                        {group.partitions.map((partition) => {
                          const isSelected =
                            activePartition?.districtUid === partition.districtUid;
                          return (
                            <button
                              key={partition.districtUid}
                              type="button"
                              onClick={() => {
                                setSelectedPartitionUid(partition.districtUid);
                                setSelectedAlphaLetter('ALL');
                              }}
                              className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                                isSelected
                                  ? 'bg-slate-900 text-white'
                                  : 'bg-white hover:bg-slate-50 text-slate-900'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-mono font-semibold">
                                  {partition.districtCode} · {partition.districtUid}
                                </div>
                                <div
                                  className={`text-xs truncate mt-0.5 ${
                                    isSelected ? 'text-slate-300' : 'text-slate-500'
                                  }`}
                                >
                                  {partition.districtName}
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="text-xs font-mono font-semibold tabular-nums">
                                  {partition.sortedRecords.length} plate
                                  {partition.sortedRecords.length === 1 ? '' : 's'}
                                </div>
                                <div
                                  className={`text-[11px] font-mono tabular-nums ${
                                    isSelected ? 'text-slate-300' : 'text-slate-500'
                                  }`}
                                >
                                  {partition.alphabetBuckets.length} alpha bucket
                                  {partition.alphabetBuckets.length === 1 ? '' : 's'}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
            </div>

            {/* Right: Alphabet Series Segregation + Binary-Search Sorted Complete Plates */}
            <div className="lg:col-span-7 border border-slate-200 rounded-lg p-4 space-y-4 bg-slate-50">
              {activePartition && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {activePartition.parentDistrictName} → {activePartition.districtCode} ({activePartition.districtName})
                      </div>
                      <div className="text-xs text-slate-500 font-mono mt-0.5">
                        Partition {activePartition.districtUid} · Sibling RTOs in same district:{' '}
                        {activePartition.siblingRtoCodes.join(', ')}
                      </div>
                    </div>
                    <Binary className="w-4 h-4 text-slate-500" />
                  </div>

                  {/* Stage 2: Series Alphabet Sub-Buckets */}
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-slate-700">
                      Stage 2 — Segregate by Series Alphabet Next to District Number ({activePartition.districtCode}-<span className="font-mono font-bold">[A-Z]</span>)
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedAlphaLetter('ALL')}
                        className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md border transition-colors ${
                          selectedAlphaLetter === 'ALL'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        All ({activePartition.sortedRecords.length})
                      </button>
                      {activePartition.alphabetBuckets.map((bucket) => (
                        <button
                          key={bucket.alphaBucketUid}
                          type="button"
                          onClick={() => setSelectedAlphaLetter(bucket.letter)}
                          className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md border transition-colors ${
                            selectedAlphaLetter === bucket.letter
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {bucket.letter} ({bucket.sortedRecords.length})
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Stage 3: Sorted Complete Plate Array */}
                  <div className="overflow-x-auto bg-white border border-slate-200 rounded-lg">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600">
                          <th className="py-2 px-3">Idx</th>
                          <th className="py-2 px-3">Alpha Bucket</th>
                          <th className="py-2 px-3">Sorted Complete Plate</th>
                          <th className="py-2 px-3">Record UID</th>
                          <th className="py-2 px-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {displayedRecords.map((rec, index) => {
                          const alphaLetter = rec.plateFormatted.split('-')[2]?.charAt(0) || '-';
                          return (
                            <tr key={rec.id} className="hover:bg-slate-50">
                              <td className="py-2 px-3 font-mono text-slate-500 tabular-nums">
                                [{index}]
                              </td>
                              <td className="py-2 px-3 font-mono text-slate-600">
                                {activePartition.districtUid}-ALPHA-{alphaLetter}
                              </td>
                              <td className="py-2 px-3 font-mono font-semibold text-slate-900">
                                {rec.plateFormatted}
                              </td>
                              <td className="py-2 px-3 font-mono text-slate-600">
                                {rec.recordUid}
                              </td>
                              <td className="py-2 px-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => onQuickLookupPlate(rec.plateFormatted)}
                                  className="text-xs font-medium text-slate-900 underline underline-offset-2 hover:text-slate-600"
                                >
                                  Test Lookup
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Complete Karnataka 71-RTO Directory showing Unified Parent District */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <Database className="w-4 h-4 text-slate-700" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Karnataka RTO District Mapping Directory (KA-01 to KA-71)
              </h3>
              <p className="text-xs text-slate-500">
                Every sub-RTO code (e.g. KA-06 Tumakuru and KA-44 Tiptur) resolves cleanly to its parent district and unique partition ID
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={rtoQuery}
              onChange={(e) => setRtoQuery(e.target.value)}
              placeholder="Search Tumakuru, Tiptur, KA-44..."
              className="w-full h-9 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-80 border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600">
              <tr>
                <th className="py-2.5 px-3">RTO Code</th>
                <th className="py-2.5 px-3">Partition UID</th>
                <th className="py-2.5 px-3">RTO / ARTO Office</th>
                <th className="py-2.5 px-3">Unified District</th>
                <th className="py-2.5 px-3 text-right">Indexed Records</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRtos.map((district) => {
                const activeBucket = partitions.find((p) => p.districtUid === district.uid);
                return (
                  <tr key={district.uid} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-mono font-semibold text-slate-900">
                      {district.code}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-700">{district.uid}</td>
                    <td className="py-2 px-3 text-slate-900">{district.name}</td>
                    <td className="py-2 px-3 text-slate-700 font-medium">
                      {district.parentDistrictName}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                      {activeBucket ? activeBucket.sortedRecords.length : 0}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
