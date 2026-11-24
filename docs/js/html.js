// js/html.js
// Liga o htm ao React global (UMD). Assim dá para escrever JSX-like sem etapa de build.
import htm from '../lib/htm.module.js'

export const html = htm.bind(React.createElement)
