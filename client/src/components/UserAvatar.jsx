import { useState } from 'react'

// Foto del usuario o, si no tiene (o no carga), su inicial en un círculo
// con un color que sale del nombre para que siempre sea el mismo.
const HUES = [230, 260, 290, 330, 0, 20, 160, 190]

export default function UserAvatar({ username, src, size = 40 }) {
  const [failedSrc, setFailedSrc] = useState(null)
  const style = { width: size, height: size }

  if (src && failedSrc !== src) {
    return (
      <img
        className="user-avatar user-avatar-img"
        src={src}
        alt=""
        width={size}
        height={size}
        style={style}
        loading="lazy"
        onError={() => setFailedSrc(src)}
      />
    )
  }

  let hash = 0
  for (const ch of username) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  const hue = HUES[hash % HUES.length]
  return (
    <span className="user-avatar" aria-hidden="true" style={{ ...style, fontSize: size * 0.45, background: `hsl(${hue} 65% 30%)` }}>
      {username[0].toUpperCase()}
    </span>
  )
}
