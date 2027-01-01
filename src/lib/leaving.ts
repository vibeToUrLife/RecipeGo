// What window hears as another page is asked for: a link tapped, Back pressed,
// or one gone on to by itself. Next says so (src/instrumentation-client.ts), and
// what's told with it (`detail`) is that page's address.
export const LEAVING = 'recipego:leaving'
