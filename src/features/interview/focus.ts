// Where the keyboard is when a part of the training shows. The control that led there (a button
// that went away with the stage before) leaves the focus on the page, or, in Safari, which focuses
// the pane on a click, on a container around the new part: either way nothing of the screen has
// it, and the new part takes it. A heading or a control that has it keeps it.

/** Whether no control holds the keyboard over `element`: the page, nothing, or a container of it. */
export function focusIsLost(element: Element | null): boolean {
  const focus = document.activeElement
  return (
    focus === null ||
    focus === document.body ||
    !document.contains(focus) ||
    (element !== null && focus !== element && focus.contains(element))
  )
}
