/**
 * Menus and the palette hold the focus until they close.
 * The action runs just after that, so it can move the focus itself.
 */
export const afterClosing = (run?: () => void) => () => void setTimeout(() => run?.(), 50);
