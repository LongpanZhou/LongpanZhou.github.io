'use client'

import { useEffect } from 'react'

// Only the dev server has this page. scripts/build-model-pack.mjs opens it to draw a picture of each model.
export default function ModelPreview() {
  useEffect(() => {
    void import('../../src/SummonersRift/modelPreview').then((mod) => Object.assign(window, { getPreview: mod.getPreview }))
  }, [])
  return null
}
