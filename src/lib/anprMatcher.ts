import {
  getDistrictMeta,
  parseKarnatakaPlate,
  type ParsedKarnatakaPlate,
} from './karnatakaRto';

export type CaseType = 'MISSING' | 'CRIME_ESCAPED';
export type VehicleStatus = 'ACTIVE' | 'SEIZED' | 'CLOSED';
export type SeizureStatus = 'DISPATCHED' | 'INTERCEPTED' | 'SEIZED';
export type CameraSource =
  | 'TOLL_GANTRY_CCTV'
  | 'AI_CCTV_FEED'
  | 'CAMERA_UPLOAD'
  | 'MANUAL_DISPATCH';

export interface VehicleRecord {
  id: string;
  recordUid: string;
  plateNormalized: string;
  plateFormatted: string;
  districtCode: string;
  districtUid: string;
  districtName: string;
  caseType: CaseType;
  firNumber: string;
  offenseSummary: string;
  vehicleModel: string;
  vehicleColor: string;
  policeStation: string;
  severity: 'CRITICAL' | 'HIGH';
  status: VehicleStatus;
  ownerId: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface HqAlertRecord {
  id: string;
  alertUid: string;
  vehicleRecordUid: string;
  plateFormatted: string;
  plateNormalized: string;
  districtCode: string;
  districtUid: string;
  tollGateId: string;
  tollGateName: string;
  cameraSource: CameraSource;
  caseType: CaseType;
  firNumber: string;
  confidence: number;
  seizureStatus: SeizureStatus;
  officerNotes: string;
  ownerId: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ScanLogRecord {
  id: string;
  scanUid: string;
  plateFormatted: string;
  plateNormalized: string;
  districtCode: string;
  districtUid: string;
  tollGateName: string;
  sourceType: CameraSource;
  verdict: 'SEIZE_VEHICLE' | 'NO_COMPLAINT_REGISTERED' | 'OUT_OF_JURISDICTION';
  matchedRecordUid: string;
  comparisons: number;
  durationMs: number;
  confidence: number;
  ownerId: string;
  createdAtMs: number;
}

export interface AlphabetBucket {
  alphaBucketUid: string; // e.g. KA-DST-06-ALPHA-M
  letter: string;         // First alphabet letter next to district number, e.g. M
  sortedRecords: VehicleRecord[];
  sortComparisons: number;
  sortDurationMs: number;
}

export interface DistrictPartition {
  districtUid: string;
  districtCode: string;
  districtName: string;
  parentDistrictId: string;
  parentDistrictName: string;
  siblingRtoCodes: string[];
  sortedRecords: VehicleRecord[];
  alphabetBuckets: AlphabetBucket[];
  alphabetBucketsByLetter: Map<string, AlphabetBucket>;
  sortComparisons: number;
  sortDurationMs: number;
}

export interface DistrictGroupSummary {
  parentDistrictId: string;
  parentDistrictName: string;
  allDistrictRtoCodes: string[];
  partitions: DistrictPartition[];
  totalRecords: number;
}

export interface BinarySearchProbe {
  step: number;
  low: number;
  mid: number;
  high: number;
  midPlate: string;
  midRecordUid: string;
  comparison: 'MATCH' | 'GO_LEFT' | 'GO_RIGHT';
}

export interface MatchResult {
  verdict: 'SEIZE_VEHICLE' | 'NO_COMPLAINT_REGISTERED' | 'OUT_OF_JURISDICTION';
  headline: string;
  subheadline: string;
  parsed: ParsedKarnatakaPlate;
  districtPartitionUid: string;
  alphaBucketUid: string;
  alphaLetter: string;
  partitionSize: number;
  alphaBucketSize: number;
  totalIndexedCount: number;
  matchedRecord: VehicleRecord | null;
  comparisons: number;
  maxLogNSteps: number;
  durationMs: number;
  probes: BinarySearchProbe[];
}

export interface TrainingBenchmarkReport {
  totalTested: number;
  crimeMatchesExpected: number;
  crimeMatchesPassed: number;
  cleanPlatesExpected: number;
  cleanPlatesPassed: number;
  outOfStateExpected: number;
  outOfStatePassed: number;
  accuracyPercent: number;
  totalComparisons: number;
  totalDurationMs: number;
  sampleResults: MatchResult[];
}

export function mergeSortRecords(records: VehicleRecord[]): {
  sorted: VehicleRecord[];
  comparisons: number;
  durationMs: number;
} {
  const start = performance.now();
  let comparisons = 0;

  function merge(left: VehicleRecord[], right: VehicleRecord[]): VehicleRecord[] {
    const output: VehicleRecord[] = [];
    let leftIdx = 0;
    let rightIdx = 0;

    while (leftIdx < left.length && rightIdx < right.length) {
      comparisons += 1;
      if (left[leftIdx].plateNormalized <= right[rightIdx].plateNormalized) {
        output.push(left[leftIdx]);
        leftIdx += 1;
      } else {
        output.push(right[rightIdx]);
        rightIdx += 1;
      }
    }

    while (leftIdx < left.length) {
      output.push(left[leftIdx]);
      leftIdx += 1;
    }

    while (rightIdx < right.length) {
      output.push(right[rightIdx]);
      rightIdx += 1;
    }

    return output;
  }

  function sortStep(items: VehicleRecord[]): VehicleRecord[] {
    if (items.length <= 1) return items;
    const pivot = Math.floor(items.length / 2);
    const leftBranch = sortStep(items.slice(0, pivot));
    const rightBranch = sortStep(items.slice(pivot));
    return merge(leftBranch, rightBranch);
  }

  const sorted = sortStep(records);
  const durationMs = Number((performance.now() - start).toFixed(4));
  return { sorted, comparisons, durationMs };
}

/**
 * 3-Stage Hierarchical Index Builder:
 * 1. Administrative District Group (e.g. Tumakuru District = KA-06 + KA-44 + KA-64)
 * 2. Specific RTO Number Partition (KA-DST-06 vs KA-DST-44)
 * 3. Series Alphabet Sub-Bucket next to district number (KA-DST-06-ALPHA-M) sorted in O(n log n)
 */
export function buildDistrictPartitions(records: VehicleRecord[]): {
  partitionsByUid: Map<string, DistrictPartition>;
  partitionList: DistrictPartition[];
  districtGroups: DistrictGroupSummary[];
  globalSorted: VehicleRecord[];
  totalSortComparisons: number;
  totalSortDurationMs: number;
} {
  const start = performance.now();
  const groupedByRto = new Map<string, VehicleRecord[]>();

  for (const record of records) {
    if (record.status === 'CLOSED') continue;
    const bucket = groupedByRto.get(record.districtUid);
    if (bucket) {
      bucket.push(record);
    } else {
      groupedByRto.set(record.districtUid, [record]);
    }
  }

  const partitionsByUid = new Map<string, DistrictPartition>();
  let totalSortComparisons = 0;

  for (const [districtUid, bucketItems] of groupedByRto.entries()) {
    const rtoSort = mergeSortRecords(bucketItems);
    totalSortComparisons += rtoSort.comparisons;
    const sample = rtoSort.sorted[0];
    const distMeta = getDistrictMeta(sample.districtCode);

    // Stage 2: Segregate inside RTO partition by first alphabet letter after district number
    const alphaGroups = new Map<string, VehicleRecord[]>();
    for (const item of rtoSort.sorted) {
      const parsed = parseKarnatakaPlate(item.plateNormalized);
      const letter = parsed.seriesFirstLetter || 'X';
      const existingAlpha = alphaGroups.get(letter);
      if (existingAlpha) {
        existingAlpha.push(item);
      } else {
        alphaGroups.set(letter, [item]);
      }
    }

    const alphabetBuckets: AlphabetBucket[] = [];
    const alphabetBucketsByLetter = new Map<string, AlphabetBucket>();

    const sortedLetters = Array.from(alphaGroups.keys()).sort();
    for (const letter of sortedLetters) {
      const alphaItems = alphaGroups.get(letter) || [];
      const alphaSort = mergeSortRecords(alphaItems);
      totalSortComparisons += alphaSort.comparisons;
      const alphaBucket: AlphabetBucket = {
        alphaBucketUid: `${districtUid}-ALPHA-${letter}`,
        letter,
        sortedRecords: alphaSort.sorted,
        sortComparisons: alphaSort.comparisons,
        sortDurationMs: alphaSort.durationMs,
      };
      alphabetBuckets.push(alphaBucket);
      alphabetBucketsByLetter.set(letter, alphaBucket);
    }

    partitionsByUid.set(districtUid, {
      districtUid,
      districtCode: sample.districtCode,
      districtName: distMeta.rtoOfficeName || sample.districtName,
      parentDistrictId: distMeta.parentDistrictId,
      parentDistrictName: distMeta.parentDistrictName,
      siblingRtoCodes: distMeta.siblingRtoCodes,
      sortedRecords: rtoSort.sorted,
      alphabetBuckets,
      alphabetBucketsByLetter,
      sortComparisons: rtoSort.comparisons,
      sortDurationMs: rtoSort.durationMs,
    });
  }

  const activeRecords = records.filter((item) => item.status !== 'CLOSED');
  const globalResult = mergeSortRecords(activeRecords);
  totalSortComparisons += globalResult.comparisons;

  const partitionList = Array.from(partitionsByUid.values()).sort((a, b) =>
    a.districtUid.localeCompare(b.districtUid)
  );

  // Build parent administrative district groups (unifying e.g. KA-06 Tumakuru + KA-44 Tiptur + KA-64 Madhugiri)
  const parentMap = new Map<string, DistrictGroupSummary>();
  for (const partition of partitionList) {
    const existingGroup = parentMap.get(partition.parentDistrictId);
    if (existingGroup) {
      existingGroup.partitions.push(partition);
      existingGroup.totalRecords += partition.sortedRecords.length;
    } else {
      parentMap.set(partition.parentDistrictId, {
        parentDistrictId: partition.parentDistrictId,
        parentDistrictName: partition.parentDistrictName,
        allDistrictRtoCodes: partition.siblingRtoCodes,
        partitions: [partition],
        totalRecords: partition.sortedRecords.length,
      });
    }
  }

  const districtGroups = Array.from(parentMap.values()).sort((a, b) =>
    a.parentDistrictName.localeCompare(b.parentDistrictName)
  );

  return {
    partitionsByUid,
    partitionList,
    districtGroups,
    globalSorted: globalResult.sorted,
    totalSortComparisons,
    totalSortDurationMs: Number((performance.now() - start).toFixed(4)),
  };
}

/**
 * 3-Stage Lookup:
 * Stage 1 (O(1)): Segregate to District & RTO Partition (KA-06 vs KA-44 inside Tumakuru District)
 * Stage 2 (O(1)): Segregate to Alphabet Bucket next to district number (e.g. 'M' -> KA-DST-06-ALPHA-M)
 * Stage 3 (O(log k)): Binary Search complete number inside the sorted Alphabet Bucket
 */
export function matchPlateInDistrictIndex(
  rawPlate: string,
  partitionsByUid: Map<string, DistrictPartition>,
  totalIndexedCount: number
): MatchResult {
  const start = performance.now();
  const parsed = parseKarnatakaPlate(rawPlate);

  if (!parsed.isKarnataka || !parsed.valid) {
    const durationMs = Number((performance.now() - start).toFixed(4));
    return {
      verdict: 'OUT_OF_JURISDICTION',
      headline: parsed.isKarnataka
        ? 'INVALID KARNATAKA PLATE FORMAT'
        : 'OUT OF KARNATAKA JURISDICTION',
      subheadline:
        parsed.errorReason ||
        'Only Karnataka (KA-01 to KA-71) registration plates are processed by this enforcement index.',
      parsed,
      districtPartitionUid: parsed.districtUid,
      alphaBucketUid: 'UNASSIGNED',
      alphaLetter: '-',
      partitionSize: 0,
      alphaBucketSize: 0,
      totalIndexedCount,
      matchedRecord: null,
      comparisons: 0,
      maxLogNSteps: 0,
      durationMs,
      probes: [],
    };
  }

  const partition = partitionsByUid.get(parsed.districtUid);
  const expectedAlphaUid = `${parsed.districtUid}-ALPHA-${parsed.seriesFirstLetter}`;

  if (!partition || partition.sortedRecords.length === 0) {
    const durationMs = Number((performance.now() - start).toFixed(4));
    return {
      verdict: 'NO_COMPLAINT_REGISTERED',
      headline: 'NO COMPLAINT REGISTERED',
      subheadline: `${parsed.parentDistrictName} (${parsed.districtCode} · ${parsed.districtName}) has 0 active crime/missing alerts for ${parsed.formatted}.`,
      parsed,
      districtPartitionUid: parsed.districtUid,
      alphaBucketUid: expectedAlphaUid,
      alphaLetter: parsed.seriesFirstLetter,
      partitionSize: 0,
      alphaBucketSize: 0,
      totalIndexedCount,
      matchedRecord: null,
      comparisons: 1,
      maxLogNSteps: 1,
      durationMs,
      probes: [],
    };
  }

  // Stage 2: Route to Alphabet Series Sub-Bucket next to district number
  const alphaBucket = partition.alphabetBucketsByLetter.get(parsed.seriesFirstLetter);
  if (!alphaBucket || alphaBucket.sortedRecords.length === 0) {
    const durationMs = Number((performance.now() - start).toFixed(4));
    return {
      verdict: 'NO_COMPLAINT_REGISTERED',
      headline: 'NO COMPLAINT REGISTERED',
      subheadline: `Routed to ${parsed.parentDistrictName} -> ${parsed.districtUid} -> Alphabet '${parsed.seriesFirstLetter}' (0 records). Vehicle cleared.`,
      parsed,
      districtPartitionUid: parsed.districtUid,
      alphaBucketUid: expectedAlphaUid,
      alphaLetter: parsed.seriesFirstLetter,
      partitionSize: partition.sortedRecords.length,
      alphaBucketSize: 0,
      totalIndexedCount,
      matchedRecord: null,
      comparisons: 1,
      maxLogNSteps: 1,
      durationMs,
      probes: [],
    };
  }

  // Stage 3: Binary Search complete plate inside the Alphabet Bucket
  const list = alphaBucket.sortedRecords;
  const target = parsed.normalized;
  let low = 0;
  let high = list.length - 1;
  let comparisons = 0;
  const probes: BinarySearchProbe[] = [];
  let matchedRecord: VehicleRecord | null = null;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const candidate = list[mid];
    comparisons += 1;

    if (candidate.plateNormalized === target) {
      probes.push({
        step: comparisons,
        low,
        mid,
        high,
        midPlate: candidate.plateFormatted,
        midRecordUid: candidate.recordUid,
        comparison: 'MATCH',
      });
      matchedRecord = candidate;
      break;
    } else if (candidate.plateNormalized < target) {
      probes.push({
        step: comparisons,
        low,
        mid,
        high,
        midPlate: candidate.plateFormatted,
        midRecordUid: candidate.recordUid,
        comparison: 'GO_RIGHT',
      });
      low = mid + 1;
    } else {
      probes.push({
        step: comparisons,
        low,
        mid,
        high,
        midPlate: candidate.plateFormatted,
        midRecordUid: candidate.recordUid,
        comparison: 'GO_LEFT',
      });
      high = mid - 1;
    }
  }

  const durationMs = Number((performance.now() - start).toFixed(4));
  const maxLogNSteps = Math.max(1, Math.ceil(Math.log2(list.length + 1)));

  if (matchedRecord) {
    return {
      verdict: 'SEIZE_VEHICLE',
      headline: 'SEIZE THE VEHICLE',
      subheadline: `Matched ${matchedRecord.recordUid} in ${parsed.parentDistrictName} (${parsed.districtCode}) -> Alphabet '${parsed.seriesFirstLetter}' bucket.`,
      parsed,
      districtPartitionUid: partition.districtUid,
      alphaBucketUid: alphaBucket.alphaBucketUid,
      alphaLetter: parsed.seriesFirstLetter,
      partitionSize: partition.sortedRecords.length,
      alphaBucketSize: list.length,
      totalIndexedCount,
      matchedRecord,
      comparisons,
      maxLogNSteps,
      durationMs,
      probes,
    };
  }

  return {
    verdict: 'NO_COMPLAINT_REGISTERED',
    headline: 'NO COMPLAINT REGISTERED',
    subheadline: `Checked ${list.length} sorted record(s) in ${alphaBucket.alphaBucketUid} (${parsed.parentDistrictName}) in ${comparisons} comparison(s). Clear.`,
    parsed,
    districtPartitionUid: partition.districtUid,
    alphaBucketUid: alphaBucket.alphaBucketUid,
    alphaLetter: parsed.seriesFirstLetter,
    partitionSize: partition.sortedRecords.length,
    alphaBucketSize: list.length,
    totalIndexedCount,
    matchedRecord: null,
    comparisons,
    maxLogNSteps,
    durationMs,
    probes,
  };
}

export function batchMatchPlates(
  rawPlates: string[],
  partitionsByUid: Map<string, DistrictPartition>,
  totalIndexedCount: number
): {
  results: MatchResult[];
  batchSortComparisons: number;
  totalLookupComparisons: number;
  totalDurationMs: number;
} {
  const start = performance.now();
  let batchSortComparisons = 0;

  function mergeStrings(left: string[], right: string[]): string[] {
    const out: string[] = [];
    let i = 0;
    let j = 0;
    while (i < left.length && j < right.length) {
      batchSortComparisons += 1;
      if (left[i] <= right[j]) {
        out.push(left[i]);
        i += 1;
      } else {
        out.push(right[j]);
        j += 1;
      }
    }
    while (i < left.length) {
      out.push(left[i]);
      i += 1;
    }
    while (j < right.length) {
      out.push(right[j]);
      j += 1;
    }
    return out;
  }

  function sortStrings(items: string[]): string[] {
    if (items.length <= 1) return items;
    const mid = Math.floor(items.length / 2);
    return mergeStrings(sortStrings(items.slice(0, mid)), sortStrings(items.slice(mid)));
  }

  const cleaned = rawPlates.map((p) => p.trim()).filter((p) => p.length > 0);
  const sortedBatch = sortStrings(cleaned);

  let totalLookupComparisons = 0;
  const results = sortedBatch.map((plate) => {
    const res = matchPlateInDistrictIndex(plate, partitionsByUid, totalIndexedCount);
    totalLookupComparisons += res.comparisons;
    return res;
  });

  return {
    results,
    batchSortComparisons,
    totalLookupComparisons,
    totalDurationMs: Number((performance.now() - start).toFixed(4)),
  };
}

/**
 * Runs an end-to-end validation suite over all active registered Karnataka vehicles,
 * clean unregistered Karnataka vehicles (including Tumakuru KA-06 & Tiptur KA-44),
 * and out-of-state vehicles to verify 3-stage matching accuracy.
 */
export function runTrainingBenchmark(
  vehicles: VehicleRecord[],
  partitionsByUid: Map<string, DistrictPartition>,
  totalIndexedCount: number
): TrainingBenchmarkReport {
  const start = performance.now();
  const activeVehicles = vehicles.filter((v) => v.status !== 'CLOSED');

  const cleanProbes = [
    'KA-06-AA-9999', // Tumakuru clean
    'KA-44-B-8888',  // Tiptur (Tumakuru District) clean
    'KA-51-N-9042',  // BTPL clean
    'KA-09-K-1001',  // Mysuru clean
    'KA-19-Z-4444',  // Mangaluru clean
    'KA-64-C-2200',  // Madhugiri (Tumakuru District) clean
  ].filter(
    (p) => !activeVehicles.some((v) => v.plateNormalized === p.replace(/[^A-Z0-9]/g, ''))
  );

  const outOfStateProbes = ['MH-12-RS-9876', 'TN-09-AB-1234', 'AP-39-KL-5501'];

  let crimeMatchesPassed = 0;
  let cleanPlatesPassed = 0;
  let outOfStatePassed = 0;
  let totalComparisons = 0;
  const sampleResults: MatchResult[] = [];

  for (const veh of activeVehicles) {
    const res = matchPlateInDistrictIndex(veh.plateFormatted, partitionsByUid, totalIndexedCount);
    totalComparisons += res.comparisons;
    if (res.verdict === 'SEIZE_VEHICLE' && res.matchedRecord?.plateNormalized === veh.plateNormalized) {
      crimeMatchesPassed += 1;
    }
    if (sampleResults.length < 12) sampleResults.push(res);
  }

  for (const cleanPlate of cleanProbes) {
    const res = matchPlateInDistrictIndex(cleanPlate, partitionsByUid, totalIndexedCount);
    totalComparisons += res.comparisons;
    if (res.verdict === 'NO_COMPLAINT_REGISTERED') {
      cleanPlatesPassed += 1;
    }
    sampleResults.push(res);
  }

  for (const extPlate of outOfStateProbes) {
    const res = matchPlateInDistrictIndex(extPlate, partitionsByUid, totalIndexedCount);
    totalComparisons += res.comparisons;
    if (res.verdict === 'OUT_OF_JURISDICTION') {
      outOfStatePassed += 1;
    }
    sampleResults.push(res);
  }

  const totalTested = activeVehicles.length + cleanProbes.length + outOfStateProbes.length;
  const totalPassed = crimeMatchesPassed + cleanPlatesPassed + outOfStatePassed;

  return {
    totalTested,
    crimeMatchesExpected: activeVehicles.length,
    crimeMatchesPassed,
    cleanPlatesExpected: cleanProbes.length,
    cleanPlatesPassed,
    outOfStateExpected: outOfStateProbes.length,
    outOfStatePassed,
    accuracyPercent: totalTested > 0 ? Number(((totalPassed / totalTested) * 100).toFixed(1)) : 100,
    totalComparisons,
    totalDurationMs: Number((performance.now() - start).toFixed(4)),
    sampleResults,
  };
}
