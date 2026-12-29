import { useEffect, useRef } from 'react'
export function useSound(mute: boolean, near: string | undefined, data: any) {
  const ctx = useRef<AudioContext>()
  useEffect(() => {
    const resume = () => {
      if (!mute) {
        ctx.current ??= new AudioContext()
        void ctx.current.resume()
      }
    }
    window.addEventListener('pointerdown', resume)
    window.addEventListener('keydown', resume)
    return () => {
      window.removeEventListener('pointerdown', resume)
      window.removeEventListener('keydown', resume)
    }
  }, [mute])
  useEffect(
    () => () => {
      void ctx.current?.close()
    },
    [],
  )
  const hum = near?.startsWith('P-') && data.signal.values[near].value === 1
  const leak = near === 'FL-101' && data.signal.values['FL-101'].value === 1
  useEffect(() => {
    const c = ctx.current
    if (!c || mute || (!hum && !leak)) return
    const gain = c.createGain()
    gain.gain.value = 0.03
    gain.connect(c.destination)
    if (leak) {
      const noise = c.createBufferSource(),
        buf = c.createBuffer(1, c.sampleRate, c.sampleRate)
      const samples = buf.getChannelData(0)
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() - 0.5
      noise.buffer = buf
      noise.loop = true
      noise.connect(gain)
      noise.start()
      return () => noise.stop()
    }
    const o = c.createOscillator()
    o.frequency.value = 65
    o.connect(gain)
    o.start()
    return () => o.stop()
  }, [hum, leak, mute, ctx.current])
  return (urgent = false) => {
    const c = ctx.current
    if (!c || mute) return
    for (const offset of urgent ? [0, 0.15, 0.3] : [0]) {
      const osc = c.createOscillator(),
        g = c.createGain(),
        t = c.currentTime + offset
      osc.frequency.value = urgent ? 1190 : 750
      osc.connect(g)
      g.connect(c.destination)
      g.gain.setValueAtTime(0.05, t)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12)
      osc.start(t)
      osc.stop(t + 0.13)
    }
  }
}
