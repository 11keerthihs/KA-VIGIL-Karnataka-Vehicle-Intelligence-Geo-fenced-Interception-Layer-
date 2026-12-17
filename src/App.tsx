import React, { useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Binary,
  Database,
  LogIn,
  LogOut,
  Plus,
  Radio,
  ScanLine,
  Shield,
  ShieldAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import {
  parseKarnatakaPlate,
  SEED_KARNATAKA_VEHICLES,
  TOLL_GATES,
  type TollGateNode,
} from './lib/karnatakaRto';
import {
  batchMatchPlates,
  buildDistrictPartitions,
  matchPlateInDistrictIndex,
  type CameraSource,
  type CaseType,
  type HqAlertRecord,
  type MatchResult,
  type ScanLogRecord,
  type SeizureStatus,
  type VehicleRecord,
  type VehicleStatus,
} from './lib/anprMatcher';
import { AnprScannerView, type VisionAnprOutput } from './components/AnprScannerView';
import { HqAlertsView } from './components/HqAlertsView';
import { DistrictIndexView } from './components/DistrictIndexView';
import { VehicleRegistryView } from './components/VehicleRegistryView';
import {
  AuthorityAccessView,
  type AppRole,
  type UserRoleProfile,
} from './components/AuthorityAccessView';
import { ErrorBoundary } from './components/ErrorBoundary';

type ActiveTab = 'scanner' | 'alerts' | 'index' | 'registry' | 'authority';

const TAB_TO_PATH: Record<ActiveTab, string> = {
  scanner: '/',
  alerts: '/alerts',
  index: '/rto-index',
  registry: '/registry',
  authority: '/authority',
};

function getInitialTabFromUrl(): ActiveTab {
  const path = window.location.pathname.toLowerCase();
  if (path === '/alerts') return 'alerts';
  if (path === '/rto-index') return 'index';
  if (path === '/registry') return 'registry';
  if (path === '/authority') return 'authority';
  return 'scanner';
}

function makeUid(prefix: string): string {
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  const ts = Date.now().toString().slice(-6);
  return `${prefix}-${ts}-${rand}`;
}

function buildInitialSandboxVehicles(): VehicleRecord[] {
  const now = Date.now();
  return SEED_KARNATAKA_VEHICLES.map((item, index) => {
    const parsed = parseKarnatakaPlate(item.plate);
    const numPart = parsed.districtCode.replace('KA-', '');
    const seq = String(index + 1).padStart(4, '0');
    return {
      id: `sandbox-veh-${seq}`,
      recordUid: `KA${numPart}-CR-2026-${seq}`,
      plateNormalized: parsed.normalized,
      plateFormatted: parsed.formatted,
      districtCode: parsed.districtCode,
      districtUid: parsed.districtUid,
      districtName: parsed.districtName,
      caseType: item.caseType,
      firNumber: item.firNumber,
      offenseSummary: item.offenseSummary,
      vehicleModel: item.vehicleModel,
      vehicleColor: item.vehicleColor,
      policeStation: item.policeStation,
      severity: item.severity,
      status: 'ACTIVE',
      ownerId: 'sandbox-local',
      createdAtMs: now - (10 - index) * 3600_000,
      updatedAtMs: now - (10 - index) * 3600_000,
    };
  });
}

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function playSeizureChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [880, 1174.66].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.08, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.26);
    });
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

