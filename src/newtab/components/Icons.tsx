import React from "react"

/**
 * Simple line icons (24x24, drawn with the current text color).
 */

type IconProps = { size?: number, className?: string }

function Svg(props: IconProps & { children: React.ReactNode }) {
  const size = props.size ?? 20
  return <svg className={"icon " + (props.className ?? "")}
              width={size}
              height={size}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true">
    {props.children}
  </svg>
}

export const IconSearch = (p: IconProps) => <Svg {...p}>
  <circle cx="11" cy="11" r="6.5"/>
  <path d="M20 20l-4.2-4.2"/>
</Svg>

export const IconChevronLeft = (p: IconProps) => <Svg {...p}>
  <circle cx="12" cy="12" r="9"/>
  <path d="M13.5 8.5L10 12l3.5 3.5"/>
</Svg>

export const IconChevronRight = (p: IconProps) => <Svg {...p}>
  <circle cx="12" cy="12" r="9"/>
  <path d="M10.5 8.5L14 12l-3.5 3.5"/>
</Svg>

export const IconPlus = (p: IconProps) => <Svg {...p}>
  <path d="M12 5v14M5 12h14"/>
</Svg>

export const IconHelp = (p: IconProps) => <Svg {...p}>
  <circle cx="12" cy="12" r="9"/>
  <path d="M9.6 9.3a2.5 2.5 0 0 1 4.8 1c0 1.7-2.4 2.2-2.4 3.7"/>
  <path d="M12 17.2v.1"/>
</Svg>

export const IconSettings = (p: IconProps) => <Svg {...p}>
  <path d="M6 4v6M6 14v6M12 4v3M12 11v9M18 4v9M18 17v3"/>
  <path d="M4 12h4M10 9h4M16 15h4"/>
</Svg>

export const IconFolderPlus = (p: IconProps) => <Svg {...p}>
  <path d="M3.5 7.5a1 1 0 0 1 1-1h4.2l2 2h8.8a1 1 0 0 1 1 1v8.5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z"/>
  <path d="M12 11.5v5M9.5 14h5"/>
</Svg>

export const IconNote = (p: IconProps) => <Svg {...p}>
  <path d="M5 4.5h14a.5.5 0 0 1 .5.5v9.5l-5 5H5a.5.5 0 0 1-.5-.5V5a.5.5 0 0 1 .5-.5z"/>
  <path d="M14.5 19.5v-4.5a.5.5 0 0 1 .5-.5h4.5"/>
  <path d="M8 9h8M8 12.5h5"/>
</Svg>

export const IconBroom = (p: IconProps) => <Svg {...p}>
  <path d="M14.5 3.5l-3 7"/>
  <path d="M7.5 10.5h9l1.5 3h-12z"/>
  <path d="M6 13.5l-1.5 7h15l-1.5-7"/>
  <path d="M9 20.5l.5-3.5M12 20.5v-3.5M15 20.5l-.5-3.5"/>
</Svg>

export const IconShelve = (p: IconProps) => <Svg {...p}>
  <path d="M12 4v10M8 10.5l4 3.5 4-3.5"/>
  <path d="M4 14.5v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>
</Svg>

export const IconCollapse = (p: IconProps) => <Svg {...p}>
  <path d="M8 4.5l4 4 4-4M8 19.5l4-4 4 4"/>
</Svg>

export const IconExpand = (p: IconProps) => <Svg {...p}>
  <path d="M8 8.5l4-4 4 4M8 15.5l4 4 4-4"/>
</Svg>

export const IconClock = (p: IconProps) => <Svg {...p}>
  <circle cx="12" cy="12" r="8.5" strokeDasharray="3 2.4"/>
  <path d="M12 7.5V12l3 2"/>
</Svg>

export const IconTag = (p: IconProps) => <Svg {...p}>
  <path d="M4 4.5h7.5l8.5 8.5-7 7-8.5-8.5V5a.5.5 0 0 1 .5-.5z"/>
  <circle cx="8.5" cy="9" r="1.3"/>
</Svg>

export const IconSun = (p: IconProps) => <Svg {...p}>
  <circle cx="12" cy="12" r="4"/>
  <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>
