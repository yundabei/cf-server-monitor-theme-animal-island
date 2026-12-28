import 'animal-island-ui/style'
import './style.css'
import { createApp, h } from 'vue'
import icons from 'virtual:island-icons'
import App from './App.vue'
import router from './router'
import Ui from './components/Ui.vue'
import Tip from './components/Tip.vue'

const app = createApp(App)
app.component('Ui', Ui)
app.component('Tip', Tip)
app.component('Art', ({ name, size = 20 }) =>
  h('i', {
    class: 'art',
    style: { width: size + 'px', height: size + 'px' },
    'aria-hidden': true,
    innerHTML: icons[name],
  }),
)
app.use(router).mount('#app')
