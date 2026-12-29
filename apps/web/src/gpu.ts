let primed: HTMLCanvasElement | undefined
export function warmContext() {
  if (primed) return
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 16
  const gl = canvas.getContext('webgl2', {
    antialias: localStorage.getItem('etoh-quality') === 'high',
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
    alpha: true,
  })
  if (!gl) return
  for (const name of [
    'EXT_color_buffer_float',
    'WEBGL_clip_cull_distance',
    'OES_texture_float_linear',
    'EXT_color_buffer_half_float',
    'WEBGL_multisampled_render_to_texture',
    'WEBGL_render_shared_exponent',
    'KHR_parallel_shader_compile',
    'EXT_texture_filter_anisotropic',
    'WEBGL_multi_draw',
  ])
    gl.getExtension(name)
  primed = canvas
}
export function takeCanvas() {
  const canvas = primed
  primed = undefined
  return canvas && !canvas.getContext('webgl2')?.isContextLost() ? canvas : document.createElement('canvas')
}
