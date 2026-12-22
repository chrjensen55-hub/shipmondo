// Widest the page content gets. On a large tablet the page stays a comfortable column in the
// middle instead of stretching fields, lists and buttons across the whole screen.
export const CONTENT_MAX_WIDTH = 'max-w-[720px]'

// The same column for an element that carries the 20px side padding (px-5) itself.
export const PADDED_MAX_WIDTH = 'max-w-[760px]'

// From this window width the app counts as a tablet (same point as Tailwind's "sm:" classes).
export const TABLET_MIN_WIDTH = 640

// From this window height a tablet has room for the large carrier boxes of the first page with the
// price card under them. An upright 10" tablet is about 1280 high, one lying on its side about 800.
export const ROOMY_MIN_HEIGHT = 1000
