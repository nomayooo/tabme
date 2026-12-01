import React, { useEffect, useState } from "react"

/**
 * Site icon with a neutral placeholder when the icon is missing or fails to load.
 */
export function Favicon(props: { src?: string, className?: string }) {
  const [broken, setBroken] = useState(false)

  useEffect(() => setBroken(false), [props.src])

  if (!props.src || broken) {
    return <span className={"favicon favicon--placeholder " + (props.className ?? "")}/>
  }
  return <img className={"favicon " + (props.className ?? "")} src={props.src} alt="" onError={() => setBroken(true)}/>
}
