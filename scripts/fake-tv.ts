// A pretend TV on 127.0.0.1:5556 for trying the app without a real TV:
//   npm run fake-tv      then type 127.0.0.1:5556 as the TV's address in the app
import { newTv, startFakeAdbd } from '../tests/fake-adbd'

const tv = newTv()
tv.packages.set('my.tuckin.tv', 'enabled')
tv.versions = new Map([['my.tuckin.tv', '0.5.2']])
const port = Number(process.env.PORT ?? 5556)
void startFakeAdbd(tv, port).then(() => console.log(`fake TV listening on 127.0.0.1:${port}`))
