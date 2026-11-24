// sw.js — deixa o app offline depois da primeira visita.
// A versão do cache muda a cada release para o tablet descartar os arquivos antigos.
const V = 'pedidos-v2'
const ARQ = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'icon-192.png',
  'icon-512.png',
  'lib/react.js',
  'lib/react-dom.js',
  'lib/htm.module.js',
  'js/html.js',
  'js/domain.js',
  'js/ui.js',
  'js/estado.js',
  'js/formulario.js',
  'js/lista.js',
  'js/app.js',
  'js/main.js',
]

self.addEventListener('install', e =>
  e.waitUntil(
    caches
      .open(V)
      .then(c => c.addAll(ARQ))
      .then(() => self.skipWaiting()),
  ),
)

self.addEventListener('activate', e =>
  e.waitUntil(
    caches
      .keys()
      .then(chaves => Promise.all(chaves.filter(k => k !== V).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
)

// Com internet usa a versão mais nova e guarda uma cópia; sem internet usa a cópia.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return

  e.respondWith(
    fetch(e.request)
      .then(resposta => {
        if (resposta.ok) {
          const copia = resposta.clone()
          caches.open(V).then(c => c.put(e.request, copia))
        }
        return resposta
      })
      .catch(async () => {
        const guardada = await caches.match(e.request)
        if (guardada) return guardada
        if (e.request.mode === 'navigate') return caches.match('index.html')
        return Response.error()
      }),
  )
})
