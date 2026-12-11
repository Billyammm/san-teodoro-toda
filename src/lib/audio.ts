let ctx: AudioContext | undefined

/** Soft two-note chime for a new commuter ping. Silent if the browser blocks audio. */
export function playDispatchChime() {
  try {
    const c = (ctx ??= new AudioContext())
    if (c.state === 'suspended') void c.resume()
    const t = c.currentTime
    ;[880, 1318.5].forEach((freq, i) => {
      const start = t + i * 0.18
      const osc = c.createOscillator()
      const gain = c.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.2, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.6)
      osc.connect(gain).connect(c.destination)
      osc.start(start)
      osc.stop(start + 0.65)
    })
  } catch {
    // No Web Audio support: the visual alert still shows.
  }
}
