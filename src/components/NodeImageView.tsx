import { useEffect, useState } from 'react'
import type { ImageSegment } from '../core/model'
import type { LoadImage } from './imageUrl'
import { imageUrl } from './imageUrl'

/** index 為圖片在內容中是第幾個片段 */
export function NodeImageView({ image, index, load }: { image: ImageSegment; index: number; load: LoadImage }) {
  const [loaded, setLoaded] = useState<{ assetId: string; url: string | undefined } | null>(null)

  useEffect(() => {
    let active = true
    void imageUrl(load, image.assetId).then((url) => {
      if (active) setLoaded({ assetId: image.assetId, url })
    })
    return () => {
      active = false
    }
  }, [load, image.assetId])

  const url = loaded?.assetId === image.assetId ? loaded.url : undefined
  return (
    <span
      className="mind-image inline-block align-middle [&>img]:pointer-events-none [&>img]:block [&>img]:h-full [&>img]:w-full"
      data-segment={index} data-asset-id={image.assetId} style={{ width: image.width, height: image.height }}>
      {url && <img src={url} alt="" draggable={false} />}
    </span>
  )
}
