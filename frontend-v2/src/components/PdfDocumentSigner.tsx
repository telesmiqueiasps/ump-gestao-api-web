import { useState, useRef, useEffect, useCallback, type ChangeEvent, type DragEvent } from 'react'
import * as pdfjsLib from 'pdfjs-dist'
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { PDFDocument } from 'pdf-lib'
import {
  Upload,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Minus,
  Plus,
  CheckCircle2,
  Download,
  ExternalLink,
  RotateCcw,
  Loader2,
  FileText,
  X,
  Move,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker

const SCALE_PRESETS = [
  { label: 'P', value: 0.7 },
  { label: 'M', value: 1.0 },
  { label: 'G', value: 1.3 },
  { label: 'GG', value: 1.6 },
]

function formatNowBr(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} às ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function PdfDocumentSigner() {
  const { user } = useAuth()
  const userName = user?.full_name || 'Usuário SIGES'

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [totalPages, setTotalPages] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)
  const [zoom, setZoom] = useState(1.0)
  const [stampScale, setStampScale] = useState(1.0)
  const [stampPct, setStampPct] = useState({ x: 0.52, y: 0.78 })
  const [signatureTime, setSignatureTime] = useState(formatNowBr)
  const [isDragOver, setIsDragOver] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [signedBlobUrl, setSignedBlobUrl] = useState<string | null>(null)
  const [pageDims, setPageDims] = useState({ width: 0, height: 0 })

  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const pageWrapperRef = useRef<HTMLDivElement | null>(null)
  const stampRef = useRef<HTMLDivElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null)

  // Atualiza relógio da prévia a cada 30s
  useEffect(() => {
    const id = window.setInterval(() => setSignatureTime(formatNowBr()), 30000)
    return () => window.clearInterval(id)
  }, [])

  // Limpa blob URL ao desmontar
  useEffect(() => {
    return () => {
      if (signedBlobUrl) URL.revokeObjectURL(signedBlobUrl)
    }
  }, [signedBlobUrl])

  const renderPage = useCallback(async (pageNum: number, scaleZoom: number) => {
    const doc = pdfDocRef.current
    const canvas = canvasRef.current
    if (!doc || !canvas) return

    if (renderTaskRef.current) {
      try {
        renderTaskRef.current.cancel()
      } catch {
        // ignore cancel
      }
    }

    const page = await doc.getPage(pageNum)
    const viewport = page.getViewport({ scale: scaleZoom * 1.2 })
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    canvas.width = Math.round(viewport.width * dpr)
    canvas.height = Math.round(viewport.height * dpr)
    canvas.style.width = `${Math.round(viewport.width)}px`
    canvas.style.height = `${Math.round(viewport.height)}px`

    setPageDims({ width: viewport.width, height: viewport.height })

    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const task = page.render({ canvasContext: ctx, canvas, viewport })
    renderTaskRef.current = task
    try {
      await task.promise
    } catch {
      // cancelled render
    }
  }, [])

  useEffect(() => {
    if (selectedFile && totalPages > 0) {
      renderPage(currentPage, zoom)
    }
  }, [selectedFile, totalPages, currentPage, zoom, renderPage])

  const loadPdfFile = async (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Selecione um arquivo PDF válido.')
      return
    }
    setError(null)
    try {
      const arrayBuf = await file.arrayBuffer()
      const loadingTask = pdfjsLib.getDocument({ data: arrayBuf.slice(0) })
      const doc = await loadingTask.promise
      pdfDocRef.current = doc
      setSelectedFile(file)
      setTotalPages(doc.numPages)
      setCurrentPage(doc.numPages) // abre direto na última página (onde normalmente se assina)
      setZoom(1.0)
      setStampScale(1.0)
      setStampPct({ x: 0.52, y: 0.78 })
      setSignatureTime(formatNowBr())
    } catch {
      setError('Não foi possível abrir este PDF. Verifique se o arquivo não está protegido por senha.')
    }
  }

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (f) loadPdfFile(f)
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragOver(false)
    const f = e.dataTransfer.files?.[0]
    if (f) loadPdfFile(f)
  }

  const clampStampScale = (val: number) => {
    const next = Math.max(0.5, Math.min(2.0, Math.round(val * 100) / 100))
    setStampScale(next)
  }

  // Clique na página reposiciona o carimbo
  const handlePageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pageWrapperRef.current || !stampRef.current) return
    if (stampRef.current.contains(e.target as Node)) return

    const rect = pageWrapperRef.current.getBoundingClientRect()
    const clickX = e.clientX - rect.left
    const clickY = e.clientY - rect.top

    const stampW = (stampRef.current.offsetWidth || 260) * stampScale
    const stampH = (stampRef.current.offsetHeight || 72) * stampScale

    const targetX = Math.max(0, Math.min(rect.width - stampW, clickX - stampW / 2))
    const targetY = Math.max(0, Math.min(rect.height - stampH, clickY - stampH / 2))

    setStampPct({
      x: rect.width > 0 ? targetX / rect.width : 0.5,
      y: rect.height > 0 ? targetY / rect.height : 0.75,
    })
  }

  // Arraste do carimbo (mouse e touch via Pointer Events)
  const handleStampPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pageWrapperRef.current || !stampRef.current) return
    e.stopPropagation()

    const rect = pageWrapperRef.current.getBoundingClientRect()
    const stampW = (stampRef.current.offsetWidth || 260) * stampScale
    const stampH = (stampRef.current.offsetHeight || 72) * stampScale

    const startX = e.clientX
    const startY = e.clientY
    const initialLeft = Math.max(0, Math.min(rect.width - stampW, stampPct.x * rect.width))
    const initialTop = Math.max(0, Math.min(rect.height - stampH, stampPct.y * rect.height))

    const onMove = (ev: PointerEvent) => {
      const nextLeft = Math.max(0, Math.min(rect.width - stampW, initialLeft + (ev.clientX - startX)))
      const nextTop = Math.max(0, Math.min(rect.height - stampH, initialTop + (ev.clientY - startY)))
      setStampPct({
        x: rect.width > 0 ? nextLeft / rect.width : 0,
        y: rect.height > 0 ? nextTop / rect.height : 0,
      })
    }

    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const generateHighResStampPng = async (timestampLabel: string): Promise<Uint8Array> => {
    const mult = 3.5
    const baseW = 270
    const baseH = 75
    const canvasW = Math.round(baseW * mult)
    const canvasH = Math.round(baseH * mult)

    const offscreen = document.createElement('canvas')
    offscreen.width = canvasW
    offscreen.height = canvasH
    const ctx = offscreen.getContext('2d')!
    ctx.clearRect(0, 0, canvasW, canvasH)

    // Logo oficial SIGES POPB
    const logoImg = new Image()
    logoImg.crossOrigin = 'anonymous'
    logoImg.src = '/logo/simbolo.png'
    await new Promise<void>((resolve) => {
      if (logoImg.complete) return resolve()
      logoImg.onload = () => resolve()
      logoImg.onerror = () => resolve()
    })

    const logoSize = Math.round(58 * mult)
    const logoX = Math.round(10 * mult)
    const logoY = Math.round((canvasH - logoSize) / 2)
    if (logoImg.naturalWidth > 0) {
      ctx.drawImage(logoImg, logoX, logoY, logoSize, logoSize)
    }

    try {
      await document.fonts.load('60px "Alex Brush"')
      await document.fonts.load('60px "Dancing Script"')
      await document.fonts.ready
    } catch {
      // ignore font load error
    }

    const textStartX = logoX + logoSize + Math.round(12 * mult)
    const textCenterX = textStartX + Math.round((canvasW - textStartX - 8 * mult) / 2)

    let cursiveSize = Math.round(23 * mult)
    ctx.font = `600 ${cursiveSize}px "Alex Brush", "Dancing Script", "Caveat", cursive`
    ctx.fillStyle = '#1e293b'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    const maxTextWidth = canvasW - textStartX - Math.round(10 * mult)
    while (ctx.measureText(userName).width > maxTextWidth && cursiveSize > 12 * mult) {
      cursiveSize -= 2
      ctx.font = `600 ${cursiveSize}px "Alex Brush", "Dancing Script", "Caveat", cursive`
    }
    ctx.fillText(userName, textCenterX, Math.round(24 * mult))

    ctx.font = `500 ${Math.round(9.5 * mult)}px Inter, system-ui, sans-serif`
    ctx.fillStyle = '#334155'
    ctx.fillText('assinado digitalmente pelo SIGES POPB', textCenterX, Math.round(48 * mult))

    ctx.font = `500 ${Math.round(9.5 * mult)}px Inter, system-ui, sans-serif`
    ctx.fillStyle = '#475569'
    ctx.fillText(timestampLabel, textCenterX, Math.round(65 * mult))

    const dataUrl = offscreen.toDataURL('image/png')
    const base64 = dataUrl.split(',')[1]
    const binary = atob(base64)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i)
    }
    return bytes
  }

  const handleConfirmSignature = async () => {
    if (!selectedFile || !pageDims.width || !pageDims.height) return
    setIsProcessing(true)
    setError(null)

    try {
      const nowLabel = formatNowBr()
      setSignatureTime(nowLabel)

      const stampBytes = await generateHighResStampPng(nowLabel)
      const pdfBytes = await selectedFile.arrayBuffer()
      const pdfLibDoc = await PDFDocument.load(pdfBytes)
      const embeddedPng = await pdfLibDoc.embedPng(stampBytes)

      const targetPage = pdfLibDoc.getPage(currentPage - 1)
      const { width: pdfWidth, height: pdfHeight } = targetPage.getSize()

      const scaleX = pdfWidth / pageDims.width
      const scaleY = pdfHeight / pageDims.height

      const stampW = (stampRef.current?.offsetWidth || 260) * stampScale
      const stampH = (stampRef.current?.offsetHeight || 72) * stampScale

      const screenLeft = Math.max(0, Math.min(pageDims.width - stampW, stampPct.x * pageDims.width))
      const screenTop = Math.max(0, Math.min(pageDims.height - stampH, stampPct.y * pageDims.height))

      const pdfStampW = stampW * scaleX
      const pdfStampH = stampH * scaleY
      const pdfStampX = screenLeft * scaleX
      const pdfStampY = pdfHeight - screenTop * scaleY - pdfStampH

      targetPage.drawImage(embeddedPng, {
        x: pdfStampX,
        y: pdfStampY,
        width: pdfStampW,
        height: pdfStampH,
      })

      const modifiedBytes = await pdfLibDoc.save()
      const blob = new Blob([new Uint8Array(modifiedBytes)], { type: 'application/pdf' })
      if (signedBlobUrl) URL.revokeObjectURL(signedBlobUrl)
      setSignedBlobUrl(URL.createObjectURL(blob))
    } catch {
      setError('Ocorreu um erro ao assinar o PDF. Tente novamente com outro arquivo.')
    } finally {
      setIsProcessing(false)
    }
  }

  const handleDownloadSigned = () => {
    if (!signedBlobUrl || !selectedFile) return
    const a = document.createElement('a')
    a.href = signedBlobUrl
    const base = selectedFile.name.replace(/\.pdf$/i, '')
    a.download = `${base}_assinado.pdf`
    a.click()
  }

  const resetFile = () => {
    setSelectedFile(null)
    setTotalPages(0)
    setCurrentPage(1)
    pdfDocRef.current = null
    if (fileInputRef.current) fileInputRef.current.value = ''
    if (signedBlobUrl) {
      URL.revokeObjectURL(signedBlobUrl)
      setSignedBlobUrl(null)
    }
  }

  const stampLeftPx =
    pageDims.width > 0
      ? Math.max(
          4,
          Math.min(
            pageDims.width - (stampRef.current?.offsetWidth || 260) * stampScale - 4,
            stampPct.x * pageDims.width,
          ),
        )
      : 0
  const stampTopPx =
    pageDims.height > 0
      ? Math.max(
          4,
          Math.min(
            pageDims.height - (stampRef.current?.offsetHeight || 72) * stampScale - 4,
            stampPct.y * pageDims.height,
          ),
        )
      : 0

  return (
    <div className="space-y-4">
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
        {/* Coluna Esquerda: Dropzone ou Visualizador Interativo */}
        <div>
          {!selectedFile ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                setIsDragOver(true)
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={handleDrop}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed bg-white px-6 py-16 text-center transition ${
                isDragOver
                  ? 'border-[#1a2a6c] bg-blue-50/40'
                  : 'border-slate-300 hover:border-[#1a2a6c] hover:bg-slate-50/60'
              }`}
            >
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-blue-50 text-[#1a2a6c]">
                <Upload className="h-7 w-7" />
              </div>
              <h2 className="text-base font-bold text-slate-900">
                Selecione ou arraste qualquer arquivo PDF
              </h2>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                Atas, ofícios, cartas, relatórios ou declarações. O documento é assinado diretamente
                no navegador com seu carimbo digital SIGES.
              </p>
              <span className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-xs font-semibold text-white">
                <FileText className="h-4 w-4" />
                <span>Escolher PDF</span>
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>
          ) : (
            <div className="space-y-3">
              {/* Toolbar do Visualizador */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                    title="Página anterior"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="px-2 text-xs font-semibold text-slate-700">
                    Página {currentPage} de {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                    title="Próxima página"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={zoom <= 0.65}
                    onClick={() => setZoom((z) => Math.max(0.6, Math.round((z - 0.15) * 100) / 100))}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                    title="Diminuir zoom"
                  >
                    <ZoomOut className="h-4 w-4" />
                  </button>
                  <span className="min-w-11 text-center text-xs font-semibold text-slate-700">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    disabled={zoom >= 1.75}
                    onClick={() => setZoom((z) => Math.min(1.8, Math.round((z + 0.15) * 100) / 100))}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                    title="Aumentar zoom"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={resetFile}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Trocar PDF</span>
                </button>
              </div>

              {/* Palco do Documento */}
              <div className="flex min-h-[500px] items-center justify-center overflow-auto rounded-2xl border border-slate-300 bg-slate-200/80 p-4 select-none">
                <div
                  ref={pageWrapperRef}
                  onClick={handlePageClick}
                  className="relative cursor-crosshair rounded bg-white shadow-lg"
                >
                  <canvas ref={canvasRef} className="block" />

                  {/* Carimbo Digital Arrastável */}
                  <div
                    ref={stampRef}
                    onPointerDown={handleStampPointerDown}
                    style={{
                      left: `${stampLeftPx}px`,
                      top: `${stampTopPx}px`,
                      transform: `scale(${stampScale})`,
                      transformOrigin: 'top left',
                    }}
                    className="absolute z-20 flex cursor-move touch-none items-center gap-2.5 rounded-md bg-white/95 px-3 py-1.5 shadow-md outline-2 outline-dashed outline-offset-2 outline-[#1a2a6c]/80 hover:outline-solid"
                  >
                    <span className="pointer-events-none absolute -top-6 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-[#1a2a6c] px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-white shadow-xs">
                      <Move className="h-2.5 w-2.5" />
                      Arraste para posicionar
                    </span>
                    <img
                      src="/logo/simbolo.svg"
                      alt="SIGES POPB"
                      className="pointer-events-none h-12 w-10 shrink-0 object-contain"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none'
                      }}
                    />
                    <div className="pointer-events-none flex flex-col items-center text-center leading-tight">
                      <span
                        className="text-[22px] font-semibold whitespace-nowrap text-slate-800"
                        style={{ fontFamily: '"Alex Brush", "Dancing Script", "Caveat", cursive' }}
                      >
                        {userName}
                      </span>
                      <span className="text-[9.5px] font-medium whitespace-nowrap text-slate-700">
                        assinado digitalmente pelo SIGES POPB
                      </span>
                      <span className="text-[9.5px] font-medium whitespace-nowrap text-slate-500">
                        {signatureTime}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
              <p className="text-center text-xs text-slate-500">
                Clique em qualquer ponto da página ou arraste o carimbo para posicioná-lo exatamente
                onde deseja assinar.
              </p>
            </div>
          )}
        </div>

        {/* Coluna Direita: Prévia do Carimbo, Tamanho e Confirmação */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Prévia do seu Carimbo</h3>
            <p className="text-xs text-slate-500">
              Será aplicado em alta resolução (300 DPI) na página selecionada.
            </p>
          </div>

          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2.5">
              <img
                src="/logo/simbolo.svg"
                alt="SIGES POPB"
                className="h-12 w-10 shrink-0 object-contain"
                onError={(e) => {
                  e.currentTarget.style.display = 'none'
                }}
              />
              <div className="flex flex-col items-center text-center leading-tight">
                <span
                  className="text-[22px] font-semibold text-slate-800"
                  style={{ fontFamily: '"Alex Brush", "Dancing Script", "Caveat", cursive' }}
                >
                  {userName}
                </span>
                <span className="text-[9.5px] font-medium text-slate-700">
                  assinado digitalmente pelo SIGES POPB
                </span>
                <span className="text-[9.5px] font-medium text-slate-500">{signatureTime}</span>
              </div>
            </div>
          </div>

          {/* Controle de tamanho do carimbo */}
          <div className="space-y-2.5 border-t border-slate-100 pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600">Tamanho do Carimbo</span>
              <span className="font-bold text-[#1a2a6c]">{Math.round(stampScale * 100)}%</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => clampStampScale(stampScale - 0.1)}
                className="rounded-lg border border-slate-200 p-1 text-slate-600 hover:bg-slate-50"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <input
                type="range"
                min={50}
                max={200}
                value={Math.round(stampScale * 100)}
                onChange={(e) => clampStampScale(Number(e.target.value) / 100)}
                className="flex-1 accent-[#1a2a6c]"
              />
              <button
                type="button"
                onClick={() => clampStampScale(stampScale + 0.1)}
                className="rounded-lg border border-slate-200 p-1 text-slate-600 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {SCALE_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => clampStampScale(p.value)}
                  className={`rounded-lg border py-1 text-xs font-semibold transition ${
                    Math.abs(stampScale - p.value) < 0.05
                      ? 'border-[#1a2a6c] bg-[#1a2a6c] text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={!selectedFile || isProcessing}
            onClick={handleConfirmSignature}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isProcessing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            <span>{isProcessing ? 'Assinando documento...' : 'Confirmar Assinatura'}</span>
          </button>
        </div>
      </div>

      {/* Modal de Sucesso */}
      {signedBlobUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          onClick={() => setSignedBlobUrl(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">Documento Assinado!</h2>
            <p className="mt-1 text-sm text-slate-500">
              Seu carimbo digital foi aplicado com sucesso no PDF.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleDownloadSigned}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1a2a6c] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95"
              >
                <Download className="h-4 w-4" />
                <span>Baixar PDF Assinado</span>
              </button>
              <button
                type="button"
                onClick={() => window.open(signedBlobUrl, '_blank', 'noopener,noreferrer')}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ExternalLink className="h-4 w-4" />
                <span>Visualizar no Navegador</span>
              </button>
              <button
                type="button"
                onClick={resetFile}
                className="mt-1 text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Assinar outro documento
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
