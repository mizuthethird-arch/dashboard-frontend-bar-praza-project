type Chime = {
  /** Starts audio after a tap, as tablets require. Answers whether sound is now available. */
  unlock: () => Promise<boolean>
  /** Plays the new-order sound. Answers false while audio is still locked. */
  play: () => boolean
}

const NOTES = [880, 1320]
const NOTE_SECONDS = 0.18

/** The short two-note sound the console plays for a new app order. */
export function createChime(): Chime {
  let context: AudioContext | undefined

  return {
    unlock: async () => {
      const AudioImpl = globalThis.AudioContext
      if (!AudioImpl) return false
      context ??= new AudioImpl()
      await context.resume()
      return true
    },
    play: () => {
      if (!context) return false
      const start = context.currentTime
      NOTES.forEach((frequency, index) => {
        const at = start + index * NOTE_SECONDS
        const oscillator = context!.createOscillator()
        const gain = context!.createGain()
        oscillator.frequency.value = frequency
        gain.gain.setValueAtTime(0.4, at)
        gain.gain.exponentialRampToValueAtTime(0.001, at + NOTE_SECONDS)
        oscillator.connect(gain)
        gain.connect(context!.destination)
        oscillator.start(at)
        oscillator.stop(at + NOTE_SECONDS)
      })
      return true
    },
  }
}
