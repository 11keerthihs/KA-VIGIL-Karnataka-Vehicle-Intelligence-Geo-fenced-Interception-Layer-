import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileUp,
  Layers,
  Loader2,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Video,
  XCircle,
} from 'lucide-react';
import {
  CCTV_SAMPLE_FEEDS,
  TOLL_GATES,
  type CctvSampleFeed,
  type TollGateNode,
} from '../lib/karnatakaRto';
import {
  type CameraSource,
  type MatchResult,
} from '../lib/anprMatcher';
import { PlateBadge } from './PlateBadge';

export interface VisionAnprOutput {
  plateDetected: boolean;
  rawPlateText: string;
  normalizedPlate: string;
  isKarnataka: boolean;
  districtCode: string;
  vehicleType: string;
  vehicleColor: string;
  plateStyle: 'WHITE_PRIVATE' | 'YELLOW_COMMERCIAL' | 'GREEN_EV' | 'BLACK_RENTAL' | 'OTHER';
  confidence: number;
  visualNotes: string;
}

interface AnprScannerViewProps {
  selectedTollGate: TollGateNode;
  onSelectTollGate: (gate: TollGateNode) => void;
  latestMatch: MatchResult | null;
  latestVision: VisionAnprOutput | null;
  batchResults: {
    results: MatchResult[];
    batchSortComparisons: number;
    totalLookupComparisons: number;
    totalDurationMs: number;
  } | null;
  onRunSingleMatch: (
    plateInput: string,
    source: CameraSource,
    confidence: number,
    vision?: VisionAnprOutput | null
  ) => Promise<void>;
  onRunBatchMatch: (plates: string[], source: CameraSource) => Promise<void>;
}

type CaptureTab = 'cctv' | 'upload' | 'camera' | 'batch';

