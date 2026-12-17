/** Switches the site cursor to its pointer form while something clickable is under it (base.css). */
export const setPointing = (pointing) => {
  document.body.classList.toggle('is-pointing', pointing)
}
