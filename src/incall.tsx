import { Later } from './ui'
/** Everything that is only needed once a call is near. It is fetched while the room is being read, so joining does not wait for it. */
export { Call } from './media/call'
export { Prejoin, Stage } from './stage'
// Livestreams are rare; whoever is in none does not load them.
type Cast = typeof import('./cast')
const of = <K extends keyof Cast>(k: K) => ((p: any) => <Later get={() => import('./cast').then((c) => c[k])} {...p} />) as unknown as Cast[K]
export const Foyer = of('Foyer'), Invited = of('Invited'), Watch = of('Watch')