function AppContent() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [cloudRole, setCloudRole] = useState<AppRole>('CITIZEN');
  const [roleReady, setRoleReady] = useState(false);
  const [sandboxRole, setSandboxRole] = useState<AppRole>('HQ_ADMIN');
  const [managedUsers, setManagedUsers] = useState<UserRoleProfile[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>(getInitialTabFromUrl);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [selectedTollGate, setSelectedTollGate] = useState<TollGateNode>(TOLL_GATES[0]);
  const [showRegisterForm, setShowRegisterForm] = useState(false);

  const [sandboxVehicles, setSandboxVehicles] = useState<VehicleRecord[]>(() =>
    buildInitialSandboxVehicles()
  );
  const [sandboxAlerts, setSandboxAlerts] = useState<HqAlertRecord[]>([]);
  const [sandboxLogs, setSandboxLogs] = useState<ScanLogRecord[]>([]);

  const [cloudVehicles, setCloudVehicles] = useState<VehicleRecord[]>([]);
  const [cloudAlerts, setCloudAlerts] = useState<HqAlertRecord[]>([]);
  const [cloudLogs, setCloudLogs] = useState<ScanLogRecord[]>([]);
  const [isSeeding, setIsSeeding] = useState(false);

  const [latestMatch, setLatestMatch] = useState<MatchResult | null>(null);
  const [latestVision, setLatestVision] = useState<VisionAnprOutput | null>(null);
  const [batchResults, setBatchResults] = useState<{
    results: MatchResult[];
    batchSortComparisons: number;
    totalLookupComparisons: number;
    totalDurationMs: number;
  } | null>(null);
  const [indexRebuildTick, setIndexRebuildTick] = useState(0);

  const isCloudMode = Boolean(authReady && user && user.emailVerified);
  const currentRole: AppRole = isCloudMode ? cloudRole : sandboxRole;
  const isPoliceOrHq = currentRole === 'TOLL_POLICE' || currentRole === 'HQ_ADMIN';

  const vehicles = useMemo(() => {
    if (isCloudMode) return cloudVehicles;
    if (currentRole === 'CITIZEN') {
      return sandboxVehicles.filter((v) => v.ownerId === 'sandbox-citizen' || v.caseType === 'MISSING');
    }
    return sandboxVehicles;
  }, [isCloudMode, cloudVehicles, currentRole, sandboxVehicles]);

  const hqAlerts = isCloudMode ? cloudAlerts : sandboxAlerts;
  const scanLogs = isCloudMode ? cloudLogs : sandboxLogs;

  function navigateTab(tab: ActiveTab) {
    setActiveTab(tab);
    const nextPath = TAB_TO_PATH[tab];
    if (window.location.pathname !== nextPath) {
      window.history.replaceState(null, '', nextPath);
    }
  }

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setCloudRole('CITIZEN');
        setRoleReady(true);
      } else {
        setRoleReady(false);
      }
    });
    return unsub;
  }, []);

  // Load or initialize the user's verified role profile in Firestore
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;
    const uid = user.uid;
    const isBootstrappedHq = user.email === 'hskeerthi11@gmail.com';
    const roleRef = doc(db, 'user_roles', uid);

    let cancelled = false;

    async function resolveRole() {
      try {
        const snap = await getDoc(roleRef);
        if (cancelled) return;
        if (snap.exists()) {
          const data = snap.data();
          const storedRole = (data.role as AppRole) || 'CITIZEN';
          setCloudRole(isBootstrappedHq ? 'HQ_ADMIN' : storedRole);
        } else {
          const initialRole: AppRole = isBootstrappedHq ? 'HQ_ADMIN' : 'CITIZEN';
          await setDoc(roleRef, {
            uid,
            email: user?.email || 'officer@karnataka.gov.in',
            displayName: user?.displayName || user?.email || 'Verified User',
            role: initialRole,
            badgeNumber: isBootstrappedHq ? 'KA-HQ-001' : '',
            assignedTollGate: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (!cancelled) setCloudRole(initialRole);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `user_roles/${uid}`);
      } finally {
        if (!cancelled) setRoleReady(true);
      }
    }

    void resolveRole();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Redirect Citizens away from Police-only HQ Alerts tab
  useEffect(() => {
    if (!isPoliceOrHq && activeTab === 'alerts') {
      navigateTab('scanner');
    }
  }, [isPoliceOrHq, activeTab]);

  // Subscribe to Firestore collections strictly scoped by verified Role
  useEffect(() => {
    if (!authReady || !roleReady || !user || !user.emailVerified) {
      setCloudVehicles([]);
      setCloudAlerts([]);
      setCloudLogs([]);
      setManagedUsers([]);
      return;
    }

    const uid = user.uid;
    const policeAccess = cloudRole === 'TOLL_POLICE' || cloudRole === 'HQ_ADMIN';

    const vehiclesQuery = policeAccess
      ? query(collection(db, 'vehicles'), limit(100))
      : query(collection(db, 'vehicles'), where('ownerId', '==', uid), limit(100));

    const unsubVehicles = onSnapshot(
      vehiclesQuery,
      (snap) => {
        const rows: VehicleRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            recordUid: String(data.recordUid || ''),
            plateNormalized: String(data.plateNormalized || ''),
            plateFormatted: String(data.plateFormatted || ''),
            districtCode: String(data.districtCode || ''),
            districtUid: String(data.districtUid || ''),
            districtName: String(data.districtName || ''),
            caseType: (data.caseType as CaseType) || 'MISSING',
            firNumber: String(data.firNumber || ''),
            offenseSummary: String(data.offenseSummary || ''),
            vehicleModel: String(data.vehicleModel || ''),
            vehicleColor: String(data.vehicleColor || ''),
            policeStation: String(data.policeStation || ''),
            severity: (data.severity as 'CRITICAL' | 'HIGH') || 'HIGH',
            status: (data.status as VehicleStatus) || 'ACTIVE',
            ownerId: String(data.ownerId || ''),
            createdAtMs: timestampToMs(data.createdAt),
            updatedAtMs: timestampToMs(data.updatedAt),
          };
        });
        rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setCloudVehicles(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'vehicles')
    );

    let unsubAlerts: (() => void) | undefined;
    if (policeAccess) {
      const alertsQuery = query(
        collection(db, 'hq_alerts'),
        where('seizureStatus', 'in', ['DISPATCHED', 'INTERCEPTED', 'SEIZED']),
        limit(100)
      );
      unsubAlerts = onSnapshot(
        alertsQuery,
        (snap) => {
          const rows: HqAlertRecord[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              alertUid: String(data.alertUid || ''),
              vehicleRecordUid: String(data.vehicleRecordUid || ''),
              plateFormatted: String(data.plateFormatted || ''),
              plateNormalized: String(data.plateNormalized || ''),
              districtCode: String(data.districtCode || ''),
              districtUid: String(data.districtUid || ''),
              tollGateId: String(data.tollGateId || ''),
              tollGateName: String(data.tollGateName || ''),
              cameraSource: (data.cameraSource as CameraSource) || 'TOLL_GANTRY_CCTV',
              caseType: (data.caseType as CaseType) || 'MISSING',
              firNumber: String(data.firNumber || ''),
              confidence: Number(data.confidence || 0),
              seizureStatus: (data.seizureStatus as SeizureStatus) || 'DISPATCHED',
              officerNotes: String(data.officerNotes || ''),
              ownerId: String(data.ownerId || ''),
              createdAtMs: timestampToMs(data.createdAt),
              updatedAtMs: timestampToMs(data.updatedAt),
            };
          });
          rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
          setCloudAlerts(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'hq_alerts')
      );
    } else {
      setCloudAlerts([]);
    }

    const logsQuery =
      cloudRole === 'HQ_ADMIN'
        ? query(collection(db, 'scan_logs'), limit(100))
        : query(collection(db, 'scan_logs'), where('ownerId', '==', uid), limit(100));

    const unsubLogs = onSnapshot(
      logsQuery,
      (snap) => {
        const rows: ScanLogRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            scanUid: String(data.scanUid || ''),
            plateFormatted: String(data.plateFormatted || ''),
            plateNormalized: String(data.plateNormalized || ''),
            districtCode: String(data.districtCode || ''),
            districtUid: String(data.districtUid || ''),
            tollGateName: String(data.tollGateName || ''),
            sourceType: (data.sourceType as CameraSource) || 'TOLL_GANTRY_CCTV',
            verdict:
              (data.verdict as ScanLogRecord['verdict']) || 'NO_COMPLAINT_REGISTERED',
            matchedRecordUid: String(data.matchedRecordUid || ''),
            comparisons: Number(data.comparisons || 0),
            durationMs: Number(data.durationMs || 0),
            confidence: Number(data.confidence || 0),
            ownerId: String(data.ownerId || ''),
            createdAtMs: timestampToMs(data.createdAt),
          };
        });
        rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setCloudLogs(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'scan_logs')
    );

    let unsubRoles: (() => void) | undefined;
    if (cloudRole === 'HQ_ADMIN') {
      const rolesQuery = query(collection(db, 'user_roles'), limit(50));
      unsubRoles = onSnapshot(
        rolesQuery,
        (snap) => {
          const rows: UserRoleProfile[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              uid: String(data.uid || d.id),
              email: String(data.email || ''),
              displayName: String(data.displayName || ''),
              role: (data.role as AppRole) || 'CITIZEN',
              badgeNumber: String(data.badgeNumber || ''),
              assignedTollGate: String(data.assignedTollGate || ''),
              updatedAtMs: timestampToMs(data.updatedAt),
            };
          });
          setManagedUsers(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'user_roles')
      );
    } else {
      setManagedUsers([]);
    }

    return () => {
      unsubVehicles();
      unsubAlerts?.();
      unsubLogs();
      unsubRoles?.();
    };
  }, [authReady, roleReady, user, cloudRole]);

  const indexState = useMemo(() => {
    void indexRebuildTick;
    return buildDistrictPartitions(vehicles);
  }, [vehicles, indexRebuildTick]);

  const activeVehicleCount = useMemo(
    () => vehicles.filter((v) => v.status !== 'CLOSED').length,
    [vehicles]
  );

  const openAlertsCount = useMemo(
    () => hqAlerts.filter((a) => a.seizureStatus !== 'SEIZED').length,
    [hqAlerts]
  );

  async function handleSignIn() {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Google sign-in failed.');
    }
  }

  async function handleSignOut() {
    await signOut(auth);
  }

  async function handleSeedSampleData() {
    if (!user || !user.emailVerified || !isPoliceOrHq) return;
    setIsSeeding(true);
    try {
      const batch = writeBatch(db);
      SEED_KARNATAKA_VEHICLES.slice(0, 10).forEach((item, index) => {
        const parsed = parseKarnatakaPlate(item.plate);
        const numPart = parsed.districtCode.replace('KA-', '');
        const seq = String(index + 1).padStart(4, '0');
        const docId = `veh_${parsed.normalized}_${seq}`;
        const ref = doc(db, 'vehicles', docId);
        batch.set(ref, {
          recordUid: `KA${numPart}-CR-2026-${seq}`,
          plateNormalized: parsed.normalized,
          plateFormatted: parsed.formatted,
          districtCode: parsed.districtCode,
          districtUid: parsed.districtUid,
          districtName: parsed.districtName,
          caseType: item.caseType,
          firNumber: item.firNumber,
          offenseSummary: item.offenseSummary,
          vehicleModel: item.vehicleModel,
          vehicleColor: item.vehicleColor,
          policeStation: item.policeStation,
          severity: item.severity,
          status: 'ACTIVE',
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'vehicles');
    } finally {
      setIsSeeding(false);
    }
  }

  async function persistMatchArtifacts(
    result: MatchResult,
    source: CameraSource,
    confidence: number
  ) {
    const scanDocId = `scan_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const scanUid = makeUid('SCN');

    if (isCloudMode && user) {
      try {
        await setDoc(doc(db, 'scan_logs', scanDocId), {
          scanUid,
          plateFormatted: result.parsed.formatted.slice(0, 20),
          plateNormalized: result.parsed.normalized.slice(0, 16) || 'UNKNOWN',
          districtCode: result.parsed.districtCode.slice(0, 12),
          districtUid: result.districtPartitionUid.slice(0, 20),
          tollGateName: selectedTollGate.name.slice(0, 80),
          sourceType: source,
          verdict: result.verdict,
          matchedRecordUid: result.matchedRecord?.recordUid || '',
          comparisons: result.comparisons,
          durationMs: result.durationMs,
          confidence,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `scan_logs/${scanDocId}`);
      }

      if (result.verdict === 'SEIZE_VEHICLE' && result.matchedRecord && isPoliceOrHq) {
        const alertDocId = `alt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const alertUid = makeUid('HQ');
        try {
          await setDoc(doc(db, 'hq_alerts', alertDocId), {
            alertUid,
            vehicleRecordUid: result.matchedRecord.recordUid,
            plateFormatted: result.matchedRecord.plateFormatted,
            plateNormalized: result.matchedRecord.plateNormalized,
            districtCode: result.matchedRecord.districtCode,
            districtUid: result.matchedRecord.districtUid,
            tollGateId: selectedTollGate.id,
            tollGateName: selectedTollGate.name,
            cameraSource: source,
            caseType: result.matchedRecord.caseType,
            firNumber: result.matchedRecord.firNumber,
            confidence,
            seizureStatus: 'DISPATCHED',
            officerNotes: `Automated toll interception triggered at ${selectedTollGate.cameraLabel}.`,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `hq_alerts/${alertDocId}`);
        }
      }
    } else {
      const now = Date.now();
      const newLog: ScanLogRecord = {
        id: scanDocId,
        scanUid,
        plateFormatted: result.parsed.formatted,
        plateNormalized: result.parsed.normalized,
        districtCode: result.parsed.districtCode,
        districtUid: result.districtPartitionUid,
        tollGateName: selectedTollGate.name,
        sourceType: source,
        verdict: result.verdict,
        matchedRecordUid: result.matchedRecord?.recordUid || '',
        comparisons: result.comparisons,
        durationMs: result.durationMs,
        confidence,
        ownerId: 'sandbox-local',
        createdAtMs: now,
      };
      setSandboxLogs((prev) => [newLog, ...prev]);

      if (result.verdict === 'SEIZE_VEHICLE' && result.matchedRecord && isPoliceOrHq) {
        const newAlert: HqAlertRecord = {
          id: `alt_${now}_${Math.random().toString(36).slice(2, 6)}`,
          alertUid: makeUid('HQ'),
          vehicleRecordUid: result.matchedRecord.recordUid,
          plateFormatted: result.matchedRecord.plateFormatted,
          plateNormalized: result.matchedRecord.plateNormalized,
          districtCode: result.matchedRecord.districtCode,
          districtUid: result.matchedRecord.districtUid,
          tollGateId: selectedTollGate.id,
          tollGateName: selectedTollGate.name,
          cameraSource: source,
          caseType: result.matchedRecord.caseType,
          firNumber: result.matchedRecord.firNumber,
          confidence,
          seizureStatus: 'DISPATCHED',
          officerNotes: `Automated toll interception triggered at ${selectedTollGate.cameraLabel}.`,
          ownerId: 'sandbox-local',
          createdAtMs: now,
          updatedAtMs: now,
        };
        setSandboxAlerts((prev) => [newAlert, ...prev]);
      }
    }
  }

  async function handleRunSingleMatch(
    plateInput: string,
    source: CameraSource,
    confidence: number,
    vision?: VisionAnprOutput | null
  ) {
    const result = matchPlateInDistrictIndex(
      plateInput,
      indexState.partitionsByUid,
      activeVehicleCount
    );
    setLatestMatch(result);
    setLatestVision(vision || null);
    if (result.verdict === 'SEIZE_VEHICLE' && soundEnabled && isPoliceOrHq) {
      playSeizureChime();
    }
    await persistMatchArtifacts(result, source, confidence);
  }

  async function handleRunBatchMatch(plates: string[], source: CameraSource) {
    const batchOut = batchMatchPlates(
      plates,
      indexState.partitionsByUid,
      activeVehicleCount
    );
    setBatchResults(batchOut);
    const hit = batchOut.results.find((r) => r.verdict === 'SEIZE_VEHICLE');
    if (hit) {
      setLatestMatch(hit);
      setLatestVision(null);
      if (soundEnabled && isPoliceOrHq) playSeizureChime();
    } else if (batchOut.results[0]) {
      setLatestMatch(batchOut.results[0]);
      setLatestVision(null);
    }

    for (const item of batchOut.results) {
      await persistMatchArtifacts(item, source, 100);
    }
  }

  async function handleRegisterVehicle(input: {
    plate: string;
    caseType: CaseType;
    firNumber: string;
    offenseSummary: string;
    vehicleModel: string;
    vehicleColor: string;
    policeStation: string;
    severity: 'CRITICAL' | 'HIGH';
  }) {
    const parsed = parseKarnatakaPlate(input.plate);
    if (!parsed.isKarnataka || !parsed.valid) {
      throw new Error(parsed.errorReason || 'Invalid Karnataka registration.');
    }

    const safeCaseType: CaseType = isPoliceOrHq ? input.caseType : 'MISSING';
    const numPart = parsed.districtCode.replace('KA-', '');
    const recordUid = makeUid(`KA${numPart}-CR`);
    const docId = `veh_${parsed.normalized}_${Date.now().toString().slice(-5)}`;

    if (isCloudMode && user) {
      try {
        await setDoc(doc(db, 'vehicles', docId), {
          recordUid,
          plateNormalized: parsed.normalized,
          plateFormatted: parsed.formatted,
          districtCode: parsed.districtCode,
          districtUid: parsed.districtUid,
          districtName: parsed.districtName,
          caseType: safeCaseType,
          firNumber: input.firNumber,
          offenseSummary: input.offenseSummary,
          vehicleModel: input.vehicleModel,
          vehicleColor: input.vehicleColor,
          policeStation: input.policeStation,
          severity: input.severity,
          status: 'ACTIVE',
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `vehicles/${docId}`);
      }
    } else {
      const now = Date.now();
      const created: VehicleRecord = {
        id: docId,
        recordUid,
        plateNormalized: parsed.normalized,
        plateFormatted: parsed.formatted,
        districtCode: parsed.districtCode,
        districtUid: parsed.districtUid,
        districtName: parsed.districtName,
        caseType: safeCaseType,
        firNumber: input.firNumber,
        offenseSummary: input.offenseSummary,
        vehicleModel: input.vehicleModel,
        vehicleColor: input.vehicleColor,
        policeStation: input.policeStation,
        severity: input.severity,
        status: 'ACTIVE',
        ownerId: currentRole === 'CITIZEN' ? 'sandbox-citizen' : 'sandbox-local',
        createdAtMs: now,
        updatedAtMs: now,
      };
      setSandboxVehicles((prev) => [created, ...prev]);
    }
  }

  async function handleUpdateVehicleStatus(vehicleId: string, nextStatus: VehicleStatus) {
    if (isCloudMode) {
      try {
        await updateDoc(doc(db, 'vehicles', vehicleId), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `vehicles/${vehicleId}`);
      }
    } else {
      setSandboxVehicles((prev) =>
        prev.map((v) =>
          v.id === vehicleId ? { ...v, status: nextStatus, updatedAtMs: Date.now() } : v
        )
      );
    }
  }

  async function handleDeleteVehicle(vehicleId: string) {
    if (isCloudMode) {
      try {
        await deleteDoc(doc(db, 'vehicles', vehicleId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `vehicles/${vehicleId}`);
      }
    } else {
      setSandboxVehicles((prev) => prev.filter((v) => v.id !== vehicleId));
    }
  }

  async function handleUpdateAlertStatus(
    alertId: string,
    nextStatus: SeizureStatus,
    notes: string
  ) {
    if (isCloudMode) {
      try {
        await updateDoc(doc(db, 'hq_alerts', alertId), {
          seizureStatus: nextStatus,
          officerNotes: notes.slice(0, 240),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `hq_alerts/${alertId}`);
      }
    } else {
      setSandboxAlerts((prev) =>
        prev.map((a) =>
          a.id === alertId
            ? {
                ...a,
                seizureStatus: nextStatus,
                officerNotes: notes.slice(0, 240),
                updatedAtMs: Date.now(),
              }
            : a
        )
      );
    }
  }

  async function handleAssignUserRole(
    targetUid: string,
    role: AppRole,
    badgeNumber: string,
    assignedTollGate: string
  ) {
    try {
      await updateDoc(doc(db, 'user_roles', targetUid), {
        role,
        badgeNumber: badgeNumber.slice(0, 32),
        assignedTollGate: assignedTollGate.slice(0, 80),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `user_roles/${targetUid}`);
    }
  }

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    {
      id: 'scanner',
      label: isPoliceOrHq ? 'Toll Scanner' : 'Plate Check',
      icon: <ScanLine className="w-4 h-4" />,
    },
    ...(isPoliceOrHq
      ? [{ id: 'alerts' as const, label: 'HQ Alerts', icon: <Radio className="w-4 h-4" /> }]
      : []),
    { id: 'index', label: 'RTO Index', icon: <Binary className="w-4 h-4" /> },
    {
      id: 'registry',
      label: isPoliceOrHq ? 'Crime Registry' : 'Missing Reports',
      icon: <Database className="w-4 h-4" />,
    },
    { id: 'authority', label: 'Authority', icon: <Shield className="w-4 h-4" /> },
  ];

  const activeTitle =
    activeTab === 'scanner'
      ? isPoliceOrHq
        ? 'Toll-Gate ANPR Scanner'
        : 'Vehicle Plate Verification'
      : activeTab === 'alerts'
      ? 'Police HQ Seizure Alerts'
      : activeTab === 'index'
      ? 'RTO & Alphabet Index'
      : activeTab === 'registry'
      ? isPoliceOrHq
        ? 'Crime & Missing Registry'
        : 'My Missing Vehicle Reports'
      : 'Authority & Role Access';

  const roleBadgeText =
    currentRole === 'HQ_ADMIN'
      ? 'Police HQ Admin'
      : currentRole === 'TOLL_POLICE'
      ? 'Toll Police Officer'
      : 'Citizen / Vehicle Owner';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-white border-r border-slate-200 shrink-0">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            KA-NETRA
          </span>
        </div>

        <nav className="p-3 space-y-1 flex-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.id === 'alerts' && openAlertsCount > 0 && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      active ? 'text-red-300' : 'text-red-600 font-semibold'
                    }`}
                  >
                    {openAlertsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3 text-xs text-slate-600">
          <div>
            <div className="font-semibold text-slate-900">{roleBadgeText}</div>
            <div className="text-slate-500 mt-0.5">
              Karnataka RTOs KA-01 to KA-71 · O(n log n) Index
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200">
            {isCloudMode && user ? (
              <div className="space-y-2">
                <div className="font-medium text-slate-900 truncate">
                  {user.displayName || user.email}
                </div>
                <div className="text-[11px] text-emerald-700">
                  Cloud Firestore Sync Active
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full py-1.5 px-3 text-xs font-medium bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors inline-flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="text-[11px] text-slate-500">
                  Local test registry active. Sign in to sync live Firestore HQ data.
                </div>
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="w-full py-2 px-3 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors inline-flex items-center justify-center gap-1.5"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign in with Google
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: 3 zones separated by gap-8 */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-8 shrink-0">
          <div className="text-base font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            {activeTitle}
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTab(item.id)}
                className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 ${
                  activeTab === item.id
                    ? 'text-slate-900 border-b-2 border-slate-900'
                    : 'hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                navigateTab('registry');
                setShowRegisterForm(true);
              }}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              {isPoliceOrHq ? 'Register Vehicle' : 'Report Missing'}
            </button>
          </div>
        </header>

        {/* Mobile Tab Switcher */}
        <div className="md:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-1 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                activeTab === item.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <main className="flex-1 p-5 lg:p-6 max-w-[1400px] w-full mx-auto space-y-6">
          {authError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              {authError}
            </div>
          )}

          {/* Urgent HQ Seizure Notification Strip for Police / HQ roles */}
          {isPoliceOrHq && openAlertsCount > 0 && activeTab !== 'alerts' && (
            <div className="p-3.5 bg-red-600 text-white rounded-xl flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm font-medium">
                <ShieldAlert className="w-5 h-5 shrink-0" />
                <span>
                  {openAlertsCount} active vehicle seizure alert
                  {openAlertsCount === 1 ? '' : 's'} dispatched to Police Headquarters
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigateTab('alerts')}
                className="px-3 py-1.5 text-xs font-semibold bg-white text-red-700 rounded-lg hover:bg-red-50 transition-colors whitespace-nowrap shrink-0"
              >
                Open HQ Dispatch
              </button>
            </div>
          )}

          {/* Cloud Auth / Role / Sound Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
              <span>
                Authority: <strong className="text-slate-900">{roleBadgeText}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Mode:{' '}
                <strong className="text-slate-900">
                  {isCloudMode ? 'Cloud Firestore Live Sync' : 'Local Enforcement Sandbox'}
                </strong>
              </span>
              {!isCloudMode && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={handleSignIn}
                    className="font-medium text-slate-900 underline underline-offset-2 hover:text-slate-700"
                  >
                    Sign in with Google
                  </button>
                </>
              )}
              {isCloudMode && isPoliceOrHq && vehicles.length === 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    disabled={isSeeding}
                    onClick={handleSeedSampleData}
                    className="font-medium text-slate-900 underline underline-offset-2 hover:text-slate-700 disabled:opacity-50"
                  >
                    {isSeeding
                      ? 'Seeding 10 Karnataka cases...'
                      : 'Load 10 Sample Karnataka Crime Cases'}
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigateTab('authority')}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Shield className="w-3.5 h-3.5" />
                Manage Authority
              </button>
              <button
                type="button"
                onClick={() => setSoundEnabled(!soundEnabled)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {soundEnabled ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5" />
                    Alert Tone On
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5" />
                    Alert Tone Muted
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 4-Column KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">
                {isPoliceOrHq ? 'Active Crime & Missing Plates' : 'My Missing Vehicle Reports'}
              </div>
              <div className="text-2xl font-semibold font-mono text-slate-900 mt-1 tabular-nums">
                {activeVehicleCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">Karnataka RTOs only</div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">RTO Partitions Indexed</div>
              <div className="text-2xl font-semibold font-mono text-slate-900 mt-1 tabular-nums">
                {indexState.partitionList.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Unique KA-DST-XX buckets
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">
                {isPoliceOrHq ? 'HQ Seizure Alerts' : 'Authority Level'}
              </div>
              <div
                className={`text-2xl font-semibold font-mono mt-1 tabular-nums ${
                  isPoliceOrHq && openAlertsCount > 0 ? 'text-red-600' : 'text-slate-900'
                }`}
              >
                {isPoliceOrHq ? openAlertsCount : 'CITIZEN'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {isPoliceOrHq
                  ? `${hqAlerts.length} total dispatched`
                  : 'Missing report scope'}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">O(n log n) Index Build</div>
              <div className="text-2xl font-semibold font-mono text-slate-900 mt-1 tabular-nums">
                {indexState.totalSortDurationMs} ms
              </div>
              <div className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                {indexState.totalSortComparisons} merge comparisons
              </div>
            </div>
          </div>

          {/* Active View */}
          {activeTab === 'scanner' && (
            <AnprScannerView
              selectedTollGate={selectedTollGate}
              onSelectTollGate={setSelectedTollGate}
              latestMatch={latestMatch}
              latestVision={latestVision}
              batchResults={batchResults}
              onRunSingleMatch={handleRunSingleMatch}
              onRunBatchMatch={handleRunBatchMatch}
            />
          )}

          {activeTab === 'alerts' && isPoliceOrHq && (
            <HqAlertsView
              alerts={hqAlerts}
              userRole={currentRole}
              onUpdateAlertStatus={handleUpdateAlertStatus}
            />
          )}

          {activeTab === 'index' && (
            <DistrictIndexView
              vehicles={vehicles}
              partitions={indexState.partitionList}
              partitionsByUid={indexState.partitionsByUid}
              districtGroups={indexState.districtGroups}
              totalSortComparisons={indexState.totalSortComparisons}
              totalSortDurationMs={indexState.totalSortDurationMs}
              totalIndexedCount={activeVehicleCount}
              onRebuildIndex={() => setIndexRebuildTick((n) => n + 1)}
              onQuickLookupPlate={(plate) => {
                navigateTab('scanner');
                void handleRunSingleMatch(plate, 'MANUAL_DISPATCH', 100, null);
              }}
            />
          )}

          {activeTab === 'registry' && (
            <VehicleRegistryView
              vehicles={vehicles}
              scanLogs={scanLogs}
              isAuthenticated={isCloudMode}
              userRole={currentRole}
              onRegisterVehicle={handleRegisterVehicle}
              onUpdateVehicleStatus={handleUpdateVehicleStatus}
              onDeleteVehicle={handleDeleteVehicle}
              onSeedSampleData={handleSeedSampleData}
              isSeeding={isSeeding}
              showRegisterForm={showRegisterForm}
              setShowRegisterForm={setShowRegisterForm}
            />
          )}

          {activeTab === 'authority' && (
            <AuthorityAccessView
              currentRole={currentRole}
              isCloudMode={isCloudMode}
              currentUserEmail={user?.email || null}
              currentUserUid={user?.uid || null}
              managedUsers={managedUsers}
              onSwitchSandboxRole={setSandboxRole}
              onAssignUserRole={handleAssignUserRole}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
