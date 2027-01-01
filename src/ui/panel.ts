// The right-sidebar panel: the to-dos on top, notes and links below.
import { startApp } from './app'
import { startLinks } from './linkpane'
import { startNotes } from './notes'

startApp('panel', startLinks(), startNotes())
