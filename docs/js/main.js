// js/main.js
import { html } from './html.js'
import { AvisosProvider, ConfirmacaoProvider, PedidosProvider } from './estado.js'
import { LimiteDeErro } from './ui.js'
import { App } from './app.js'

const raiz = document.getElementById('raiz')
raiz.replaceChildren()

ReactDOM.createRoot(raiz).render(html`
  <${LimiteDeErro}>
    <${AvisosProvider}>
      <${ConfirmacaoProvider}>
        <${PedidosProvider}>
          <${App} />
        </${PedidosProvider}>
      </${ConfirmacaoProvider}>
    </${AvisosProvider}>
  </${LimiteDeErro}>
`)

// Pede ao navegador para não descartar o armazenamento quando o tablet ficar sem espaço.
if (navigator.storage?.persist) {
  navigator.storage.persist().catch(() => {})
}

// Só em http(s): abrir o arquivo direto (file://) não suporta service worker.
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(erro => {
      console.error('Não foi possível ativar o modo offline:', erro)
    })
  })
}
