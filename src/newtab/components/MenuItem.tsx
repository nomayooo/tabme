import React from "react"

/**
 * Item of a dropdown menu with an icon and optional on/off switch.
 */
export function MenuItem(props: {
  icon?: React.ReactNode
  switchOn?: boolean // when defined, the item shows a switch
  danger?: boolean
  onClick: () => void
  children: React.ReactNode
  tabIndex?: number
  onFocus?: () => void
}) {
  return <button className={"dropdown-menu__button menu-item" + (props.danger ? " dropdown-menu__button--dander" : "")}
                 role={props.switchOn !== undefined ? "menuitemcheckbox" : "menuitem"}
                 aria-checked={props.switchOn}
                 tabIndex={props.tabIndex}
                 onFocus={props.onFocus}
                 onClick={props.onClick}>
    {props.switchOn !== undefined
      ? <span className={"switch" + (props.switchOn ? " switch--on" : "")}><span className="switch__knob"/></span>
      : <span className="menu-item__icon">{props.icon}</span>}
    <span className="menu-item__text">{props.children}</span>
  </button>
}

// lets DropdownMenu make the item focusable with keyboard arrows
;(MenuItem as any).isMenuItem = true
