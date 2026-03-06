import { useMemo, useState } from 'react'
import './App.css'

type LanguageCode = 'en' | 'es' | 'fr' | 'de' | 'hi' | 'ar' | 'ja' | 'zh'

type SubtitleSegment = {
  start: string
  end: string
  text: string
}

type ProcessStage = 'Uploading' | 'Transcribing' | 'Translating' | 'Dubbing' | 'Rendering'

const MAX_VIDEO_DURATION_SECONDS = 60 * 60
const SUPPORTED_EXTENSIONS = ['mp4', 'mov', 'webm', 'avi']

const LANGUAGE_OPTIONS: { code: LanguageCode; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ar', label: 'Arabic' },
  { code: 'ja', label: 'Japanese' },
  { code: 'zh', label: 'Chinese' },
]

const STAGES: ProcessStage[] = ['Uploading', 'Transcribing', 'Translating', 'Dubbing', 'Rendering']

const SUBTITLES: Record<LanguageCode, SubtitleSegment[]> = {
  en: [
    { start: '00:00:03', end: '00:00:07', text: 'Welcome to our product demo.' },
    { start: '00:00:08', end: '00:00:12', text: 'Today we show multilingual subtitles and dubbing.' },
    { start: '00:00:13', end: '00:00:18', text: 'Upload once and publish globally in minutes.' },
  ],
  es: [
    { start: '00:00:03', end: '00:00:07', text: 'Bienvenido a nuestra demostracion de producto.' },
    { start: '00:00:08', end: '00:00:12', text: 'Hoy mostramos subtitulos y doblaje multilingue.' },
    { start: '00:00:13', end: '00:00:18', text: 'Sube una vez y publica globalmente en minutos.' },
  ],
  fr: [
    { start: '00:00:03', end: '00:00:07', text: 'Bienvenue dans notre demonstration produit.' },
    { start: '00:00:08', end: '00:00:12', text: 'Nous presentons des sous-titres et du doublage multilingues.' },
    { start: '00:00:13', end: '00:00:18', text: 'Televersez une fois et publiez partout en quelques minutes.' },
  ],
  de: [
    { start: '00:00:03', end: '00:00:07', text: 'Willkommen zu unserer Produktdemo.' },
    { start: '00:00:08', end: '00:00:12', text: 'Heute zeigen wir mehrsprachige Untertitel und Synchronisation.' },
    { start: '00:00:13', end: '00:00:18', text: 'Einmal hochladen und weltweit in Minuten veroffentlichen.' },
  ],
  hi: [
    { start: '00:00:03', end: '00:00:07', text: 'Hamare product demo mein aapka swagat hai.' },
    { start: '00:00:08', end: '00:00:12', text: 'Aaj hum multilingual subtitles aur dubbing dikhate hain.' },
    { start: '00:00:13', end: '00:00:18', text: 'Ek baar upload karein aur minutes mein global publish karein.' },
  ],
  ar: [
    { start: '00:00:03', end: '00:00:07', text: 'Marhaban bik fi ard muntajina.' },
    { start: '00:00:08', end: '00:00:12', text: 'Nurid an nuzhir tarjamat wa dublajat mutaaddidat allughat.' },
    { start: '00:00:13', end: '00:00:18', text: 'Irfaa marra wahida wanthur aalamiyan fi daqaiq.' },
  ],
  ja: [
    { start: '00:00:03', end: '00:00:07', text: 'Seihin demo e yokoso.' },
    { start: '00:00:08', end: '00:00:12', text: 'Kyou wa tagengo jimaku to dubbingu o shoukai shimasu.' },
    { start: '00:00:13', end: '00:00:18', text: 'Ichido appurodo suru dake de sugu sekai ni haishin dekimasu.' },
  ],
  zh: [
    { start: '00:00:03', end: '00:00:07', text: 'Huan ying lai dao women de chanpin yanshi.' },
    { start: '00:00:08', end: '00:00:12', text: 'Jintian women zhanshi duoyu zimu he peiyin.' },
    { start: '00:00:13', end: '00:00:18', text: 'Yici shangchuan jike zai jifenzhong nei quanqiu fabu.' },
  ],
}

