import { useEffect, useEffectEvent, useRef } from 'react'

type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
type DetectorClass = new (options: { formats: string[] }) => Detector

const READ_EVERY_MS = 300
const detectorClass = () => (window as { BarcodeDetector?: DetectorClass }).BarcodeDetector

/** Not every browser can read barcodes with the camera. */
export const hasCameraScanner = () => detectorClass() !== undefined

/** Shows the back camera and calls onRead once with the first barcode it sees. */
export function CameraScanner({
  onRead,
  onFailure,
}: {
  onRead: (barcode: string) => void
  onFailure: () => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  const read = useEffectEvent(onRead)
  const fail = useEffectEvent(onFailure)

  useEffect(() => {
    let isOpen = true
    let stream: MediaStream | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = () => {
      isOpen = false
      clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }

    const look = async (detector: Detector, screen: HTMLVideoElement) => {
      const [found] = await detector.detect(screen).catch(() => [])
      if (!isOpen) return
      if (!found) {
        timer = setTimeout(() => void look(detector, screen), READ_EVERY_MS)
        return
      }
      stop()
      read(found.rawValue)
    }

    const start = async () => {
      const screen = video.current as HTMLVideoElement
      const Reader = detectorClass() as DetectorClass
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      if (!isOpen) return stop()
      screen.srcObject = stream
      await screen.play()
      await look(new Reader({ formats: ['ean_13', 'ean_8', 'upc_a'] }), screen)
    }

    start().catch(() => {
      if (!isOpen) return
      stop()
      fail()
    })
    return stop
  }, [])

  return (
    <video
      ref={video}
      muted
      playsInline
      aria-label="Cámara para leer el código de barras"
      className="w-full max-w-md border-2 border-ink"
    />
  )
}