</Svg>

export const IconMoon = (p: IconProps) => <Svg {...p}>
  <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>
</Svg>

export const IconSystemTheme = (p: IconProps) => <Svg {...p}>
  <circle cx="12" cy="12" r="8.5"/>
  <path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" stroke="none"/>
</Svg>

export const IconImport = (p: IconProps) => <Svg {...p}>
  <rect x="4" y="4" width="16" height="16" rx="2"/>
  <path d="M12 16V8.5M8.8 11.5L12 8.3l3.2 3.2"/>
</Svg>

export const IconExport = (p: IconProps) => <Svg {...p}>
  <rect x="4" y="4" width="16" height="16" rx="2"/>
  <path d="M12 8v7.5M8.8 12.5l3.2 3.2 3.2-3.2"/>
</Svg>

export const IconBookmarks = (p: IconProps) => <Svg {...p}>
  <path d="M6.5 3.5h11a1 1 0 0 1 1 1v16l-6.5-4-6.5 4v-16a1 1 0 0 1 1-1z"/>
</Svg>

export const IconKeyboard = (p: IconProps) => <Svg {...p}>
  <rect x="2.5" y="6" width="19" height="12" rx="2"/>
  <path d="M6 10h.1M9.5 10h.1M13 10h.1M16.5 10h.1M6 14h.1M17.5 14h.1M9 14h6"/>
</Svg>

export const IconBook = (p: IconProps) => <Svg {...p}>
  <path d="M4 5.5a1 1 0 0 1 1-1h5a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H5a1 1 0 0 1-1-1z"/>
  <path d="M20 5.5a1 1 0 0 0-1-1h-5a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h5a1 1 0 0 0 1-1z"/>
</Svg>

export const IconMail = (p: IconProps) => <Svg {...p}>
  <rect x="3.5" y="5.5" width="17" height="13" rx="1.5"/>
  <path d="M4 6.5l8 6 8-6"/>
</Svg>

export const IconCode = (p: IconProps) => <Svg {...p}>
  <path d="M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5"/>
</Svg>

export const IconPin = (p: IconProps) => <Svg {...p}>
  <path d="M9 3.5h6M10 3.5v6l-3 4h10l-3-4v-6M12 13.5v7"/>
</Svg>

export const IconNewTab = (p: IconProps) => <Svg {...p}>
  <path d="M13.5 4.5h6v6M19.5 4.5l-8 8"/>
  <path d="M18 14v4.5a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1H10"/>
</Svg>

export const IconMore = (p: IconProps) => <Svg {...p}>
  <circle cx="6" cy="12" r="1.2" fill="currentColor"/>
  <circle cx="12" cy="12" r="1.2" fill="currentColor"/>
  <circle cx="18" cy="12" r="1.2" fill="currentColor"/>
</Svg>

export const IconStar = (p: IconProps & { filled?: boolean }) => <Svg {...p}>
  <path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z" fill={p.filled ? "currentColor" : "none"}/>
</Svg>

export const IconSpeaker = (p: IconProps) => <Svg {...p}>
  <path d="M4.5 9.5h3l4-3.5v12l-4-3.5h-3z"/>
  <path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11"/>
</Svg>

export const IconClose = (p: IconProps) => <Svg {...p}>
  <path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>
</Svg>

export const IconCheck = (p: IconProps) => <Svg {...p}>
  <path d="M5 12.5l4.5 4.5L19 7.5"/>
</Svg>

export const IconSection = (p: IconProps) => <Svg {...p}>
  <rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/>
  <path d="M3.5 9h17"/>
  <rect x="6.5" y="11.5" width="4.5" height="5" rx="1"/>
  <rect x="13" y="11.5" width="4.5" height="5" rx="1"/>
</Svg>

// a domain watch (links watched with the selectors of their site)
export const IconGlobe = (p: IconProps) => <Svg {...p}>
  <circle cx="12" cy="12" r="9"/>
  <path d="M3 12h18"/>
  <path d="M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3Z"/>
</Svg>

export const IconEye = (p: IconProps) => <Svg {...p}>
  <path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z"/>
  <circle cx="12" cy="12" r="2.8"/>
</Svg>
