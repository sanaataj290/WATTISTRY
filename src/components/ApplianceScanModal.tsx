import { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, ExternalLink, Search, Shield, Upload, X } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { APPLIANCE_CATEGORIES, type RoomDTO, type ScanResultDTO, type SpecLookupResultDTO } from '../lib/types.ts';

type Step = 'privacy' | 'capture' | 'confirm';

export function ApplianceScanModal({
  rooms,
  onClose,
  onSaveAppliance,
  onRecordConsent,
}: {
  rooms: RoomDTO[];
  onClose: () => void;
  onSaveAppliance: (payload: Record<string, unknown>) => Promise<void>;
  onRecordConsent: (granted: boolean) => Promise<void>;
}) {
  const [step, setStep] = useState<Step>('privacy');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string>('');
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanResultDTO | null>(null);

  // Follow-up & spec confirmation fields
  const [roomId, setRoomId] = useState<number>(rooms[0]?.id ?? 0);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('ac');
  const [brand, setBrand] = useState('');
  const [modelNumber, setModelNumber] = useState('');
  const [beeStars, setBeeStars] = useState('');
  const [capacityLabel, setCapacityLabel] = useState('');
  const [ageYears, setAgeYears] = useState('3');
  const [ratedWatts, setRatedWatts] = useState('1500');
  const [dailyHours, setDailyHours] = useState('6');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupResult, setLookupResult] = useState<SpecLookupResultDTO | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const handleStartCamera = async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      setCameraError(
        'Camera access is unavailable in this browser view. You can upload a still photo of the appliance or its BEE label below.',
      );
    }
  };

  const handleCaptureFrame = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    const maxDim = 1024;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth || 640, video.videoHeight || 480));
    canvas.width = Math.round((video.videoWidth || 640) * scale);
    canvas.height = Math.round((video.videoHeight || 480) * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    setPreviewUrl(dataUrl);
    setMimeType('image/jpeg');
    setImageBase64(dataUrl.split(',')[1] || '');
    stopCamera();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setScanError('Please choose a JPEG, PNG, or WebP photo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setPreviewUrl(dataUrl);
      setMimeType(file.type);
      setImageBase64(dataUrl.split(',')[1] || '');
      setScanError(null);
      stopCamera();
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyzePhoto = async () => {
    if (!imageBase64) return;
    setScanning(true);
    setScanError(null);
    try {
      const res = await authFetch('/api/scan-appliance', {
        method: 'POST',
        body: JSON.stringify({ imageBase64, mimeType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not analyze image.');
      const result = data as ScanResultDTO;
      setScanResult(result);
      const catMeta = APPLIANCE_CATEGORIES.find((c) => c.value === result.category) ?? APPLIANCE_CATEGORIES[APPLIANCE_CATEGORIES.length - 1];
      setCategory(catMeta.value);
      setBrand(result.brandGuess ?? '');
      setModelNumber(result.visibleModelText ?? '');
      setBeeStars(result.visibleBeeStars ? String(result.visibleBeeStars) : '');
      setCapacityLabel(result.visibleCapacity ?? '');
      setRatedWatts(String(catMeta.defaultWatts));
      setDailyHours(String(catMeta.defaultHours));
      setName(
        [result.brandGuess, catMeta.label].filter(Boolean).join(' ') || catMeta.label,
      );
      // Immediately clear raw base64 from client state after extraction
      setImageBase64('');
      setStep('confirm');
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Scan failed.');
    } finally {
      setScanning(false);
    }
  };

  const handleLookupSpecs = async () => {
    if (!brand.trim() || !modelNumber.trim()) {
      setLookupError('Enter both brand and exact model number to search official specs.');
      return;
    }
    setLookingUp(true);
    setLookupError(null);
    try {
      const res = await authFetch('/api/lookup-specs', {
        method: 'POST',
        body: JSON.stringify({ brand: brand.trim(), modelNumber: modelNumber.trim(), category }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Lookup failed.');
      const result = data as SpecLookupResultDTO;
      setLookupResult(result);
      if (result.ratedWatts) setRatedWatts(String(Math.round(result.ratedWatts)));
      if (result.beeStars) setBeeStars(String(result.beeStars));
      if (result.capacityLabel && !capacityLabel) setCapacityLabel(result.capacityLabel);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Specification lookup failed.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleSave = async () => {
    if (!roomId || !name.trim() || Number(ratedWatts) <= 0) return;
    setSaving(true);
    try {
      const catMeta = APPLIANCE_CATEGORIES.find((c) => c.value === category);
      const isVerified = Boolean(lookupResult?.found && lookupResult.sourceUrl);
      await onSaveAppliance({
        roomId,
        name: name.trim(),
        category,
        brand: brand.trim() || null,
        modelNumber: modelNumber.trim() || null,
        beeStars: beeStars ? Number(beeStars) : null,
        capacityLabel: capacityLabel.trim() || null,
        ageYears: ageYears ? Number(ageYears) : null,
        ratedWatts: Number(ratedWatts),
        loadFactor: catMeta?.defaultLoadFactor ?? 0.85,
        dailyHours: Number(dailyHours) || 1,
        daysPerMonth: 30,
        annualKwhRated: lookupResult?.annualKwhRated ?? null,
        warrantyInfo: lookupResult?.warrantyInfo ?? null,
        ratingPeriod: lookupResult?.ratingPeriod ?? null,
        sourceName: isVerified ? lookupResult?.sourceName : null,
        sourceUrl: isVerified ? lookupResult?.sourceUrl : null,
        retrievedAt: isVerified ? lookupResult?.retrievalDate : new Date().toISOString().slice(0, 10),
        verificationStatus: isVerified ? 'verified' : modelNumber.trim() ? 'user_provided' : 'estimated',
        confidenceLevel: isVerified ? lookupResult!.confidence : modelNumber.trim() ? 'medium' : 'low',
        isEssentialLocked: Boolean(catMeta?.essential),
        smartPlugSupported: false,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 shadow-xl sm:rounded-3xl">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[#202824]/15 sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#202824]">
              {step === 'privacy'
                ? 'Privacy notice before camera use'
                : step === 'capture'
                  ? 'Scan appliance or BEE label'
                  : 'Confirm exact appliance details'}
            </h2>
            <p className="mt-0.5 text-xs text-[#68736D]">
              Step {step === 'privacy' ? '1' : step === 'capture' ? '2' : '3'} of 3 · Images are not archived
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#68736D] hover:bg-[#F7F8F5] cursor-pointer"
            aria-label="Close scanner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {step === 'privacy' && (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl bg-[#F7F8F5] p-4 text-sm leading-relaxed text-[#202824]">
              <div className="flex items-center gap-2 font-semibold text-[#145C45]">
                <Shield className="w-4 h-4" />
                <span>How your photo is handled</span>
              </div>
              <ul className="mt-3 space-y-2 text-[#68736D]">
                <li>• Only a single still frame is captured — no background or continuous video is stored.</li>
                <li>• Your photo is processed transiently by Google Gemini API with retention disabled (<span className="font-mono text-xs">store: false</span>) to spot appliance category, brand, and visible label text.</li>
                <li>• Raw photos are never sent to web search. Only the extracted text (brand + model number) is used if you choose to verify official specs.</li>
                <li>• You can delete your household inventory and consent record anytime from Profile.</li>
              </ul>
            </div>

            {rooms.length === 0 && (
              <p className="text-sm font-medium text-[#C74444]">
                Create at least one room in My Home before saving a scanned appliance.
              </p>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={async () => {
                  await onRecordConsent(true);
                  setStep('capture');
                }}
                className="min-h-[48px] flex-1 rounded-xl bg-[#145C45] px-5 text-sm font-semibold text-white hover:bg-[#0F4A37] cursor-pointer"
              >
                I understand — continue to scanner
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] rounded-xl px-4 text-sm font-medium text-[#68736D] hover:bg-[#F7F8F5] cursor-pointer"
              >
                Add manually instead
              </button>
            </div>
          </div>
        )}

        {step === 'capture' && (
          <div className="mt-5 space-y-4">
            <div className="relative overflow-hidden rounded-2xl bg-[#202824] aspect-[4/3] flex items-center justify-center">
              {cameraActive && (
                <>
                  <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
                  <div className="absolute left-3 top-3 flex items-center gap-2 rounded-lg bg-black/70 px-3 py-1.5 text-xs font-medium text-white">
                    <span className="h-2 w-2 rounded-full bg-[#C74444]" />
                    <span>Camera active — no video saved</span>
                  </div>
                </>
              )}
              {!cameraActive && previewUrl && (
                <img src={previewUrl} alt="Captured appliance preview" className="h-full w-full object-cover" />
              )}
              {!cameraActive && !previewUrl && (
                <div className="p-6 text-center text-white/80">
                  <Camera className="mx-auto h-10 w-10 opacity-80" />
                  <p className="mt-2 text-sm">Point at the appliance front or BEE star label plate</p>
                </div>
              )}
            </div>

            {cameraError && <p className="text-xs text-[#9A6E1C]">{cameraError}</p>}
            {scanError && <p className="text-xs text-[#C74444]">{scanError}</p>}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />

            <div className="grid grid-cols-2 gap-3">
              {cameraActive ? (
                <button
                  type="button"
                  onClick={handleCaptureFrame}
                  className="col-span-2 min-h-[48px] rounded-xl bg-[#145C45] text-sm font-semibold text-white hover:bg-[#0F4A37] cursor-pointer"
                >
                  Capture still frame
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleStartCamera}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#EDF2EF] text-sm font-semibold text-[#145C45] hover:bg-[#E1EAE4] cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Open camera</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#202824]/15 bg-white text-sm font-semibold text-[#202824] hover:bg-[#F7F8F5] cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Upload photo</span>
                  </button>
                </>
              )}
            </div>

            {imageBase64 && (
              <button
                type="button"
                disabled={scanning}
                onClick={handleAnalyzePhoto}
                className="min-h-[48px] w-full rounded-xl bg-[#145C45] text-sm font-semibold text-white hover:bg-[#0F4A37] disabled:opacity-60 cursor-pointer"
              >
                {scanning ? 'Identifying appliance & reading labels...' : 'Analyze photo privately'}
              </button>
            )}
          </div>
        )}

        {step === 'confirm' && (
          <div className="mt-5 space-y-4">
            {scanResult && (
              <div className="rounded-2xl bg-[#F7F8F5] p-4 text-xs leading-relaxed text-[#202824]">
                <p className="font-semibold text-[#145C45]">
                  Visual detection · {scanResult.confidence} confidence
                </p>
                <p className="mt-1 text-[#68736D]">{scanResult.evidenceNotes}</p>
                {scanResult.followUpQuestions.length > 0 && (
                  <div className="mt-2.5">
                    <p className="font-semibold text-[#202824]">Please confirm to improve accuracy:</p>
                    <ul className="mt-1 space-y-1 text-[#68736D]">
                      {scanResult.followUpQuestions.map((q) => (
                        <li key={q}>• {q}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium text-[#68736D]">
                Appliance name
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 text-sm text-[#202824]"
                />
              </label>
              <label className="text-xs font-medium text-[#68736D]">
                Room
                <select
                  value={roomId}
                  onChange={(e) => setRoomId(Number(e.target.value))}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 bg-white px-3 text-sm text-[#202824]"
                >
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-[#68736D]">
                Brand
                <input
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g., LG, Samsung, Voltas"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 text-sm text-[#202824]"
                />
              </label>
              <label className="text-xs font-medium text-[#68736D]">
                Exact model number
                <input
                  value={modelNumber}
                  onChange={(e) => setModelNumber(e.target.value)}
                  placeholder="From side label plate"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 font-mono text-sm text-[#202824]"
                />
              </label>
            </div>

            <button
              type="button"
              disabled={lookingUp || !brand.trim() || !modelNumber.trim()}
              onClick={handleLookupSpecs}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#EDF2EF] px-4 text-sm font-semibold text-[#145C45] hover:bg-[#E1EAE4] disabled:opacity-50 cursor-pointer"
            >
              <Search className="w-4 h-4" />
              <span>
                {lookingUp
                  ? 'Verifying official specs (text only)...'
                  : 'Verify official specs using model text only'}
              </span>
            </button>

            {lookupError && <p className="text-xs text-[#C74444]">{lookupError}</p>}

            {lookupResult && (
              <div className="rounded-2xl bg-[#EDF2EF] p-4 text-xs">
                <div className="flex items-center gap-2 font-semibold text-[#145C45]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {lookupResult.found ? 'Specs retrieved with citations' : 'Exact model unverified'} ·{' '}
                    {lookupResult.retrievalDate}
                  </span>
                </div>
                <p className="mt-1 text-[#202824]">{lookupResult.notes}</p>
                {lookupResult.citations.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                    {lookupResult.citations.map((c) => (
                      <a
                        key={c.url}
                        href={c.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[#145C45] underline"
                      >
                        <span className="max-w-[180px] truncate">{c.title}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="text-xs font-medium text-[#68736D]">
                Rated watts (W)
                <input
                  type="number"
                  value={ratedWatts}
                  onChange={(e) => setRatedWatts(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 font-mono text-sm tabular-nums text-[#202824]"
                />
              </label>
              <label className="text-xs font-medium text-[#68736D]">
                Daily hours
                <input
                  type="number"
                  step="0.25"
                  value={dailyHours}
                  onChange={(e) => setDailyHours(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 font-mono text-sm tabular-nums text-[#202824]"
                />
              </label>
              <label className="text-xs font-medium text-[#68736D]">
                BEE stars
                <select
                  value={beeStars}
                  onChange={(e) => setBeeStars(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 bg-white px-3 text-sm text-[#202824]"
                >
                  <option value="">Unknown</option>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <option key={s} value={s}>
                      {s} Star
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-[#68736D]">
                Age (yrs)
                <input
                  type="number"
                  value={ageYears}
                  onChange={(e) => setAgeYears(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 font-mono text-sm tabular-nums text-[#202824]"
                />
              </label>
            </div>

            <button
              type="button"
              disabled={saving || !roomId || !name.trim() || Number(ratedWatts) <= 0}
              onClick={handleSave}
              className="min-h-[48px] w-full rounded-xl bg-[#145C45] text-sm font-semibold text-white hover:bg-[#0F4A37] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving to household...' : 'Save appliance'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
