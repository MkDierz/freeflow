"use client"

import { useEffect, useState } from "react"

/**
 * Tracks which section is currently nearest the top of the viewport.
 * Used by FormSections to highlight the active item in the sticky nav.
 */
export function useScrollSpy(ids: readonly string[]) {
  const key = ids.join(",")
  const [active, setActive] = useState(ids[0] ?? "")

  useEffect(() => {
    const sectionIds = key ? key.split(",") : []
    if (!sectionIds.length) return

    function update() {
      if (
        window.scrollY + window.innerHeight >=
        document.documentElement.scrollHeight - 4
      ) {
        setActive(sectionIds[sectionIds.length - 1] ?? "")
        return
      }
      let current = sectionIds[0] ?? ""
      for (const id of sectionIds) {
        const element = document.getElementById(id)
        if (element && element.getBoundingClientRect().top <= 160) {
          current = id
        }
      }
      setActive(current)
    }

    update()
    window.addEventListener("scroll", update, { passive: true })
    window.addEventListener("resize", update, { passive: true })
    return () => {
      window.removeEventListener("scroll", update)
      window.removeEventListener("resize", update)
    }
  }, [key])

  return [active, setActive] as const
}