export const AnprScannerView: React.FC<AnprScannerViewProps> = ({
  selectedTollGate,
  onSelectTollGate,
  latestMatch,
  latestVision,
  batchResults,
  onRunSingleMatch,
  onRunBatchMatch,
}) => {
  const [activeTab, setActiveTab] = useState<CaptureTab>('cctv');
  const [manualPlate, setManualPlate] = useState('KA-06-M-9210');
  const [batchInput, setBatchInput] = useState(
    'KA-01-MJ-4821\nKA-06-M-9210\nKA-44-M-4402\nKA-51-N-9042\nTN-09-AB-1234\nKA-09-Z-7734\nKA-19-AB-3309'
  );
  const [analyzingFeedId, setAnalyzingFeedId] = useState<string | null>(null);
  const [isAnalyzingImage, setIsAnalyzingImage] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [anprError, setAnprError] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  async function callVisionAnpr(
    imageBase64: string,
    mimeType: string,
    tollGate: TollGateNode,
    source: CameraSource
  ) {
    setAnprError(null);
    const response = await fetch('/api/anpr/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64,
        mimeType,
        tollGateName: tollGate.name,
      }),
    });

    const data = await response.json();
    if (!response.ok || data.error) {
      throw new Error(data.error || 'ANPR image recognition request failed.');
    }

    const vision: VisionAnprOutput = data.result;
    if (!vision.plateDetected || !vision.normalizedPlate) {
      setAnprError('No readable number plate detected in this frame. Try a clearer angle.');
      return;
    }

    await onRunSingleMatch(
      vision.normalizedPlate,
      source,
      Math.round(vision.confidence || 92),
      vision
    );
  }

  async function handleAnalyzeSampleFeed(feed: CctvSampleFeed) {
    setAnalyzingFeedId(feed.id);
    setAnprError(null);
    const gate = TOLL_GATES.find((g) => g.id === feed.tollGateId) || selectedTollGate;
    onSelectTollGate(gate);

    try {
      const imgResponse = await fetch(feed.imageUrl);
      if (!imgResponse.ok) {
        throw new Error('Could not load toll CCTV frame asset.');
      }
      const blob = await imgResponse.blob();
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read image bytes.'));
        reader.readAsDataURL(blob);
      });
      await callVisionAnpr(base64, blob.type || 'image/jpeg', gate, 'TOLL_GANTRY_CCTV');
    } catch (error) {
      setAnprError(error instanceof Error ? error.message : 'ANPR scan failed.');
    } finally {
      setAnalyzingFeedId(null);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnprError(null);
    setIsAnalyzingImage(true);

    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read uploaded image.'));
        reader.readAsDataURL(file);
      });
      setPreviewUrl(base64);
      await callVisionAnpr(base64, file.type || 'image/jpeg', selectedTollGate, 'CAMERA_UPLOAD');
    } catch (error) {
      setAnprError(error instanceof Error ? error.message : 'Failed to analyze uploaded image.');
    } finally {
      setIsAnalyzingImage(false);
    }
  }

  async function startLiveCamera() {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch (error) {
      setCameraError(
        error instanceof Error
          ? `Camera access unavailable: ${error.message}`
          : 'Camera permission denied or unavailable.'
      );
    }
  }

  function stopLiveCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  async function captureCameraFrame() {
    if (!videoRef.current) return;
    setIsAnalyzingImage(true);
    setAnprError(null);
    try {
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas context unavailable.');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      setPreviewUrl(dataUrl);
      await callVisionAnpr(dataUrl, 'image/jpeg', selectedTollGate, 'AI_CCTV_FEED');
    } catch (error) {
      setAnprError(error instanceof Error ? error.message : 'Camera frame ANPR failed.');
    } finally {
      setIsAnalyzingImage(false);
    }
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!manualPlate.trim()) return;
    setAnprError(null);
    await onRunSingleMatch(manualPlate.trim(), 'MANUAL_DISPATCH', 100, null);
  }

  async function handleBatchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const lines = batchInput
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (lines.length === 0) return;
    setAnprError(null);
    await onRunBatchMatch(lines, 'TOLL_GANTRY_CCTV');
  }

  return (
    <div className="space-y-6">
      {/* Toll Gate Selection & Quick Plate Input Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="flex-1 min-w-0 space-y-1.5">
          <label
            htmlFor="toll-gate-select"
            className="block text-xs font-medium text-slate-600"
          >
            Active Toll Plaza / AI CCTV Gantry Node
          </label>
          <select
            id="toll-gate-select"
            value={selectedTollGate.id}
            onChange={(e) => {
              const found = TOLL_GATES.find((g) => g.id === e.target.value);
              if (found) onSelectTollGate(found);
            }}
            className="w-full lg:max-w-md h-10 px-3 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
          >
            {TOLL_GATES.map((gate) => (
              <option key={gate.id} value={gate.id}>
                {gate.name} — {gate.cameraLabel}
              </option>
            ))}
          </select>
          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
            <span>{selectedTollGate.highway}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{selectedTollGate.id}</span>
            <span aria-hidden="true">·</span>
            <span>Jurisdiction: Karnataka (KA-01 to KA-71)</span>
          </div>
        </div>

        <form onSubmit={handleManualSubmit} className="flex items-end gap-2.5 shrink-0">
          <div>
            <label
              htmlFor="quick-plate-input"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Instant Plate Lookup
            </label>
            <input
              id="quick-plate-input"
              type="text"
              value={manualPlate}
              onChange={(e) => setManualPlate(e.target.value.toUpperCase())}
              placeholder="KA-01-MJ-4821"
              className="w-48 h-10 px-3 font-mono text-sm font-semibold uppercase text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
          <button
            type="submit"
            className="h-10 px-4 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <ScanLine className="w-4 h-4" />
            Scan Plate
          </button>
        </form>
      </div>

      {/* Main Split: Capture Source (Left 7 cols) + Real-Time Verdict & O(log n) Trace (Right 5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Toll-Gate ANPR Capture Channels
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Extract plates from toll CCTV frames, uploaded images, live cameras, or batch lane streams
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('cctv');
                  stopLiveCamera();
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'cctv'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Toll CCTV Feeds
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('upload');
                  stopLiveCamera();
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'upload'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Upload Photo
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('camera')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'camera'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Live Camera
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('batch');
                  stopLiveCamera();
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'batch'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Batch Stream
              </button>
            </div>
          </div>

          {anprError && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2.5 text-sm text-red-800">
              <XCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
              <span>{anprError}</span>
            </div>
          )}

          {activeTab === 'cctv' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {CCTV_SAMPLE_FEEDS.map((feed) => {
                const isBusy = analyzingFeedId === feed.id;
                const imgFailed = failedImages[feed.id];
                return (
                  <div
                    key={feed.id}
                    className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50 flex flex-col"
                  >
                    <div className="relative aspect-video bg-slate-900 overflow-hidden">
                      {!imgFailed ? (
                        <img
                          src={feed.imageUrl}
                          alt={feed.title}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [feed.id]: true }))
                          }
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-slate-800 text-slate-300 p-4 text-center">
                          <Video className="w-6 h-6 mb-2 text-slate-400" />
                          <span className="text-xs font-medium">{feed.title}</span>
                          <span className="text-[11px] font-mono text-slate-400 mt-1">
                            {feed.expectedPlate}
                          </span>
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3 pt-8">
                        <div className="text-xs font-semibold text-white">{feed.title}</div>
                        <div className="text-[11px] text-slate-200 mt-0.5">
                          {feed.tollGateName}
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 flex items-center justify-between gap-3 bg-white">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-700 truncate">
                          {feed.caption}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                          Ref: {feed.expectedPlate}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={analyzingFeedId !== null}
                        onClick={() => handleAnalyzeSampleFeed(feed)}
                        className="px-3 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        {isBusy ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Scanning
                          </>
                        ) : (
                          <>
                            <ScanLine className="w-3.5 h-3.5" />
                            Analyze Frame
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'upload' && (
            <div className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />
              <div className="border border-dashed border-slate-300 rounded-xl p-8 text-center bg-slate-50 space-y-3">
                <FileUp className="w-8 h-8 text-slate-500 mx-auto" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Upload Toll-Gate or Vehicle Image
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Supports JPG, PNG, or WebP. ANPR vision reads the plate and matches against Karnataka districts.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isAnalyzingImage}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors inline-flex items-center gap-2"
                >
                  {isAnalyzingImage ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Analyzing Vehicle Plate...
                    </>
                  ) : (
                    <>
                      <FileUp className="w-4 h-4" />
                      Select Vehicle Image
                    </>
                  )}
                </button>
              </div>

              {previewUrl && (
                <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-950 aspect-video">
                  <img
                    src={previewUrl}
                    alt="Uploaded vehicle capture"
                    className="w-full h-full object-contain"
                  />
                </div>
              )}
            </div>
          )}

          {activeTab === 'camera' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-600">
                  Stream from local webcam or mounted toll-booth USB camera for live ANPR capture.
                </div>
                <div className="flex items-center gap-2">
                  {!cameraActive ? (
                    <button
                      type="button"
                      onClick={startLiveCamera}
                      className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Start Camera
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={isAnalyzingImage}
                        onClick={captureCameraFrame}
                        className="px-4 py-2 text-xs font-medium bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                      >
                        {isAnalyzingImage ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Analyzing Frame
                          </>
                        ) : (
                          <>
                            <ScanLine className="w-3.5 h-3.5" />
                            Capture & Scan
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={stopLiveCamera}
                        className="px-3 py-2 text-xs font-medium bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
                      >
                        Stop Camera
                      </button>
                    </>
                  )}
                </div>
              </div>

              {cameraError && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                  {cameraError}
                </div>
              )}

              <div className="aspect-video bg-slate-900 rounded-lg overflow-hidden border border-slate-200 flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                />
                {!cameraActive && (
                  <div className="text-center p-6 text-slate-400 space-y-2">
                    <Camera className="w-8 h-8 mx-auto text-slate-500" />
                    <p className="text-sm font-medium text-slate-300">Camera Standby</p>
                    <p className="text-xs text-slate-400">
                      Click Start Camera to activate live toll-gate optical capture
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'batch' && (
            <form onSubmit={handleBatchSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="batch-stream-input"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Batch Toll-Lane Plate Stream (one plate per line, matched in O((n + m) log n))
                </label>
                <textarea
                  id="batch-stream-input"
                  rows={5}
                  value={batchInput}
                  onChange={(e) => setBatchInput(e.target.value.toUpperCase())}
                  className="w-full p-3 font-mono text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500">
                  Batch frames are Merge-Sorted in O(m log m) and Binary-Searched per district partition.
                </span>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Run Batch Match
                </button>
              </div>

              {batchResults && (
                <div className="border-t border-slate-200 pt-4 space-y-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 font-mono">
                    <span>Stream Count: {batchResults.results.length}</span>
                    <span aria-hidden="true">·</span>
                    <span>Merge Sort Comparisons: {batchResults.batchSortComparisons}</span>
                    <span aria-hidden="true">·</span>
                    <span>Binary Search Comparisons: {batchResults.totalLookupComparisons}</span>
                    <span aria-hidden="true">·</span>
                    <span>Elapsed: {batchResults.totalDurationMs} ms</span>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                          <th className="py-2.5 px-3">Plate</th>
                          <th className="py-2.5 px-3">District UID</th>
                          <th className="py-2.5 px-3">Verdict</th>
                          <th className="py-2.5 px-3 text-right">Probes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-xs">
                        {batchResults.results.map((item, idx) => (
                          <tr key={`${item.parsed.normalized}-${idx}`} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">
                              {item.parsed.formatted}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-600">
                              {item.districtPartitionUid}
                            </td>
                            <td className="py-2.5 px-3 font-medium">
                              {item.verdict === 'SEIZE_VEHICLE' && (
                                <span className="text-red-700 inline-flex items-center gap-1.5">
                                  <ShieldAlert className="w-3.5 h-3.5" />
                                  SEIZE VEHICLE ({item.matchedRecord?.recordUid})
                                </span>
                              )}
                              {item.verdict === 'NO_COMPLAINT_REGISTERED' && (
                                <span className="text-emerald-700 inline-flex items-center gap-1.5">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  No Complaint Registered
                                </span>
                              )}
                              {item.verdict === 'OUT_OF_JURISDICTION' && (
                                <span className="text-amber-700 inline-flex items-center gap-1.5">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Non-Karnataka Plate
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-600 tabular-nums">
                              {item.comparisons}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </form>
          )}
        </div>

        {/* Right Panel: Active ANPR Match Verdict & O(log n) Binary Search Probe Trace */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="border-b border-slate-200 pb-4">
            <h2 className="text-base font-semibold text-slate-900">
              ANPR Recognition & Match Verdict
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              District-partitioned O(n log n) lookup result and HQ dispatch status
            </p>
          </div>

          {!latestMatch ? (
            <div className="py-12 text-center space-y-2.5">
              <ScanLine className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-medium text-slate-800">
                Awaiting Toll-Gate Frame or Plate Scan
              </p>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Select any Toll CCTV feed on the left or enter a Karnataka registration plate above to run verification.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Verdict Banner */}
              {latestMatch.verdict === 'SEIZE_VEHICLE' && (
                <div className="p-4 bg-red-50 border border-red-300 rounded-xl space-y-3">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-red-900">
                        SEIZE THE VEHICLE — IMMEDIATE HQ ALERT SENT
                      </div>
                      <p className="text-xs text-red-800 mt-1">
                        {latestMatch.subheadline}
                      </p>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-red-200 flex flex-wrap items-center justify-between gap-2">
                    <PlateBadge
                      plate={latestMatch.parsed.formatted}
                      plateStyle={latestVision?.plateStyle || 'WHITE_PRIVATE'}
                    />
                    <span className="text-xs font-mono font-semibold text-red-900">
                      GATE ACTION: LOCK BOOM BARRIER
                    </span>
                  </div>
                </div>
              )}

              {latestMatch.verdict === 'NO_COMPLAINT_REGISTERED' && (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-3">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-emerald-950">
                        NO COMPLAINT REGISTERED
                      </div>
                      <p className="text-xs text-emerald-800 mt-1">
                        {latestMatch.subheadline}
                      </p>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-emerald-200 flex flex-wrap items-center justify-between gap-2">
                    <PlateBadge
                      plate={latestMatch.parsed.formatted}
                      plateStyle={latestVision?.plateStyle || 'WHITE_PRIVATE'}
                    />
                    <span className="text-xs font-mono font-semibold text-emerald-900">
                      GATE ACTION: CLEAR FOR PASSAGE
                    </span>
                  </div>
                </div>
              )}

              {latestMatch.verdict === 'OUT_OF_JURISDICTION' && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-3">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-amber-950">
                        {latestMatch.headline}
                      </div>
                      <p className="text-xs text-amber-800 mt-1">
                        {latestMatch.subheadline}
                      </p>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-amber-200">
                    <PlateBadge plate={latestMatch.parsed.formatted} />
                  </div>
                </div>
              )}

              {/* Matched Crime / Missing Record Dossier */}
              {latestMatch.matchedRecord && (
                <div className="border border-slate-200 rounded-lg p-4 space-y-2.5 bg-slate-50">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900">
                      {latestMatch.matchedRecord.caseType === 'CRIME_ESCAPED'
                        ? 'Crime-Involved / Escaped Vehicle'
                        : 'Missing / Stolen Vehicle'}
                    </span>
                    <span className="font-mono text-slate-700">
                      {latestMatch.matchedRecord.recordUid}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {latestMatch.matchedRecord.offenseSummary}
                  </p>
                  <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 border-t border-slate-200">
                    <span className="font-mono font-medium text-slate-800">
                      {latestMatch.matchedRecord.firNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{latestMatch.matchedRecord.vehicleModel} ({latestMatch.matchedRecord.vehicleColor})</span>
                    <span aria-hidden="true">·</span>
                    <span>{latestMatch.matchedRecord.policeStation}</span>
                  </div>
                </div>
              )}

              {/* Gemini Vision Extraction Telemetry (when scanned from image) */}
              {latestVision && (
                <div className="border border-slate-200 rounded-lg p-3.5 space-y-1.5 text-xs">
                  <div className="font-semibold text-slate-900">
                    ANPR Optical Extraction
                  </div>
                  <div className="text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span>Raw Read: <strong className="font-mono text-slate-900">{latestVision.rawPlateText}</strong></span>
                    <span aria-hidden="true">·</span>
                    <span>Vehicle: {latestVision.vehicleColor} {latestVision.vehicleType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">Confidence: {Math.round(latestVision.confidence)}%</span>
                  </div>
                  <p className="text-slate-500">{latestVision.visualNotes}</p>
                </div>
              )}

              {/* 3-Stage District -> RTO -> Alphabet -> Complete Number Trace */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">
                    3-Stage Segregation & Binary Search Trace
                  </span>
                  <span className="font-mono text-slate-600">
                    {latestMatch.alphaBucketUid}
                  </span>
                </div>

                <div className="border border-slate-200 rounded-lg p-3 bg-slate-50 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-500">1. RTO Partition</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {latestMatch.parsed.districtCode} ({latestMatch.districtPartitionUid}) · {latestMatch.parsed.districtName}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2">
                    <span className="text-slate-500">2. Alphabet Bucket</span>
                    <span className="font-mono font-semibold text-slate-900">
                      Letter &apos;{latestMatch.alphaLetter}&apos; (Series {latestMatch.parsed.series || '-'}) · {latestMatch.alphaBucketSize} record(s)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2">
                    <span className="text-slate-500">3. Complete Plate Search</span>
                    <span className="font-medium text-slate-900">
                      {latestMatch.parsed.formatted} ({latestMatch.parsed.parentDistrictName})
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs border border-slate-200 rounded-lg p-3 bg-slate-50">
                  <div>
                    <div className="text-slate-500">Alpha Bucket Size</div>
                    <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                      {latestMatch.alphaBucketSize} of {latestMatch.partitionSize}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Comparisons</div>
                    <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                      {latestMatch.comparisons} / {latestMatch.maxLogNSteps} max
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Lookup Time</div>
                    <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                      {latestMatch.durationMs} ms
                    </div>
                  </div>
                </div>

                {latestMatch.probes.length > 0 && (
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-left border-collapse text-[11px] font-mono">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <th className="py-1.5 px-2.5">Step</th>
                          <th className="py-1.5 px-2.5">Range</th>
                          <th className="py-1.5 px-2.5">Mid Plate</th>
                          <th className="py-1.5 px-2.5 text-right">Branch</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {latestMatch.probes.map((probe) => (
                          <tr key={probe.step}>
                            <td className="py-1.5 px-2.5 tabular-nums text-slate-500">
                              #{probe.step}
                            </td>
                            <td className="py-1.5 px-2.5 tabular-nums text-slate-600">
                              [{probe.low}..{probe.high}]
                            </td>
                            <td className="py-1.5 px-2.5 font-semibold text-slate-900">
                              {probe.midPlate}
                            </td>
                            <td
                              className={`py-1.5 px-2.5 text-right font-semibold ${
                                probe.comparison === 'MATCH'
                                  ? 'text-red-700'
                                  : 'text-slate-600'
                              }`}
                            >
                              {probe.comparison}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