function getFileExtension(fileName: string): string {
  const parts = fileName.toLowerCase().split('.')
  return parts.length > 1 ? parts[parts.length - 1] : ''
}

function toSrtTimestamp(timecode: string): string {
  return `${timecode},000`
}

function createSrtFile(segments: SubtitleSegment[]): string {
  return segments
    .map((segment, index) => {
      return `${index + 1}\n${toSrtTimestamp(segment.start)} --> ${toSrtTimestamp(segment.end)}\n${segment.text}\n`
    })
    .join('\n')
}

async function readVideoDuration(file: File): Promise<number> {
  const objectUrl = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.preload = 'metadata'
  video.src = objectUrl
  const duration = await new Promise<number>((resolve, reject) => {
    video.onloadedmetadata = () => resolve(video.duration)
    video.onerror = () => reject(new Error('Unable to read video metadata'))
  })
  URL.revokeObjectURL(objectUrl)
  return duration
}

function App() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [videoDuration, setVideoDuration] = useState<number | null>(null)
  const [error, setError] = useState<string>('')
  const [phase, setPhase] = useState<'upload' | 'processing' | 'results'>('upload')
  const [activeStageIndex, setActiveStageIndex] = useState<number>(0)
  const [selectedSubtitleLanguage, setSelectedSubtitleLanguage] = useState<LanguageCode>('en')
  const [selectedAudioLanguage, setSelectedAudioLanguage] = useState<LanguageCode>('en')
  const [targetLanguages, setTargetLanguages] = useState<LanguageCode[]>(['en', 'es', 'fr'])

  const subtitleSegments = useMemo(() => {
    return SUBTITLES[selectedSubtitleLanguage]
  }, [selectedSubtitleLanguage])

  const completionPercent = useMemo(() => {
    return Math.round(((activeStageIndex + 1) / STAGES.length) * 100)
  }, [activeStageIndex])

  const fileInfo = useMemo(() => {
    if (!selectedFile) return null
    const mb = selectedFile.size / (1024 * 1024)
    return `${selectedFile.name} | ${mb.toFixed(1)} MB`
  }, [selectedFile])

  const durationLabel = useMemo(() => {
    if (!videoDuration || Number.isNaN(videoDuration)) return 'Unknown'
    const minutes = Math.floor(videoDuration / 60)
    const seconds = Math.floor(videoDuration % 60)
    return `${minutes}m ${seconds}s`
  }, [videoDuration])

  const validateFile = async (file: File) => {
    const extension = getFileExtension(file.name)
    if (!SUPPORTED_EXTENSIONS.includes(extension)) {
      throw new Error(`Unsupported format. Use: ${SUPPORTED_EXTENSIONS.join(', ').toUpperCase()}`)
    }

    const duration = await readVideoDuration(file)
    if (duration > MAX_VIDEO_DURATION_SECONDS) {
      throw new Error('Video exceeds 60 minutes. Please upload a shorter file.')
    }
    return duration
  }

  const handleFileSelect = async (file: File | null) => {
    if (!file) return
    setError('')
    try {
      const duration = await validateFile(file)
      setSelectedFile(file)
      setVideoDuration(duration)
      setPhase('upload')
    } catch (validationError) {
      setSelectedFile(null)
      setVideoDuration(null)
      setPhase('upload')
      setError(validationError instanceof Error ? validationError.message : 'Invalid video file.')
    }
  }

  const handleProcess = () => {
    if (!selectedFile) {
      setError('Upload a video before processing.')
      return
    }

    setError('')
    setActiveStageIndex(0)
    setPhase('processing')

    STAGES.forEach((_, idx) => {
      window.setTimeout(() => {
        setActiveStageIndex(idx)
        if (idx === STAGES.length - 1) {
          window.setTimeout(() => setPhase('results'), 500)
        }
      }, idx * 1200)
    })
  }

  const toggleLanguage = (code: LanguageCode) => {
    setTargetLanguages((previous) => {
      if (previous.includes(code)) {
        return previous.filter((language) => language !== code)
      }
      return [...previous, code]
    })
  }

  const downloadSrt = () => {
    const contents = createSrtFile(subtitleSegments)
    const blob = new Blob([contents], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `subtitleai-${selectedSubtitleLanguage}.srt`
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
    URL.revokeObjectURL(url)
  }

  return (
    <main className="app-shell">
      <header className="top-bar">
        <div className="brand">
          <span className="brand-mark">SA</span>
          <div>
            <h1>SubtitleAI</h1>
            <p>Multilingual subtitle and dubbing MVP</p>
          </div>
        </div>
        <div className="status-pill">
          {phase === 'upload' && 'Ready to Upload'}
          {phase === 'processing' && `Processing ${completionPercent}%`}
          {phase === 'results' && 'Localization Complete'}
        </div>
      </header>

      <section className="content-grid">
        <div className="panel upload-panel">
          <h2>1. Upload Video</h2>
          <label
            className="dropzone"
            onDrop={(event) => {
              event.preventDefault()
              handleFileSelect(event.dataTransfer.files?.[0] ?? null)
            }}
            onDragOver={(event) => event.preventDefault()}
          >
            <input
              type="file"
              accept=".mp4,.mov,.webm,.avi,video/mp4,video/webm,video/quicktime,video/x-msvideo"
              onChange={(event) => handleFileSelect(event.target.files?.[0] ?? null)}
            />
            <strong>Drag and drop video</strong>
            <span>or click to select MP4, MOV, WEBM, AVI</span>
          </label>

          {fileInfo && (
            <div className="file-card">
              <p>{fileInfo}</p>
              <p>Duration: {durationLabel}</p>
            </div>
          )}

          {error && <p className="error">{error}</p>}

          <button className="primary-btn" onClick={handleProcess}>
            Start Localization Pipeline
          </button>
        </div>

        <div className="panel process-panel">
          <h2>2. Pipeline Progress</h2>
          <ul className="stage-list">
            {STAGES.map((stage, index) => {
              let status: 'pending' | 'active' | 'done' = 'pending'
              if (phase === 'results' || index < activeStageIndex) status = 'done'
              if (phase === 'processing' && index === activeStageIndex) status = 'active'
              return (
                <li key={stage} data-status={status}>
                  <span>{stage}</span>
                </li>
              )
            })}
          </ul>
        </div>

        <div className="panel language-panel">
          <h2>3. Language Selector</h2>
          <div className="chip-grid">
            {LANGUAGE_OPTIONS.map((language) => (
              <button
                key={language.code}
                className={targetLanguages.includes(language.code) ? 'chip active' : 'chip'}
                onClick={() => toggleLanguage(language.code)}
                type="button"
              >
                {language.label}
              </button>
            ))}
          </div>
          <p className="hint">Selected: {targetLanguages.length} language(s)</p>
        </div>

        <div className="panel subtitle-panel">
          <div className="subtitle-head">
            <h2>4. Subtitle Viewer</h2>
            <select
              value={selectedSubtitleLanguage}
              onChange={(event) => setSelectedSubtitleLanguage(event.target.value as LanguageCode)}
            >
              {LANGUAGE_OPTIONS.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.label}
                </option>
              ))}
            </select>
          </div>

          <div className="subtitle-list">
            {subtitleSegments.map((segment, index) => (
              <article key={`${segment.start}-${index}`} className="subtitle-row">
                <span>{segment.start} - {segment.end}</span>
                <p>{segment.text}</p>
              </article>
            ))}
          </div>
        </div>

        <div className="panel audio-panel">
          <h2>5. Audio Language</h2>
          <select
            value={selectedAudioLanguage}
            onChange={(event) => setSelectedAudioLanguage(event.target.value as LanguageCode)}
          >
            {LANGUAGE_OPTIONS.map((language) => (
              <option key={language.code} value={language.code}>
                {language.label}
              </option>
            ))}
          </select>
          <p className="hint">Netflix-style language switching is scaffolded for demo flow.</p>
        </div>

        <div className="panel actions-panel">
          <h2>6. Export</h2>
          <div className="actions">
            <button onClick={downloadSrt} className="secondary-btn">
              Export .SRT
            </button>
            <button className="secondary-btn" disabled>
              Download Dubbed Video (MVP placeholder)
            </button>
          </div>
        </div>
      </section>
    </main>
  )
}

export default App
